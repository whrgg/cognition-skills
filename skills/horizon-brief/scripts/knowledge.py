"""Local, shared knowledge notes. Only the requested topics are printed."""
import argparse
import datetime as dt
import json
import os
from pathlib import Path
import sys
import tempfile
import unicodedata

HOME = Path(os.getenv('CODEX_HOME') or '~/.codex').expanduser() / 'cognition'
FILE = HOME / 'knowledge.json'
TODAY = dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).date()


def key(text):
    return ''.join(unicodedata.normalize('NFKC', text).casefold().split())


def resolve(data, name):
    for topic, info in data.items():
        if key(name) in map(key, [topic, *info['别名']]):
            return topic
    return name


LEVELS = ['提及', '讲过', '知道', '理解', '应用', '迁移']
RESET = ['不熟', '误解']


def check(data, name, args):
    topic = resolve(data, name)
    events = data.get(topic, {}).get('证据', [])
    best = None
    for event in sorted(events, key=lambda e: e['日期']):
        kind = event['类型']
        if event.get('纠正') or kind in RESET or not best:
            best = event
        elif best['类型'] in RESET:
            if kind in LEVELS[2:]:
                best = event
        elif LEVELS.index(kind) >= LEVELS.index(best['类型']):
            best = event
    kind = best['类型'] if best else '未知'
    advice = '不预设水平'
    if getattr(args, 'explain', False):
        advice = '按要求重讲'
    elif kind in LEVELS[2:]:
        advice = '跳过基础'
    elif kind in RESET:
        advice = '按需澄清'
    elif kind == '讲过':
        advice = '避免原样重复'
    state = {'知道': '本人说知道', '讲过': '接触', '提及': '仅提及'}.get(kind, kind)
    return {'知识点': topic, '状态': state, '建议': advice, '依据记录': best}


def load():
    return json.loads(FILE.read_text(encoding='utf8')) if FILE.exists() else {}


def note(data, args):
    topic = resolve(data, args.topic)
    info = data.setdefault(topic, {'别名': [], '证据': []})
    for alias in args.alias:
        if resolve(data, alias) == topic:
            continue
        if resolve(data, alias) in data:
            raise ValueError('别名已被其他知识点使用')
        info['别名'].append(alias)
    event = {'日期': args.date.isoformat(), '类型': args.kind,
             '来源': args.source or ('助手' if args.kind == '讲过' else '用户'), '依据': args.summary}
    if args.correct:
        event['纠正'] = True
    if event not in info['证据'] or (args.correct and info['证据'][-1] != event):
        info['证据'].append(event)
    return check(data, topic, args)


def update(args):
    HOME.mkdir(parents=True, exist_ok=True)
    lock = HOME / '.knowledge.lock'
    lock.mkdir()
    try:
        data = load()
        result = note(data, args)
        with tempfile.NamedTemporaryFile('w', encoding='utf8', dir=HOME, delete=False) as tmp:
            json.dump(data, tmp, ensure_ascii=False, indent=2)
            tmp.write('\n')
        os.replace(tmp.name, FILE)
        return result
    finally:
        lock.rmdir()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='cmd', required=True)
    query = sub.add_parser('check')
    query.add_argument('topics', nargs='+')
    query.add_argument('--explain', action='store_true')
    add = sub.add_parser('note')
    add.add_argument('topic')
    add.add_argument('kind', choices=LEVELS + RESET)
    add.add_argument('summary')
    add.add_argument('--date', type=dt.date.fromisoformat, default=TODAY)
    add.add_argument('--correct', action='store_true')
    add.add_argument('--source')
    add.add_argument('--alias', action='append', default=[])
    sub.add_parser('find').add_argument('term')
    sub.add_parser('pause')
    sub.add_parser('resume')
    args = parser.parse_args()
    marker = HOME / 'knowledge.paused'
    prefs = HOME / 'preferences.md'
    if args.cmd == 'pause':
        HOME.mkdir(parents=True, exist_ok=True)
        marker.touch()
    if args.cmd == 'resume':
        marker.unlink(missing_ok=True)
    if marker.exists() or (prefs.exists() and '共享记忆：暂停' in prefs.read_text(encoding='utf-8-sig').splitlines()):
        return {'状态': '已暂停'}
    if args.cmd == 'resume':
        return {'状态': '已恢复'}
    if args.cmd == 'find':
        return [t for t, info in load().items()
                if any(key(args.term) in key(word) for word in [t, *info['别名']])][:10]
    if args.cmd == 'check':
        data = load()
        return [check(data, t, args) for t in args.topics]
    return update(args)


if __name__ == '__main__':
    try:
        print(json.dumps(main(), ensure_ascii=False))
    except (OSError, ValueError, KeyError, TypeError) as error:
        sys.exit('知识记录操作失败，未确认保存：' + type(error).__name__)

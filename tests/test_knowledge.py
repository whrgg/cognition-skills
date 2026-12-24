import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
WORK = 'work-blindspots'
BRIEF = 'horizon-brief'


class KnowledgeTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.home = Path(tmp.name)

    def cli(self, *args, skill=WORK):
        script = ROOT / 'skills' / skill / 'scripts' / 'knowledge.py'
        result = subprocess.run(
            [sys.executable, '-X', 'utf8', str(script), *args],
            env=dict(os.environ, CODEX_HOME=str(self.home)),
            capture_output=True, encoding='utf8')
        self.assertEqual(result.returncode, 0, result.stderr)
        return json.loads(result.stdout)

    def test_user_knows_one_topic_across_skills(self):
        self.cli('note', '工程/Git分支', '知道', '本人明确表示知道分支', '--alias', 'git branch')
        known, adjacent = self.cli('check', 'Git Branch', '工程/Git工作树', skill=BRIEF)
        self.assertEqual(known['建议'], '跳过基础')
        self.assertEqual(known['状态'], '本人说知道')
        self.assertEqual(adjacent['状态'], '未知')

    def test_weak_evidence_and_reteaching(self):
        self.cli('note','工程/重试','提及','历史出现')
        self.assertEqual(self.cli('check','工程/重试')[0]['建议'],'不预设水平')
        self.cli('note','工程/重试','讲过','日报已解释',skill=BRIEF)
        self.assertEqual(self.cli('check','工程/重试')[0]['建议'],'避免原样重复')
        self.cli('note','工程/重试','知道','本人确认')
        self.assertEqual(self.cli('check','工程/重试','--explain')[0]['建议'],'按要求重讲')
        self.assertEqual(self.cli('check','工程/重试')[0]['建议'],'跳过基础')

    def test_change_and_correct(self):
        for level in ['理解','应用','迁移','理解','讲过']:
            self.cli('note','测试/范围',level,'示例')
        self.assertEqual(self.cli('check','测试/范围')[0]['状态'],'迁移')
        self.cli('note','测试/范围','不熟','用户纠正',skill=BRIEF)
        self.cli('note','测试/范围','应用','较早的例子','--date','2025-01-01')
        self.assertEqual(self.cli('check','测试/范围')[0]['状态'],'不熟')
        self.cli('note','测试/范围','理解','重新说明')
        self.assertEqual(self.cli('check','测试/范围')[0]['状态'],'理解')

    def test_pause_blocks_read_and_write(self):
        self.cli('pause')
        path = self.home / 'cognition' / 'knowledge.json'
        path.write_text('invalid')
        for args in [('check','a'), ('note','a','知道','b'),('find','a')]:
            self.assertEqual(self.cli(*args,skill=BRIEF)['状态'],'已暂停')
        self.assertEqual(path.read_text(),'invalid')
        path.write_text('{}')
        self.cli('resume',skill=BRIEF)
        self.assertEqual(self.cli('check','a')[0]['状态'],'未知')
        (path.parent / 'preferences.md').write_text('共享记忆：暂停',encoding='utf8')
        self.assertEqual(self.cli('check','a')['状态'],'已暂停')

    def test_find_and_dedup(self):
        for i in range(2):
            self.cli('note','工程/分支','理解','示例','--alias','Git branch')
        self.assertEqual(self.cli('find','git'),['工程/分支'])
        data = json.loads((self.home/'cognition'/'knowledge.json').read_text(encoding='utf8'))
        self.assertEqual(len(data['工程/分支']['证据']),1)

    def test_identical_bundles(self):
        for name in ['scripts/knowledge.py','references/共用规范.md']:
            self.assertEqual(*( (ROOT/'skills'/s/name).read_text(encoding='utf8') for s in [WORK,BRIEF]))

    def test_explicit_downgrade_survives_older_events(self):
        self.cli('note','工程/范围','迁移','不同项目')
        self.cli('note','工程/范围','理解','仅能解释','--correct')
        self.cli('note','工程/范围','讲过','新例子')
        self.assertEqual(self.cli('check','工程/范围')[0]['状态'],'理解')

"""Render a curated record as one offline page. Input data never selects files or code to run."""
import argparse
import base64
from datetime import datetime, timezone, timedelta
import html
import json
from pathlib import Path
import re
import sys

sys.dont_write_bytecode = True
from prepare_video import timeline_data

ASSETS = Path(__file__).resolve().parents[1] / "assets"
SENSITIVE = re.compile(r"(?i)^(?:cookie|set-cookie|authorization|proxy-authorization|password|passphrase|passwd|token|refresh_token|access_token|id_token|secret|api[-_]?key|x-api-key|private_key|client_secret|session_cookie)$")
PRIVATE = {"system", "developer", "analysis", "reasoning", "hidden", "instructions", "chain_of_thought", "system_prompt", "developer_message"}
HIDE = "[已隐藏]"


def text(path):
    return Path(path).read_text(encoding="utf-8-sig")


def clean_string(value):
    s = str(value)
    s = re.sub(r"(?is)-----BEGIN [^-]*PRIVATE KEY-----.*?-----END [^-]*PRIVATE KEY-----", HIDE, s)
    s = re.sub(r"(?i)(https?://)[^/\s]+:[^/\s]+@", r"\1[已隐藏]@", s)
    s = re.sub(r"(?i)(https?://[^\s?<>\"'\\]+)\?[^\s<>\"'\\]+", r"\1?[查询已隐藏]", s)
    s = re.sub(r"(?i)(?:[a-z]:[\\/]+(?:users|documents and settings)|/(?:home|Users))[/\\]+[^/\\\r\n\"'<>]+", "[用户目录]", s)
    s = re.sub(r"(?i)\b(?:bearer|basic)\s+[A-Za-z0-9+_.=/-]{6,}", HIDE, s)
    s = re.sub(r"(?i)(?:\bsk-[\w-]{12,}|\bgh[pousr]_\w{12,}|\bAKIA[A-Z0-9]{16}|\beyJ[A-Za-z0-9_-]+\.[\w-]+\.[\w-]+)", HIDE, s)
    s = re.sub(r"(?im)([\"']?(?:(?:x-)?api[-_]?key|(?:access_|refresh_|id_)?token|client_secret|password|passwd|passphrase|authorization|(?:set-)?cookie|secret)[\"']?\s*[:=]\s*)(?:\"[^\"\n]*\"|'[^'\n]*'|[^\r\n]+)", lambda m:m[1]+HIDE, s)
    s = re.sub(r"(?i)--(?:password|api-key|token|secret)\s+\S+", HIDE, s)
    s = re.sub(r"(?i)data:[^, \n]{1,90};base64,[A-Za-z0-9+/=]+|[A-Za-z0-9+/]{600,}={0,2}", "[二进制已省略]", s)
    return s


def sanitize(x):
    if isinstance(x, dict):
        return {clean_string(k):HIDE if SENSITIVE.fullmatch(k) else sanitize(v)
                for k,v in x.items() if k.lower() not in PRIVATE}
    if isinstance(x, list):
        return [sanitize(v) for v in x]
    return clean_string(x) if isinstance(x,str) else x


def excerpt(v, limit=6000):
    if v is None:
        return ""
    v = sanitize(v)
    s = v if isinstance(v,str) else json.dumps(v,ensure_ascii=False,indent=2,allow_nan=False)
    if len(s) > limit:
        s = s[:limit*2//3]+"\n[…节选…]\n"+s[-limit//3:]
    return s.strip()


def number(v):
    if type(v) is not int or v < 0:
        raise ValueError("编号和帧号应为非负整数")
    return v


def stamp(value,zone):
    if not value:
        return ""
    t = datetime.fromisoformat(str(value).replace("Z","+00:00"))
    if t.tzinfo is None:
        raise ValueError("时间戳需要包含时区，缺少真实时间请留空")
    return t.astimezone(zone).isoformat(timespec="milliseconds")


def normalize(source,title):
    if isinstance(source,list):
        source={"calls":source}
    if not isinstance(source,dict):
        raise ValueError("需要整理过的 JSON 记录数组或带 calls 的对象")
    mode=source.get("mode","calls")
    if mode not in ("steps","calls"):
        raise ValueError("mode 只能为 steps 或 calls")
    rows=source.get("calls")
    if not isinstance(rows,list) or not rows:
        raise ValueError("请提供至少一条有依据的记录。只有工程时请使用 mode=steps")
    tz=source.get("timezone") or ""
    if not tz:
        for x in rows:
            if x.get("start"):
                first=datetime.fromisoformat(x["start"].replace("Z","+00:00"))
                if first.tzinfo is not None:
                    n=int(first.utcoffset().total_seconds()/60)
                    tz="UTC%s%02d:%02d"%("+" if n>=0 else "-",abs(n)//60,abs(n)%60)
                break
    match=re.fullmatch(r"UTC([+-])(\d{2}):([0-5]\d)",tz or "UTC+00:00")
    if not match:
        raise ValueError("timezone 使用 UTC+08:00 这类格式")
    zone=timezone(timedelta(hours=int(match[2]),minutes=int(match[3]))*(-1 if match[1]=="-" else 1))
    items=[]
    for idx,x in enumerate(rows,1):
        if not isinstance(x,dict) or x.get("id",idx)!=idx:
            raise ValueError("按发生顺序放置记录，id 须从 1 连续编号或省略")
        r={"id":idx}
        for name in ("title","tool","name","kind","explain","conclusion","send","receive","marker","file","stage"):
            r[name]=excerpt(x.get(name),1200)
        extra=x.get("inline")
        if extra is not None:
            if not isinstance(extra,dict):
                raise ValueError(f"第 {idx} 条的 inline 需要是对象")
            r["inline"]={k:excerpt(extra.get(k),2000) for k in ("command","response","next","source","experiment")}
        deep=x.get("deep")
        if deep is not None:
            if not isinstance(deep,dict):
                raise ValueError(f"第 {idx} 条的 deep 需要是一个对象")
            r["deep"]={key:excerpt(deep.get(key),1800) for key in ("question","input","process","output","check","limit")}
        if not r["title"] or not any(x.get(k) not in (None,"") for k in ("request","result","meta","explain","conclusion")):
            raise ValueError(f"第 {idx} 条缺标题或可核对的依据")
        r["tool"]=r["tool"] or r["name"] or ("工程文件" if mode=="steps" else "工具")
        r["name"]=r["name"] or r["tool"]
        r["kind"]=r["kind"] or ("工程" if mode=="steps" else "执行")
        if r["kind"] in ("全部","等待","异常","未回传","返回","未知"):
            r["kind"]="记录"
        for k in ("request","result","meta"):
            r[k]=excerpt(x.get(k))
        for k in ("start","end"):
            r[k]=stamp(x.get(k),zone)
        if r["end"] and r["start"] and r["end"]<r["start"]:
            raise ValueError(f"第 {idx} 条回传早于发出时间")
        for k in ("images","audios"):
            r[k]=number(x.get(k,0))
        if x.get("frame") is not None:
            r["frame"]=number(x["frame"])
        status=x.get("status")
        if not status:
            status="异常" if re.search(r'["\x27]?exit_code["\x27]?\s*:\s*-?[1-9]\d*',r["result"]) else (
                "返回" if r["result"] or r["images"] or r["audios"] else "未知")
        if status not in ("返回","异常","等待","未回传","未知"):
            raise ValueError("无法识别记录状态 "+str(status))
        r["status"]=status
        items.append(r)
    n=len(items)
    def rid(i):
        if not 1<=number(i)<=n:
            raise ValueError(f"不存在的记录编号 {i}")
        return i
    groups=[]
    if source.get("groups"):
        cursor=1
        for a,b,t in source["groups"]:
            if rid(a)!=cursor or rid(b)<a:
                raise ValueError("阶段范围应连续且不重复")
            groups.append([a,b,excerpt(t,80)])
            cursor=b+1
        if cursor!=n+1:
            raise ValueError("阶段未覆盖全部记录")
    else:
        for r in items:
            stage=r["stage"] or "制作过程"
            if not groups or groups[-1][2]!=stage:
                groups.append([r["id"],r["id"],stage])
            groups[-1][1]=r["id"]
    links=[]
    for a,b in source.get("related_calls",[]):
        if rid(a)!=rid(b) and [a,b] not in links:
            links.append([a,b])
    chains=[]
    if mode=="calls":
        for code,a,b in source.get("chains",[]):
            if not re.fullmatch(r"[A-Z][A-Z0-9_-]{0,30}",str(code)) or rid(a)>=rid(b):
                raise ValueError("异步关联需要简短代号及先后两条记录编号")
            chains.append([code,a,b])
        if not chains:
            found={}
            for r in items:
                for key in sorted(set(re.findall(r"\b(?:JOB|CELL)-[A-Z0-9]{1,6}\b",r["request"]))):
                    if key in found:
                        chains.append([key,found.pop(key),r["id"]])
                if r["status"]=="等待":
                    for key in re.findall(r"\b(?:JOB|CELL)-[A-Z0-9]{1,6}\b",r["result"]+" "+r["meta"]):
                        found[key]=r["id"]
    for code,a,b in chains:
        if [a,b] not in links:
            links.append([a,b])
    tour=list(dict.fromkeys(rid(i) for i in source.get("tour",[])))
    if not tour:
        tour=list(range(1,n+1)) if n<=12 else sorted({1,n,*[g[0] for g in groups],*[x["id"] for x in items if x["status"]=="异常"]})
        if n>12 and len(tour)<5:
            tour=sorted(set(tour+[round(1+j*(n-1)/8) for j in range(9)]))
    replay=mode=="calls"
    p=dict(mode=mode,calls=items,timezone=tz,groups=groups,chains=chains,related_calls=links,tour=tour)
    for k in ("actor","title","intro","scope","user_request"):
        p[k]=excerpt(source.get(k),1500)
    p["title"]=excerpt(title,160) or p["title"] or "项目制作回放"
    p["actor"]=p["actor"] or "ChatGPT"
    p["intro"]=p["intro"] or ("沿着请求与回传，看看每一步拿到了什么，以及结果如何用在下一步。" if replay else "从可核对的工程文件出发，逐步查看输入、处理方式和产物。")
    p["scope"]=p["scope"] or ("按提供的工具层记录整理。只统计本页收录的调用。" if replay else "根据现有产物重建制作步骤。没有原始调用记录。")
    p["disclosure"]=("记录按提供的顺序编号，图示与中文解释由网页整理。长文本可能节选。任务号表示可继续查询，完成情况以回传为准。这里不含私有推理或后台网络抓包。" if replay else "箭头表示根据文件还原的处理关系。记录数按步骤统计，不代表真实工具调用次数。")
    if not isinstance(source.get("notes",[]),list):
        raise ValueError("notes 应为字符串数组")
    p["notes"]=[excerpt(note,2000) for note in source.get("notes",[]) if isinstance(note,str)]
    return p


def payload(x):
    return json.dumps(x,ensure_ascii=False,allow_nan=False,separators=(",",":")).replace("<",r"\u003c").replace(">",r"\u003e").replace("&",r"\u0026").replace("\u2028",r"\u2028").replace("\u2029",r"\u2029")


def b64(path):
    return base64.b64encode(path.read_bytes()).decode("ascii")


def media(path,cover=False):
    mime={".jpg":"image/jpeg",".jpeg":"image/jpeg",".png":"image/png",".webp":"image/webp",
          ".mp3":"audio/mpeg",".wav":"audio/wav",".ogg":"audio/ogg",".m4a":"audio/mp4"}.get(path.suffix.lower())
    if not mime or (cover and not mime.startswith("image/")):
        raise ValueError("不支持的图片或音频格式 "+path.name)
    return "data:"+mime+";base64,"+b64(path)


def track(folder):
    if not folder:
        return {"fps":1,"total":1,"chapters":[],"peaks":[],"rows":[],"cues":[],"cuts":[],"lands":[]}, ""
    from fractions import Fraction
    src=folder/"track.json"
    obj=json.loads(text(src))
    fps=float(obj["fps"])
    total=number(obj["total"])
    if not 0<fps<=240 or total<1:
        raise ValueError("时间轴的帧率或总帧数无效")
    rows,lands,cues,chapters=timeline_data(src,Fraction(str(obj["fps"])),total)
    peaks=obj.get("peaks",[])
    if (peaks and len(peaks)!=total) or not all(type(v) in [int,float] and 0<=v<=1 for v in peaks):
        raise ValueError("每帧需对应一个 0 至 1 的峰值")
    for collection in (rows,cues):
        if any(x["end"]>y["start"] for x,y in zip(collection,collection[1:])):
            raise ValueError("当前版本需要不重叠的对白及字幕，请先合并同一时刻的多条字幕")
    cuts=sorted({number(i) for i in obj.get("cuts",[]) if number(i)<=total})
    data=dict(fps=fps,total=total,peaks=peaks,cues=cues,rows=rows,lands=lands,cuts=cuts,
              chapters=sorted(chapters,key=lambda c:c["start"]),hasAudio=bool(obj.get("hasAudio",True)),
              width=number(obj.get("width",0)),height=number(obj.get("height",0)))
    return sanitize(data), b64(folder/"preview.mp4")


def experiment(spec, calls):
    if not spec:
        return None
    import math
    ident, sep, target=spec.partition("=")
    if not sep or not 1<=int(ident)<=len(calls):
        raise ValueError("--audio-lab 格式为 编号=声音实验.json")
    path=Path(target)
    if path.stat().st_size>800000:
        raise ValueError("声音实验 JSON 超出短切片大小限制")
    x=json.loads(text(path))
    if x.get("version")!=1 or x.get("rate")!=24000 or not isinstance(x.get("pcm"),str):
        raise ValueError("请使用 audio_lab.py 生成的 24 kHz 单声道声音实验数据")
    raw=base64.b64decode(x["pcm"],validate=True)
    duration=len(raw)/48000
    if len(raw)%2 or not .04<=duration<=8:
        raise ValueError("声音切片应为 0.04–8 秒的 PCM16 数据")
    start=float(x["start"])
    if not math.isfinite(start) or start<0 or len(x.get("marks",[]))>80:
        raise ValueError("起点或标记数不符合要求")
    marks=[]
    for item in x.get("marks",[]):
        a,b=float(item["start"]),float(item["end"])
        if not 0<=a<b<=duration:
            raise ValueError("声音实验标记超出切片")
        marks.append(dict(start=a,end=b,text=excerpt(item["text"],80)))
    return dict(id=int(ident),version=1,rate=24000,pcm=base64.b64encode(raw).decode("ascii"),
                label=excerpt(x.get("label"),300) or "本地样本",start=start,marks=marks)



def recognition(path,sample):
    """Keep only the numeric features and redacted strings used by the interactive reader."""
    if not path:
        return None
    import hashlib
    if not sample or path.stat().st_size>3000000:
        raise ValueError("--recognition 需要匹配的 --audio-lab 和短片识别文件")
    data=json.loads(text(path))
    audio=base64.b64decode(sample["pcm"])
    if data.get("pcmSha256")!=hashlib.sha256(audio).hexdigest():
        raise ValueError("识别数据与声音切片不是同一份，请重新生成")
    def require(ok):
        if not ok:
            raise ValueError("语音识别数据格式不正确，请用 transcribe_lab.py 重新生成")
    def real(v):
        require(type(v) in (float,int) and -1e5<v<1e5)
        return v
    require(data['version']=='20250625' and data['model']=='Whisper base' and data['rate']==16000 and len(data['clips'])==2)
    clips=[]
    for rev,x in enumerate(data['clips']):
        n=number(x['samples'])
        require(abs(n-len(audio)/3)<=2 and bool(rev)==x["reverse"] and x['encoded']==[1500,512] and x['input']==[80,3000])
        require(len(x["mel"])==80 and all(len(row)==(n+159)//160 for row in x["mel"]))
        require(len(x["encodedSample"])==8 and x["init"]==[50258,50260,50359,50363])
        require(1<=len(x["steps"])<=36)
        steps=[]
        for step in x["steps"]:
            entries=[]
            for z in step["candidates"]:
                require(0<=real(z["p"])<=1 and re.fullmatch(r"[0-9a-f]{2}(?: [0-9a-f]{2}){0,160}",z["hex"]))
                entries.append(dict(id=number(z["id"]),p=z["p"],hex=z["hex"]))
            require(len(entries)==3 and entries[0]["id"]==step["selected"])
            steps.append(dict(decoded=excerpt(step["decoded"],800),candidates=entries))
        clips.append(dict(reverse=bool(rev),samples=n,mel=[[real(i) for i in row] for row in x["mel"]],
            text=excerpt(x["text"],800),steps=steps,encoded=[1500,512],encodedSample=[real(v) for v in x["encodedSample"]],
            encodedIndex=number(x["encodedIndex"]),init=x["init"],truncated=bool(x["truncated"])))
    return dict(clips=clips,model="Whisper base",version="20250625")



def build(args):
    target=args.output
    if target.suffix.lower()!=".html":
        raise ValueError("输出路径须以 .html 结尾")
    if target.exists() or target.is_symlink():
        raise ValueError("目标已存在，请使用新文件名，避免覆盖原页")
    source_obj=json.loads(text(args.source))
    p=normalize(source_obj,args.title)
    missing=[str(row["id"]) for row in p["calls"] if not row.get("deep") or not all(row["deep"].values())]
    if missing:
        message="缺少完整的技术拆解，记录编号 "+", ".join(missing)
        if args.require_depth:
            raise ValueError(message)
        print("提示（兼容旧版数据）"+message,file=sys.stderr)
    sample=experiment(args.audio_lab,p["calls"])
    asr=recognition(args.recognition,sample)
    t,video=track(args.video_dir)
    if video:
        for r in p["calls"]:
            if r.get("frame",0)>=t["total"]:
                raise ValueError("第 %d 条的 frame 超出预览范围"%r["id"])
        preview_note = "镜头同步使用内嵌预览的帧号。区间左闭右开，帧号从 0 开始。"
        preview_note += "蓝色波形来自预览音轨。" if t["hasAudio"] else "预览不含音轨。"
        if preview_note not in p["notes"]:
            p["notes"].append(preview_note)
    cover=args.cover or (args.video_dir/"cover.jpg" if args.video_dir and (args.video_dir/"cover.jpg").is_file() else None)
    m={"cover":media(cover,True) if cover else "","items":[]}
    for j,entry in enumerate(args.media):
        i,sep,path=entry.partition("=")
        if not sep or not 1<=int(i)<=len(p["calls"]):
            raise ValueError("--media 格式为 编号=路径")
        path=Path(path)
        url=media(path)
        m["items"].append(dict(key=j,id=int(i),type="image" if url.startswith("data:image/") else "audio",
                               label=clean_string(path.name),src=url))
    for value in args.wave:
        import math
        field,sep,filename=value.partition("=")
        rid,_,offset=field.partition("@")
        start=float(offset or "0")
        wav=Path(filename)
        if not sep or not 1<=int(rid)<=len(p["calls"]) or wav.suffix.lower()!=".mp3" or not math.isfinite(start) or start<0:
            raise ValueError("--wave 格式为 编号@起点秒=音频.mp3，起点可省略")
        m["items"].append(dict(key=len(m["items"]),id=int(rid),type="audio",plot=True,start=start,label=clean_string(wav.name),src=media(wav)))
    if not (isinstance(source_obj,dict) and source_obj.get("tour")):
        media_ids={a["id"] for a in m["items"]}
        frame_ids={x["id"] for x in p["calls"] if video and "frame" in x}
        p["tour"]=sorted(set(p["tour"]) | media_ids | frame_ids | ({sample["id"]} if sample else set()))
    f={}
    for file in args.file:
        name=file.name
        if name in f or name.startswith(".") or file.suffix.lower() not in {
            ".md",".txt",".csv",".srt",".vtt",".json",".py",".js",".ts",".css",".html",".yaml",".yml",".toml",".xml",".rs",".java",".cpp",".sql",".ps1",".sh"}:
            raise ValueError("附件需为不同名的公开文本或源码 "+name)
        f[name]=clean_string(text(file))
    file_note="工程页中的附件是供阅读的文本副本，敏感字段可能已脱敏。保留原始工程以便重新运行。"
    if f and file_note not in p["notes"]:
        p["notes"].append(file_note)
    style=text(ASSETS/"style.css")+"\n"+text(ASSETS/"deep.css")
    layout=text(ASSETS/"layout.html")
    modules=["deep","log","tour","player","sync"]
    if args.wave:
        style+="\n"+text(ASSETS/"wave.css")
        modules.append("wave")
    if sample:
        style+="\n"+text(ASSETS/"audio-lab.css")
        if asr:
            style+="\n"+text(ASSETS/"recognition.css")
            modules.append("recognition")
        modules.append("audio-lab")
    modules+=["demo-start","start"]
    scripts="\n".join(text(ASSETS/(n+".js")) for n in modules)
    values=zip(["P","T","M","F","VIDEO","AUDIO_DEMO","RECOGNITION"],[p,t,m,f,video,sample,asr])
    js="\n".join("const "+k+"=JSON.parse("+payload(payload(x))+");" for k,x in values)
    assert "</script" not in (scripts+js).lower()
    page="""<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><meta name="color-scheme" content="light">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; media-src data: blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">
<link rel="icon" href="data:,"><title>"""+html.escape(p["title"])+" · 制作回放</title><style>"+style+"</style></head><body>"+layout+"""<noscript>请开启浏览器 JavaScript 以查看离线回放。</noscript>
<script>
'use strict';
"""+js+"\n"+scripts+"\n</script></body></html>"
    target.parent.mkdir(parents=True,exist_ok=True)
    with target.open("x",encoding="utf8",newline="\n") as out:
        out.write(page)
    print(target.resolve())
    print(f"mode={p['mode']}  records={len(p['calls'])}  groups={len(p['groups'])}  tour={len(p['tour'])}  chains={len(p['chains'])}  files={len(f)}  preview={bool(video)}  size={target.stat().st_size}")


if __name__=="__main__":
    a=argparse.ArgumentParser(description="将经过筛选的工具记录或工程步骤生成单文件离线回放网页。")
    a.add_argument("source",type=Path,help="项目清单 JSON 或调用数组")
    a.add_argument("output",type=Path,help="新的 HTML 路径")
    a.add_argument("--title",help="覆盖页面标题")
    a.add_argument("--video-dir",type=Path,help="prepare_video.py 创建的本机目录")
    a.add_argument("--cover",type=Path,help="可选封面图片")
    a.add_argument("--media",action="append",default=[],metavar="ID=PATH",help="关联图片或音频，可重复")
    a.add_argument("--wave",action="append",default=[],metavar="ID@START=PATH",help="在对应记录内播放并实算声谱，可多次指定")
    a.add_argument("--audio-lab",metavar="ID=PATH",help="给一条记录关联 audio_lab.py 输出的短音频实验 JSON")
    a.add_argument("--recognition",type=Path,help="可选，本机 Whisper 实验输出 JSON，需与 --audio-lab 来自同一样本")
    a.add_argument("--require-depth",action="store_true",help="每条记录均要求具备输入、变换、输出、验证与证据边界")
    a.add_argument("--file",type=Path,action="append",default=[],help="附加已审核文本，可重复")
    try:
        build(a.parse_args())
    except (OSError,TypeError,ValueError,KeyError,AttributeError,IndexError,OverflowError,ZeroDivisionError) as e:
        a.error(str(e))


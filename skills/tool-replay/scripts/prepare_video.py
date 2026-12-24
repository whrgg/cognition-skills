"""Prepare a local, frame-indexed preview for tool-replay. Python 3.9+, ffmpeg and ffprobe."""
import argparse
from array import array
from fractions import Fraction
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile


def run(*args):
    return subprocess.run(args, check=True, stdout=subprocess.PIPE, stdin=subprocess.DEVNULL).stdout


def inspect(path, count=False):
    flags = ["-count_frames"] if count else ["-show_chapters"]
    data = json.loads(run("ffprobe", "-v", "error", "-protocol_whitelist", "file,pipe",
                          "-show_streams", *flags, "-of", "json", str(path)))
    streams = data["streams"]
    video = next((s for s in streams if s["codec_type"] == "video"
                  and not s.get("disposition", {}).get("attached_pic")), None)
    if video is None:
        raise ValueError("找不到可用的视频轨道")
    return video, any(s["codec_type"] == "audio" for s in streams), data.get("chapters", [])


def rate(video):
    for field in ("avg_frame_rate", "r_frame_rate"):
        try:
            fps = Fraction(video[field])
            if 0 < fps <= 240:
                return fps.limit_denominator(1001)
        except (KeyError, ValueError, ZeroDivisionError):
            continue
    raise ValueError("无法确定有效的源帧率")


def encode(source, dest, stream, fps):
    scale = "scale='min(768,iw)':'min(540,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1"
    run("ffmpeg", "-nostdin", "-v", "error", "-n", "-protocol_whitelist", "file,pipe",
        "-i", str(source), "-map", "0:" + str(stream["index"]), "-map", "0:a:0?",
        "-map_metadata", "-1", "-map_chapters", "-1", "-vf", scale,
        "-r", str(fps), "-fps_mode", "cfr", "-c:v", "libx264", "-pix_fmt", "yuv420p",
        "-preset", "veryfast", "-crf", "25", "-g", str(max(1, round(fps * 2))),
        "-c:a", "aac", "-b:a", "80k", "-ac", "1",
        "-af", "aresample=48000:async=1:first_pts=0", "-movflags", "+faststart", str(dest))


def get_peaks(path, fps, total):
    # Use adjacent rounded sample boundaries, avoiding cumulative error at 29.97 etc.
    cmd = ["ffmpeg", "-nostdin", "-v", "error", "-i", str(path), "-map", "0:a:0", "-vn",
           "-ar", "48000", "-ac", "1", "-f", "s16le", "pipe:1"]
    peaks = []
    with subprocess.Popen(cmd, stdout=subprocess.PIPE, stdin=subprocess.DEVNULL) as proc:
        previous = 0
        for i in range(1, total + 1):
            current = round(i * 48000 / fps)
            samples = array("h", proc.stdout.read(2 * (current - previous)))
            if sys.byteorder != "little":
                samples.byteswap()
            peaks.append(max(max(samples), -min(samples)) if samples else 0)
            previous = current
        while proc.stdout.read(65536):
            pass
        if proc.wait() != 0:
            raise ValueError("无法读取预览音轨")
    peak = max(peaks) or 1
    return [round(n / peak, 3) for n in peaks]


def read_text(path):
    data = path.read_bytes()
    if data.startswith((b"\xff\xfe", b"\xfe\xff")):
        return data.decode("utf-16")
    return data.decode("utf-8-sig")


def srt_cues(path, fps, total):
    def frame(t):
        h, m, s, ms = map(int, re.split("[:,.]", t))
        return round(((h * 3600 + m * 60 + s) * 1000 + ms) * fps / 1000)

    timecode = r"(\d+:\d{2}:\d{2}[,.]\d{3})"
    stamps = re.compile(timecode + r"\s*-->\s*" + timecode)
    cues = []
    for block in re.split(r"\n[ \t]*\n+", read_text(path).replace("\r\n", "\n").strip()):
        lines = block.splitlines()
        if lines and lines[0].strip().isdigit():
            lines.pop(0)
        match = stamps.match(lines[0].strip()) if lines else None
        if not match or len(lines) < 2:
            raise ValueError("请检查 SRT 第 %d 段的格式" % (len(cues) + 1))
        start, end = map(frame, match.groups())
        if start >= total or end <= start:
            raise ValueError("SRT 第 %d 段时间超出预览，或小于一帧" % (len(cues) + 1))
        cues.append({"start": start, "end": min(total, end), "text": "\n".join(lines[1:]).strip()})
    return sorted(cues, key=lambda c: c["start"])


def filename(value):
    # Preserve local display names only, including when prepared on another platform.
    if not isinstance(value, str):
        return ""
    return re.split(r"[/\\]", re.split(r"[?#]", value, maxsplit=1)[0])[-1]


def timeline_data(path, fps, total):
    data = json.loads(read_text(path))
    if not isinstance(data, dict):
        raise ValueError("时间轴应为含 rows 或 cues 的 JSON 对象")
    # Frame numbers may be mapped only when an explicit source frame rate is known.
    original_fps = Fraction(str(data.get("fps", fps)))
    if original_fps <= 0:
        raise ValueError("时间轴 fps 必须大于 0")

    def convert(n):
        if type(n) is not int or n < 0:
            raise ValueError("时间轴帧号必须是从 0 开始的非负整数")
        return round(n * fps / original_fps)

    if "total" in data and abs(convert(data["total"]) - total) > 1:
        raise ValueError("时间轴总帧数与预览不符，请核对成片版本和 fps")

    def span(item):
        start, end = convert(item["start"]), min(total, convert(item["end"]))
        if not start < end:
            raise ValueError("时间轴含无效或越界区间")
        return {"start": start, "end": end}

    rows, lands, cues, chapters = [], [], [], []
    for i, item in enumerate(data.get("rows", [])):
        r = span(item)
        r["n"] = item["n"] if type(item.get("n")) is int else i
        for name in ("say", "r", "p"):
            if isinstance(item.get(name), str):
                r[name] = item[name]
        for name in ("key", "base"):
            if name in item:
                r[name] = filename(item[name])
        for name in ("sub", "ch"):
            if isinstance(item.get(name), list):
                r[name] = [s if isinstance(s, str) else "" for s in item[name]]
        if len(r.get("ch", [])) >= 3:
            r["ch"][2] = filename(r["ch"][2])
        for name in ("chars", "subat"):
            if name in item:
                r[name] = [convert(x) for x in item[name]]
        for name in ("speechEnd", "stamp"):
            if name in item:
                r[name] = convert(item[name])
        rows.append(r)
    for frame, tier, slot, asset, title in data.get("lands", []):
        t = convert(frame)
        if t < total and type(tier) is int and type(slot) is int and isinstance(title, str):
            lands.append([t, tier, slot, filename(asset), title])
    for cue in data.get("cues", []):
        if isinstance(cue.get("text"), str):
            cues.append(dict(span(cue), text=cue["text"]))
    for chapter in data.get("chapters", []):
        if isinstance(chapter.get("title"), str):
            start = convert(chapter["start"])
            if start < total:
                chapters.append({"start": start, "title": chapter["title"]})
    rows.sort(key=lambda r: r["start"])
    if not chapters:
        for row in rows:
            if row.get("ch") and row["ch"][0] and (not chapters or row["ch"][0] != chapters[-1]["title"]):
                chapters.append({"start": row["start"], "title": row["ch"][0]})
    return rows, sorted(lands), sorted(cues, key=lambda c: c["start"]), chapters


def prepare(args):
    source = args.video.resolve(strict=True)
    if not source.is_file():
        raise ValueError("请输入本地视频文件")
    target = args.directory.resolve()
    target.mkdir(parents=True, exist_ok=True)
    names = ("preview.mp4", "cover.jpg", "track.json")
    for name in names:
        if (target / name).exists() or (target / name).is_symlink():
            raise ValueError(name + " 已存在，请指定新的输出目录")
    video, source_audio, metadata = inspect(source)
    with tempfile.TemporaryDirectory(prefix="preview-", dir=target) as folder:
        base = Path(folder)
        movie = base / names[0]
        encode(source, movie, video, rate(video))
        checked, audio, _ = inspect(movie, count=True)
        fps = rate(checked)
        total = int(checked["nb_read_frames"])
        if checked["codec_name"] != "h264" or total < 1 or audio != source_audio:
            raise ValueError("预览视频轨道核对失败")
        rows, lands, cues, chapters = [], [], [], []
        if args.timeline:
            rows, lands, cues, chapters = timeline_data(args.timeline, fps, total)
        if args.srt:
            cues = srt_cues(args.srt, fps, total)
        if not chapters:
            for item in metadata:
                start = max(0, round(Fraction(item["start_time"]) * fps))
                title = item.get("tags", {}).get("title") or "章节 %d" % (len(chapters) + 1)
                if start < total:
                    chapters.append({"start": start, "title": title})
        peaks = get_peaks(movie, fps, total) if audio else [0] * total
        track = dict(fps=int(fps) if fps.denominator == 1 else float(fps), total=total,
                     width=checked["width"], height=checked["height"], hasAudio=audio,
                     peaks=peaks, cues=cues, rows=rows, lands=lands,
                     chapters=sorted(chapters, key=lambda c: c["start"]))
        (base / names[2]).write_text(json.dumps(track, ensure_ascii=False, separators=(",", ":")),
                                      encoding="utf-8")
        run("ffmpeg", "-nostdin", "-v", "error", "-n", "-i", str(movie), "-frames:v", "1",
            "-q:v", "3", "-update", "1", str(base / names[1]))
        if not (base / names[1]).stat().st_size:
            raise ValueError("封面提取失败")
        for name in names:
            (base / name).rename(target / name)
    print(f"preview.mp4  {checked['width']}x{checked['height']}  {fps} fps  {total} frames  "
          f"audio={audio}  cues={len(cues)}  rows={len(rows)}  chapters={len(chapters)}")


def main():
    p = argparse.ArgumentParser(description="在本机生成轻量 MP4、封面和逐帧回放数据，保留原视频。")
    p.add_argument("video", type=Path)
    p.add_argument("directory", type=Path)
    p.add_argument("--srt", type=Path, help="UTF-8 或 UTF-16 的 SRT 字幕")
    p.add_argument("--timeline", type=Path, help="可选工程时间轴 JSON，帧区间左闭右开")
    args = p.parse_args()
    try:
        prepare(args)
    except (ValueError, TypeError, KeyError, AttributeError, ZeroDivisionError, OSError, subprocess.CalledProcessError) as e:
        p.error(str(e))


if __name__ == "__main__":
    main()

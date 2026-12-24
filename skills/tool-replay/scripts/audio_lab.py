"""Decode an explicitly chosen local audio sample for the offline replay page."""
import argparse
import base64
import json
import math
import pathlib
import subprocess

RATE = 24000


def local_path(value):
    # Block remote shares and URLs before querying the filesystem.
    path = pathlib.Path(value)
    if str(path).replace("\\", "/").startswith("//") or ":" in value[len(path.drive):]:
        raise argparse.ArgumentTypeError("只接受本地文件路径")
    path = path.resolve()
    if str(path).replace("\\", "/").startswith("//"):
        raise argparse.ArgumentTypeError("只接受本地文件路径")
    return path


def marker(text):
    try:
        a, b, word = text.split(",", 2)
        a, b = float(a), float(b)
        if not 0 <= a < b <= 8 or not word.strip() or len(word) > 60:
            raise ValueError
        return dict(start=a, end=b, text=word.strip())
    except ValueError:
        raise argparse.ArgumentTypeError('标记应为 "相对起点秒,相对终点秒,文字"') from None


def main():
    parser = argparse.ArgumentParser(description="从本地媒体的第一条音轨生成短音频教学数据。只有这段声音、起点、标签和可选标记会进入输出。")
    parser.add_argument("source", type=local_path)
    parser.add_argument("output", type=local_path)
    parser.add_argument("--start", type=float, default=0, help="起点秒数")
    parser.add_argument("--duration", type=float, default=2, help="截取 0.5–8 秒，到文件末尾自动停止")
    parser.add_argument("--label", default="本地音频切片", help="公开显示的来源或说明")
    parser.add_argument("--mark", action="append", type=marker, default=[], help="相对起点秒,相对终点秒,文字，按需重复")
    args = parser.parse_args()
    if not args.source.is_file() or args.output.suffix.lower() != ".json" or args.source == args.output:
        parser.error("请指定已有的本地媒体文件与另一个 .json 输出文件。")
    if not 0.5 <= args.duration <= 8 or not math.isfinite(args.start) or args.start < 0:
        parser.error("起点须为非负秒数，时长应在 0.5–8 秒之间。")
    if not 1 <= len(args.label.strip()) <= 300 or len(args.mark) > 80:
        parser.error("请提供 1–300 字的来源说明，至多 80 条标记。")
    # Whitelist direct media demuxers to avoid manifests loading other files.
    cmd = ["ffmpeg", "-nostdin", "-v", "error", "-protocol_whitelist", "file",
           "-format_whitelist", "mp3,mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,ogg,flac,wav,aac,aiff,avi,mpeg,mpegts,asf,flv,ac3",
           "-ss", f"{args.start:.9f}", "-i", str(args.source),
           "-t", f"{args.duration:.9f}", "-map", "0:a:0", "-vn", "-ac", "1",
           "-ar", str(RATE), "-c:a", "pcm_s16le", "-f", "s16le", "pipe:1"]
    try:
        raw = subprocess.run(cmd, capture_output=True, check=True, timeout=60).stdout
    except subprocess.CalledProcessError as exc:
        parser.error("无法解码第一条音轨。请检查文件格式和音轨。\n" + exc.stderr.decode(errors="replace")[:300])
    except (OSError, subprocess.TimeoutExpired) as exc:
        parser.error(f"无法运行 FFmpeg，或处理超时。{exc}")
    seconds = len(raw) / (RATE * 2)
    if not 0.04 <= seconds <= 8:
        parser.error("切片太短或为空，请提前起点。")
    if any(m["end"] > seconds for m in args.mark):
        parser.error(f"标记超过实际切片长度 {seconds:.6f} 秒。")
    obj = dict(version=1, rate=RATE, pcm=base64.b64encode(raw).decode("ascii"),
               label=args.label.strip(), start=args.start, marks=args.mark)
    try:
        with args.output.open("x", encoding="utf-8") as f:
            json.dump(obj, f, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    except OSError as exc:
        parser.error(f"请指定新的可写输出文件。{exc}")
    print(f"{seconds:.6f} s | {len(raw) // 2} samples | {len(raw)} bytes PCM16 | {len(args.mark)} marks")


if __name__ == "__main__":
    main()


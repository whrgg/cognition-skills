"""Local Whisper Base demonstration. Requires ffmpeg and openai-whisper==20250625.
Use an existing official multilingual base.pt. No model download or remote ASR.
"""
import argparse
import base64
import binascii
import hashlib
import json
from pathlib import Path
import subprocess

BASE_SHA256 = "ed3a0b6b1c0edf879ad9b11b1af5a0e6ab5db9205f891f668f8b0e6c6326e34e"
LIMIT = 36


def local_path(value):
    path = Path(value)
    if str(path).replace("\\", "/").startswith("//") or ":" in value[len(path.drive):]:
        raise argparse.ArgumentTypeError("只接受本地文件路径。")
    path = path.resolve()
    if str(path).replace("\\", "/").startswith("//"):
        raise argparse.ArgumentTypeError("只接受本地文件路径。")
    return path


def read_audio(path, source):
    if not path.is_file() or path.stat().st_size > 650000:
        raise ValueError("需要 audio_lab.py 生成的短切片。")
    d = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(d, dict) or d.get("version") != 1 or d.get("rate") != 24000:
        raise ValueError("切片应为 24 kHz、版本 1。")
    pcm = base64.b64decode(d["pcm"], validate=True)
    if not (1920 <= len(pcm) <= 384000) or len(pcm) % 2:
        raise ValueError("切片须为 0.04–8 秒的单声道 16 位 PCM。")

    def convert(rate):
        cmd = ["ffmpeg", "-nostdin", "-v", "error"]
        if source:
            if not source.is_file() or source.suffix.lower() != ".mp3":
                raise ValueError("--source 只接受与实验内容完全一致的整段本地 MP3。")
            cmd += ["-protocol_whitelist", "file", "-f", "mp3", "-i", str(source)]
        else:
            cmd += ["-protocol_whitelist", "pipe", "-f", "s16le", "-ar", "24000", "-ac", "1", "-i", "pipe:0"]
        cmd += ["-t", "8.1", "-map", "0:a:0", "-vn", "-ar", str(rate), "-ac", "1", "-f", "s16le", "pipe:1"]
        return subprocess.run(cmd, input=None if source else pcm, capture_output=True, check=True, timeout=30).stdout

    if source and convert(24000) != pcm:
        raise ValueError("--source 的音频与实验切片不一致。请省略该参数或选用相同的 MP3。")
    return pcm, convert(16000)


def recognize(model, samples, reverse, whisper):
    from whisper.decoding import DecodingTask
    x = samples[::-1].copy() if reverse else samples
    mel = whisper.log_mel_spectrogram(whisper.pad_or_trim(x), n_mels=80)
    opts = whisper.DecodingOptions(language="zh", task="transcribe", fp16=False, temperature=0,
                                   without_timestamps=True, sample_len=LIMIT)
    task = DecodingTask(model, opts)
    tok = task.tokenizer
    update = task.decoder.update
    steps = []

    def observe(tokens, logits, scores):
        # Observe processed logits without changing model scores or selection.
        probs, indices = logits[0].float().softmax(-1).topk(3)
        candidates = []
        for i, num in zip(indices.tolist(), probs.tolist()):
            raw = tok.encoding.decode_single_token_bytes(i)
            try:
                text = raw.decode("utf-8")
            except UnicodeDecodeError:
                text = "[" + raw.hex(" ") + "]"
            if i == tok.eot:
                text = "结束"
            candidates.append(dict(id=i, text=text, p=round(num, 7), hex=raw.hex(" ")))
        tokens, done = update(tokens, logits, scores)
        ids = tokens[0, task.sample_begin:].tolist()
        decoded = tok.decode([i for i in ids if i < tok.eot]).rstrip("\ufffd")
        steps.append(dict(candidates=candidates, decoded=decoded, selected=ids[-1]))
        return tokens, done

    task.decoder.update = observe
    res = task.run(mel[None])[0]
    # Only draw the original interval. The model actually processes all 3000 columns.
    part = mel[:, :(len(x) + 159) // 160]
    index = min(31, (len(x) - 1) // 320)
    return dict(name="sample", reverse=reverse, samples=len(x), text=res.text,
                mel=[[round(v, 4) for v in row] for row in part.tolist()],
                encoded=list(res.audio_features.shape), steps=steps,
                encodedSample=[round(v, 5) for v in res.audio_features[index, :8].tolist()],
                encodedIndex=index, init=list(task.initial_tokens), input=list(mel.shape),
                truncated=steps[-1]["selected"] != tok.eot)


def main():
    parser = argparse.ArgumentParser(description="用本地 Whisper base 识别短音频和倒放版本，记录频带特征及每步候选。")
    parser.add_argument("input", type=local_path, help="audio_lab.py 输出的 JSON")
    parser.add_argument("output", type=local_path, help="新的 JSON 文件")
    parser.add_argument("--model-file", type=local_path, required=True, help="本地 OpenAI Whisper 多语版 base.pt 权重")
    parser.add_argument("--source", type=local_path, help="可选，直接解码同一段原始 MP3，避免 24 kHz PCM 二次量化")
    a = parser.parse_args()
    try:
        if a.output.exists() or a.output.suffix.lower() != ".json":
            parser.error("需要一个尚不存在的 JSON 输出文件。")
        with a.model_file.open("rb") as f:
            h = hashlib.sha256()
            for b in iter(lambda: f.read(1048576), b""):
                h.update(b)
        if h.hexdigest() != BASE_SHA256:
            parser.error("权重不符合官方 Whisper 多语版 base.pt 的 SHA-256，已停止。")
        pcm, raw = read_audio(a.input, a.source)
    except (OSError, ValueError, TypeError, KeyError, subprocess.SubprocessError, binascii.Error) as exc:
        parser.error(f"检查本地切片、FFmpeg 或文件路径。{exc}")
    try:
        import numpy as np
        import torch
        import whisper
    except ImportError as exc:
        parser.error(f"需要本地 openai-whisper==20250625 及其依赖。{exc}")
    if getattr(whisper, "__version__", "") != "20250625":
        parser.error("请使用 openai-whisper==20250625，以便读取对应版本的逐步候选。")
    torch.set_num_threads(4)
    model = whisper.load_model(str(a.model_file), device="cpu").eval()
    samples = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768.0
    clips = [recognize(model, samples, rev, whisper) for rev in (False, True)]
    out = dict(model="Whisper base", version=whisper.__version__, rate=16000, clips=clips,
               source="mp3" if a.source else "pcm", pcmSha256=hashlib.sha256(pcm).hexdigest(), limit=LIMIT)
    with a.output.open("x", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    for item in clips:
        print("倒放" if item["reverse"] else "正放", item["text"], "（已截断）" if item["truncated"] else "")


if __name__ == "__main__":
    main()

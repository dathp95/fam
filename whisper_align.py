#!/usr/bin/env python3
"""Căn mốc thời gian từng câu bằng Whisper (faster-whisper) thay cho cách chia theo độ dài chữ.

Cách làm: Whisper nghe audio và trả về từng TỪ kèm thời điểm; ta khớp chuỗi từ đó với chuỗi từ của
các câu mình đã có (transcript là nguồn đúng, Whisper chỉ cho mốc thời gian), rồi lấy từ đầu và từ
cuối của mỗi câu làm start/end. Phần khớp (`align_sentences_to_words`) là hàm thuần, không cần
Whisper nên test được; phần chạy Whisper (`transcribe_words`) chỉ import faster-whisper khi dùng.

Cài một lần:   pip install faster-whisper
GPU NVIDIA:    faster-whisper cần thêm cuBLAS/cuDNN (xem README của faster-whisper). Nếu GPU lỗi,
               hàm tự chuyển sang CPU (int8), vẫn đủ nhanh cho bài ~5 phút.
"""

from __future__ import annotations

import difflib
import re
from pathlib import Path
from typing import Any, Callable

DEFAULT_MODEL = "small.en"
LEAD_PAD = 0.3  # giây: lùi start trước từ đầu của câu (đo trên 21 câu Mikey's Town đã sửa tay: 0,08 cắt sát hơn người nghe)
TAIL_PAD = 0.3  # giây: kéo end sau từ cuối của câu (cách chia theo độ dài chữ trong process_lesson vẫn dùng 0,15)
MIN_SENTENCE_SEC = 0.3
LOW_SCORE = 0.6  # câu khớp dưới tỉ lệ này thì in cảnh báo "cần nghe lại"
MIN_OVERALL = 0.5  # khớp tổng thể dưới mức này thì bỏ kết quả Whisper (audio khác hẳn chữ?)

_NON_WORD = re.compile(r"[^a-z0-9]+")
Word = tuple[str, float, float]  # (từ gốc, start, end)

_NUMBER_WORDS = {
    "0": "zero", "1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "6": "six",
    "7": "seven", "8": "eight", "9": "nine", "10": "ten", "11": "eleven", "12": "twelve",
}


def normalize_token(word: str) -> str:
    """Chữ thường, bỏ dấu câu/nháy: "I'm," -> "im"; "6:00" -> "600"."""
    w = word.lower().replace("’", "").replace("'", "")
    w = _NON_WORD.sub("", w)
    return _NUMBER_WORDS.get(w, w)


def tokenize(text: str) -> list[str]:
    """Các từ đã chuẩn hóa của một câu; tách "6:00" thành ["6", "00"] để khớp cách Whisper đọc."""
    out: list[str] = []
    for raw in re.split(r"\s+", text.strip()):
        for part in re.split(r"[:–—-]", raw):  # tách theo : và gạch ngang
            tok = normalize_token(part)
            if tok:
                out.append(tok)
    return out


def _spread(first: float, last: float, count: int) -> list[float]:
    if count <= 1:
        return [first]
    step = (last - first) / (count - 1)
    return [first + i * step for i in range(count)]


def align_sentences_to_words(
    texts: list[str], words: list[Word], duration: float
) -> list[dict[str, Any]]:
    """Mỗi câu -> {"text", "start", "end", "score"}; score = tỉ lệ từ của câu khớp được với Whisper.

    Từ không khớp (Whisper nghe sai/thiếu) không làm hỏng mốc: câu vẫn dùng các từ khớp còn lại; câu
    không khớp từ nào được chia theo độ dài chữ trong khoảng giữa hai câu hàng xóm.
    """
    ref: list[str] = []
    owner: list[int] = []  # ref[i] thuộc câu nào
    counts: list[int] = []
    for k, text in enumerate(texts):
        toks = tokenize(text)
        counts.append(len(toks))
        ref.extend(toks)
        owner.extend([k] * len(toks))
    hyp = [normalize_token(w[0]) for w in words]
    # Whisper có thể tách "6:00" thành một từ "6:00" -> "600"; tách lại cho khớp với tokenize().
    hyp_idx: list[int] = []  # hyp_tokens[j] đến từ words[hyp_idx[j]]
    hyp_tokens: list[str] = []
    for i, w in enumerate(words):
        for tok in tokenize(w[0]) or ([hyp[i]] if hyp[i] else []):
            hyp_tokens.append(tok)
            hyp_idx.append(i)

    matched_at: list[int | None] = [None] * len(ref)  # ref -> chỉ số trong words
    if ref and hyp_tokens:
        sm = difflib.SequenceMatcher(None, ref, hyp_tokens, autojunk=False)
        for a, b, size in sm.get_matching_blocks():
            for off in range(size):
                matched_at[a + off] = hyp_idx[b + off]

    first_w: list[int | None] = [None] * len(texts)
    last_w: list[int | None] = [None] * len(texts)
    hits = [0] * len(texts)
    for i, wi in enumerate(matched_at):
        if wi is None:
            continue
        k = owner[i]
        hits[k] += 1
        if first_w[k] is None or wi < first_w[k]:
            first_w[k] = wi
        if last_w[k] is None or wi > last_w[k]:
            last_w[k] = wi

    # Mốc thô (giây) của từng câu: (first_start, last_end) hoặc None nếu không khớp.
    raw: list[tuple[float, float] | None] = []
    for k in range(len(texts)):
        if first_w[k] is None or last_w[k] is None:
            raw.append(None)
        else:
            raw.append((words[first_w[k]][1], words[last_w[k]][2]))

    # Câu không khớp: chia theo độ dài chữ giữa hai câu hàng xóm đã có mốc.
    n = len(texts)
    k = 0
    while k < n:
        if raw[k] is not None:
            k += 1
            continue
        j = k
        while j < n and raw[j] is None:
            j += 1
        lo = raw[k - 1][1] if k > 0 and raw[k - 1] else 0.0
        hi = raw[j][0] if j < n and raw[j] else duration
        hi = max(hi, lo + 0.1 * (j - k))
        total = sum(len(texts[x]) for x in range(k, j)) or 1
        cur = lo
        for x in range(k, j):
            span = (hi - lo) * len(texts[x]) / total
            raw[x] = (cur, cur + span)
            cur += span
        k = j

    # Biên giữa hai câu: nếu có khoảng lặng thì chừa LEAD_PAD/TAIL_PAD, nếu sát nhau thì chia đôi.
    starts = [r[0] for r in raw]  # type: ignore[index]
    ends = [r[1] for r in raw]  # type: ignore[index]
    out_s = [0.0] * n
    out_e = [0.0] * n
    for k in range(n):
        out_s[k] = max(0.0, starts[k] - LEAD_PAD)
        out_e[k] = min(duration, ends[k] + TAIL_PAD)
    for k in range(n - 1):
        gap = starts[k + 1] - ends[k]
        if gap < LEAD_PAD + TAIL_PAD:
            mid = ends[k] + max(gap, 0.0) / 2
            out_e[k] = mid
            out_s[k + 1] = mid
    result: list[dict[str, Any]] = []
    for k in range(n):
        s, e = out_s[k], out_e[k]
        if e - s < MIN_SENTENCE_SEC:
            e = min(duration, s + MIN_SENTENCE_SEC)
            if e - s < MIN_SENTENCE_SEC:
                s = max(0.0, e - MIN_SENTENCE_SEC)
        score = hits[k] / counts[k] if counts[k] else 1.0
        result.append({"text": texts[k], "start": round(s, 2), "end": round(e, 2), "score": round(score, 2)})
    return result


def overall_score(aligned: list[dict[str, Any]], texts: list[str]) -> float:
    """Tỉ lệ từ khớp trên cả bài (có trọng số theo số từ)."""
    weights = [len(tokenize(t)) for t in texts]
    total = sum(weights)
    if not total:
        return 0.0
    return sum(a["score"] * w for a, w in zip(aligned, weights)) / total


def load_audio_ffmpeg(audio: Path, ffmpeg: str | None = None) -> Any:
    """Giải mã audio bằng ffmpeg thành mảng float32 16 kHz mono (Whisper nhận thẳng mảng này).

    Cách này không phụ thuộc thư viện PyAV của faster-whisper (bản cũ gây lỗi `metadata_errors`).
    """
    import subprocess

    import numpy as np

    cmd = [ffmpeg or "ffmpeg", "-nostdin", "-v", "error", "-i", str(audio), "-f", "f32le", "-ac", "1", "-ar", "16000", "-"]
    out = subprocess.run(cmd, capture_output=True, check=True).stdout
    return np.frombuffer(out, dtype=np.float32)


def transcribe_words(
    audio: Path,
    model_name: str = DEFAULT_MODEL,
    language: str = "en",
    log: Callable[[str], None] = print,
    ffmpeg: str | None = None,
) -> list[Word]:
    """Chạy faster-whisper, trả về danh sách (từ, start, end). GPU lỗi thì tự chạy lại bằng CPU."""
    try:
        from faster_whisper import WhisperModel  # type: ignore[import-not-found]
    except ImportError:
        raise RuntimeError("Chưa cài faster-whisper. Chạy:  pip install faster-whisper") from None

    try:
        source: Any = load_audio_ffmpeg(audio, ffmpeg)
    except Exception as e:  # không có numpy/ffmpeg: để faster-whisper tự đọc file
        log(f"Không giải mã được bằng ffmpeg ({type(e).__name__}); để faster-whisper tự đọc file.")
        source = str(audio)

    def run(device: str, compute_type: str) -> list[Word]:
        model = WhisperModel(model_name, device=device, compute_type=compute_type)
        segments, _info = model.transcribe(
            source,
            language=language,
            word_timestamps=True,
            condition_on_previous_text=False,
            beam_size=5,
        )
        words: list[Word] = []
        for seg in segments:  # generator: việc nhận dạng diễn ra khi duyệt
            for w in seg.words or []:
                words.append((w.word.strip(), float(w.start), float(w.end)))
        return words

    try:
        log(f"Whisper ({model_name}) đang nghe audio bằng GPU (nếu có)...")
        return run("auto", "float16")
    except Exception as e:  # thiếu cuBLAS/cuDNN, hết VRAM, không có GPU...
        log(f"GPU không dùng được ({type(e).__name__}: {str(e)[:120]}); chạy lại bằng CPU...")
        return run("cpu", "int8")

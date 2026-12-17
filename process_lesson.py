#!/usr/bin/env python3
"""Nạp bài học có sẵn: file audio + file văn bản -> bài trong public/lessons/index.json.

Chỉ dùng thư viện chuẩn của Python 3.10+; ffmpeg/ffprobe được gọi qua subprocess.

Cấu trúc thư mục (tính từ thư mục chứa script này):

    inbox/lessons/<id>.mp3 (hoặc .m4a, .wav)   audio gốc
    inbox/lessons/<id>.txt                      transcript (có thể có phần đầu, xem bên dưới)
    public/lessons/voa/<id>.mp3                 audio đã chuyển (mono, 48 kbps), do script tạo
    public/lessons/index.json                   danh mục bài, script thêm bài vào đây

Phần đầu (tùy chọn) của file .txt, kết thúc bằng một dòng chỉ có ---:

    title: Lesson 2: At home
    url: https://learningenglish.voanews.com/a/...
    level: A1
    order: 2
    ---
    (transcript bắt đầu từ đây)

Bài tiếng Trung: thêm dòng `lang: zh` vào phần đầu (mặc định `lang: en`). Sau dòng --- là các dòng Hanzi (mỗi dòng một
câu, kết thúc bằng 。！？), rồi `=== PINYIN ===`, `=== VI ===`, `=== VOCAB ===` (từ vựng: Hanzi | pinyin | nghĩa | ví dụ).
Hanzi, PINYIN và VI phải có cùng số dòng, nếu không bài bị từ chối. Pinyin được lưu ở khóa `pinyin` của từng câu, bản dịch
ở `subs.vi`, và bài có `langId: "zh"`. Không đếm từ theo khoảng trắng (đếm chữ Hán); không căn bằng Whisper (dùng .times.json).

Ví dụ:  python process_lesson.py --id voa-l02-at-home --dry-run

Các chế độ khác:

    --audio-only        chỉ chuyển audio trong inbox/lessons sang public/lessons/voa/<id>.mp3
                        (không cần .txt, không đụng index.json)
    --import-json FILE  nhận MỘT bài đã xuất từ màn Review ("-" = đọc stdin), chuyển audio gốc
                        inbox/lessons/<id>.mp3 nếu có, rồi thêm bài vào index.json. Nhật ký in ra
                        stderr; dòng cuối của stdout là một dòng JSON {"ok": ...} cho chương trình gọi.
    --set-folder FILE   đặt hoặc bỏ mật khẩu của một thư mục (mục "folders" trong index.json) từ JSON
                        {"name": "Lubi", "password": "..." | null} ("-" = stdin). Chỉ lưu muối + mã băm sha256;
                        đây là khóa mềm, file index.json và audio vẫn công khai.
    --delete-lesson ID  bỏ bài có mã ID khỏi index.json (sao lưu .bak). File mp3 không bị xóa hẳn:
                        được chuyển vào inbox/lessons/done/. Cùng kiểu kết quả JSON ở dòng cuối stdout.

Phần tách câu, tìm quãng im lặng và căn thời điểm là bản port từ src/lib/segment.ts
(cùng hằng số, cùng kết quả), và kiểm tra bài theo đúng luật của parseStaticLesson
trong src/lib/catalog.ts.
"""

from __future__ import annotations

import argparse
import array
import hashlib
import json
import math
import os
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

# --------------------------------------------------------------------------------------------
# Hằng số: lấy nguyên từ src/lib/segment.ts
# --------------------------------------------------------------------------------------------
FRAME_SEC = 0.05
MIN_SILENCE_FRAMES = 6  # 0.3 s
MIN_GAP = 0.4
TAIL_PAD = 0.15
MAX_WORDS = 16
MIN_CHUNK_WORDS = 6
SILENCE_FLOOR = 0.004
SILENCE_MEAN_FACTOR = 0.25
SNAP_RADIUS = 2.0  # giây: mốc câu chỉ "hít" vào quãng im lặng trong phạm vi này

SAMPLE_RATE = 16000  # tần số lấy mẫu khi giải mã để phân tích
AUDIO_EXTS = (".mp3", ".m4a", ".wav")
DEFAULT_LEVELS = ("A1", "A2", "B1", "B2", "C1", "C2")  # dự phòng nếu không đọc được LEVELS từ src/lib/types.ts
HEADER_KEYS = ("title", "url", "level", "order", "source", "folder", "lang")
LANGS = ("en", "zh")  # `lang:` của bài; mặc định en. zh = bài tiếng Trung (Hanzi + PINYIN + VI)
DEFAULT_LANG = "en"
IGNORED_HEADER_KEYS = ("topic",)  # khóa cũ: vẫn đọc được file .txt cũ nhưng bỏ qua

DEFAULT_LEVEL = "A1"
DEFAULT_SOURCE_NAME = "Voice of America"
REFERENCE_SOURCE_NAME = "Nguồn tham khảo"  # phải trùng REFERENCE_SOURCE_NAME trong src/lib/sources.ts
REFERENCE_LICENSE = "Chỉ để tham khảo, không phải public domain"
DEFAULT_LICENSE = "public domain"
DEFAULT_URL = "https://learningenglish.voanews.com/"

# Ngưỡng cảnh báo khi in bảng kết quả
LONG_SENTENCE_WORDS = 16
SHORT_SENTENCE_SEC = 0.6  # câu dưới 3 từ ngắn hơn mức này thì kiểm tra mốc
MIN_WORDS_FOR_RATE = 3  # từ số từ này, kiểm tra tốc độ (từ/giây) thay cho độ dài
MAX_WORDS_PER_SEC = 5.5  # nhanh hơn mức này là người nói không kịp: mốc có thể sai
MAX_HOLE_SEC = 1.5  # hở giữa hai câu liền nhau lớn hơn mức này: mốc câu sau có thể chưa được căn
MAX_OVERLAP_SEC = 0.3  # chồng nhau quá mức này: một trong hai mốc sai
EDGE_SILENCE_SEC = 2.0
MAX_UPLOAD_SEC = 600  # app giới hạn file tải lên 10 phút

# Bài tiếng Trung: không có khoảng trắng giữa các từ nên đếm CHỮ HÁN thay cho đếm từ (ngưỡng tính theo chữ)
ZH_LONG_SENTENCE_CHARS = 40
ZH_MIN_CHARS_FOR_RATE = 5
ZH_MAX_CHARS_PER_SEC = 9.0
ZH_SHORT_CHARS = 5  # dưới số chữ này thì xét độ dài giây thay cho tốc độ

ID_RE = re.compile(r"^[a-z0-9-]+$")
SUB_CODE_RE = re.compile(r"^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$")  # key of a sentence's "subs" (language code)


class LessonError(Exception):
    """Lỗi của một bài: bài đó bị bỏ qua, các bài khác vẫn được xử lý."""


# --------------------------------------------------------------------------------------------
# Port của src/lib/segment.ts
# --------------------------------------------------------------------------------------------
PROTECTED_DOT = ""

# Trong JS, \b và \d chỉ tính ký tự ASCII; viết tường minh để Python cho kết quả giống hệt.
_DECIMAL_RE = re.compile(r"(?<=[0-9])\.(?=[0-9])")
_TITLES_RE = re.compile(r"(?<![A-Za-z0-9_])(?:Mr|Mrs|Ms|Dr|St|Jr|Sr|vs)\.")
_ETC_RE = re.compile(r"(?<![A-Za-z0-9_])etc\.(?=\s+[a-z])")
_DOTTED_RE = re.compile(r"(?<![A-Za-z])(?:[A-Za-z]\.){2,}")
_ALWAYS_MID_RE = re.compile(r"(?:e\.g|i\.e)\.", re.IGNORECASE)
# Sau dấu chấm cuối: ngoặc/nháy đóng, rồi khoảng trắng + chữ hoa (hoặc hết văn bản).
_BREAK_AFTER_RE = re.compile(r"[\"')\]]*(?:\s+[\"'(\[]?[A-Z]|\s*\Z)")
_SENTENCE_RE = re.compile(r"[^.!?]+[.!?]+[\"')\]]*|[^.!?]+\Z")
_COMMA_SPLIT_RE = re.compile(r"(?<=[,;:])\s+")


def _word_count(s: str) -> int:
    # JS: s.split(' ').length (không phải split() nhiều khoảng trắng)
    return len(s.split(" "))


_ZH_SKIP_RE = re.compile(r"[\s\u3000-\u303f\uff00-\uff0f\uff1a-\uff20\uff3b-\uff40\uff5b-\uff65"
                         r"!-/:-@\[-`{-~\u2000-\u206f]")  # khoảng trắng + dấu câu (CJK, toàn góc, ASCII)
ZH_END_RE = re.compile(r"[。！？!?.][)\]}）」』”\"']*$")  # dòng Hán kết thúc bằng 。！？ (hoặc ! ? .)
ZH_OPEN_END_RE = re.compile(r"[，、；：,;:]$")  # dòng còn tiếp ở dòng sau


_ZH_LABEL_RE = re.compile(r"^\s*([^\s:：，。！？、；,.!?;\"“”()（）0-9]{1,12})\s*[:：]\s*(\S.*)$")
# Nhãn người nói trong PINYIN / VI: có thể là tên Latin 1-3 từ ("Xiǎo Míng:", "Tiểu Minh:")
_ZH_ROMAN_LABEL_RE = re.compile(r"^\s*[^\s:：,.!?，。！？]{1,20}(?: [^\s:：,.!?，。！？]{1,20}){0,2}\s*[:：]\s*(\S.*)$")


def strip_zh_speakers(lines: list[str]) -> tuple[list[str], list[str | None]]:
    """Hội thoại `小明: 你好！`: bỏ tên người nói ở đầu dòng, giữ lại tên để biết ai nói. Chỉ coi là hội thoại khi ít nhất 2 dòng
    (và ít nhất một nửa số dòng) có nhãn; khi đó dòng không nhãn là lời tiếp của người nói trước.
    Trả về (các dòng đã bỏ nhãn, người nói của từng dòng, None nếu không có nhãn); không phải hội thoại thì giữ nguyên."""
    found = [_ZH_LABEL_RE.match(ln) for ln in lines]
    labelled = sum(1 for m in found if m)
    if labelled < 2 or labelled * 2 < len(lines):
        return list(lines), [None] * len(lines)
    texts: list[str] = []
    speakers: list[str | None] = []
    current: str | None = None
    for ln, m in zip(lines, found):
        if m:
            current = m.group(1)
            texts.append(m.group(2).strip())
        else:
            texts.append(ln)
        speakers.append(current)
    return texts, speakers


def strip_roman_labels(lines: list[str]) -> list[str]:
    """PINYIN / VI của một hội thoại: nếu MỌI dòng đều có nhãn người nói thì bỏ nhãn (không thì giữ nguyên)."""
    found = [_ZH_ROMAN_LABEL_RE.match(ln) for ln in lines]
    if lines and all(found):
        return [m.group(1).strip() for m in found if m]
    return list(lines)



def zh_char_count(s: str) -> int:
    """Số chữ (không tính khoảng trắng và dấu câu) của một dòng tiếng Trung."""
    return len(_ZH_SKIP_RE.sub("", s))


def units_of(text: str, lang: str) -> int:
    """Số "từ" để kiểm tra: tiếng Anh đếm theo khoảng trắng, tiếng Trung đếm chữ (không đếm theo khoảng trắng)."""
    return zh_char_count(text) if lang == "zh" else len(text.split())


def round2(n: float) -> float:
    """Math.round(n * 100) / 100 của JS: làm tròn nửa lên (round() của Python làm tròn về số chẵn)."""
    return math.floor(n * 100 + 0.5) / 100


def protect_abbreviations(text: str) -> str:
    """Thay dấu chấm của số thập phân/viết tắt bằng PROTECTED_DOT để không bị coi là hết câu."""
    text = _DECIMAL_RE.sub(PROTECTED_DOT, text)
    text = _TITLES_RE.sub(lambda m: m.group(0)[:-1] + PROTECTED_DOT, text)
    text = _ETC_RE.sub("etc" + PROTECTED_DOT, text)

    def dotted(m: re.Match[str]) -> str:
        inner = m.group(0)[:-1].replace(".", PROTECTED_DOT)
        always_mid = _ALWAYS_MID_RE.fullmatch(m.group(0)) is not None
        ends_sentence = not always_mid and _BREAK_AFTER_RE.match(m.string, m.end()) is not None
        return inner + ("." if ends_sentence else PROTECTED_DOT)

    return _DOTTED_RE.sub(dotted, text)


def split_sentences(text: str) -> list[str]:
    """Tách theo . ! ? (không tách sau viết tắt); câu quá dài được tách thêm tại , ; :."""
    flat = protect_abbreviations(re.sub(r"\s+", " ", text.replace(PROTECTED_DOT, "")).strip())
    if not flat:
        return []
    raw = [s.strip() for s in _SENTENCE_RE.findall(flat) if s.strip()]
    out: list[str] = []
    for s in raw:
        if _word_count(s) <= MAX_WORDS:
            out.append(s)
            continue
        buf = ""
        for piece in _COMMA_SPLIT_RE.split(s):
            buf = buf + " " + piece if buf else piece
            if _word_count(buf) >= MIN_CHUNK_WORDS:
                out.append(buf)
                buf = ""
        if buf:
            if out:
                out[-1] += " " + buf
            else:
                out.append(buf)
    return [s.replace(PROTECTED_DOT, ".") for s in out]


def frame_rms(data: array.array, sample_rate: int) -> list[float]:
    """Giá trị RMS của từng khung 50 ms."""
    frame = math.floor(sample_rate * FRAME_SEC)
    if frame <= 0:
        return []
    rms: list[float] = []
    for i in range(0, len(data) - frame + 1, frame):
        total = 0.0
        for v in data[i : i + frame]:
            total += v * v
        rms.append(math.sqrt(total / frame))
    return rms


def silence_threshold(rms: list[float]) -> float:
    mean = sum(rms) / max(1, len(rms))
    return max(SILENCE_FLOOR, mean * SILENCE_MEAN_FACTOR)


def find_silences_from_rms(rms: list[float]) -> list[float]:
    """Điểm giữa (giây) của các quãng im lặng dài từ 0.3 s trở lên."""
    threshold = silence_threshold(rms)
    mids: list[float] = []
    run = 0
    for idx, v in enumerate(rms):
        if v < threshold:
            run += 1
        else:
            if run >= MIN_SILENCE_FRAMES:
                mids.append((idx - run / 2) * FRAME_SEC)
            run = 0
    return mids


def find_silences(data: array.array, sample_rate: int) -> list[float]:
    return find_silences_from_rms(frame_rms(data, sample_rate))


def edge_silence(rms: list[float]) -> tuple[float, float]:
    """Độ dài (giây) quãng im lặng ở đầu và ở cuối file."""
    if not rms:
        return 0.0, 0.0
    threshold = silence_threshold(rms)
    lead = 0
    while lead < len(rms) and rms[lead] < threshold:
        lead += 1
    trail = 0
    while trail < len(rms) - lead and rms[len(rms) - 1 - trail] < threshold:
        trail += 1
    return lead * FRAME_SEC, trail * FRAME_SEC


def align_sentences(texts: list[str], duration: float, silences: list[float]) -> list[dict[str, Any]]:
    """Chia thời lượng theo độ dài chữ, mốc mỗi câu hít vào quãng im lặng gần nhất (trong 2 s)."""
    n = len(texts)
    total = sum(len(t) for t in texts) or 1
    roomy = duration >= n * MIN_GAP
    bounds = [0.0]
    cum = 0
    for k in range(n - 1):
        cum += len(texts[k])
        if roomy:
            b = (duration * cum) / total
            best: float | None = None
            best_dist = SNAP_RADIUS
            for s in silences:
                d = abs(s - b)
                if d < best_dist:
                    best_dist = d
                    best = s
            if best is not None:
                b = best
            # Mỗi câu (câu này và n-1-k câu sau) giữ ít nhất MIN_GAP giây.
            lo = bounds[k] + MIN_GAP
            hi = duration - (n - 1 - k) * MIN_GAP
            b = min(max(b, lo), hi)
        else:
            b = (duration * (k + 1)) / n  # quá ngắn để đủ MIN_GAP: chia đều
        bounds.append(b)
    if n > 0:
        bounds.append(duration)
    return [
        {
            "text": text,
            "start": round2(bounds[k]),
            "end": round2(min(duration, bounds[k + 1] + TAIL_PAD)),
        }
        for k, text in enumerate(texts)
    ]


# --------------------------------------------------------------------------------------------
# Đọc và làm sạch transcript
# --------------------------------------------------------------------------------------------
_SINGLE_QUOTES = {ord(c): "'" for c in "‘’‚‛′ʼ"}
_DOUBLE_QUOTES = {ord(c): '"' for c in "“”„‟″«»"}
_ELLIPSIS_RE = re.compile(r"\.{3,}|…")
# Nhãn người nói ở đầu dòng, tối đa 2 từ: "Anna: ", "Mr. Smith: "
_SPEAKER_RE = re.compile(r"^\s*[A-Z][A-Za-z.'-]*(?: [A-Z][A-Za-z.'-]*)?:\s+")
_ENDS_SENTENCE_RE = re.compile(r"[.!?][)\]}]*$")
_DASH_LINE_RE = re.compile(r"^-{3,}$")


_VI_LABEL_RE = re.compile(r"^\s*([^\s:]+(?: [^\s:]+){0,2})\s*:\s*(\S.*)$")
_VI_ROLE_LABELS = {"người đàn ông", "đàn ông", "người phụ nữ", "phụ nữ"}


def speaker_labels(transcript: str) -> set[str]:
    """Nhãn người nói (`Man`, `Woman`...) ở đầu các dòng tiếng Anh; chỉ tính là hội thoại khi có >= 2 dòng có nhãn."""
    found = [m.group(0).strip().rstrip(":").strip().casefold() for m in (_SPEAKER_RE.match(ln) for ln in transcript.split("\n")) if m]
    return set(found) if len(found) >= 2 else set()


def strip_vi_labels(vi_lines: list[str], labels: set[str]) -> list[str]:
    """Bản dịch của hội thoại: bỏ nhãn người nói trùng nhãn tiếng Anh (hoặc 'Người đàn ông'...) để phụ đề không hiện `Man:`."""
    out = []
    for ln in vi_lines:
        m = _VI_LABEL_RE.match(ln)
        out.append(m.group(2).strip() if m and (m.group(1).casefold() in labels or m.group(1).casefold() in _VI_ROLE_LABELS) and labels else ln)
    return out


def clean_transcript(raw: str) -> tuple[str, list[str]]:
    """Làm sạch transcript. Trả về (văn bản một dòng, các dòng đã được thêm dấu chấm).

    - đổi nháy cong thành nháy thẳng, bỏ nháy kép, thay "..." / "…" bằng khoảng trắng;
    - bỏ nhãn người nói ở đầu dòng; nối các dòng bằng khoảng trắng;
    - dòng không kết thúc bằng . ! ? thì thêm dấu chấm. Dòng kết thúc bằng , ; : được xem là
      câu còn tiếp ở dòng sau nên để nguyên, trừ dòng cuối cùng (đổi thành dấu chấm).
    """
    text = raw.replace("\r\n", "\n").replace("\r", "\n").replace(" ", " ")
    text = text.translate(_SINGLE_QUOTES).translate(_DOUBLE_QUOTES).replace('"', "")
    text = _ELLIPSIS_RE.sub(" ", text)

    lines: list[str] = []
    for line in text.split("\n"):
        line = _SPEAKER_RE.sub("", line)
        line = re.sub(r"\s+", " ", line).strip()
        if line and not _DASH_LINE_RE.match(line):
            lines.append(line)

    added: list[str] = []
    for i, line in enumerate(lines):
        last = i == len(lines) - 1
        if _ENDS_SENTENCE_RE.search(line):
            continue
        if line[-1] in ",;:":
            if not last:
                continue  # câu còn tiếp ở dòng sau
            line = line.rstrip(",;:").rstrip()
        lines[i] = line + "."
        added.append(lines[i])
    return " ".join(lines), added


@dataclass
class Meta:
    title: str
    url: str
    level: str
    order: int | None
    url_is_default: bool
    source_name: str = ""  # khóa `source:` (ví dụ YouTube); rỗng = nguồn mặc định VOA
    folder: str = ""  # khóa `folder:` (ví dụ Redo 1); rỗng = thư mục theo level
    lang: str = DEFAULT_LANG  # khóa `lang:` (en | zh)


def parse_lesson_text(raw: str) -> tuple[dict[str, str], str, list[str]]:
    """Tách phần đầu (nếu có dòng '---') khỏi transcript. Trả về (header, transcript, cảnh báo)."""
    lines = raw.lstrip("﻿").replace("\r\n", "\n").replace("\r", "\n").split("\n")
    sep = next((i for i, line in enumerate(lines) if line.strip() == "---"), None)
    if sep is None:
        return {}, "\n".join(lines), []
    header: dict[str, str] = {}
    warnings: list[str] = []
    for line in lines[:sep]:
        if not line.strip():
            continue
        m = re.match(r"^\s*([A-Za-z_]+)\s*:\s*(.*?)\s*$", line)
        if not m:
            raise LessonError(
                f'Dòng đầu file không đúng dạng "khóa: giá trị": "{line.strip()}". '
                "Phần trước dòng --- chỉ được có title, url, level, order, source, folder, lang."
            )
        key = m.group(1).lower()
        if key in IGNORED_HEADER_KEYS:
            continue
        if key not in HEADER_KEYS:
            warnings.append(f'Bỏ qua khóa không biết trong phần đầu: "{m.group(1)}".')
            continue
        header[key] = m.group(2)
    return header, "\n".join(lines[sep + 1 :]), warnings


def resolve_meta(lesson_id: str, header: dict[str, str], levels: tuple[str, ...]) -> tuple[Meta, list[str]]:
    warnings: list[str] = []
    level = header.get("level", "").strip().upper() or DEFAULT_LEVEL
    if level not in levels:
        raise LessonError(f'level "{level}" không hợp lệ (chỉ nhận: {", ".join(levels)}).')
    order: int | None = None
    if header.get("order", "").strip():
        text = header["order"].strip()
        if not re.fullmatch(r"[0-9]+", text) or int(text) < 1:
            raise LessonError(f'order "{text}" phải là số nguyên từ 1 trở lên.')
        order = int(text)
    url = header.get("url", "").strip()
    source_name = header.get("source", "").strip()
    if re.match(r"^https?://", source_name, re.IGNORECASE):
        # `source:` là một đường dẫn -> đó là nguồn tham khảo (khớp ô "Nguồn tham khảo" trong trang admin)
        if not url:
            url = source_name
        source_name = REFERENCE_SOURCE_NAME
    if source_name and not url:  # nguồn không có đường dẫn bài (sub chép từ bên thứ ba): không cảnh báo
        url = {"youtube": "https://www.youtube.com/", "fam": "https://github.com/dathp95/fam"}.get(
            source_name.lower(), DEFAULT_URL)
        url_is_default = False
    else:
        url_is_default = not url
    if url_is_default:
        url = DEFAULT_URL
        warnings.append(
            f"CẢNH BÁO: chưa có dòng url trong phần đầu file, dùng địa chỉ chung {DEFAULT_URL}. "
            "Hãy thêm url của trang bài học để ghi đúng nguồn."
        )
    elif not re.match(r"^https?://", url, re.IGNORECASE):
        raise LessonError(f'url "{url}" phải bắt đầu bằng http:// hoặc https://.')
    lang = header.get("lang", "").strip().lower() or DEFAULT_LANG
    if lang not in LANGS:
        raise LessonError(f'lang "{lang}" không hợp lệ (chỉ nhận: {", ".join(LANGS)}).')
    meta = Meta(
        title=header.get("title", "").strip() or lesson_id,
        url=url,
        level=level,
        order=order,
        url_is_default=url_is_default,
        source_name=source_name,
        folder=re.sub(r"\s+", " ", header.get("folder", "")).strip(),
        lang=lang,
    )
    if meta.folder and not (1 <= len(meta.folder) <= 30):
        raise LessonError("folder phải có từ 1 đến 30 ký tự.")
    return meta, warnings


def check_id(lesson_id: str) -> None:
    if not ID_RE.match(lesson_id) or not re.search(r"[a-z0-9]", lesson_id):
        suggestion = re.sub(r"[^a-z0-9]+", "-", lesson_id.lower()).strip("-")
        hint = f' Gợi ý: đổi tên cả hai file thành "{suggestion}".' if suggestion else ""
        raise LessonError(
            f'Mã bài "{lesson_id}" không hợp lệ: chỉ được dùng chữ thường a-z, số 0-9 và dấu gạch ngang.{hint}'
        )


def load_levels(root: Path) -> tuple[str, ...]:
    """Đọc LEVELS từ src/lib/types.ts để luôn khớp với app; dự phòng DEFAULT_LEVELS."""
    try:
        text = (root / "src" / "lib" / "types.ts").read_text(encoding="utf-8")
        m = re.search(r"LEVELS[^=]*=\s*\[([^\]]*)\]", text)
        values = re.findall(r"'([A-Za-z0-9]+)'", m.group(1)) if m else []
        if values:
            return tuple(values)
    except OSError:
        pass
    return DEFAULT_LEVELS


# --------------------------------------------------------------------------------------------
# Bài học: dựng và kiểm tra (theo parseStaticLesson trong src/lib/catalog.ts)
# --------------------------------------------------------------------------------------------
# --------------------------------------------------------------------------------------------
# Phần phụ trong file .txt: bản dịch tiếng Việt và bảng từ vựng (tùy chọn)
# --------------------------------------------------------------------------------------------
_SECTION_RE = re.compile(r"^\s*={2,}\s*(VI|VOCAB|PINYIN)\s*={2,}\s*$", re.IGNORECASE)


def split_sections(transcript: str) -> tuple[str, dict[str, list[str]]]:
    """Tách transcript (tiếng Anh, hoặc Hanzi khi lang: zh) khỏi các phần `=== PINYIN ===`, `=== VI ===` và `=== VOCAB ===` (nếu có)."""
    main: list[str] = []
    sections: dict[str, list[str]] = {}
    current = main
    for line in transcript.split("\n"):
        m = _SECTION_RE.match(line)
        if m:
            current = sections.setdefault(m.group(1).upper(), [])
        else:
            current.append(line)
    return "\n".join(main), sections


def texts_from_lines(transcript: str) -> list[str]:
    """Mỗi dòng không trống là đúng một câu.

    Dòng kết thúc bằng dấu phẩy/chấm phẩy/hai chấm, hoặc dòng mà dòng kế tiếp bắt đầu bằng chữ thường
    (mệnh đề nối tiếp), được giữ nguyên và không bị thêm dấu chấm.
    """
    lines = [ln.strip() for ln in transcript.split("\n") if ln.strip()]
    out: list[str] = []
    for i, line in enumerate(lines):
        tail = line[-1] if line[-1] in ",;:" else ""
        base = line[:-1].rstrip() if tail else line
        continues = i + 1 < len(lines) and lines[i + 1][:1].islower()
        text = clean_transcript(base)[0].strip()
        keep_open = bool(tail) or (continues and not re.search(r"[.!?][)\]}\"']*$", base))
        if keep_open and text.endswith(".") and not base.endswith("."):
            text = text[:-1]
        text += tail
        if text:
            out.append(text)
    return out


def texts_from_zh_lines(transcript: str) -> tuple[list[str], list[str]]:
    """Bài tiếng Trung: mỗi dòng không trống là đúng một câu, giữ nguyên chữ Hán (không tách theo dấu câu, không đếm theo
    khoảng trắng). Dòng kết thúc bằng 。！？ (hoặc ! ? .) là đủ; dòng kết thúc bằng ，、；： được giữ nguyên (câu còn tiếp),
    trừ dòng cuối; dòng khác được thêm 。 và được báo lại. Trả về (các câu, các dòng đã thêm 。)."""
    lines = [re.sub(r"\s+", " ", ln.replace("\u3000", " ")).strip() for ln in transcript.split("\n")]
    lines = [ln for ln in lines if ln and not _DASH_LINE_RE.match(ln)]
    lines, _speakers = strip_zh_speakers(lines)  # hội thoại: tên người nói không vào bài
    out: list[str] = []
    added: list[str] = []
    for i, line in enumerate(lines):
        if ZH_END_RE.search(line):
            out.append(line)
        elif ZH_OPEN_END_RE.search(line) and i < len(lines) - 1:
            out.append(line)
        else:
            line = ZH_OPEN_END_RE.sub("", line).rstrip() + "。"
            out.append(line)
            added.append(line)
    return out, added


def parse_zh_blocks(sections: dict[str, list[str]], count: int) -> tuple[list[str], list[str]]:
    """Kiểm tra PINYIN và VI của bài tiếng Trung: phải có đúng `count` dòng không trống (bằng số dòng Hán).
    Trả về (pinyin, vi); lệch số dòng là lỗi (LessonError), vì ghép lệch dòng sẽ gắn nhầm phiên âm/dịch."""
    blocks: dict[str, list[str]] = {}
    for name in ("PINYIN", "VI"):
        lines = strip_roman_labels([ln.strip() for ln in sections.get(name, []) if ln.strip()])
        if not lines:
            raise LessonError(f"Bài lang: zh thiếu phần === {name} ===.")
        if len(lines) != count:
            raise LessonError(
                f"Số dòng không bằng nhau: Hanzi {count} dòng, {name} {len(lines)} dòng. "
                "Ba phần Hanzi, PINYIN, VI phải có cùng số dòng (mỗi câu đúng một dòng)."
            )
        blocks[name] = lines
    return blocks["PINYIN"], blocks["VI"]


def parse_vi_lines(lines: list[str], count: int) -> tuple[list[str] | None, str | None]:
    """Mỗi dòng không trống là bản dịch của một câu. Lệch số câu thì bỏ cả phần và báo lại."""
    vi = [ln.strip() for ln in lines if ln.strip()]
    if not vi:
        return None, None
    if len(vi) != count:
        return None, (
            f"Bản dịch VI có {len(vi)} dòng nhưng bài có {count} câu: bỏ qua phần dịch. "
            "Hãy sửa cho mỗi câu đúng một dòng rồi chạy lại với --force."
        )
    return vi, None


def parse_vocab_lines(lines: list[str]) -> tuple[list[dict[str, str]], list[str]]:
    """Bảng EN - phiên âm - VN - Example, cách nhau bằng Tab hoặc dấu | (dán thẳng bảng markdown được)."""
    vocab: list[dict[str, str]] = []
    notes: list[str] = []
    for line in lines:
        raw = line.strip()
        if not raw:
            continue
        if "\t" in raw:
            cells = [c.strip() for c in raw.split("\t")]
        elif "|" in raw:
            cells = [c.strip() for c in raw.strip("|").split("|")]
        else:
            notes.append(f'Bỏ qua dòng từ vựng không có Tab hoặc "|": "{raw[:40]}".')
            continue
        if all(re.fullmatch(r":?-{2,}:?", c) or not c for c in cells):
            continue  # dòng kẻ của bảng markdown
        if cells[0].lower() in ("en", "english", "word", "từ", "hanzi", "汉字"):
            continue  # dòng tiêu đề
        if len(cells) < 3 or not cells[0] or not cells[2]:
            notes.append(f'Bỏ qua dòng từ vựng thiếu cột: "{raw[:40]}".')
            continue
        starred = re.match(r"^\*(?!\*)\s*(.+)$", cells[0])  # "* word": favourite (but not **bold**)
        if starred:
            cells[0] = starred.group(1).strip()
        item: dict[str, Any] = {"word": cells[0][:80], "meaning": cells[2][:200]}
        if starred:
            item["star"] = True
        if cells[1]:
            item["ipa"] = cells[1][:60]
        if len(cells) > 3 and cells[3]:
            item["example"] = cells[3][:300]
        vocab.append(item)
    return vocab, notes


def build_lesson(
    lesson_id: str,
    meta: Meta,
    duration: float,
    aligned: list[dict[str, Any]],
    created_at_ms: int,
) -> dict[str, Any]:
    """Thứ tự khóa giống bài voa-l01-welcome trong index.json."""
    lesson: dict[str, Any] = {
        "id": lesson_id,
        "kind": "static",
        "title": meta.title,
        "langId": meta.lang,
        "createdAt": created_at_ms,
        "audioUrl": f"lessons/voa/{lesson_id}.mp3",
        "duration": duration,
        "sentences": [
            {"id": f"{lesson_id}-{n}", "text": s["text"], "start": s["start"], "end": s["end"]}
            for n, s in enumerate(aligned, start=1)
        ],
        "level": meta.level,
        "source": {
            "name": meta.source_name or DEFAULT_SOURCE_NAME,
            "url": meta.url,
            "license": (
                "Tự biên soạn, giọng đọc tổng hợp"
                if meta.source_name.lower() in ("fam", "tự biên soạn")
                else REFERENCE_LICENSE if meta.source_name == REFERENCE_SOURCE_NAME
                else "chưa rõ" if meta.source_name else DEFAULT_LICENSE
            ),
        },
    }
    if meta.order is not None:
        lesson["order"] = meta.order
    if meta.folder:
        lesson["folder"] = meta.folder
    return lesson


MAX_FOLDER_NAME = 30
MAX_VOCAB = 300


def clean_folder_name(value: Any) -> str | None:
    """Tên thư mục: bỏ khoảng trắng thừa, 1..30 ký tự, không có ký tự điều khiển; ngược lại None (cùng luật với cleanFolderName)."""
    if not isinstance(value, str):
        return None
    name = re.sub(r"\s+", " ", value.strip())
    if not 1 <= len(name) <= MAX_FOLDER_NAME or re.search(r"[\x00-\x1f]", name):
        return None
    return name


def _is_number(v: Any) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def _text(v: Any) -> bool:
    return isinstance(v, str) and bool(v.strip())


def validate_lesson(lesson: dict[str, Any], levels: tuple[str, ...] = DEFAULT_LEVELS) -> list[str]:
    """Danh sách lỗi (tiếng Việt); rỗng nếu bài hợp lệ. Cùng luật với parseStaticLesson."""
    errors: list[str] = []
    if not _text(lesson.get("id")):
        errors.append("thiếu id.")
    if lesson.get("kind") != "static":
        errors.append('kind phải là "static".')
    if not _text(lesson.get("title")):
        errors.append("thiếu title.")
    if not _text(lesson.get("audioUrl")):
        errors.append("thiếu audioUrl.")
    duration = lesson.get("duration")
    if not _is_number(duration) or duration <= 0:
        errors.append("duration phải là số dương (giây).")
    if lesson.get("level") not in levels:
        errors.append(f"level phải là {' hoặc '.join(levels)}.")
    source = lesson.get("source")
    if not isinstance(source, dict) or not all(_text(source.get(k)) for k in ("name", "url", "license")):
        errors.append("source cần đủ name, url và license.")
    if lesson.get("langId", DEFAULT_LANG) not in LANGS:
        errors.append(f"langId phải là {' hoặc '.join(LANGS)}.")
    if "folder" in lesson and clean_folder_name(lesson["folder"]) is None:
        errors.append(f"folder phải là tên thư mục từ 1 đến {MAX_FOLDER_NAME} ký tự.")
    if "vocab" in lesson:
        vocab = lesson["vocab"]
        if not isinstance(vocab, list) or len(vocab) > MAX_VOCAB:
            errors.append(f"vocab phải là danh sách tối đa {MAX_VOCAB} từ.")
        else:
            for n, item in enumerate(vocab, start=1):
                word = item.get("word") if isinstance(item, dict) else None
                meaning = item.get("meaning") if isinstance(item, dict) else None
                if not _text(word) or len(word.strip()) > 80 or not _text(meaning) or len(meaning.strip()) > 200:
                    errors.append(f'từ vựng {n} cần "word" (tối đa 80 ký tự) và "meaning" (tối đa 200 ký tự).')
                if isinstance(item, dict) and "star" in item and item["star"] is not True:
                    errors.append(f'từ vựng {n}: "star" chỉ có thể là true.')
                for key, limit in (("ipa", 60), ("example", 300)):
                    extra = item.get(key) if isinstance(item, dict) else None
                    if isinstance(item, dict) and key in item and (not _text(extra) or len(extra.strip()) > limit):
                        errors.append(f'từ vựng {n}: "{key}" phải là chuỗi không rỗng (tối đa {limit} ký tự).')
    if "order" in lesson:
        order = lesson["order"]
        if not isinstance(order, int) or isinstance(order, bool) or order < 1:
            errors.append("order phải là số nguyên từ 1 trở lên.")

    sentences = lesson.get("sentences")
    if not isinstance(sentences, list) or not sentences:
        errors.append("thiếu danh sách câu (sentences).")
        return errors
    seen: set[str] = set()
    limit = duration + 0.01 if _is_number(duration) else None
    for n, s in enumerate(sentences, start=1):
        if not isinstance(s, dict):
            errors.append(f"câu {n} sai định dạng.")
            continue
        if not _text(s.get("text")):
            errors.append(f"câu {n} chưa có chữ (text).")
        start, end = s.get("start"), s.get("end")
        if not _is_number(start) or not _is_number(end):
            errors.append(f"câu {n} thiếu start/end dạng số.")
        elif start < 0 or end <= start or (limit is not None and end > limit):
            errors.append(f"câu {n} có thời gian không hợp lệ (cần 0 <= start < end <= duration).")
        if "pinyin" in s and not _text(s["pinyin"]):
            errors.append(f"câu {n}: pinyin phải là chuỗi không rỗng.")
        subs = s.get("subs")
        if subs is not None:
            if not isinstance(subs, dict) or not all(
                isinstance(code, str) and SUB_CODE_RE.match(code) and _text(text) for code, text in subs.items()
            ):
                errors.append(f"câu {n}: subs phải là {{mã ngôn ngữ: chữ}} (ví dụ {{\"vi\": \"...\"}}).")
        sid = s.get("id")
        if not _text(sid):
            errors.append(f"câu {n} thiếu id.")
        elif sid in seen:
            errors.append(f'câu {n} trùng id "{sid}".')
        else:
            seen.add(sid)
    return errors


def lesson_warnings(
    sentences: list[dict[str, Any]],
    duration: float,
    lead_sec: float,
    trail_sec: float,
    silence_count: int | None = None,
    lang: str = DEFAULT_LANG,
) -> list[str]:
    """Những điểm đáng kiểm tra bằng tai (không làm bài bị từ chối)."""
    out: list[str] = []
    if silence_count == 0 and len(sentences) > 1:
        out.append(
            "Không tìm thấy quãng im lặng nào (audio liền mạch hoặc có nhạc nền): mốc thời gian chỉ ước lượng "
            "theo độ dài chữ, hãy nghe thử kỹ từng câu."
        )
    zh = lang == "zh"
    unit, unit_per_sec = ("chữ", "chữ/giây") if zh else ("từ", "từ/giây")
    long_limit = ZH_LONG_SENTENCE_CHARS if zh else LONG_SENTENCE_WORDS
    min_for_rate = ZH_MIN_CHARS_FOR_RATE if zh else MIN_WORDS_FOR_RATE
    max_rate = ZH_MAX_CHARS_PER_SEC if zh else MAX_WORDS_PER_SEC
    for n, s in enumerate(sentences, start=1):
        words = units_of(s["text"], lang)
        if words > long_limit:
            out.append(f"Câu {n} có {words} {unit} (nhiều hơn {long_limit}): nên tách ngắn hơn.")
        length = s["end"] - s["start"]
        if words >= min_for_rate:
            rate = words / length if length > 0 else float("inf")
            if rate > max_rate:
                out.append(
                    f"Câu {n} có {words} {unit} nhưng chỉ dài {length:.2f} giây ({rate:.1f} {unit_per_sec}): mốc có thể sai."
                )
        elif length < SHORT_SENTENCE_SEC:
            out.append(f"Câu {n} chỉ dài {length:.2f} giây (dưới {SHORT_SENTENCE_SEC}): kiểm tra mốc thời gian.")
        if s["text"].rstrip().endswith((",", "，", "、")):
            out.append(f"Câu {n} kết thúc bằng dấu phẩy: kiểm tra lại cách tách câu.")
    for n in range(1, len(sentences)):
        gap = sentences[n]["start"] - sentences[n - 1]["end"]
        if gap > MAX_HOLE_SEC:
            out.append(
                f"Câu {n} kết thúc ở {sentences[n - 1]['end']:.2f} giây nhưng câu {n + 1} bắt đầu ở "
                f"{sentences[n]['start']:.2f} giây (hở {gap:.2f} giây): mốc có thể sai, hoặc là quãng nghỉ thật."
            )
        elif gap < -MAX_OVERLAP_SEC:
            out.append(f"Câu {n} và câu {n + 1} chồng nhau {-gap:.2f} giây: kiểm tra mốc thời gian.")
    if lead_sec > EDGE_SILENCE_SEC:
        out.append(f"Đầu file im lặng {lead_sec:.1f} giây: câu 1 bắt đầu từ 0 nên sẽ có đoạn trống trước khi nói.")
    if trail_sec > EDGE_SILENCE_SEC:
        out.append(f"Cuối file im lặng {trail_sec:.1f} giây: câu cuối kéo dài đến hết file.")
    if duration > MAX_UPLOAD_SEC:
        out.append(f"Audio dài {duration / 60:.1f} phút (hơn 10 phút).")
    return out


def format_table(sentences: list[dict[str, Any]], width: int = 72) -> str:
    rows = [f"{'n':>3}  {'bắt đầu':>8}  {'kết thúc':>8}  câu"]
    for n, s in enumerate(sentences, start=1):
        text = s["text"] if len(s["text"]) <= width else s["text"][: width - 1] + "…"
        rows.append(f"{n:>3}  {s['start']:>8.2f}  {s['end']:>8.2f}  {text}")
    return "\n".join(rows)


# --------------------------------------------------------------------------------------------
# index.json: đọc, cập nhật, ghi an toàn
# --------------------------------------------------------------------------------------------
def _read_json(path: Path) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8-sig"))
    except FileNotFoundError:
        raise LessonError(f"Không thấy {path}.") from None
    except json.JSONDecodeError as e:
        raise LessonError(f"{path} không phải JSON hợp lệ: {e}") from None


FOLDER_FILE_RE = re.compile(r"^[a-z0-9][a-z0-9-]*\.json$")
SPLIT_KEY = "_split"  # chỉ nằm trong bộ nhớ: danh mục đang lưu theo thư mục (mỗi thư mục một file)


def folder_of(lesson: dict[str, Any]) -> str:
    """Thư mục của bài: trường "folder", nếu không có thì trình độ (giống folderOf của app)."""
    folder = clean_folder_name(lesson.get("folder"))
    if folder is not None:
        return folder
    return str(lesson.get("level", ""))


def folder_slug(name: str) -> str:
    """Tên file (không có .json) lấy theo tên thư mục: chữ thường, bỏ dấu, chỉ còn a-z0-9 và dấu gạch ngang."""
    import unicodedata

    plain = unicodedata.normalize("NFKD", name.replace("đ", "d").replace("Đ", "D"))
    plain = "".join(c for c in plain if not unicodedata.combining(c))
    slug = re.sub(r"[^a-z0-9]+", "-", plain.lower()).strip("-")
    return slug if slug and slug != "index" else "folder"


def load_catalog(path: Path) -> dict[str, Any]:
    """Đọc danh mục. Dạng cũ: một file có mảng "lessons". Dạng chia theo thư mục: index.json chỉ có "folders"
    (mỗi mục {"name", "file"?, "lock"?}) và bài nằm trong public/lessons/<file>; khi đó trả về cả hai gộp lại
    (mảng "lessons" ghép theo thứ tự thư mục) kèm SPLIT_KEY để write_catalog ghi lại đúng dạng."""
    data = _read_json(path)
    if not isinstance(data, dict):
        raise LessonError(f'{path} thiếu mảng "lessons".')
    if isinstance(data.get("lessons"), list):
        return data
    folders = data.get("folders")
    if not isinstance(folders, list):
        raise LessonError(f'{path} thiếu mảng "lessons" (hoặc "folders" của danh mục chia theo thư mục).')
    lessons: list[Any] = []
    for entry in folders:
        file = entry.get("file") if isinstance(entry, dict) else None
        if file is None:
            continue
        if not isinstance(file, str) or not FOLDER_FILE_RE.match(file):
            raise LessonError(f'{path}: tên file thư mục không hợp lệ: {file!r}.')
        part = _read_json(path.with_name(file))
        if not isinstance(part, dict) or not isinstance(part.get("lessons"), list):
            raise LessonError(f'{path.with_name(file)} thiếu mảng "lessons".')
        lessons.extend(part["lessons"])
    return {**data, "lessons": lessons, SPLIT_KEY: True}


def dump_catalog(catalog: dict[str, Any]) -> str:
    """Cùng định dạng với file hiện có: thụt lề 2 dấu cách, UTF-8, xuống dòng cuối."""
    return json.dumps(catalog, indent=2, ensure_ascii=False) + "\n"


def update_catalog(catalog: dict[str, Any], lesson: dict[str, Any], force: bool) -> tuple[dict[str, Any], str]:
    """Thêm bài (hoặc thay bài cùng id khi force). Không sửa catalog đầu vào.

    Trả về (catalog mới, 'added' | 'replaced' | 'skipped').
    """
    lessons = list(catalog["lessons"])
    index = next((i for i, x in enumerate(lessons) if isinstance(x, dict) and x.get("id") == lesson["id"]), None)
    if index is None:
        lessons.append(lesson)
        status = "added"
    elif force:
        lessons[index] = lesson
        status = "replaced"
    else:
        return catalog, "skipped"
    return {**catalog, "lessons": lessons}, status


def _write_text_atomic(path: Path, text: str) -> None:
    """Sao lưu <tên>.bak, ghi file tạm cùng thư mục rồi os.replace (không bao giờ ghi dở)."""
    if path.exists():
        shutil.copyfile(path, path.with_name(path.name + ".bak"))
    fd, tmp_name = tempfile.mkstemp(dir=path.parent, prefix=path.name + ".", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as f:
            f.write(text)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp_name, path)
    except BaseException:
        Path(tmp_name).unlink(missing_ok=True)  # chỉ xóa file tạm do chính script tạo
        raise


def split_catalog(catalog: dict[str, Any]) -> tuple[dict[str, Any], dict[str, dict[str, Any]]]:
    """Chia danh mục theo thư mục. Trả về (index.json mới, {tên file: nội dung file thư mục}).

    Mỗi thư mục có bài được một file `<tên thư mục>.json` (giữ tên file cũ nếu thư mục đã có); thư mục chưa có bài
    chỉ nằm trong mục "folders" của index.json (có thể kèm mật khẩu "lock"). Thứ tự bài trong mỗi file giữ nguyên.
    """
    defs: list[dict[str, Any]] = []
    for raw in catalog.get("folders") or []:
        name = clean_folder_name(raw.get("name")) if isinstance(raw, dict) else None
        if name is not None and not any(d["name"].casefold() == name.casefold() for d in defs):
            defs.append({**{k: v for k, v in raw.items() if k != "file"}, "name": name})
    groups: dict[str, list[Any]] = {}
    for lesson in catalog["lessons"]:
        key = folder_of(lesson) if isinstance(lesson, dict) else ""
        groups.setdefault(key.casefold(), []).append(lesson)
        if not any(d["name"].casefold() == key.casefold() for d in defs):
            defs.append({"name": key})
    old_files = {
        raw["name"].casefold(): raw["file"]
        for raw in catalog.get("folders") or []
        if isinstance(raw, dict) and isinstance(raw.get("name"), str) and isinstance(raw.get("file"), str) and FOLDER_FILE_RE.match(raw["file"])
    }
    used: set[str] = set()
    files: dict[str, dict[str, Any]] = {}
    out_folders: list[dict[str, Any]] = []
    for d in defs:
        key = d["name"].casefold()
        if key not in groups:
            out_folders.append(d)
            continue
        file = old_files.get(key)
        if file is None or file in used:
            base = folder_slug(d["name"])
            file, n = f"{base}.json", 2
            while file in used:
                file, n = f"{base}-{n}.json", n + 1
        used.add(file)
        files[file] = {"version": catalog.get("version", 1), "lessons": groups[key]}
        out_folders.append({"name": d["name"], "file": file, **{k: d[k] for k in ("lock", "hidden") if k in d}})
    index = {k: v for k, v in catalog.items() if k not in ("lessons", "folders", SPLIT_KEY)}
    index["folders"] = out_folders
    return index, files


def write_catalog(path: Path, catalog: dict[str, Any]) -> None:
    """Ghi danh mục an toàn (file tạm + os.replace, sao lưu .bak). Dạng cũ: một file index.json; dạng chia theo
    thư mục: mỗi thư mục một file cạnh index.json (ghi trước), rồi index.json, rồi bỏ file của thư mục không còn bài."""
    if not catalog.get(SPLIT_KEY):
        _write_text_atomic(path, dump_catalog(catalog))
        return
    index, files = split_catalog(catalog)
    previous: set[str] = set()
    if path.exists():
        try:
            for raw in _read_json(path).get("folders") or []:
                if isinstance(raw, dict) and isinstance(raw.get("file"), str) and FOLDER_FILE_RE.match(raw["file"]):
                    previous.add(raw["file"])
        except (LessonError, AttributeError):
            pass
    for file, content in files.items():
        _write_text_atomic(path.with_name(file), dump_catalog(content))
    _write_text_atomic(path, dump_catalog(index))
    for stale in previous - set(files):
        old = path.with_name(stale)
        if old.exists():
            shutil.copyfile(old, old.with_name(old.name + ".bak"))
            old.unlink()


def catalog_ids(catalog: dict[str, Any]) -> set[str]:
    return {x["id"] for x in catalog["lessons"] if isinstance(x, dict) and isinstance(x.get("id"), str)}


# --------------------------------------------------------------------------------------------
# ffmpeg / ffprobe
# --------------------------------------------------------------------------------------------
INSTALL_HINT = (
    "Không tìm thấy {name}. Cài ffmpeg bằng lệnh:\n"
    "    winget install --id Gyan.FFmpeg -e\n"
    "rồi mở lại cửa sổ terminal (hoặc thêm thư mục bin của ffmpeg vào PATH)."
)


def find_tool(name: str, environ: dict[str, str] | None = None) -> str | None:
    """shutil.which trước, rồi tìm trong thư mục cài của winget (Gyan.FFmpeg)."""
    found = shutil.which(name)
    if found:
        return found
    env = os.environ if environ is None else environ
    local = env.get("LOCALAPPDATA")
    if local:
        base = Path(local) / "Microsoft" / "WinGet" / "Packages"
        hits = sorted(base.glob(f"Gyan.FFmpeg*/**/bin/{name}.exe"))
        if hits:
            return str(hits[-1])
    return None


def _run(cmd: list[str], what: str) -> subprocess.CompletedProcess[bytes]:
    try:
        proc = subprocess.run(cmd, capture_output=True)
    except OSError as e:
        raise LessonError(f"Không chạy được {what}: {e}") from None
    if proc.returncode != 0:
        tail = proc.stderr.decode("utf-8", "replace").strip().splitlines()[-1:] or [""]
        raise LessonError(f"{what} báo lỗi: {tail[0]}")
    return proc


def probe_duration(ffprobe: str, path: Path) -> float:
    proc = _run(
        [ffprobe, "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        "ffprobe",
    )
    try:
        value = float(proc.stdout.decode().strip())
    except ValueError:
        raise LessonError(f"Không đọc được độ dài của {path.name}.") from None
    if not math.isfinite(value) or value <= 0:
        raise LessonError(f"Độ dài của {path.name} không hợp lệ ({value}).")
    return value


def convert_audio(ffmpeg: str, src: Path, dst: Path) -> None:
    """Mono, 48 kbps, bỏ metadata."""
    _run(
        [ffmpeg, "-v", "error", "-y", "-i", str(src), "-vn", "-ac", "1", "-b:a", "48k", "-map_metadata", "-1", str(dst)],
        "ffmpeg (chuyển audio)",
    )


def decode_samples(ffmpeg: str, path: Path) -> array.array:
    """Giải mã thành mono float32 16 kHz (qua stdout) để tìm quãng im lặng."""
    proc = _run(
        [ffmpeg, "-v", "error", "-i", str(path), "-vn", "-f", "f32le", "-ac", "1", "-ar", str(SAMPLE_RATE), "-"],
        "ffmpeg (giải mã)",
    )
    data = array.array("f")
    data.frombytes(proc.stdout[: len(proc.stdout) // 4 * 4])
    if sys.byteorder == "big":
        data.byteswap()
    return data


# --------------------------------------------------------------------------------------------
# Quy trình cho từng bài
# --------------------------------------------------------------------------------------------
@dataclass
class Context:
    root: Path
    catalog_path: Path
    ffmpeg: str | None
    ffprobe: str | None
    levels: tuple[str, ...] = DEFAULT_LEVELS
    force: bool = False
    dry_run: bool = False
    keep_inbox: bool = False
    whisper_model: str | None = None  # --whisper: căn mốc thời gian bằng Whisper thay cho cách chia theo độ dài chữ
    out: Any = field(default=print)

    @property
    def inbox(self) -> Path:
        return self.root / "inbox" / "lessons"

    @property
    def audio_dir(self) -> Path:
        return self.root / "public" / "lessons" / "voa"


@dataclass
class Item:
    lesson_id: str
    audio: Path
    text: Path
    times: Path | None = None  # <id>.times.json do text_to_audio.py tạo: mốc chính xác từng câu


@dataclass
class Result:
    lesson_id: str
    status: str  # 'ok' | 'dry' | 'skipped' | 'failed'
    message: str = ""


def discover(inbox: Path, only_id: str | None = None) -> tuple[list[Item], list[str]]:
    """Cặp <id>.(mp3|m4a|wav) + <id>.txt trong inbox/lessons (không đi vào thư mục done)."""
    notes: list[str] = []
    items: list[Item] = []
    if not inbox.is_dir():
        return items, [f"Không thấy thư mục {inbox}."]
    audio_by_stem: dict[str, list[Path]] = {}
    for p in sorted(inbox.iterdir()):
        if p.is_file() and p.suffix.lower() in AUDIO_EXTS:
            audio_by_stem.setdefault(p.stem, []).append(p)
    stems = [only_id] if only_id else sorted(audio_by_stem)
    for stem in stems:
        files = audio_by_stem.get(stem, [])
        txt = inbox / f"{stem}.txt"
        if only_id and not files:
            notes.append(f'Không thấy file audio {stem}.mp3/.m4a/.wav trong {inbox}.')
            continue
        if not txt.is_file():
            notes.append(f"Bỏ qua {files[0].name}: chưa có file {stem}.txt cùng tên.")
            continue
        if len(files) > 1:
            notes.append(f'Bỏ qua "{stem}": có nhiều file audio cùng tên ({", ".join(f.name for f in files)}).')
            continue
        times = inbox / f"{stem}.times.json"
        items.append(Item(stem, files[0], txt, times if times.is_file() else None))
    return items, notes


def _unique_destination(folder: Path, name: str) -> Path:
    dest = folder / name
    if not dest.exists():
        return dest
    stamp = time.strftime("%Y%m%d-%H%M%S")
    return folder / f"{dest.stem}-{stamp}{dest.suffix}"


def move_files_to_done(files: list[Path], inbox: Path) -> list[Path]:
    """Chuyển file đã xử lý sang inbox/lessons/done/ (không bao giờ xóa, không ghi đè)."""
    done = inbox / "done"
    done.mkdir(parents=True, exist_ok=True)
    moved = []
    for src in files:
        dest = _unique_destination(done, src.name)
        shutil.move(str(src), str(dest))
        moved.append(dest)
    return moved


def move_to_done(item: Item, inbox: Path) -> list[Path]:
    return move_files_to_done([item.audio, item.text] + ([item.times] if item.times else []), inbox)


def exact_alignment(
    item: "Item", texts: list[str], duration: float
) -> tuple[list[dict[str, Any]] | None, str]:
    """Đọc <id>.times.json. Trả về (aligned, thông báo); aligned = None nếu không dùng được."""
    if not item.times:
        return None, ""
    try:
        data = json.loads(item.times.read_text(encoding="utf-8"))
        spans = data["sentences"]
        total = float(data.get("total") or 0)
        if len(spans) != len(texts):
            return None, (
                f"CẢNH BÁO: {item.times.name} có {len(spans)} mốc nhưng bài có {len(texts)} câu: "
                "không dùng file mốc, chuyển sang cách căn khác."
            )
        scale = 1.0
        if total > 0:
            if abs(duration - total) > max(0.5, 0.02 * total):
                return None, (
                    f"CẢNH BÁO: audio dài {duration:.2f}s nhưng file mốc tính {total:.2f}s (lệch quá 2%): "
                    "không dùng file mốc."
                )
            scale = duration / total  # hiệu chỉnh nhỏ do bộ mã hóa mp3
        out: list[dict[str, Any]] = []
        for text, span in zip(texts, spans):
            start = max(0.0, round(float(span["start"]) * scale, 2))
            end = min(duration, round(float(span["end"]) * scale + TAIL_PAD, 2))
            if end <= start:
                return None, "CẢNH BÁO: file mốc có câu dài 0 giây: không dùng file mốc."
            out.append({"text": text, "start": start, "end": end})
        for prev, nxt in zip(out, out[1:]):  # tránh chồng nhau do TAIL_PAD
            if prev["end"] > nxt["start"]:
                prev["end"] = nxt["start"]
        return out, f"Dùng mốc thời gian chính xác từ {item.times.name} ({len(out)} câu), không cần Whisper."
    except (OSError, ValueError, KeyError, TypeError) as e:
        return None, f"CẢNH BÁO: không đọc được {item.times.name} ({e}): chuyển sang cách căn khác."


def whisper_alignment(
    ctx: Context, audio: Path, texts: list[str], duration: float, fallback: list[dict[str, Any]]
) -> tuple[list[dict[str, Any]], list[str]]:
    """Căn mốc bằng Whisper. Lỗi hoặc khớp quá thấp thì giữ cách chia theo độ dài chữ (fallback)."""
    say = ctx.out
    try:
        import whisper_align as wa  # cùng thư mục với script này

        words = wa.transcribe_words(audio, ctx.whisper_model or wa.DEFAULT_MODEL, log=say, ffmpeg=ctx.ffmpeg)
        aligned = wa.align_sentences_to_words(texts, words, duration)
    except Exception as e:  # thiếu faster-whisper, lỗi mô hình... không làm hỏng cả bài
        say(f"CẢNH BÁO: không căn được bằng Whisper ({e}). Dùng cách chia theo độ dài chữ.")
        return fallback, []
    overall = wa.overall_score(aligned, texts)
    say(f"Whisper nghe được {len(words)} từ; khớp {overall:.0%} với transcript.")
    if overall < wa.MIN_OVERALL:
        say("CẢNH BÁO: khớp quá thấp (audio có đúng là bài này không?). Dùng cách chia theo độ dài chữ.")
        return fallback, []
    low = [
        f'Câu {n} ("{a["text"][:40]}") khớp {a["score"]:.0%}: nghe lại mốc thời gian.'
        for n, a in enumerate(aligned, start=1)
        if a["score"] < wa.LOW_SCORE
    ]
    return [{"text": a["text"], "start": a["start"], "end": a["end"]} for a in aligned], low


def process_item(item: Item, ctx: Context) -> Result:
    say = ctx.out
    lesson_id = item.lesson_id
    say(f'\n=== Bài "{lesson_id}" ===')
    tmp_mp3: Path | None = None
    try:
        check_id(lesson_id)
        if ctx.ffmpeg is None or ctx.ffprobe is None:
            raise LessonError(INSTALL_HINT.format(name="ffmpeg/ffprobe"))

        catalog = load_catalog(ctx.catalog_path)
        if lesson_id in catalog_ids(catalog) and not ctx.force:
            say("Bài đã có trong catalog, bỏ qua (dùng --force để thay thế).")
            return Result(lesson_id, "skipped", "đã có trong catalog")

        try:
            raw = item.text.read_text(encoding="utf-8-sig")
        except UnicodeDecodeError:
            raise LessonError(f"{item.text.name} không phải UTF-8. Hãy lưu lại file với mã hóa UTF-8.") from None
        header, transcript, header_warnings = parse_lesson_text(raw)
        meta, meta_warnings = resolve_meta(lesson_id, header, ctx.levels)
        for w in header_warnings + meta_warnings:
            say(w)

        transcript, sections = split_sections(transcript)
        pinyin: list[str] | None = None
        zh_vi: list[str] | None = None
        if meta.lang == "zh":
            # Bài tiếng Trung: mỗi dòng Hanzi là một câu; PINYIN và VI phải có cùng số dòng; không đếm từ theo khoảng trắng.
            texts, added = texts_from_zh_lines(transcript)
            if added:
                say(f"Lưu ý: đã thêm 。 cuối {len(added)} dòng không có dấu kết câu:")
                for line in added:
                    say(f"    {line}")
            if texts:
                pinyin, zh_vi = parse_zh_blocks(sections, len(texts))
        else:
            if "PINYIN" in sections:
                raise LessonError("Phần === PINYIN === chỉ dùng cho bài có dòng lang: zh trong phần đầu file.")
            cleaned, added = clean_transcript(transcript)
            if added:
                say(f"Lưu ý: đã thêm dấu chấm cuối {len(added)} dòng không có dấu kết câu:")
                for line in added:
                    say(f"    {line}")
            texts = split_sentences(cleaned)
            line_texts = texts_from_lines(transcript)
            vi_count = len([ln for ln in sections.get("VI", []) if ln.strip()])
            if vi_count and vi_count == len(line_texts) != len(texts):
                say(f"Lưu ý: bộ tách câu cho {len(texts)} câu nhưng file có {len(line_texts)} dòng khớp {vi_count} dòng dịch: dùng mỗi dòng là một câu.")
                texts = line_texts
        if not texts:
            raise LessonError("Transcript trống: không có câu nào.")
        say(f"Tách được {len(texts)} câu.")

        target = ctx.audio_dir / f"{lesson_id}.mp3"
        if target.exists() and not ctx.force:
            raise LessonError(f"{target} đã tồn tại. Dùng --force để ghi đè (file cũ được giữ thành .bak).")

        if ctx.dry_run:
            analysis_src = item.audio
            say("[CHẠY THỬ] Không chuyển audio; đo độ dài và quãng im lặng từ file gốc (số liệu chỉ để xem trước).")
        else:
            ctx.audio_dir.mkdir(parents=True, exist_ok=True)
            tmp_mp3 = ctx.audio_dir / f"{lesson_id}.tmp.mp3"
            say(f"Đang chuyển audio sang mono 48 kbps: {target.name} ...")
            convert_audio(ctx.ffmpeg, item.audio, tmp_mp3)
            analysis_src = tmp_mp3

        duration = round(probe_duration(ctx.ffprobe, analysis_src), 6)
        samples = decode_samples(ctx.ffmpeg, analysis_src)
        rms = frame_rms(samples, SAMPLE_RATE)
        silences = find_silences_from_rms(rms)
        lead, trail = edge_silence(rms)
        say(f"Độ dài {duration:.2f} giây; tìm thấy {len(silences)} quãng im lặng.")

        aligned = align_sentences(texts, duration, silences)
        low_confidence: list[str] = []
        exact, exact_note = exact_alignment(item, texts, duration)
        if exact_note:
            say(exact_note)
        if exact:
            aligned = exact
        elif ctx.whisper_model and meta.lang == "zh":
            say("Bài tiếng Trung: Whisper căn theo từ tiếng Anh nên không dùng; mốc chia theo số chữ. Hãy dùng file .times.json.")
        elif ctx.whisper_model:
            aligned, low_confidence = whisper_alignment(ctx, analysis_src, texts, duration, aligned)
        lesson = build_lesson(lesson_id, meta, duration, aligned, int(time.time() * 1000))
        if pinyin is not None:
            for sentence, text_py in zip(lesson["sentences"], pinyin):
                sentence["pinyin"] = text_py
            say(f"Đã gắn pinyin cho {len(pinyin)} câu.")
        if zh_vi is not None:
            vi, vi_note = zh_vi, None
        else:
            vi_lines = sections.get("VI", [])
            if meta.lang != "zh":
                vi_lines = strip_vi_labels(vi_lines, speaker_labels(transcript))
            vi, vi_note = parse_vi_lines(vi_lines, len(texts))
        if vi_note:
            say(vi_note)
        if vi:
            for sentence, text_vi in zip(lesson["sentences"], vi):
                sentence["subs"] = {"vi": text_vi}
            say(f"Đã gắn bản dịch tiếng Việt cho {len(vi)} câu.")
        if "VOCAB" in sections:
            vocab, vocab_notes = parse_vocab_lines(sections["VOCAB"])
            for note in vocab_notes:
                say(note)
            if vocab:
                lesson["vocab"] = vocab
                say(f"Đã gắn {len(vocab)} từ/cụm từ vựng.")
        errors = validate_lesson(lesson, ctx.levels)
        if errors:
            raise LessonError("Bài không hợp lệ:\n    - " + "\n    - ".join(errors))

        say("\n" + format_table(lesson["sentences"]))
        warnings = lesson_warnings(lesson["sentences"], duration, lead, trail, len(silences), meta.lang)
        warnings = low_confidence + warnings
        if warnings:
            say("\nCần kiểm tra:")
            for w in warnings:
                say(f"  ! {w}")

        if ctx.dry_run:
            say(f"\n[CHẠY THỬ] Kế hoạch (chưa ghi gì):")
            say(f"  - chuyển {item.audio.name} -> {target}")
            say(f"  - {'thay thế' if lesson_id in catalog_ids(catalog) else 'thêm'} bài vào {ctx.catalog_path}")
            if not ctx.keep_inbox:
                say(f"  - chuyển {item.audio.name} và {item.text.name} vào {ctx.inbox / 'done'}")
            return Result(lesson_id, "dry")

        # Ghi thật: audio trước, rồi index.json, rồi dọn inbox.
        if target.exists():
            shutil.copyfile(target, target.with_name(target.name + ".bak"))
        assert tmp_mp3 is not None
        os.replace(tmp_mp3, target)
        tmp_mp3 = None
        new_catalog, status = update_catalog(catalog, lesson, ctx.force)
        write_catalog(ctx.catalog_path, new_catalog)
        say(f"\nĐã {'thay thế' if status == 'replaced' else 'thêm'} bài vào {ctx.catalog_path} (bản sao lưu: index.json.bak).")
        if not ctx.keep_inbox:
            moved = move_to_done(item, ctx.inbox)
            say(f"Đã chuyển file gốc vào {moved[0].parent}.")
        return Result(lesson_id, "ok")
    except LessonError as e:
        say(f"LỖI: {e}")
        return Result(lesson_id, "failed", str(e))
    finally:
        if tmp_mp3 is not None:
            tmp_mp3.unlink(missing_ok=True)  # chỉ xóa file tạm do chính script tạo


# --------------------------------------------------------------------------------------------
# Chỉ chuyển audio (--audio-only)
# --------------------------------------------------------------------------------------------
def audio_by_stem(inbox: Path) -> dict[str, list[Path]]:
    """File audio ngay trong inbox/lessons (không đi vào thư mục done), nhóm theo tên không đuôi."""
    found: dict[str, list[Path]] = {}
    if inbox.is_dir():
        for p in sorted(inbox.iterdir()):
            if p.is_file() and p.suffix.lower() in AUDIO_EXTS:
                found.setdefault(p.stem, []).append(p)
    return found


def fmt_size(n: int) -> str:
    if n >= 1024 * 1024:
        return f"{n / (1024 * 1024):.2f} MB"
    return f"{n / 1024:.1f} KB"


def convert_to_catalog_audio(ctx: Context, src: Path, target: Path) -> None:
    """Chuyển src thành target (mono, 48 kbps) qua file tạm; target cũ được giữ thành .bak."""
    assert ctx.ffmpeg is not None
    ctx.audio_dir.mkdir(parents=True, exist_ok=True)
    tmp = target.with_name(target.stem + ".tmp.mp3")
    try:
        convert_audio(ctx.ffmpeg, src, tmp)
        if target.exists():
            shutil.copyfile(target, target.with_name(target.name + ".bak"))
        os.replace(tmp, target)
    finally:
        tmp.unlink(missing_ok=True)  # chỉ xóa file tạm do chính script tạo


def audio_only_item(stem: str, files: list[Path], ctx: Context) -> Result:
    say = ctx.out
    say(f'\n=== Audio "{stem}" ===')
    try:
        check_id(stem)
        if len(files) > 1:
            raise LessonError(f'Có nhiều file audio cùng tên ({", ".join(f.name for f in files)}).')
        src = files[0]
        target = ctx.audio_dir / f"{stem}.mp3"
        if target.exists() and not ctx.force:
            say(f"{target} đã tồn tại, bỏ qua (dùng --force để ghi đè).")
            return Result(stem, "skipped", "đã có file audio")
        assert ctx.ffprobe is not None
        duration = probe_duration(ctx.ffprobe, src)
        before = src.stat().st_size
        if ctx.dry_run:
            say(f"[CHẠY THỬ] {src.name}: {duration:.2f} giây, {fmt_size(before)}.")
            say(f"  - chuyển {src.name} -> {target}")
            if not ctx.keep_inbox:
                say(f"  - chuyển {src.name} vào {ctx.inbox / 'done'}")
            return Result(stem, "dry")
        say(f"Đang chuyển sang mono 48 kbps: {target.name} ...")
        convert_to_catalog_audio(ctx, src, target)
        say(f"Độ dài {duration:.2f} giây; dung lượng {fmt_size(before)} -> {fmt_size(target.stat().st_size)}.")
        if not ctx.keep_inbox:
            moved = move_files_to_done([src], ctx.inbox)
            say(f"Đã chuyển file gốc vào {moved[0].parent}.")
        return Result(stem, "ok")
    except LessonError as e:
        say(f"LỖI: {e}")
        return Result(stem, "failed", str(e))


def run_audio_only(ctx: Context, only_id: str | None) -> int:
    say = ctx.out
    if ctx.ffmpeg is None or ctx.ffprobe is None:
        missing = [n for n, p in (("ffmpeg", ctx.ffmpeg), ("ffprobe", ctx.ffprobe)) if p is None]
        say("LỖI: " + INSTALL_HINT.format(name=" và ".join(missing)))
        return 1
    if only_id:
        try:
            check_id(only_id)
        except LessonError as e:
            say(f"LỖI: {e}")
            return 1
    found = audio_by_stem(ctx.inbox)
    if only_id:
        if only_id not in found:
            say(f"LỖI: Không thấy file audio {only_id}.mp3/.m4a/.wav trong {ctx.inbox}.")
            return 1
        found = {only_id: found[only_id]}
    if not found:
        say(f"Không có file audio nào trong {ctx.inbox}.")
        return 0
    results = [audio_only_item(stem, files, ctx) for stem, files in found.items()]
    counts = {k: sum(1 for r in results if r.status == k) for k in ("ok", "dry", "skipped", "failed")}
    say(
        f"\nTổng kết: {counts['ok']} file đã chuyển, {counts['dry']} chạy thử, "
        f"{counts['skipped']} bỏ qua, {counts['failed']} lỗi."
    )
    return 1 if counts["failed"] else 0


# --------------------------------------------------------------------------------------------
# Nhận bài đã xuất từ màn Review (--import-json)
# --------------------------------------------------------------------------------------------
class LessonExistsError(LessonError):
    """Bài đã có trong catalog và chưa dùng --force."""


def parse_import_text(text: str) -> dict[str, Any]:
    try:
        data = json.loads(text.lstrip("\ufeff"))
    except json.JSONDecodeError as e:
        raise LessonError(f"Nội dung không phải JSON hợp lệ: {e}") from None
    if not isinstance(data, dict):
        raise LessonError("Cần đúng MỘT bài (một đối tượng JSON), không phải danh sách hay giá trị khác.")
    return data


def import_lesson(lesson: dict[str, Any], ctx: Context) -> dict[str, Any]:
    """Nạp một bài đã xuất: kiểm tra, chuyển audio gốc (nếu có), thêm vào catalog, dọn inbox.

    Trả về {"id", "action": "added" | "replaced" | "dry", "audio"}; ném LessonError khi lỗi.
    """
    say = ctx.out
    lesson = {k: v for k, v in lesson.items() if k != "topic"}  # khóa cũ, không còn dùng
    lesson_id = lesson.get("id")
    if not isinstance(lesson_id, str):
        raise LessonError("Bài không hợp lệ:\n    - thiếu id.")
    check_id(lesson_id)
    errors = validate_lesson(lesson, ctx.levels)
    expected_audio = f"lessons/voa/{lesson_id}.mp3"
    if lesson.get("audioUrl") != expected_audio and _text(lesson.get("audioUrl")):
        errors.append(f'audioUrl phải là "{expected_audio}" (khớp với mã bài).')
    if errors:
        raise LessonError("Bài không hợp lệ:\n    - " + "\n    - ".join(errors))

    catalog = load_catalog(ctx.catalog_path)
    if lesson_id in catalog_ids(catalog) and not ctx.force:
        raise LessonExistsError(f'Bài "{lesson_id}" đã có trong danh mục. Dùng --force (hoặc "Thay bài cũ") để thay thế.')

    raws = audio_by_stem(ctx.inbox).get(lesson_id, [])
    if len(raws) > 1:
        raise LessonError(f'Có nhiều file audio cùng tên ({", ".join(f.name for f in raws)}) trong {ctx.inbox}.')
    target = ctx.audio_dir / f"{lesson_id}.mp3"
    if not raws and not target.exists():
        raise LessonError(
            f"Không tìm thấy file audio. Đặt file gốc vào inbox/lessons/{lesson_id}.mp3 (tên file = mã bài) rồi thử lại."
        )
    if raws:
        if ctx.ffmpeg is None:
            raise LessonError(INSTALL_HINT.format(name="ffmpeg"))
        if target.exists() and not ctx.force:
            raise LessonError(f"{target} đã tồn tại. Dùng --force để ghi đè (file cũ được giữ thành .bak).")

    action = "replaced" if lesson_id in catalog_ids(catalog) else "added"
    if ctx.dry_run:
        say("[CHẠY THỬ] Kế hoạch (chưa ghi gì):")
        if raws:
            say(f"  - chuyển {raws[0].name} -> {target}")
        else:
            say(f"  - dùng lại {target}")
        say(f"  - {'thay thế' if action == 'replaced' else 'thêm'} bài vào {ctx.catalog_path}")
        return {"id": lesson_id, "action": "dry", "audio": expected_audio}

    if raws:
        say(f"Đang chuyển audio sang mono 48 kbps: {target.name} ...")
        convert_to_catalog_audio(ctx, raws[0], target)
    else:
        say(f"Dùng lại audio đã chuyển: {target}")
    new_catalog, status = update_catalog(catalog, lesson, ctx.force)
    write_catalog(ctx.catalog_path, new_catalog)
    say(f"Đã {'thay thế' if status == 'replaced' else 'thêm'} bài vào {ctx.catalog_path} (bản sao lưu: index.json.bak).")
    if raws and not ctx.keep_inbox:
        moved = move_files_to_done(raws, ctx.inbox)
        say(f"Đã chuyển file gốc vào {moved[0].parent}.")
    return {"id": lesson_id, "action": status, "audio": expected_audio}


def run_import(ctx: Context, source: str, stdin_bytes: Any = None) -> int:
    """--import-json: nhật ký ra ctx.out (stderr); dòng cuối của stdout là JSON kết quả."""
    try:
        if source == "-":
            data = (stdin_bytes() if stdin_bytes else sys.stdin.buffer.read())
        else:
            try:
                data = Path(source).read_bytes()
            except OSError as e:
                raise LessonError(f"Không đọc được {source}: {e.strerror or e}") from None
        try:
            text = data.decode("utf-8-sig")
        except UnicodeDecodeError:
            raise LessonError("Nội dung không phải UTF-8.") from None
        result = import_lesson(parse_import_text(text), ctx)
        payload: dict[str, Any] = {"ok": True, **result}
        code = 0
    except LessonExistsError as e:
        ctx.out(f"LỖI: {e}")
        payload, code = {"ok": False, "error": str(e), "exists": True}, 1
    except LessonError as e:
        ctx.out(f"LỖI: {e}")
        payload, code = {"ok": False, "error": str(e)}, 1
    print(json.dumps(payload, ensure_ascii=True), flush=True)
    return code


def delete_lesson(lesson_id: str, ctx: Context) -> dict[str, Any]:
    """Bỏ một bài khỏi catalog. File mp3 không bị xóa: được chuyển vào inbox/lessons/done/ (trừ khi bài khác còn dùng).

    Trả về {"id", "action": "deleted" | "dry", "audio"}; ném LessonError khi lỗi.
    """
    say = ctx.out
    check_id(lesson_id)
    catalog = load_catalog(ctx.catalog_path)
    lessons = catalog["lessons"]
    found = [x for x in lessons if isinstance(x, dict) and x.get("id") == lesson_id]
    if not found:
        raise LessonError(f'Không có bài "{lesson_id}" trong danh mục.')
    audio_url = found[0].get("audioUrl")
    rest = [x for x in lessons if x is not found[0]]
    shared = any(isinstance(x, dict) and x.get("audioUrl") == audio_url for x in rest)
    target = ctx.audio_dir / f"{lesson_id}.mp3"
    move_audio = target.exists() and not shared and audio_url == f"lessons/voa/{lesson_id}.mp3"
    if ctx.dry_run:
        say("[CHẠY THỬ] Kế hoạch (chưa ghi gì):")
        say(f"  - bỏ bài khỏi {ctx.catalog_path}")
        if move_audio:
            say(f"  - chuyển {target} vào {ctx.inbox / 'done'}")
        return {"id": lesson_id, "action": "dry", "audio": audio_url or ""}
    write_catalog(ctx.catalog_path, {**catalog, "lessons": rest})
    say(f"Đã bỏ bài {lesson_id} khỏi {ctx.catalog_path} (bản sao lưu: index.json.bak).")
    if move_audio:
        moved = move_files_to_done([target], ctx.inbox)
        say(f"Đã chuyển {target.name} vào {moved[0].parent} (không xóa hẳn).")
    return {"id": lesson_id, "action": "deleted", "audio": audio_url or ""}


MOVE_TARGETS = ("top", "bottom", "up", "down")


def move_lesson(lesson_id: str, to: str, ctx: Context) -> dict[str, Any]:
    """Đổi chỗ một bài trong thư mục của nó: lên đầu, xuống cuối, hoặc một bước lên / xuống.

    Thứ tự hiện trong app là thứ tự trong danh mục, tính trong cùng thư mục và cùng cấp độ (app gom bài theo cấp độ); nếu
    nhóm đó có bài mang "order" thì "order" của cả nhóm được đánh lại 1..n theo thứ tự mới (app ưu tiên "order").
    Trả về {"id", "action": "moved" | "unchanged" | "dry", "folder"}; ném LessonError khi lỗi.
    """
    check_id(lesson_id)
    if to not in MOVE_TARGETS:
        raise LessonError(f'"to" phải là một trong {", ".join(MOVE_TARGETS)}.')
    catalog = load_catalog(ctx.catalog_path)
    lessons = list(catalog["lessons"])
    at = next((i for i, x in enumerate(lessons) if isinstance(x, dict) and x.get("id") == lesson_id), None)
    if at is None:
        raise LessonError(f'Không có bài "{lesson_id}" trong danh mục.')
    target = lessons[at]
    folder = folder_of(target)
    same = [i for i, x in enumerate(lessons) if isinstance(x, dict) and folder_of(x).casefold() == folder.casefold() and x.get("level") == target.get("level")]
    members = [lessons[i] for i in same]
    pos = members.index(target)
    rest = [x for x in members if x is not target]
    if to == "top":
        new = [target, *rest]
    elif to == "bottom":
        new = [*rest, target]
    else:
        k = pos - 1 if to == "up" else pos + 1
        k = min(max(k, 0), len(members) - 1)
        new = list(rest)
        new.insert(k, target)
    if new == members:
        return {"id": lesson_id, "action": "unchanged", "folder": folder}
    if any("order" in x for x in new):
        new = [{**x, "order": n} for n, x in enumerate(new, 1)]
    for i, x in zip(same, new):
        lessons[i] = x
    if ctx.dry_run:
        ctx.out(f"[CHẠY THỬ] Chuyển bài {lesson_id} ({to}) trong thư mục {folder} (chưa ghi gì).")
        return {"id": lesson_id, "action": "dry", "folder": folder}
    write_catalog(ctx.catalog_path, {**catalog, "lessons": lessons})
    ctx.out(f"Đã chuyển bài {lesson_id} ({to}) trong thư mục {folder} (bản sao lưu: .bak).")
    return {"id": lesson_id, "action": "moved", "folder": folder}


def lock_hash(salt: str, password: str) -> str:
    """sha256 hex của salt + mật khẩu (UTF-8); giống hashPassword trong src/lib/folders.ts."""
    return hashlib.sha256((salt + password).encode("utf-8")).hexdigest()


def set_folder(payload: Any, ctx: Context) -> dict[str, Any]:
    """Đặt hoặc bỏ mật khẩu của một thư mục trong index.json ("folders"). payload: {"name": str, "password": str | None}.

    Mật khẩu chỉ là khóa mềm (index.json và audio vẫn công khai); chỉ lưu muối và mã băm.
    Trả về {"name", "locked", "action"}; ném LessonError khi lỗi.
    """
    if not isinstance(payload, dict):
        raise LessonError('Cần một đối tượng {"name": ..., "password": ...}.')
    name = clean_folder_name(payload.get("name"))
    if name is None:
        raise LessonError(f"Tên thư mục phải từ 1 đến {MAX_FOLDER_NAME} ký tự.")
    swap_with = payload.get("swap_with")
    if "swap_with" in payload and clean_folder_name(swap_with) is None:
        raise LessonError('"swap_with" phải là tên một thư mục.')
    # chỉ {"hidden": ...} hoặc {"swap_with": ...} thì không đụng tới mật khẩu
    change_lock = "password" in payload or not ("hidden" in payload or "swap_with" in payload)
    password = payload.get("password")
    if change_lock and password is not None and not (isinstance(password, str) and password):
        raise LessonError("Mật khẩu phải là chuỗi không rỗng (hoặc null để bỏ mật khẩu).")
    hidden = payload.get("hidden")
    if "hidden" in payload and not isinstance(hidden, bool):
        raise LessonError('"hidden" phải là true hoặc false.')
    catalog = load_catalog(ctx.catalog_path)
    raw = catalog.get("folders")
    folders = [dict(f) for f in raw if isinstance(f, dict)] if isinstance(raw, list) else []
    entry = next((f for f in folders if isinstance(f.get("name"), str) and f["name"].casefold() == name.casefold()), None)
    if entry is None:
        entry = {"name": name}
        folders.append(entry)
    action = "unchanged"
    if change_lock:
        if password is None:
            entry.pop("lock", None)
            action = "unlocked"
        else:
            salt = secrets.token_hex(8)
            entry["lock"] = {"salt": salt, "hash": lock_hash(salt, password)}
            action = "locked"
    if "hidden" in payload:
        if hidden:
            entry["hidden"] = True
        else:
            entry.pop("hidden", None)
        action = "hidden" if hidden else "shown"
    if "swap_with" in payload:
        # Đổi chỗ hai thư mục trong danh sách: thứ tự của "folders" là thứ tự hiện trong app.
        for lesson in catalog["lessons"]:
            if isinstance(lesson, dict) and folder_of(lesson) and not any(f.get("name", "").casefold() == folder_of(lesson).casefold() for f in folders):
                folders.append({"name": folder_of(lesson)})
        other = clean_folder_name(swap_with)
        i = next(n for n, f in enumerate(folders) if f is entry)
        j = next((n for n, f in enumerate(folders) if f.get("name", "").casefold() == (other or "").casefold()), None)
        if j is None:
            raise LessonError(f"Không thấy thư mục {other}.")
        folders[i], folders[j] = folders[j], folders[i]
        action = "moved"
    locked = "lock" in entry
    if ctx.dry_run:
        ctx.out(f"[CHẠY THỬ] Thư mục {entry['name']}: {action} (chưa ghi gì).")
        return {"name": entry["name"], "locked": locked, "hidden": bool(entry.get("hidden")), "action": "dry"}
    write_catalog(ctx.catalog_path, {**catalog, "folders": folders})
    ctx.out(f"Đã cập nhật thư mục {entry['name']} trong {ctx.catalog_path} (bản sao lưu: index.json.bak).")
    return {"name": entry["name"], "locked": locked, "hidden": bool(entry.get("hidden")), "action": action}


def run_split_catalog(ctx: Context) -> int:
    """--split-catalog: chuyển index.json dạng một file sang dạng mỗi thư mục một file (chạy một lần; chạy lại vẫn an toàn)."""
    try:
        catalog = load_catalog(ctx.catalog_path)
        index, files = split_catalog(catalog)
        for file, content in files.items():
            ctx.out(f"  - {file}: {len(content['lessons'])} bài")
        if ctx.dry_run:
            ctx.out("[CHẠY THỬ] Chưa ghi gì.")
            return 0
        write_catalog(ctx.catalog_path, {**catalog, SPLIT_KEY: True})
        ctx.out(f"Đã chia {len(catalog['lessons'])} bài vào {len(files)} file thư mục cạnh {ctx.catalog_path}.")
        return 0
    except LessonError as e:
        ctx.out(f"LỖI: {e}")
        return 1


def run_set_folder(ctx: Context, source: str, stdin_bytes: Any = None) -> int:
    """--set-folder: JSON {"name", "password"} từ file hoặc stdin ("-"); dòng cuối của stdout là JSON kết quả."""
    try:
        if source == "-":
            data = stdin_bytes() if stdin_bytes else sys.stdin.buffer.read()
        else:
            try:
                data = Path(source).read_bytes()
            except OSError as e:
                raise LessonError(f"Không đọc được {source}: {e.strerror or e}") from None
        try:
            payload = json.loads(data.decode("utf-8-sig"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise LessonError("Nội dung không phải JSON UTF-8 hợp lệ.") from None
        result = {"ok": True, **set_folder(payload, ctx)}
        code = 0
    except LessonError as e:
        ctx.out(f"LỖI: {e}")
        result, code = {"ok": False, "error": str(e)}, 1
    print(json.dumps(result, ensure_ascii=True), flush=True)
    return code


def run_delete(ctx: Context, lesson_id: str) -> int:
    """--delete-lesson: nhật ký ra ctx.out (stderr); dòng cuối của stdout là JSON kết quả."""
    try:
        payload: dict[str, Any] = {"ok": True, **delete_lesson(lesson_id, ctx)}
        code = 0
    except LessonError as e:
        ctx.out(f"LỖI: {e}")
        payload, code = {"ok": False, "error": str(e)}, 1
    print(json.dumps(payload, ensure_ascii=True), flush=True)
    return code


def run_move(ctx: Context, lesson_id: str, to: str) -> int:
    """--move-lesson: nhật ký ra ctx.out (stderr); dòng cuối của stdout là JSON kết quả."""
    try:
        payload: dict[str, Any] = {"ok": True, **move_lesson(lesson_id, to, ctx)}
        code = 0
    except LessonError as e:
        ctx.out(f"LỖI: {e}")
        payload, code = {"ok": False, "error": str(e)}, 1
    print(json.dumps(payload, ensure_ascii=True), flush=True)
    return code


NEXT_STEPS = "Nghe thử từng câu; sửa mốc thời gian trong public/lessons/index.json nếu lệch; chạy npm run build và npm test."


def run(ctx: Context, only_id: str | None) -> int:
    say = ctx.out
    if ctx.ffmpeg is None or ctx.ffprobe is None:
        missing = [n for n, p in (("ffmpeg", ctx.ffmpeg), ("ffprobe", ctx.ffprobe)) if p is None]
        say("LỖI: " + INSTALL_HINT.format(name=" và ".join(missing)))
        return 1
    say(f"ffmpeg: {ctx.ffmpeg}")
    if only_id:
        try:
            check_id(only_id)
        except LessonError as e:
            say(f"LỖI: {e}")
            return 1
    items, notes = discover(ctx.inbox, only_id)
    for n in notes:
        say(n)
    if not items:
        say("Không có bài nào để xử lý.")
        return 1 if only_id else 0

    results = [process_item(item, ctx) for item in items]
    failed = [r for r in results if r.status == "failed"]
    done = [r for r in results if r.status == "ok"]
    dry = [r for r in results if r.status == "dry"]
    skipped = [r for r in results if r.status == "skipped"]
    say(
        f"\nTổng kết: {len(done)} bài đã nạp, {len(dry)} bài chạy thử, "
        f"{len(skipped)} bài bỏ qua, {len(failed)} bài lỗi."
    )
    if dry:
        say("Chạy lại không có --dry-run để ghi thật.")
    if done:
        say("\nBước tiếp theo: " + NEXT_STEPS)
    return 1 if failed else 0


def main(argv: list[str] | None = None) -> int:
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure:
            reconfigure(encoding="utf-8", errors="replace")  # console Windows không phải lúc nào cũng UTF-8
    parser = argparse.ArgumentParser(
        description="Nạp bài học có sẵn từ inbox/lessons/<id>.(mp3|m4a|wav) + <id>.txt vào public/lessons/index.json.",
    )
    parser.add_argument("--id", dest="only_id", help="chỉ xử lý bài có mã này")
    parser.add_argument("--force", action="store_true", help="thay thế bài đã có cùng id (và ghi đè mp3 đã có)")
    parser.add_argument("--dry-run", action="store_true", help="chạy thử: in kế hoạch và bảng câu, không ghi gì")
    parser.add_argument("--keep-inbox", action="store_true", help="không chuyển file gốc sang inbox/lessons/done/")
    parser.add_argument(
        "--whisper", nargs="?", const="small.en", metavar="MODEL",
        help="căn mốc thời gian từng câu bằng Whisper (pip install faster-whisper); MODEL mặc định small.en",
    )
    parser.add_argument("--audio-only", action="store_true", help="chỉ chuyển audio inbox/lessons -> public/lessons/voa (không cần .txt)")
    parser.add_argument("--import-json", metavar="FILE", help='nhận một bài đã xuất từ màn Review ("-" = stdin) và thêm vào index.json')
    parser.add_argument("--delete-lesson", metavar="ID", help="bỏ bài có mã này khỏi index.json (mp3 được chuyển vào inbox/lessons/done/, không xóa hẳn)")
    parser.add_argument("--move-lesson", metavar="ID", help="đổi chỗ bài có mã này trong thư mục của nó (kèm --to top|bottom|up|down)")
    parser.add_argument("--to", choices=MOVE_TARGETS, help="chỗ đến của --move-lesson")
    parser.add_argument("--set-folder", metavar="FILE", help='đặt/bỏ mật khẩu thư mục từ JSON {"name", "password"} ("-" = stdin; password null = bỏ)')
    parser.add_argument("--split-catalog", action="store_true", help="chuyển danh mục sang dạng mỗi thư mục một file JSON (tên file lấy theo tên thư mục)")
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parent, help=argparse.SUPPRESS)
    parser.add_argument("--catalog", type=Path, help="đường dẫn index.json khác (mặc định: public/lessons/index.json)")
    args = parser.parse_args(argv)

    if args.audio_only and args.import_json is not None:
        parser.error("--audio-only và --import-json không dùng cùng lúc.")
    if args.delete_lesson is not None and (args.audio_only or args.import_json is not None):
        parser.error("--delete-lesson không dùng cùng --audio-only hoặc --import-json.")
    if args.set_folder is not None and (args.audio_only or args.import_json is not None or args.delete_lesson is not None):
        parser.error("--set-folder không dùng cùng các chế độ khác.")
    if args.move_lesson is not None and (args.to is None or args.audio_only or args.import_json is not None or args.delete_lesson is not None or args.set_folder is not None):
        parser.error("--move-lesson cần --to và không dùng cùng các chế độ khác.")
    root: Path = args.root.resolve()
    moving = args.move_lesson is not None
    deleting = args.delete_lesson is not None
    setting_folder = args.set_folder is not None
    importing = args.import_json is not None or deleting or setting_folder or moving
    ctx = Context(
        root=root,
        catalog_path=(args.catalog or root / "public" / "lessons" / "index.json").resolve(),
        ffmpeg=find_tool("ffmpeg"),
        ffprobe=find_tool("ffprobe"),
        levels=load_levels(root),
        force=args.force,
        dry_run=args.dry_run,
        keep_inbox=args.keep_inbox,
        whisper_model=args.whisper,
        # --import-json: stdout chỉ dành cho dòng JSON kết quả, nhật ký đi vào stderr.
        out=(lambda line: print(line, file=sys.stderr, flush=True)) if importing else print,
    )
    if args.split_catalog:
        return run_split_catalog(ctx)
    if setting_folder:
        return run_set_folder(ctx, args.set_folder)
    if moving:
        return run_move(ctx, args.move_lesson, args.to)
    if deleting:
        return run_delete(ctx, args.delete_lesson)
    if importing:
        return run_import(ctx, args.import_json)
    if args.audio_only:
        return run_audio_only(ctx, args.only_id)
    return run(ctx, args.only_id)


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Đổi tên audio YouTube trong inbox/lessons thành mã bài hợp lệ (a-z, 0-9, gạch ngang).

    python rename_inbox.py          # xem trước
    python rename_inbox.py --apply  # đổi tên thật

Ví dụ: "IMPROVE VOCABULARY ｜ A1 3-MINUTE STORY ｜ Emotions & Feelings.mp3" -> a1-emotions-feelings.mp3
Phần sau dấu "+" trong tên (chủ điểm ngữ pháp) được bỏ cho ngắn. File đã có tên hợp lệ không bị đụng tới.
"""
import re
import sys
from pathlib import Path

INBOX = Path(__file__).resolve().parent / "inbox" / "lessons"
VALID = re.compile(r"^[a-z0-9-]+$")


def new_name(stem: str) -> str:
    title = re.split(r"[｜|]", stem)[-1]
    title = title.split("+")[0]
    slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
    return f"a1-{slug}"


def main() -> int:
    apply = "--apply" in sys.argv
    for f in sorted(INBOX.glob("*.mp3")):
        if VALID.match(f.stem):
            continue
        target = f.with_name(new_name(f.stem) + f.suffix)
        if target.exists():
            print(f"BỎ QUA (đã có {target.name}): {f.name}")
            continue
        print(f"{f.name}\n   -> {target.name}")
        if apply:
            f.rename(target)
    if not apply:
        print("\n(Xem trước. Thêm --apply để đổi tên thật.)")
    return 0


if __name__ == "__main__":
    sys.exit(main())

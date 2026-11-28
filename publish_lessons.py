#!/usr/bin/env python3
"""Đưa bài mới lên web: build + test, git add/commit, git push (Cloudflare tự đăng lại).

    python publish_lessons.py            # xem thay đổi, hỏi xác nhận rồi mới commit + push
    python publish_lessons.py --yes      # không hỏi
    python publish_lessons.py --no-check # bỏ qua npm run build / npm test

Chỉ thêm public/lessons (danh mục + audio). File khác đang sửa dở trong repo không bị đụng tới.
"""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def run(cmd: list[str], check: bool = True) -> subprocess.CompletedProcess[str]:
    exe = shutil.which(cmd[0]) or cmd[0]  # Windows: npm.cmd
    return subprocess.run([exe, *cmd[1:]], cwd=ROOT, text=True, encoding="utf-8", capture_output=True, check=check)


def catalog_ids(text: str) -> set[str]:
    try:
        return {l["id"] for l in json.loads(text).get("lessons", [])}
    except (ValueError, AttributeError, KeyError):
        return set()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--yes", action="store_true", help="không hỏi xác nhận")
    ap.add_argument("--no-check", action="store_true", help="bỏ qua npm run build và npm test")
    args = ap.parse_args()

    status = run(["git", "status", "--porcelain", "--", "public/lessons"]).stdout.strip()
    if not status:
        print("Không có bài mới hay thay đổi trong public/lessons.")
        return 0
    print("Thay đổi sẽ được đưa lên:\n" + status)

    old = run(["git", "show", "HEAD:public/lessons/index.json"], check=False).stdout
    new = (ROOT / "public/lessons/index.json").read_text(encoding="utf-8")
    added = sorted(catalog_ids(new) - catalog_ids(old))
    if added:
        print("\nBài mới: " + ", ".join(added))

    if not args.no_check:
        for cmd in (["npm", "run", "build"], ["npm", "test"]):
            print(f"\n$ {' '.join(cmd)}")
            r = run(cmd, check=False)
            if r.returncode != 0:
                print((r.stdout + r.stderr)[-1500:])
                print(f"\nDỪNG: {' '.join(cmd)} lỗi, chưa commit gì.")
                return 1

    if not args.yes and input("\nCommit và push? [y/N] ").strip().lower() != "y":
        print("Đã hủy, chưa commit gì.")
        return 0

    msg = "Thêm bài: " + ", ".join(added) if added else "Cập nhật bài học"
    run(["git", "add", "public/lessons"])
    run(["git", "commit", "-m", msg])
    push = run(["git", "push"], check=False)
    print(push.stdout + push.stderr)
    if push.returncode != 0:
        print("git push lỗi: commit đã tạo trên máy, chạy lại `git push` sau khi sửa lỗi mạng/đăng nhập.")
        return 1
    print("Đã push. Cloudflare sẽ tự đăng lại sau ít phút.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

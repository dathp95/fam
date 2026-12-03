"""Prepare background music for the cinema mode.

Reads the mp3 files of inbox/music (downloaded from Pixabay Music), cuts each to at most MAX_SECONDS, makes
them quiet (so they sit under the lesson voice) and writes public/music/music-NN.mp3 plus public/music/index.json.

    python process_music.py            # process everything in inbox/music
    python process_music.py --dry-run  # only show the plan

Needs ffmpeg and ffprobe on PATH.
"""

import json
import re
import subprocess
import sys
from pathlib import Path

INBOX = Path('inbox/music')
OUT = Path('public/music')
MAX_SECONDS = 150
TARGET_LUFS = -32  # lessons measure about -18 to -21 LUFS (a few quieter): the music sits roughly 12 dB under the voice
BITRATE = '48k'
CREDIT = 'Pixabay Content License'


def credit_of(stem: str) -> str:
    """Pixabay names files `author-title-id`: the author is the first part."""
    author = re.split(r'[-]', stem, maxsplit=1)[0].replace('_', ' ').strip()
    return f'{CREDIT} · {author}' if author else CREDIT


def entry_of(number: int, stem: str) -> dict:
    return {'id': f'music-{number:02d}', 'title': f'Instrumental {number:02d}', 'file': f'music-{number:02d}.mp3', 'credit': credit_of(stem)}


def cut_length(duration: float) -> float:
    return min(duration, float(MAX_SECONDS))


def filter_for(length: float) -> str:
    fade_out = max(length - 3, 0)
    return f'loudnorm=I={TARGET_LUFS}:TP=-3:LRA=11,afade=t=in:d=1,afade=t=out:st={fade_out:.2f}:d=3'


def duration_of(path: Path) -> float:
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(path)], capture_output=True, text=True, check=True)
    return float(out.stdout.strip())


def main(argv: list[str]) -> int:
    dry = '--dry-run' in argv
    files = sorted(INBOX.glob('*.mp3'))
    if not files:
        print(f'No mp3 files in {INBOX}')
        return 1
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = []
    for number, src in enumerate(files, start=1):
        entry = entry_of(number, src.stem)
        length = cut_length(duration_of(src))
        print(f'{src.name} -> {entry["file"]} ({length:.0f}s)')
        if not dry:
            subprocess.run(
                ['ffmpeg', '-y', '-v', 'error', '-i', str(src), '-t', f'{length:.2f}', '-af', filter_for(length), '-ac', '2', '-b:a', BITRATE, '-map_metadata', '-1', str(OUT / entry['file'])],
                check=True,
            )
        manifest.append(entry)
    if not dry:
        (OUT / 'index.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'{len(manifest)} tracks' + (' (dry run)' if dry else ''))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))

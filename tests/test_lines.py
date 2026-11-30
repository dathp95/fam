import subprocess
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import process_lesson as p  # noqa: E402


class LinesTests(unittest.TestCase):
    def test_continuation_and_comma_lines_stay_open(self):
        text = "My town is quite big\nwith many places to go.\nThe people are friendly,\nand there is a park.\nI am happy"
        self.assertEqual(
            p.texts_from_lines(text),
            ["My town is quite big", "with many places to go.", "The people are friendly,", "and there is a park.", "I am happy."],
        )

    def test_one_line_one_sentence(self):
        self.assertEqual(len(p.texts_from_lines("Hi.\n\nHello there.\n")), 2)


class AudioDecodeTests(unittest.TestCase):
    def test_ffmpeg_decode_length(self):
        import shutil

        import whisper_align as wa

        ff = shutil.which("ffmpeg")
        if not ff:
            self.skipTest("không có ffmpeg")
        import tempfile

        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / "t.mp3"
            subprocess.run([ff, "-v", "error", "-f", "lavfi", "-i", "sine=duration=2", "-y", str(f)], check=True)
            arr = wa.load_audio_ffmpeg(f, ff)
            self.assertAlmostEqual(len(arr) / 16000, 2.0, delta=0.15)


if __name__ == "__main__":
    unittest.main()


class ExactAlignmentTests(unittest.TestCase):
    def _item(self, tmp, payload):
        import json

        f = Path(tmp) / "x.times.json"
        f.write_text(json.dumps(payload), encoding="utf-8")
        return p.Item("x", Path(tmp) / "x.mp3", Path(tmp) / "x.txt", f)

    def test_uses_times_and_scales_to_real_duration(self):
        import tempfile

        with tempfile.TemporaryDirectory() as d:
            item = self._item(d, {"total": 10.0, "sentences": [{"start": 0, "end": 2}, {"start": 3, "end": 5}]})
            out, note = p.exact_alignment(item, ["A.", "B."], 10.1)
            self.assertIsNotNone(out)
            self.assertAlmostEqual(out[1]["start"], 3.03, places=2)
            self.assertLessEqual(out[0]["end"], out[1]["start"])

    def test_rejects_count_or_duration_mismatch(self):
        import tempfile

        with tempfile.TemporaryDirectory() as d:
            item = self._item(d, {"total": 10.0, "sentences": [{"start": 0, "end": 2}]})
            self.assertIsNone(p.exact_alignment(item, ["A.", "B."], 10.0)[0])
            item = self._item(d, {"total": 10.0, "sentences": [{"start": 0, "end": 2}, {"start": 3, "end": 5}]})
            self.assertIsNone(p.exact_alignment(item, ["A.", "B."], 20.0)[0])

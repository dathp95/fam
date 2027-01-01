import os
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


@unittest.skipUnless((ROOT / "publish_lessons.py").exists(), "publish_lessons.py là công cụ cục bộ (nằm trong .gitignore)")
class PublishOutputTests(unittest.TestCase):
    def test_vietnamese_output_works_when_stdout_is_a_pipe_with_a_legacy_encoding(self):
        """Lỗi đã gặp: công cụ đăng bài chạy publish_lessons qua pipe (cp1252) và print tiếng Việt bị UnicodeEncodeError."""
        env = {**os.environ, "PYTHONIOENCODING": "cp1252", "PYTHONUTF8": "0"}
        code = "import publish_lessons as p; p.use_utf8_output(); print('Thay đổi sẽ được đưa lên')"
        r = subprocess.run([sys.executable, "-c", code], cwd=ROOT, env=env, capture_output=True)
        self.assertEqual(r.returncode, 0, r.stderr.decode("utf-8", "replace"))
        self.assertIn("Thay đổi".encode("utf-8"), r.stdout)

    def test_main_switches_output_to_utf8_first(self):
        src = (ROOT / "publish_lessons.py").read_text(encoding="utf-8")
        self.assertIn("use_utf8_output()", src.split("def main()", 1)[1].split("ap = ", 1)[0])


if __name__ == "__main__":
    unittest.main()

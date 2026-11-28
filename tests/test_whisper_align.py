import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import whisper_align as wa  # noqa: E402


def make_words(texts, start=0.5, per_word=0.3, gap=0.5):
    """Giả lập Whisper: mỗi từ per_word giây, giữa các câu có khoảng lặng gap. Trả về (words, thật)."""
    words, truth, t = [], [], start
    for text in texts:
        s = t
        for tok in text.split():
            words.append((tok, t, t + per_word))
            t += per_word
        truth.append((s, t))
        t += gap
    return words, truth


TEXTS = [
    "Hi, I am Becky.",
    "I am a 25-year-old girl who lives in a small city.",
    "At 6:00 am, I wake up.",
    "I go to the bathroom and brush my teeth.",
]


class AlignTests(unittest.TestCase):
    def test_exact_words(self):
        words, truth = make_words(TEXTS, gap=wa.LEAD_PAD + wa.TAIL_PAD + 0.4)  # silence wide enough for both pads
        out = wa.align_sentences_to_words(TEXTS, words, duration=40)
        for a, (s, e) in zip(out, truth):
            self.assertAlmostEqual(a["start"], s - wa.LEAD_PAD, places=1)
            self.assertAlmostEqual(a["end"], e + wa.TAIL_PAD, places=1)
            self.assertEqual(a["score"], 1.0)

    def test_narrow_gap_is_split_in_the_middle(self):
        words, truth = make_words(TEXTS, gap=0.4)  # narrower than LEAD_PAD + TAIL_PAD
        out = wa.align_sentences_to_words(TEXTS, words, duration=40)
        for a, b in zip(out, out[1:]):
            self.assertEqual(a["end"], b["start"])  # no overlap, no hole
        for k in range(len(TEXTS) - 1):
            self.assertAlmostEqual(out[k]["end"], truth[k][1] + 0.2, places=1)  # middle of the 0.4 s gap

    def test_whisper_mishears_some_words(self):
        words, truth = make_words(TEXTS)
        words = [("beggy" if w[0] == "Becky." else w[0], w[1], w[2]) for w in words]
        words = [w for w in words if w[0] not in ("brush", "my")]  # nghe thiếu
        out = wa.align_sentences_to_words(TEXTS, words, duration=40)
        self.assertLess(out[0]["score"], 1.0)
        self.assertGreater(out[0]["score"], 0.5)
        for a, (s, e) in zip(out, truth):
            self.assertLess(abs(a["start"] - s), 0.5)
            self.assertLess(abs(a["end"] - e), 1.0)

    def test_sentence_with_no_match_is_interpolated(self):
        words, truth = make_words(TEXTS)
        keep = [w for w in words if not (truth[1][0] - 0.01 <= w[1] < truth[1][1] - 0.01)]
        out = wa.align_sentences_to_words(TEXTS, keep, duration=40)
        self.assertEqual(out[1]["score"], 0.0)
        self.assertGreaterEqual(out[1]["start"], out[0]["end"] - 0.01)
        self.assertLessEqual(out[1]["end"], out[2]["start"] + 0.01)

    def test_monotonic_and_valid(self):
        words, _ = make_words(TEXTS, gap=0.02)  # sát nhau
        out = wa.align_sentences_to_words(TEXTS, words, duration=40)
        for a in out:
            self.assertGreaterEqual(a["end"] - a["start"], wa.MIN_SENTENCE_SEC - 0.01)
        for prev, nxt in zip(out, out[1:]):
            self.assertLessEqual(prev["start"], nxt["start"])
            self.assertLessEqual(prev["end"], nxt["start"] + 0.01)

    def test_garbage_audio_has_low_overall_score(self):
        words = [("blah", i * 0.3, i * 0.3 + 0.25) for i in range(30)]
        out = wa.align_sentences_to_words(TEXTS, words, duration=20)
        self.assertLess(wa.overall_score(out, TEXTS), wa.MIN_OVERALL)

    def test_tokenize(self):
        self.assertEqual(wa.tokenize("At 6:00 am, I'm here."), ["at", "six", "00", "am", "im", "here"])
        self.assertEqual(wa.tokenize("25-year-old"), ["25", "year", "old"])


if __name__ == "__main__":
    unittest.main()

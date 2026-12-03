import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import unittest

import process_music as pm


class ProcessMusicTest(unittest.TestCase):
    def test_credit_uses_the_author(self):
        self.assertEqual(pm.credit_of('atlasaudio-instrumental-519455'), 'Pixabay Content License · atlasaudio')
        self.assertEqual(pm.credit_of('sub_clair-france-instrumental-633138'), 'Pixabay Content License · sub clair')

    def test_entry_names(self):
        e = pm.entry_of(3, 'x-y-1')
        self.assertEqual((e['id'], e['file']), ('music-03', 'music-03.mp3'))

    def test_cut_length(self):
        self.assertEqual(pm.cut_length(100), 100)
        self.assertEqual(pm.cut_length(300), 150)

    def test_filter_fades_out_at_the_end(self):
        self.assertIn('afade=t=out:st=147.00', pm.filter_for(150))
        self.assertIn('afade=t=out:st=0.00', pm.filter_for(2))


if __name__ == '__main__':
    unittest.main()

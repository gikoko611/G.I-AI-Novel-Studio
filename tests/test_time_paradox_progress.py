import unittest

from app.time_paradox import append_chapter_progress


class ChapterProgressTests(unittest.TestCase):
    def test_adds_progress_marker(self):
        updated = append_chapter_progress("# Timeline", 6, "အခန်း ၆ — အခြားကမ္ဘာ")
        self.assertIn("## AUTO-GENERATED CHAPTER PROGRESS", updated)
        self.assertIn("- Chapter 6: အခန်း ၆ — အခြားကမ္ဘာ — completed.", updated)

    def test_is_idempotent(self):
        first = append_chapter_progress("# Timeline", 6, "အခန်း ၆")
        second = append_chapter_progress(first, 6, "အခန်း ၆")
        self.assertEqual(first, second)

    def test_preserves_existing_entries(self):
        original = "# Timeline\\n- Existing paradox: PX-001"
        updated = append_chapter_progress(original, 7, "အခန်း ၇")
        self.assertTrue(updated.startswith(original))
        self.assertIn("- Chapter 7: အခန်း ၇ — completed.", updated)


if __name__ == "__main__":
    unittest.main()

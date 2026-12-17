import unittest

from app.time_paradox import append_chapter_progress, sync_chapter_progress


class ChapterProgressTests(unittest.TestCase):
    def test_adds_progress_marker(self):
        updated = append_chapter_progress("# Timeline", 6, "အခန်း ၆ — အခြားကမ္ဘာ")
        self.assertIn("## AUTO-GENERATED CHAPTER PROGRESS", updated)
        self.assertIn("- Chapter 6: အခန်း ၆ — အခြားကမ္ဘာ — completed.", updated)

    def test_is_idempotent(self):
        first = append_chapter_progress("# Timeline", 6, "အခန်း ၆")
        second = append_chapter_progress(first, 6, "အခန်း ၆")
        self.assertEqual(first, second)

    def test_syncs_all_saved_chapters_in_order(self):
        chapters = [
            {"chapter_no": 7, "title": "အခန်း ၇"},
            {"chapter_no": 6, "title": "အခန်း ၆"},
        ]
        updated = sync_chapter_progress("# Timeline", chapters)
        self.assertLess(updated.index("Chapter 6:"), updated.index("Chapter 7:"))

    def test_sync_does_not_duplicate_existing_progress(self):
        chapters = [{"chapter_no": 6, "title": "အခန်း ၆"}]
        once = sync_chapter_progress("# Timeline", chapters)
        twice = sync_chapter_progress(once, chapters)
        self.assertEqual(once, twice)

    def test_preserves_existing_entries(self):
        original = "# Timeline\\n- Existing paradox: PX-001"
        updated = append_chapter_progress(original, 7, "အခန်း ၇")
        self.assertTrue(updated.startswith(original))
        self.assertIn("- Chapter 7: အခန်း ၇ — completed.", updated)


if __name__ == "__main__":
    unittest.main()

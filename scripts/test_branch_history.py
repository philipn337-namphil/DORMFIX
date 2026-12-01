"""Rules for scripts/branch_history.py: how main's first-parent history becomes graph rows."""

import unittest

from branch_history import Commit, build_rows, render_svg

OWNER = "philipn337-namphil"


def merge(sha, date, number, branch, title):
    return Commit(sha, date, f"Merge pull request #{number} from {OWNER}/{branch}", title, True)


def direct(sha, date, subject):
    return Commit(sha, date, subject, "", False)


class BranchHistoryRowsTest(unittest.TestCase):
    def test_a_pull_request_merge_becomes_a_branch_row_with_its_number_and_title(self):
        rows = build_rows([merge("a1", "2026-11-27", 27, "feature/request-history",
                                 "feat: add request history query")], {})

        self.assertEqual(1, len(rows))
        self.assertEqual("feat", rows[0].kind)
        self.assertEqual("feature/request-history", rows[0].branch)
        self.assertEqual("#27", rows[0].prs)
        self.assertEqual("add request history query", rows[0].description)
        self.assertEqual("11-27", rows[0].date)

    def test_branch_prefixes_choose_the_kind(self):
        rows = build_rows([
            merge("a", "2026-11-29", 34, "fix/error-dispatch", "fix: x"),
            merge("b", "2026-11-29", 36, "chore/production-migration", "chore: y"),
            merge("c", "2026-11-29", 40, "docs/readme", "docs: z"),
            direct("d", "2026-11-30", "docs: update README"),
        ], {})

        self.assertEqual(["chore", "chore", "chore", "direct"], [row.kind for row in rows])
        self.assertEqual("update README", rows[3].description)

    def test_consecutive_dependabot_merges_on_one_day_collapse_into_one_row(self):
        rows = build_rows([
            merge("a", "2026-11-06", 2, "dependabot/github_actions/actions/setup-python-7", "t"),
            merge("b", "2026-11-06", 3, "dependabot/github_actions/actions/upload-artifact-7", "t"),
            merge("c", "2026-11-08", 19, "feature/maintenance-visit", "feat: add visits"),
            merge("d", "2026-11-29", 24, "dependabot/github_actions/actions/setup-java-6", "t"),
        ], {})

        self.assertEqual(["bot", "feat", "bot"], [row.kind for row in rows])
        self.assertEqual("#2 #3", rows[0].prs)
        self.assertIn("2", rows[0].description)

    def test_phase_headers_are_placed_before_the_commit_or_pull_request_they_name(self):
        rows = build_rows([
            direct("23f9884abc", "2026-09-11", "chore: foundation"),
            merge("e", "2026-10-01", 10, "feature/manage-dormitory-structure", "feat: s"),
        ], {"23f9884": "Phase 0", "#10": "Phase 1-2"})

        self.assertEqual(["Phase 0", "Phase 1-2"], [row.phase for row in rows])

    def test_graph_refresh_commits_are_left_out_so_refreshing_does_not_change_the_graph(self):
        rows = build_rows([
            merge("a", "2026-12-01", 38, "chore/repo-cleanup", "chore: tidy"),
            direct("b", "2026-12-01", "docs: refresh the branch history graph after PR #38"),
        ], {})

        self.assertEqual(["chore/repo-cleanup"], [row.branch for row in rows])

    def test_rendered_svg_is_self_contained_and_escapes_text(self):
        rows = build_rows([direct("a", "2026-09-11", "docs: <script> & more")], {})

        svg = render_svg(rows, pending=[("chore/old-branch", "10-08")])

        self.assertTrue(svg.startswith("<svg"))
        self.assertIn("&lt;script&gt; &amp; more", svg)
        self.assertNotIn("<script", svg)
        self.assertIn("chore/old-branch", svg)
        self.assertIn("prefers-color-scheme: dark", svg)


if __name__ == "__main__":
    unittest.main()

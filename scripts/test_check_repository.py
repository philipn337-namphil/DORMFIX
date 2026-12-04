"""Regression tests for guard failures; use isolated repository copies, never edit the baseline."""

import json
import shutil
import tempfile
import unittest
from pathlib import Path

from check_repository import FROZEN, REQUIRED, ROOT, check


class RepositoryGuardTest(unittest.TestCase):
    def setUp(self):
        scratch = ROOT / ".tools"
        scratch.mkdir(exist_ok=True)
        self.temporary = tempfile.TemporaryDirectory(prefix="guard-test-", dir=scratch)
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        names = set(REQUIRED) | set(FROZEN) | {"docs/product/frozen-baseline.sha256.json"}
        names.update(str(p.relative_to(ROOT)) for p in (ROOT / "docs").rglob("*.md")
                     if p.relative_to(ROOT).parts[:2] != ("docs", "context"))
        for name in names:
            source = ROOT / name
            target = self.root / name
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)

    def overlay(self, old, new):
        path = self.root / "infra/production/compose.cloudwatch.yml"
        content = path.read_text(encoding="utf-8")
        self.assertIn(old, content)
        path.write_text(content.replace(old, new), encoding="utf-8")
        return check(self.root)

    def test_cloudwatch_overlay_must_not_block_the_app(self):
        errors = self.overlay("mode: non-blocking", "mode: blocking")
        self.assertTrue(any("non-blocking" in error for error in errors))

    def test_cloudwatch_overlay_ships_only_the_app_container(self):
        errors = self.overlay("services:\n  app:", "services:\n  db:\n    logging:\n      driver: awslogs\n  app:")
        self.assertTrue(any("only the app" in error for error in errors))

    def test_cloudwatch_overlay_must_not_create_log_groups(self):
        errors = self.overlay("        mode: non-blocking", "        awslogs-create-group: \"true\"\n        mode: non-blocking")
        self.assertTrue(any("log group" in error for error in errors))

    def test_baseline_passes(self):
        self.assertEqual([], check(self.root))

    def test_frozen_change_is_rejected(self):
        path = self.root / "docs/product/erd-v1.md"
        path.write_text(path.read_text(encoding="utf-8") + "\nUnapproved column\n", encoding="utf-8")
        self.assertTrue(any("Frozen baseline changed" in error for error in check(self.root)))

    def test_deleting_manifest_entry_does_not_bypass_guard(self):
        path = self.root / "docs/product/frozen-baseline.sha256.json"
        content = json.loads(path.read_text(encoding="utf-8"))
        del content[FROZEN[0]]
        path.write_text(json.dumps(content), encoding="utf-8")
        self.assertTrue(any("exactly" in error for error in check(self.root)))

    def test_broken_link_is_rejected(self):
        (self.root / "README.md").write_text("[missing](absent.md)\n", encoding="utf-8")
        self.assertTrue(any("Broken relative link" in error for error in check(self.root)))

    def test_unsafe_schema_setting_is_rejected(self):
        path = self.root / "backend/src/main/resources/application.yml"
        path.write_text(path.read_text(encoding="utf-8").replace("ddl-auto: validate", "ddl-auto: update"),
                        encoding="utf-8")
        self.assertTrue(any("Unsafe schema" in error for error in check(self.root)))

    def test_integration_gate_removal_is_rejected(self):
        path = self.root / ".github/workflows/ci.yml"
        path.write_text(path.read_text(encoding="utf-8").replace("check bootJar integrationTest", "check bootJar"),
                        encoding="utf-8")
        self.assertTrue(any("CI gate missing" in error for error in check(self.root)))

    def test_production_profile_smoke_removal_is_rejected(self):
        path = self.root / ".github/workflows/ci.yml"
        path.write_text(path.read_text(encoding="utf-8").replace("bash scripts/prod-profile-smoke.sh", "true"),
                        encoding="utf-8")
        self.assertTrue(any("CI gate missing: scripts/prod-profile-smoke.sh" in error
                            for error in check(self.root)))

    def test_production_migration_template_is_required(self):
        (self.root / "infra/production/migrate.env.example").unlink()
        self.assertTrue(any("migrate.env.example" in error for error in check(self.root)))

    def test_dependency_and_build_output_markdown_is_ignored(self):
        for folder in ("frontend/node_modules/some-package", "frontend/dist"):
            target = self.root / folder / "README.md"
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text("[vendored](does-not-exist.md)\n", encoding="utf-8")
        self.assertEqual([], check(self.root))

    def test_links_are_checked_even_when_the_checkout_lives_under_a_context_folder(self):
        nested = self.root.parent / (self.root.name + "-outer") / "context" / "repo"
        shutil.copytree(self.root, nested)
        self.addCleanup(shutil.rmtree, nested.parent.parent, True)
        (nested / "README.md").write_text("[missing](absent.md)\n", encoding="utf-8")
        self.assertTrue(any("Broken relative link" in error for error in check(nested)))

    def test_historical_context_docs_are_still_skipped(self):
        target = self.root / "docs/context/old.md"
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text("[gone](nowhere.md)\n", encoding="utf-8")
        self.assertEqual([], check(self.root))

    def test_wrapper_tampering_is_rejected(self):
        (self.root / "backend/gradle/wrapper/gradle-wrapper.jar").write_bytes(b"not the wrapper")
        self.assertTrue(any("wrapper JAR differs" in error for error in check(self.root)))


if __name__ == "__main__":
    unittest.main()

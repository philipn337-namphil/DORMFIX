"""Regression tests for infra/production/ssm/render_env.py (ADR-035).

The renderer turns a Parameter Store path listing into a compose env file. It must refuse anything
that would start a container with missing or mangled configuration, and it must never echo a value.
"""

import importlib.util
import io
import json
import os
import stat
import tempfile
import unittest
from contextlib import redirect_stderr
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location(
    "render_env", ROOT / "infra/production/ssm/render_env.py")
render_env = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(render_env)

PREFIX = "/dormfix/prod/migrate"
SECRET = "s3cr3t-value-never-printed"


def listing(**values):
    return json.dumps({"Parameters": [
        {"Name": f"{PREFIX}/{key}", "Value": value, "Type": "SecureString"}
        for key, value in values.items()]})


def complete(**overrides):
    values = {"FLYWAY_URL": "jdbc:postgresql://db:5432/dormfix",
              "FLYWAY_USER": "dormfix_migrator", "FLYWAY_PASSWORD": SECRET}
    values.update(overrides)
    return listing(**values)


class RenderEnvTest(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.out = Path(self.dir.name) / "migrate.env"

    def tearDown(self):
        self.dir.cleanup()

    def run_render(self, text, group="migrate", prefix=PREFIX):
        stderr = io.StringIO()
        with redirect_stderr(stderr):
            code = render_env.main(["--group", group, "--prefix", prefix, "--out", str(self.out)],
                                   stdin=io.StringIO(text))
        return code, stderr.getvalue()

    def test_a_complete_listing_becomes_a_sorted_env_file_readable_only_by_its_owner(self):
        code, errors = self.run_render(complete(EXTRA_SETTING="on"))

        self.assertEqual(code, 0, errors)
        self.assertEqual(self.out.read_text().splitlines(), [
            "EXTRA_SETTING=on", "FLYWAY_PASSWORD=" + SECRET,
            "FLYWAY_URL=jdbc:postgresql://db:5432/dormfix", "FLYWAY_USER=dormfix_migrator"])
        self.assertEqual(stat.S_IMODE(os.stat(self.out).st_mode), 0o600)

    def test_a_missing_required_key_fails_and_names_only_the_key(self):
        code, errors = self.run_render(listing(FLYWAY_URL="jdbc:x", FLYWAY_USER="u"))

        self.assertEqual(code, 1)
        self.assertIn("FLYWAY_PASSWORD", errors)
        self.assertFalse(self.out.exists())

    def test_an_empty_listing_fails_instead_of_writing_an_empty_file(self):
        code, _ = self.run_render(json.dumps({"Parameters": []}))

        self.assertEqual(code, 1)
        self.assertFalse(self.out.exists())

    def test_values_that_compose_would_reinterpret_are_refused_without_echoing_them(self):
        for bad in ["line\nbreak", "has space", "dollar$sign", "quote'd", 'quote"d', "back\\slash",
                    "", "tick`"]:
            with self.subTest(value=bad):
                code, errors = self.run_render(complete(FLYWAY_PASSWORD=bad))
                self.assertEqual(code, 1)
                self.assertIn("FLYWAY_PASSWORD", errors)
                if bad:
                    self.assertNotIn(bad, errors)
                self.assertFalse(self.out.exists())

    def test_names_outside_the_prefix_nested_or_not_shaped_like_env_keys_are_refused(self):
        for name in ["/dormfix/prod/app/FLYWAY_URL", f"{PREFIX}/nested/KEY", f"{PREFIX}/lower_case",
                     f"{PREFIX}/1STARTS_WITH_DIGIT", f"{PREFIX}/HAS-DASH"]:
            with self.subTest(name=name):
                data = json.loads(complete())
                data["Parameters"].append({"Name": name, "Value": "x", "Type": "String"})
                code, errors = self.run_render(json.dumps(data))
                self.assertEqual(code, 1)
                self.assertNotIn(SECRET, errors)
                self.assertFalse(self.out.exists())

    def test_an_unknown_group_is_refused(self):
        code, errors = self.run_render(complete(), group="cache")

        self.assertEqual(code, 1)
        self.assertIn("cache", errors)

    def test_each_group_requires_what_its_container_needs(self):
        self.assertEqual(render_env.REQUIRED["db"],
                         {"POSTGRES_DB", "POSTGRES_USER", "POSTGRES_PASSWORD"})
        self.assertEqual(render_env.REQUIRED["migrate"],
                         {"FLYWAY_URL", "FLYWAY_USER", "FLYWAY_PASSWORD"})
        self.assertTrue({"DB_URL", "DB_USERNAME", "DB_PASSWORD",
                         "DORMFIX_SECURITY_JWT_PRIVATE_KEY_BASE64",
                         "DORMFIX_SECURITY_JWT_PUBLIC_KEY_BASE64"} <= render_env.REQUIRED["app"])

    def test_a_failed_render_keeps_the_previous_file_untouched(self):
        self.assertEqual(self.run_render(complete())[0], 0)
        before = self.out.read_text()

        code, _ = self.run_render(listing(FLYWAY_URL="jdbc:x"))

        self.assertEqual(code, 1)
        self.assertEqual(self.out.read_text(), before)
        self.assertEqual(list(Path(self.dir.name).iterdir()), [self.out])

    def test_an_existing_env_file_becomes_parameters_with_secrets_encrypted(self):
        env = ("# comment\n\nFLYWAY_URL=jdbc:postgresql://db:5432/dormfix\n"
               f"FLYWAY_USER=dormfix_migrator\nFLYWAY_PASSWORD={SECRET}\n")

        parameters = render_env.parameters_from_env(env, PREFIX, "migrate")

        self.assertEqual(parameters, [
            {"Name": f"{PREFIX}/FLYWAY_PASSWORD", "Type": "SecureString", "Value": SECRET},
            {"Name": f"{PREFIX}/FLYWAY_URL", "Type": "String",
             "Value": "jdbc:postgresql://db:5432/dormfix"},
            {"Name": f"{PREFIX}/FLYWAY_USER", "Type": "String", "Value": "dormfix_migrator"},
        ])
        # Whatever is imported renders back to the same file.
        code, errors = self.run_render(json.dumps({"Parameters": parameters}))
        self.assertEqual(code, 0, errors)

    def test_keys_and_jwt_private_keys_are_encrypted(self):
        self.assertEqual(render_env.parameter_type("DORMFIX_SECURITY_JWT_PRIVATE_KEY_BASE64"),
                         "SecureString")
        self.assertEqual(render_env.parameter_type("POSTGRES_PASSWORD"), "SecureString")
        self.assertEqual(render_env.parameter_type("DORMFIX_SECURITY_JWT_PUBLIC_KEY_BASE64"),
                         "String")

    def test_an_env_file_that_would_not_render_back_is_refused_before_import(self):
        for env in ["FLYWAY_URL=x\nFLYWAY_USER=u\n", f"FLYWAY_URL=x\nFLYWAY_USER=u\n"
                    f"FLYWAY_PASSWORD={SECRET}\nBAD KEY=v\n", "FLYWAY_URL=x\nFLYWAY_USER=u\n"
                    "FLYWAY_PASSWORD=has space\n", "FLYWAY_URL=x\nFLYWAY_URL=y\nFLYWAY_USER=u\n"
                    f"FLYWAY_PASSWORD={SECRET}\n"]:
            with self.subTest(env=env.splitlines()[-1]):
                with self.assertRaises(render_env.RenderError) as raised:
                    render_env.parameters_from_env(env, PREFIX, "migrate")
                self.assertNotIn(SECRET, str(raised.exception))
                self.assertNotIn("has space", str(raised.exception))

    def test_import_mode_writes_one_owner_only_json_file_per_parameter(self):
        source = Path(self.dir.name) / "migrate.source"
        source.write_text(f"FLYWAY_URL=jdbc:x\nFLYWAY_USER=u\nFLYWAY_PASSWORD={SECRET}\n")
        target = Path(self.dir.name) / "params"

        code = render_env.main(["--group", "migrate", "--prefix", PREFIX, "--from-env",
                                str(source), "--json-dir", str(target)])

        self.assertEqual(code, 0)
        files = sorted(target.iterdir())
        self.assertEqual(len(files), 3)
        self.assertEqual(stat.S_IMODE(os.stat(target).st_mode), 0o700)
        for file in files:
            self.assertEqual(stat.S_IMODE(os.stat(file).st_mode), 0o600)
        self.assertEqual({json.loads(f.read_text())["Name"] for f in files},
                         {f"{PREFIX}/FLYWAY_URL", f"{PREFIX}/FLYWAY_USER",
                          f"{PREFIX}/FLYWAY_PASSWORD"})

    def test_malformed_input_fails_without_a_traceback(self):
        code, errors = self.run_render("not json")

        self.assertEqual(code, 1)
        self.assertNotIn("Traceback", errors)


if __name__ == "__main__":
    unittest.main()

#!/usr/bin/env python3
"""Render a Parameter Store path listing into a compose env file (ADR-035).

Reads the JSON of `aws ssm get-parameters-by-path --path PREFIX` on stdin and writes KEY=VALUE
lines to --out, mode 0600, atomically. Anything that could start a container with missing or
mangled configuration fails the render instead: a key outside PREFIX or not shaped like an env
variable, a value compose would reinterpret, or a required key that is absent. Error messages name
keys only; values are never printed. Standard library only, so it runs on the host as is.

With --from-env FILE --json-dir DIR it runs the other way for the one-time import of the old
/etc/dormfix files: it validates FILE with the same rules and writes one put-parameter JSON per key
(mode 0600, DIR mode 0700), so whatever is imported renders back unchanged.
"""

import argparse
import json
import os
import re
import sys
import tempfile

REQUIRED = {
    "app": {
        "DB_URL", "DB_USERNAME", "DB_PASSWORD",
        "DORMFIX_SECURITY_JWT_ISSUER", "DORMFIX_SECURITY_JWT_AUDIENCE",
        "DORMFIX_SECURITY_JWT_KEY_ID", "DORMFIX_SECURITY_JWT_PUBLIC_KEY_BASE64",
        "DORMFIX_SECURITY_JWT_PRIVATE_KEY_BASE64",
    },
    "migrate": {"FLYWAY_URL", "FLYWAY_USER", "FLYWAY_PASSWORD"},
    "db": {"POSTGRES_DB", "POSTGRES_USER", "POSTGRES_PASSWORD"},
}

KEY = re.compile(r"[A-Z][A-Z0-9_]*")
# Printable ASCII without space, quotes, backslash, backtick or dollar: compose would otherwise
# strip, split or interpolate the value. Hex passwords, base64 keys and JDBC URLs all fit.
VALUE = re.compile(r"[!#%&()*+,\-./0-9:;<=>?@A-Z\[\]^_a-z{|}~]+")


# Passwords and private keys are encrypted with the aws/ssm key; URLs, user names and public keys
# are not secret and stay readable in the console.
SECRET_MARKERS = ("PASSWORD", "PRIVATE_KEY", "SECRET")


class RenderError(Exception):
    pass


def parameter_type(key):
    return "SecureString" if any(marker in key for marker in SECRET_MARKERS) else "String"


def parameters_from_env(text, prefix, group):
    """Turns an env file into put-parameter inputs, refusing what would not render back."""
    entries = []
    for number, line in enumerate(text.splitlines(), start=1):
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        key, separator, value = line.partition("=")
        if not separator or not KEY.fullmatch(key):
            raise RenderError(f"line {number}: not a KEY=VALUE line with an env key")
        if any(existing == key for existing, _ in entries):
            raise RenderError(f"{key}: defined twice")
        entries.append((key, value))
    parameters = [{"Name": f"{prefix}/{key}", "Type": parameter_type(key), "Value": value}
                  for key, value in sorted(entries)]
    parse(json.dumps({"Parameters": parameters}), prefix, group)
    return parameters


def write_parameter_files(directory, parameters):
    os.makedirs(directory, mode=0o700, exist_ok=True)
    os.chmod(directory, 0o700)
    for index, parameter in enumerate(parameters):
        path = os.path.join(directory, f"{index:03d}.json")
        descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
            json.dump(parameter, handle)


def parse(text, prefix, group):
    if group not in REQUIRED:
        raise RenderError(f"unknown group {group!r}; expected one of {sorted(REQUIRED)}")
    try:
        parameters = json.loads(text)["Parameters"]
    except (ValueError, KeyError, TypeError):
        raise RenderError("input is not a get-parameters-by-path listing") from None
    values = {}
    for parameter in parameters:
        name = str(parameter.get("Name", ""))
        if not name.startswith(prefix + "/"):
            raise RenderError(f"parameter outside {prefix}: {name}")
        key = name[len(prefix) + 1:]
        if not KEY.fullmatch(key):
            raise RenderError(f"parameter name is not an env key: {name}")
        if not VALUE.fullmatch(str(parameter.get("Value", ""))):
            raise RenderError(f"{key}: value is empty or has characters compose would change")
        values[key] = parameter["Value"]
    missing = sorted(REQUIRED[group] - values.keys())
    if missing:
        raise RenderError(f"{group}: missing keys: {', '.join(missing)}")
    return values


def write_atomically(path, values):
    directory = os.path.dirname(os.path.abspath(path))
    descriptor, temporary = tempfile.mkstemp(dir=directory, prefix=".render-")
    try:
        os.fchmod(descriptor, 0o600)
        with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
            for key in sorted(values):
                handle.write(f"{key}={values[key]}\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, path)
    except BaseException:
        if os.path.exists(temporary):
            os.unlink(temporary)
        raise


def main(argv=None, stdin=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--group", required=True)
    parser.add_argument("--prefix", required=True, help="e.g. /dormfix/prod/app")
    parser.add_argument("--out", help="env file to write from the listing on stdin")
    parser.add_argument("--from-env", help="import mode: env file to turn into parameters")
    parser.add_argument("--json-dir", help="import mode: directory for put-parameter JSON")
    args = parser.parse_args(argv)
    prefix = args.prefix.rstrip("/")
    try:
        if args.from_env:
            if not args.json_dir:
                parser.error("--from-env needs --json-dir")
            with open(args.from_env, encoding="utf-8") as handle:
                write_parameter_files(args.json_dir,
                                      parameters_from_env(handle.read(), prefix, args.group))
            return 0
        if not args.out:
            parser.error("--out is required unless --from-env is given")
        values = parse((stdin or sys.stdin).read(), prefix, args.group)
        write_atomically(args.out, values)
    except RenderError as error:
        print(f"ssm env: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

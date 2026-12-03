"""Render main's merge history as docs/assets/branch-history.svg for the README.

Each pull request merge on main's first-parent line becomes a branch row, direct commits stay on
the main line, and remote branches not yet in main are listed as pending. The graph is evidence
that work arrived as vertical slices through branches and pull requests. Re-run after every merge:

    python3 scripts/branch_history.py

Standard library only; it reads git and writes one SVG with no scripts.
"""

import argparse
import re
import subprocess
from dataclasses import dataclass
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "docs/assets/branch-history.svg"

# A phase header goes before the commit (short sha) or pull request (#n) that started it.
PHASES = {
    "23f9884": "Phase 0 · 기반",
    "2984092": "Phase 1-2 · 인증, 구조",
    "#14": "Phase 3-5 · 신고 workflow",
    "#27": "Phase 5 마무리",
    "#34": "Phase 6 · 운영 준비",
    "#37": "Phase 7 · 배포 준비",
    "#41": "Phase 8 · AWS 연동",
}

# Commits that only refresh this graph are left out, otherwise every refresh would add a row
# and need another refresh. Use this subject prefix for those commits.
REFRESH_PREFIX = "docs: refresh the branch history graph"
MERGE = re.compile(r"^Merge pull request #(\d+) from [^/]+/(.+)$")
PREFIX = re.compile(r"^[a-z]+(\([^)]*\))?!?:\s*")
COLORS = {"feat": "#7F77DD", "chore": "#1D9E75", "bot": "#888780", "direct": "#BA7517",
          "pending": "#888780"}


@dataclass
class Commit:
    sha: str
    date: str
    subject: str
    body: str
    is_merge: bool


@dataclass
class Row:
    date: str
    kind: str
    branch: str
    prs: str
    description: str
    phase: str = ""


def _kind(branch):
    if branch.startswith("dependabot/"):
        return "bot"
    if branch.startswith("feature/"):
        return "feat"
    return "chore"


def _strip_prefix(text):
    return PREFIX.sub("", text.strip(), count=1)


def build_rows(commits, phases):
    rows = []
    for commit in commits:
        if not commit.is_merge and commit.subject.startswith(REFRESH_PREFIX):
            continue
        date = commit.date[5:]
        match = MERGE.match(commit.subject) if commit.is_merge else None
        if match:
            number, branch = match.groups()
            kind = _kind(branch)
            phase = phases.get(f"#{number}", "")
            previous = rows[-1] if rows else None
            if (kind == "bot" and previous and previous.kind == "bot" and previous.date == date
                    and not phase):
                previous.prs += f" #{number}"
                count = len(previous.prs.split())
                previous.branch = "dependabot"
                previous.description = f"의존성 업데이트 {count}건"
                continue
            title = commit.body.strip().splitlines()[0] if commit.body.strip() else branch
            description = "의존성 업데이트 1건" if kind == "bot" else _strip_prefix(title)
            rows.append(Row(date, kind, branch, f"#{number}", description, phase))
        else:
            phase = next((name for key, name in phases.items()
                          if not key.startswith("#") and commit.sha.startswith(key)), "")
            rows.append(Row(date, "direct", "main", "", _strip_prefix(commit.subject), phase))
    return rows


def _truncate(text, limit):
    return text if len(text) <= limit else text[: limit - 1] + "…"


def render_svg(rows, pending):
    row_h, top, main_x, text_x, width = 30, 46, 74, 128, 860
    items = []
    for row in rows:
        if row.phase:
            items.append(("phase", row.phase))
        items.append(("row", row))
    if pending:
        items.append(("phase", "아직 main에 없음"))
        items.extend(("pending", entry) for entry in pending)
    height = top + len(items) * row_h + 16
    out = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
        f'viewBox="0 0 {width} {height}" role="img" aria-label="DormFix branch and pull request '
        f'history into main">',
        "<style>"
        ".t{font:13px system-ui,-apple-system,'Segoe UI',sans-serif;fill:#2C2C2A}"
        ".m{font:12px ui-monospace,SFMono-Regular,Menlo,monospace;fill:#2C2C2A}"
        ".s{font:12px system-ui,-apple-system,'Segoe UI',sans-serif;fill:#5F5E5A}"
        ".ph{font:12px system-ui,-apple-system,'Segoe UI',sans-serif;fill:#888780}"
        ".mainline{stroke:#B4B2A9}.dot{fill:#FFFFFF}"
        "@media (prefers-color-scheme: dark){.t,.m{fill:#F1EFE8}.s{fill:#B4B2A9}"
        ".mainline{stroke:#5F5E5A}.dot{fill:#0D1117}}"
        "</style>",
    ]
    legend = [("feat", "feature → PR"), ("chore", "chore / fix / docs → PR"),
              ("bot", "Dependabot → PR"), ("direct", "main 직접 커밋"), ("pending", "미병합")]
    x = 14
    for kind, label in legend:
        dash = ' stroke-dasharray="3 3"' if kind == "pending" else ""
        out.append(f'<line x1="{x}" y1="18" x2="{x + 20}" y2="18" stroke="{COLORS[kind]}" '
                   f'stroke-width="2"{dash}/>')
        out.append(f'<text class="s" x="{x + 26}" y="22">{escape(label)}</text>')
        x += 26 + len(label) * 7 + 22
    y = top
    first_row_y = last_row_y = None
    body = []
    for item_kind, item in items:
        mid = y + row_h / 2
        if item_kind == "phase":
            body.append(f'<text class="ph" x="{text_x}" y="{mid + 4}">{escape(item)}</text>')
        elif item_kind == "row":
            row = item
            color = COLORS[row.kind]
            first_row_y = mid if first_row_y is None else first_row_y
            last_row_y = mid
            body.append(f'<text class="s" x="14" y="{mid + 4}">{escape(row.date)}</text>')
            if row.kind == "direct":
                body.append(f'<circle cx="{main_x}" cy="{mid}" r="5" fill="{color}"/>')
            else:
                body.append(f'<path d="M{main_x + 42} {y} C{main_x + 42} {mid - 4} {main_x + 20} '
                            f'{mid} {main_x + 6} {mid}" fill="none" stroke="{color}" '
                            f'stroke-width="2"/>')
                body.append(f'<circle class="dot" cx="{main_x}" cy="{mid}" r="5" '
                            f'stroke="{color}" stroke-width="2"/>')
            cursor = text_x
            body.append(f'<text class="m" x="{cursor}" y="{mid + 4}">{escape(row.branch)}</text>')
            cursor += len(row.branch) * 7.3 + 10
            if row.prs:
                badge = len(row.prs) * 7 + 12
                body.append(f'<rect x="{cursor}" y="{mid - 9}" width="{badge}" height="18" rx="4" '
                            f'fill="none" stroke="{color}" stroke-width="1"/>')
                body.append(f'<text class="s" x="{cursor + 6}" y="{mid + 4}" '
                            f'style="fill:{color}">{escape(row.prs)}</text>')
                cursor += badge + 10
            room = max(10, int((width - cursor - 12) / 6.6))
            body.append(f'<text class="s" x="{cursor}" y="{mid + 4}">'
                        f'{escape(_truncate(row.description, room))}</text>')
        else:
            branch, date = item
            body.append(f'<text class="s" x="14" y="{mid + 4}">{escape(date)}</text>')
            body.append(f'<path d="M{main_x + 42} {y + 2} C{main_x + 42} {mid - 4} {main_x + 26} '
                        f'{mid} {main_x + 14} {mid}" fill="none" stroke="{COLORS["pending"]}" '
                        f'stroke-width="2" stroke-dasharray="3 3"/>')
            body.append(f'<text class="m" x="{text_x}" y="{mid + 4}">{escape(branch)}</text>')
        y += row_h
    if first_row_y is not None:
        out.append(f'<line class="mainline" x1="{main_x}" y1="{first_row_y}" x2="{main_x}" '
                   f'y2="{last_row_y}" stroke-width="3"/>')
    out.extend(body)
    out.append("</svg>")
    return "\n".join(out) + "\n"


def _git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, check=True, capture_output=True,
                          text=True).stdout


def read_commits(ref):
    raw = _git("log", "--first-parent", "--reverse", "--format=%H%x1f%cs%x1f%P%x1f%s%x1f%b%x1e",
               ref)
    commits = []
    for record in raw.split("\x1e"):
        record = record.strip("\n")
        if not record:
            continue
        sha, date, parents, subject, body = record.split("\x1f")
        commits.append(Commit(sha, date, subject, body, len(parents.split()) > 1))
    return commits


def read_pending(ref):
    pending = []
    refs = _git("for-each-ref", "--format=%(refname:short)%09%(committerdate:short)",
                "refs/remotes")
    for line in refs.splitlines():
        name, date = line.split("\t")
        if "/" not in name or name.endswith("/HEAD") or name == ref:
            continue
        merged = subprocess.run(["git", "merge-base", "--is-ancestor", name, ref], cwd=ROOT)
        if merged.returncode != 0:
            pending.append((name.split("/", 1)[1], date[5:]))
    return pending


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--ref", default="origin/main", help="history to draw (default origin/main)")
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    rows = build_rows(read_commits(args.ref), PHASES)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(render_svg(rows, read_pending(args.ref)), encoding="utf-8", newline="\n")
    print(f"wrote {args.output.relative_to(ROOT)} ({len(rows)} rows)")


if __name__ == "__main__":
    main()

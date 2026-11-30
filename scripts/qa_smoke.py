#!/usr/bin/env python3
"""Dependency-free smoke checks for Prahalad Tools."""
from __future__ import annotations

from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
import re
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
HTML = ROOT / "index.html"
EXPECTED_TOOL_COUNT = 15


class MarkupInspector(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.ids: list[str] = []
        self.html_lang = False
        self.has_viewport = False
        self.has_description = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = dict(attrs)
        if values.get("id"):
            self.ids.append(values["id"] or "")
        if tag == "html" and values.get("lang"):
            self.html_lang = True
        if tag == "meta" and values.get("name", "").lower() == "viewport":
            self.has_viewport = True
        if tag == "meta" and values.get("name", "").lower() == "description":
            self.has_description = True


def fail(message: str) -> None:
    print(f"FAIL: {message}", file=sys.stderr)
    sys.exit(1)


def main() -> None:
    if not HTML.is_file():
        fail("index.html is missing")

    source = HTML.read_text(encoding="utf-8")
    parser = MarkupInspector()
    parser.feed(source)
    parser.close()

    checks: list[tuple[bool, str]] = [
        (parser.html_lang, "HTML language attribute is present"),
        (parser.has_viewport, "responsive viewport metadata is present"),
        (parser.has_description, "SEO description metadata is present"),
        ("<title>" in source.lower() and "</title>" in source.lower(), "page title is present"),
        ("@media(max-width:640px)" in source.replace(" ", ""), "mobile CSS breakpoint is present"),
        ("Local-first processing" in source, "local-first privacy label is present"),
    ]

    tool_section = source.split("const TOOLS = [", 1)
    if len(tool_section) != 2:
        fail("tool directory declaration was not found")
    tool_section = tool_section[1].split("\n    ];", 1)[0]
    tool_ids = re.findall(r"\{id:'([^']+)'", tool_section)
    checks.append((len(tool_ids) == EXPECTED_TOOL_COUNT, f"exactly {EXPECTED_TOOL_COUNT} tool cards are declared (found {len(tool_ids)})"))
    if len(tool_ids) != len(set(tool_ids)):
        fail("tool IDs must be unique")

    renderer_start = source.find("function renderTool(id)")
    binder_start = source.find("function bindTool(id)")
    binder_end = source.find("function bytes(n)", binder_start)
    if min(renderer_start, binder_start, binder_end) < 0:
        fail("tool renderer or binder dispatcher was not found")
    renderer = source[renderer_start:binder_start]
    binder = source[binder_start:binder_end]

    for tool_id in tool_ids:
        checks.append((tool_id in renderer, f"{tool_id} has a UI renderer"))
        checks.append((tool_id in binder, f"{tool_id} has an event binder"))

    duplicates = sorted(k for k, count in Counter(parser.ids).items() if count > 1)
    checks.append((not duplicates, "static HTML IDs are unique" + (f": {duplicates}" if duplicates else "")))

    scripts = re.findall(r"<script([^>]*)>([\s\S]*?)</script>", source, re.I)
    inline_count = 0
    with tempfile.TemporaryDirectory(prefix="prahalad-tools-qa-") as temp_dir:
        for index, (attrs, body) in enumerate(scripts):
            if not body.strip():
                continue
            extension = ".mjs" if 'type="module"' in attrs.lower() or "type='module'" in attrs.lower() else ".js"
            script_path = Path(temp_dir) / f"inline-{index}{extension}"
            script_path.write_text(body, encoding="utf-8")
            result = subprocess.run(["node", "--check", str(script_path)], capture_output=True, text=True)
            if result.returncode:
                fail(f"inline JavaScript block {index} failed syntax check: {result.stderr.strip()}")
            inline_count += 1
    checks.append((inline_count > 0, f"{inline_count} inline JavaScript block(s) pass Node syntax check"))

    for passed, message in checks:
        print(f"{'PASS' if passed else 'FAIL'}: {message}")
    failures = [message for passed, message in checks if not passed]
    print(f"\nResult: {len(checks) - len(failures)}/{len(checks)} checks passed")
    if failures:
        sys.exit(1)


if __name__ == "__main__":
    main()

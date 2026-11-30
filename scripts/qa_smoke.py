#!/usr/bin/env python3
"""Dependency-free smoke checks for the static Prahalad Tools site."""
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
        self.has_viewport = False
        self.has_description = False
        self.html_lang = False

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
    print(f"FAIL: {message}")
    sys.exit(1)


def main() -> None:
    if not HTML.is_file():
        fail("index.html is missing")

    source = HTML.read_text(encoding="utf-8")
    inspector = MarkupInspector()
    inspector.feed(source)
    inspector.close()

    checks = [
        (inspector.html_lang, "HTML language attribute is present"),
        (inspector.has_viewport, "responsive viewport metadata is present"),
        (inspector.has_description, "SEO description metadata is present"),
        ("<title>" in source.lower() and "</title>" in source.lower(), "page title is present"),
        ("@media(max-width:640px)" in source.replace(" ", ""), "mobile CSS breakpoint is present"),
        ("Local-first processing" in source, "local-first privacy label is present"),
    ]

    match = re.search(r"const\\s+TOOLS\\s*=\\s*\\[(.*?)\\n\\s*\\];", source, re.S)
    if not match:
        fail("tool directory declaration was not found")
    tool_ids = re.findall(r"\\{\\s*id:'([^']+)'", match.group(1))
    checks.append((len(tool_ids) == EXPECTED_TOOL_COUNT, f"exactly {EXPECTED_TOOL_COUNT} tool cards are declared (found {len(tool_ids)})"))
    if len(tool_ids) != len(set(tool_ids)):
        fail("tool IDs must be unique")

    binder_start = source.find("function bindTool(id)")
    binder_end = source.find("function bytes(n)", binder_start)
    renderer_start = source.find("function renderTool(id)")
    renderer_end = source.find("function bindTool(id)", renderer_start)
    if min(binder_start, binder_end, renderer_start, renderer_end) < 0:
        fail("tool renderer or binder dispatcher was not found")
    binder = source[binder_start:binder_end]
    renderer = source[renderer_start:renderer_end]

    for tool_id in tool_ids:
        checks.append((tool_id in renderer, f"{tool_id} has a UI renderer"))
        checks.append((tool_id in binder, f"{tool_id} has an event binder"))

    counts = Counter(inspector.ids)
    duplicate_ids = sorted(k for k, v in counts.items() if v > 1)
    checks.append((not duplicate_ids, "static HTML IDs are unique" + (f" ({', '.join(duplicate_ids)})" if duplicate_ids else "")))

    scripts = re.findall(r"<script([^>]*)>([\\s\\S]*?)</script>", source, re.I)
    inline_count = 0
    with tempfile.TemporaryDirectory(prefix="prahalad-tools-qa-") as tmp:
        tmp_path = Path(tmp)
        for i, (attrs, body) in enumerate(scripts):
            if not body.strip():
                continue
            is_module = bool(re.search(r"\\btype\\s*=\\s*['\\\"]module['\\\"]", attrs, re.I))
            script_path = tmp_path / f"inline-{i}{'.mjs' if is_module else '.js'}"
            script_path.write_text(body, encoding="utf-8")
            parsed = subprocess.run(["node", "--check", str(script_path)], capture_output=True, text=True)
            if parsed.returncode != 0:
                fail(f"inline JavaScript block {i} failed Node syntax check: {parsed.stderr.strip()}")
            inline_count += 1
    checks.append((inline_count > 0, f"{inline_count} inline JavaScript block(s) pass Node syntax check"))

    for passed, message in checks:
        print(f"{'PASS' if passed else 'FAIL'}: {message}")
    failures = [message for passed, message in checks if not passed]
    print(f"\\nResult: {len(checks) - len(failures)}/{len(checks)} checks passed")
    if failures:
        sys.exit(1)


if __name__ == "__main__":
    main()

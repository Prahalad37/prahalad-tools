#!/usr/bin/env python3
"""Dependency-free static checks for Prahalad Tools and the SEO pilot routes."""
from __future__ import annotations

from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
import json
import re
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
HTML = ROOT / "index.html"
APP_JS = ROOT / "assets/js/app.js"
PDFJS_LOADER = ROOT / "assets/js/pdfjs-loader.js"
CSS = ROOT / "assets/css/app.css"
SITE_BASE = "https://prahalad37.github.io/prahalad-tools/"
SEO_PAGES = {
    "image-resize": "image-resize",
    "image-compress": "image-compressor",
    "image-convert": "image-converter",
    "pdf-merge": "pdf-merger",
    "pdf-split": "pdf-splitter",
    "pdf-compress": "pdf-compressor",
    "images-pdf": "images-to-pdf",
    "pdf-images": "pdf-to-images",
    "json": "json-formatter",
    "diff": "text-diff",
    "qr": "qr-code-generator",
    "utm": "utm-builder",
    "password": "password-generator",
    "uuid-hash": "uuid-hash",
    "calculator": "unit-date-time-calculator",
}


class Inspector(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.ids = []
        self.links = []
        self.title = ""
        self.description = ""
        self.canonical = ""
        self.lang = False
        self.viewport = False
        self.json_ld = []
        self.in_title = False
        self.in_json = False
        self.json_buffer = ""

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if values.get("id"):
            self.ids.append(values["id"])
        if tag == "html" and values.get("lang"):
            self.lang = True
        if tag == "meta" and values.get("name", "").lower() == "viewport":
            self.viewport = True
        if tag == "meta" and values.get("name", "").lower() == "description":
            self.description = values.get("content") or ""
        if tag == "link" and values.get("rel", "").lower() == "canonical":
            self.canonical = values.get("href") or ""
        if tag == "a" and values.get("href"):
            self.links.append(values.get("href") or "")
        if tag == "title":
            self.in_title = True
        if tag == "script" and values.get("type", "").lower() == "application/ld+json":
            self.in_json = True
            self.json_buffer = ""

    def handle_data(self, data):
        if self.in_title:
            self.title += data
        if self.in_json:
            self.json_buffer += data

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False
        if tag == "script" and self.in_json:
            self.in_json = False
            self.json_ld.append(self.json_buffer)


def fail(message):
    print(f"FAIL: {message}", file=sys.stderr)
    sys.exit(1)


def load_page(path):
    if not path.is_file():
        fail(f"Required HTML page is missing: {path.relative_to(ROOT)}")
    source = path.read_text(encoding="utf-8")
    parser = Inspector()
    parser.feed(source)
    parser.close()
    return source, parser


def main():
    source, home = load_page(HTML)
    for required in (APP_JS, PDFJS_LOADER, CSS):
        if not required.is_file():
            fail(f"Shared asset is missing: {required.relative_to(ROOT)}")
    app = APP_JS.read_text(encoding="utf-8")
    css = CSS.read_text(encoding="utf-8")

    checks = [
        (home.lang, "Homepage language attribute is present"),
        (home.viewport, "Homepage viewport metadata is present"),
        (bool(home.title), "Homepage title is present"),
        (bool(home.description), "Homepage meta description is present"),
        (home.canonical == SITE_BASE, "Homepage self-canonical is correct"),
        ("@media(max-width:640px)" in css.replace(" ", ""), "Mobile breakpoint exists in shared CSS"),
        ("Local-first processing" in source, "Privacy label is present"),
        ('href="assets/css/app.css"' in source, "Homepage loads shared stylesheet"),
        ('src="assets/js/app.js"' in source, "Homepage loads shared application runtime"),
    ]

    section = app.split("const TOOLS = [", 1)
    if len(section) != 2:
        fail("Tool directory declaration is missing from app.js")
    tool_section = section[1].split("\n    ];", 1)[0]
    tool_ids = re.findall(r"\{id:'([^']+)'", tool_section)
    checks.append((len(tool_ids) == 15, f"Exactly 15 tool definitions exist (found {len(tool_ids)})"))
    if len(tool_ids) != len(set(tool_ids)):
        fail("Tool IDs must be unique")

    renderer_start = app.find("function renderTool(id)")
    binder_start = app.find("function bindTool(id)")
    binder_end = app.find("function bytes(n)", binder_start)
    if min(renderer_start, binder_start, binder_end) < 0:
        fail("Shared tool renderer/binder functions are missing")
    renderer = app[renderer_start:binder_start]
    binder = app[binder_start:binder_end]
    for tool_id in tool_ids:
        checks.append((tool_id in renderer, f"{tool_id} has a renderer"))
        checks.append((tool_id in binder, f"{tool_id} has a binder"))

    home_dupes = sorted(k for k, count in Counter(home.ids).items() if count > 1)
    checks.append((not home_dupes, "Homepage static HTML IDs are unique"))
    if not home.json_ld:
        fail("Homepage structured data is missing")
    try:
        home_schema = json.loads(home.json_ld[0])
    except json.JSONDecodeError as error:
        fail(f"Homepage JSON-LD is invalid: {error}")
    checks.append((home_schema.get("@type") == "WebSite", "Homepage WebSite JSON-LD is valid"))

    for tool_id, slug in SEO_PAGES.items():
        page_path = ROOT / "tools" / slug / "index.html"
        page_source, page = load_page(page_path)
        canonical = f"{SITE_BASE}tools/{slug}/"
        duplicates = sorted(k for k, count in Counter(page.ids).items() if count > 1)
        schema_ok = False
        if page.json_ld:
            try:
                schema_ok = json.loads(page.json_ld[0]).get("@type") == "BreadcrumbList"
            except json.JSONDecodeError:
                schema_ok = False
        checks.extend([
            (bool(page.title), f"{slug}: title present"),
            (bool(page.description), f"{slug}: meta description present"),
            (page.canonical == canonical, f"{slug}: self-canonical correct"),
            (f'data-tool-page="{tool_id}"' in page_source, f"{slug}: tool route mapping correct"),
            (schema_ok, f"{slug}: BreadcrumbList JSON-LD valid"),
            (not duplicates, f"{slug}: static HTML IDs unique"),
            ('href="../../assets/css/app.css"' in page_source, f"{slug}: shared stylesheet path correct"),
            ('src="../../assets/js/app.js"' in page_source, f"{slug}: shared runtime path correct"),
            ("<h1>" in page_source, f"{slug}: static H1 exists"),
            (f"tools/{slug}/" in home.links, f"Homepage has a crawlable link to {slug}"),
        ])


    # Performance: keep heavy browser libraries scoped to the pages that use them.
    page_sources = {}
    for slug in SEO_PAGES.values():
        page_sources[slug] = (ROOT / "tools" / slug / "index.html").read_text(encoding="utf-8")
    homepage_source = source

    def assert_asset_policy(page_name, page_source, forbidden, required=()):
        for marker in forbidden:
            checks.append((marker not in page_source, f"{page_name}: does not eagerly load {marker}"))
        for marker in required:
            checks.append((marker in page_source, f"{page_name}: loads required {marker}"))

    assert_asset_policy(
        "Homepage", homepage_source,
        ("pdf-lib@1.17.1", "jszip/3.10.1", "qrcodejs/1.0.0", "pdfjs-loader.js"),
        ("assets/js/app.js", "assets/css/app.css"),
    )
    for slug in ("image-resize", "image-compressor", "image-converter"):
        assert_asset_policy(
            slug, page_sources[slug],
            ("pdf-lib@1.17.1", "jszip/3.10.1", "qrcodejs/1.0.0", "pdfjs-loader.js"),
            ("../../assets/js/app.js", "../../assets/css/app.css"),
        )
    for slug in ("images-to-pdf", "pdf-merger", "pdf-splitter"):
        assert_asset_policy(
            slug, page_sources[slug],
            ("jszip/3.10.1", "qrcodejs/1.0.0", "pdfjs-loader.js"),
            ("pdf-lib@1.17.1", "../../assets/js/app.js"),
        )
    for slug in ("pdf-compressor", "pdf-to-images"):
        assert_asset_policy(
            slug, page_sources[slug],
            ("qrcodejs/1.0.0",),
            ("pdf-lib@1.17.1", "../../assets/js/app.js"),
        )
    assert_asset_policy(
        "qr-code-generator", page_sources["qr-code-generator"],
        ("pdf-lib@1.17.1", "jszip/3.10.1", "pdfjs-loader.js"),
        ("qrcodejs/1.0.0", "../../assets/js/app.js"),
    )
    for slug in ("json-formatter", "text-diff", "utm-builder", "password-generator", "uuid-hash", "unit-date-time-calculator"):
        assert_asset_policy(
            slug, page_sources[slug],
            ("pdf-lib@1.17.1", "jszip/3.10.1", "qrcodejs/1.0.0", "pdfjs-loader.js"),
            ("../../assets/js/app.js",),
        )
    checks.extend([
        ("let pdfJsPromise=null" in app, "PDF.js loader promise is lazy and shared"),
        ("document.createElement('script')" in app and "data-pdfjs-loader" in app and "APP_SCRIPT_URL" in app,
         "PDF.js is injected only when getPdfJs is requested"),
        ("PDF renderer did not load." in app and "PDF renderer did not initialize." in app, "Lazy PDF renderer has a clear user-facing error path"),
    ])

    pilot_titles = [load_page(ROOT / "tools" / slug / "index.html")[1].title for slug in SEO_PAGES.values()]
    checks.append((len(pilot_titles) == len(set(pilot_titles)), "All published tool page titles are unique"))

    sitemap_path = ROOT / "sitemap.xml"
    robots_path = ROOT / "robots.txt"
    sitemap = sitemap_path.read_text(encoding="utf-8") if sitemap_path.is_file() else ""
    robots = robots_path.read_text(encoding="utf-8") if robots_path.is_file() else ""
    expected_urls = [SITE_BASE] + [f"{SITE_BASE}tools/{slug}/" for slug in SEO_PAGES.values()]
    checks.append((bool(sitemap) and all(url in sitemap for url in expected_urls), "Sitemap lists the homepage and all published tool pages"))
    checks.append((f"Sitemap: {SITE_BASE}sitemap.xml" in robots, "robots.txt references the sitemap"))

    with tempfile.TemporaryDirectory(prefix="prahalad-tools-qa-") as temp_dir:
        for source_file in (APP_JS, PDFJS_LOADER):
            extension = ".mjs" if source_file == PDFJS_LOADER else ".js"
            syntax_file = Path(temp_dir) / (source_file.stem + extension)
            syntax_file.write_text(source_file.read_text(encoding="utf-8"), encoding="utf-8")
            result = subprocess.run(["node", "--check", str(syntax_file)], capture_output=True, text=True)
            if result.returncode:
                fail(f"{source_file.relative_to(ROOT)} failed Node syntax check: {result.stderr.strip()}")
    checks.append((True, "Shared JavaScript runtime passes Node syntax checks"))

    for passed, message in checks:
        print(f"{'PASS' if passed else 'FAIL'}: {message}")
    failures = [message for passed, message in checks if not passed]
    print(f"\nResult: {len(checks) - len(failures)}/{len(checks)} checks passed")
    if failures:
        sys.exit(1)


if __name__ == "__main__":
    main()

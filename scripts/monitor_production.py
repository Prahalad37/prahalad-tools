#!/usr/bin/env python3
"""Dependency-free production availability checks for Prahalad Tools."""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from html.parser import HTMLParser
import os
import socket
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

SITE_BASE = "https://prahalad37.github.io/prahalad-tools/"
USER_AGENT = "PrahaladToolsProductionMonitor/1.0 (+https://github.com/Prahalad37/prahalad-tools)"
DEFAULT_TIMEOUT = 15
DEFAULT_RETRIES = 2
MAX_HTML_BYTES = 2 * 1024 * 1024
MAX_ASSET_BYTES = 16 * 1024

TOOLS = (
    ("image-resize", "image-resize", "Free Image Resizer & Crop Tool | Prahalad Tools", "Resize images online"),
    ("image-compressor", "image-compress", "Free Image Compressor Online | Prahalad Tools", "Compress images online"),
    ("image-converter", "image-convert", "Free Image Format Converter: PNG, JPG & WebP | Prahalad Tools", "Convert image formats online"),
    ("pdf-merger", "pdf-merge", "Merge PDF Files Online Free | Prahalad Tools", "Merge PDF files online"),
    ("pdf-splitter", "pdf-split", "Split PDF & Extract Pages Online | Prahalad Tools", "Split a PDF and extract pages"),
    ("pdf-compressor", "pdf-compress", "Compress PDF Online | Prahalad Tools", "Compress a PDF online"),
    ("images-to-pdf", "images-pdf", "Convert Images to PDF Online | Prahalad Tools", "Convert images to PDF"),
    ("pdf-to-images", "pdf-images", "Convert PDF to PNG Images Online | Prahalad Tools", "Convert PDF pages to PNG images"),
    ("json-formatter", "json", "Free JSON Formatter & Validator Online | Prahalad Tools", "Format and validate JSON online"),
    ("text-diff", "diff", "Free Text Diff Checker Online | Prahalad Tools", "Compare text and code online"),
    ("qr-code-generator", "qr", "Free QR Code Generator Online | Prahalad Tools", "Generate a QR code online"),
    ("utm-builder", "utm", "Free UTM Campaign URL Builder | Prahalad Tools", "Build UTM campaign URLs online"),
    ("password-generator", "password", "Secure Password Generator Online | Prahalad Tools", "Generate a password online"),
    ("uuid-hash", "uuid-hash", "UUID v4 Generator & SHA-256 File Hash | Prahalad Tools", "Generate UUID v4 and SHA-256 hashes"),
    ("unit-date-time-calculator", "calculator", "Unit Converter, Date Difference & Time Calculator | Prahalad Tools", "Convert units, dates and time online"),
)
HOME_PAGE = {
    "path": "",
    "title": "Prahalad Tools — Free Everyday Online Utilities",
    "h1": "Everyday tools. Less friction.",
    "tool_id": None,
}
LOCAL_ASSETS = (
    ("Shared stylesheet", "assets/css/app.css", "css"),
    ("Shared application runtime", "assets/js/app.js", "js"),
    ("PDF.js loader", "assets/js/pdfjs-loader.js", "js"),
)
EXTERNAL_ASSETS = (
    ("PDF library (pdf-lib)", "https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js", "js"),
    ("ZIP library (JSZip)", "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js", "js"),
    ("QR code library", "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js", "js"),
    ("PDF.js module", "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/pdf.min.mjs", "js"),
    ("PDF.js worker", "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/pdf.worker.min.mjs", "js"),
)


class MonitorError(RuntimeError):
    """A permanent or exhausted production check failure."""


@dataclass(frozen=True)
class HttpResponse:
    body: bytes
    content_type: str
    status: int
    final_url: str


@dataclass(frozen=True)
class CheckResult:
    name: str
    url: str
    ok: bool
    detail: str
    elapsed_ms: int


class PageInspector(HTMLParser):
    """Extract only the public page markers required by the monitor."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.title_parts: list[str] = []
        self.headings: list[str] = []
        self.links: list[str] = []
        self.assets: list[str] = []
        self.tool_ids: list[str] = []
        self.tool_page_id: str | None = None
        self.has_tool_grid = False
        self._in_title = False
        self._current_h1: int | None = None

    def handle_starttag(self, tag: str, attrs) -> None:
        values = dict(attrs)
        if tag == "title":
            self._in_title = True
        if tag == "h1":
            self.headings.append("")
            self._current_h1 = len(self.headings) - 1
        if tag == "br" and self._current_h1 is not None:
            self.headings[self._current_h1] += " "
        if tag == "a" and values.get("href"):
            self.links.append(values["href"])
        if tag == "a" and values.get("data-tool"):
            self.tool_ids.append(values["data-tool"])
        if tag == "link" and values.get("href"):
            if "stylesheet" in (values.get("rel") or "").lower().split():
                self.assets.append(values["href"])
        if tag == "script" and values.get("src"):
            self.assets.append(values["src"])
        if values.get("id") == "toolGrid":
            self.has_tool_grid = True
        if values.get("data-tool-page"):
            self.tool_page_id = values["data-tool-page"]

    def handle_data(self, data: str) -> None:
        if self._in_title:
            self.title_parts.append(data)
        if self._current_h1 is not None:
            self.headings[self._current_h1] += data

    def handle_endtag(self, tag: str) -> None:
        if tag == "title":
            self._in_title = False
        elif tag == "h1":
            self._current_h1 = None

    @staticmethod
    def normalize(value: str) -> str:
        return " ".join(value.split())

    @property
    def title(self) -> str:
        return self.normalize("".join(self.title_parts))

    @property
    def h1(self) -> str:
        return self.normalize(self.headings[0]) if self.headings else ""


def ensure_base_url(value: str) -> str:
    parsed = urllib.parse.urlparse(value)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError("Base URL must be an absolute HTTP or HTTPS URL.")
    if parsed.query or parsed.fragment:
        raise ValueError("Base URL must not contain a query string or fragment.")
    return value.rstrip("/") + "/"


def fetch_url(url: str, *, timeout: float = DEFAULT_TIMEOUT,
              retries: int = DEFAULT_RETRIES, max_bytes: int = MAX_HTML_BYTES,
              allow_truncate: bool = False) -> HttpResponse:
    """GET a URL without following redirects; retry only transient failures."""
    request = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT, "Accept": "*/*", "Cache-Control": "no-cache"},
        method="GET",
    )
    for attempt in range(retries + 1):
        try:
            opener = urllib.request.build_opener(_NoRedirectHandler)
            with opener.open(request, timeout=timeout) as response:
                status = getattr(response, "status", response.getcode())
                final_url = response.geturl()
                if status != 200:
                    raise MonitorError(f"HTTP {status}")
                if final_url != url:
                    raise MonitorError(f"unexpected final URL after redirect: {final_url}")
                body = response.read(max_bytes if allow_truncate else max_bytes + 1)
                if not allow_truncate and len(body) > max_bytes:
                    raise MonitorError(f"response exceeded inspection limit ({max_bytes} bytes)")
                return HttpResponse(body, response.headers.get_content_type().lower(), status, final_url)
        except urllib.error.HTTPError as error:
            if 300 <= error.code < 400:
                destination = error.headers.get("Location", "unknown destination")
                raise MonitorError(f"unexpected redirect: HTTP {error.code} to {destination}") from error
            if error.code == 429 or error.code >= 500:
                failure = f"temporary HTTP {error.code}"
            else:
                raise MonitorError(f"HTTP {error.code}") from error
        except (urllib.error.URLError, TimeoutError, socket.timeout, OSError) as error:
            reason = getattr(error, "reason", error)
            failure = f"network error: {reason}"
        if attempt >= retries:
            raise MonitorError(f"{failure} after {retries + 1} attempt(s)") from None
        time.sleep(min(0.5 * (2 ** attempt), 2.0))
    raise MonitorError("request failed without a response")


class _NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def require_content_type(response: HttpResponse, accepted: set[str], name: str) -> None:
    if response.content_type not in accepted:
        expected = ", ".join(sorted(accepted))
        raise MonitorError(
            f"{name} returned Content-Type {response.content_type or 'missing'}; expected {expected}"
        )
    if not response.body:
        raise MonitorError(f"{name} returned an empty response body")


def has_asset_reference(assets: list[str], suffix: str) -> bool:
    return any(urllib.parse.urlparse(item).path.endswith(suffix) for item in assets)


def validate_page_html(body: bytes, spec: dict, base_url: str) -> str:
    if len(body) < 300:
        raise MonitorError("page content is unexpectedly short")
    source = body.decode("utf-8", errors="replace")
    inspector = PageInspector()
    try:
        inspector.feed(source)
        inspector.close()
    except Exception as error:
        raise MonitorError(f"HTML could not be parsed: {error}") from error
    if inspector.title != spec["title"]:
        raise MonitorError(
            f"page title mismatch: expected {spec['title']!r}, got {inspector.title or 'missing'!r}"
        )
    if inspector.h1 != spec["h1"]:
        raise MonitorError(
            f"main heading mismatch: expected {spec['h1']!r}, got {inspector.h1 or 'missing'!r}"
        )
    for asset_suffix in ("assets/css/app.css", "assets/js/app.js"):
        if not has_asset_reference(inspector.assets, asset_suffix):
            raise MonitorError(f"page does not reference required shared asset: {asset_suffix}")
    if spec.get("tool_id"):
        if inspector.tool_page_id != spec["tool_id"]:
            raise MonitorError(
                f"tool route marker mismatch: expected {spec['tool_id']!r}, "
                f"got {inspector.tool_page_id or 'missing'!r}"
            )
    else:
        if not inspector.has_tool_grid:
            raise MonitorError("homepage tool directory is missing")
        expected_ids = {tool[1] for tool in TOOLS}
        if len(inspector.tool_ids) != 15 or set(inspector.tool_ids) != expected_ids:
            raise MonitorError(
                f"homepage tool directory mismatch: expected 15 unique tool links, "
                f"found {len(inspector.tool_ids)}"
            )
        missing_links = [
            f"tools/{slug}/" for slug, _, _, _ in TOOLS
            if f"tools/{slug}/" not in inspector.links
        ]
        if missing_links:
            raise MonitorError("homepage is missing crawlable tool links: " + ", ".join(missing_links))
    return f"title and heading match; {len(source)} HTML characters inspected"


def validate_sitemap(body: bytes, base_url: str) -> str:
    try:
        root = ET.fromstring(body)
    except ET.ParseError as error:
        raise MonitorError(f"invalid XML: {error}") from error
    if root.tag.rsplit("}", 1)[-1] != "urlset":
        raise MonitorError("XML root is not a sitemap urlset")
    locations = {
        node.text.strip() for node in root.iter()
        if node.tag.rsplit("}", 1)[-1] == "loc" and node.text and node.text.strip()
    }
    expected = {base_url}
    expected.update(urllib.parse.urljoin(base_url, f"tools/{slug}/") for slug, _, _, _ in TOOLS)
    missing = sorted(expected - locations)
    if missing:
        raise MonitorError("sitemap is missing required URLs: " + ", ".join(missing))
    if len(locations) != 16:
        raise MonitorError(f"sitemap should list 16 URLs (homepage + 15 tools); found {len(locations)}")
    return "valid XML; homepage and all 15 tool routes are listed"


def validate_robots(body: bytes, base_url: str) -> str:
    text = body.decode("utf-8", errors="replace")
    normalized_lines = [line.strip().lower() for line in text.splitlines()]
    required_sitemap = f"sitemap: {urllib.parse.urljoin(base_url, 'sitemap.xml')}".lower()
    if "user-agent: *" not in normalized_lines:
        raise MonitorError("robots.txt is missing the wildcard user-agent rule")
    if "allow: /" not in normalized_lines:
        raise MonitorError("robots.txt is missing the site-wide Allow: / rule")
    if required_sitemap not in normalized_lines:
        raise MonitorError(f"robots.txt does not reference {required_sitemap}")
    return "robots rules and sitemap reference are present"


def validate_asset(response: HttpResponse, kind: str, name: str) -> str:
    accepted = {"text/css"} if kind == "css" else {
        "application/javascript", "text/javascript", "application/x-javascript"
    }
    require_content_type(response, accepted, name)
    sample = response.body.lstrip()[:512].lower()
    if sample.startswith(b"<!doctype html") or sample.startswith(b"<html"):
        raise MonitorError(f"{name} returned HTML instead of an asset")
    return f"HTTP 200; {response.content_type}; response is non-empty"


def build_checks(base_url: str) -> list[dict]:
    checks: list[dict] = []
    pages = [HOME_PAGE] + [
        {"path": f"tools/{slug}/", "title": title, "h1": h1, "tool_id": tool_id}
        for slug, tool_id, title, h1 in TOOLS
    ]
    for page in pages:
        name = "Homepage" if not page["path"] else f"Tool page: {page['path'].split('/')[1]}"
        checks.append({
            "name": name, "url": urllib.parse.urljoin(base_url, page["path"]),
            "kind": "page", "spec": page,
        })
    checks.extend([
        {"name": "sitemap.xml", "url": urllib.parse.urljoin(base_url, "sitemap.xml"), "kind": "sitemap"},
        {"name": "robots.txt", "url": urllib.parse.urljoin(base_url, "robots.txt"), "kind": "robots"},
    ])
    for name, path, kind in LOCAL_ASSETS:
        checks.append({
            "name": name, "url": urllib.parse.urljoin(base_url, path),
            "kind": "asset", "asset_kind": kind,
        })
    for name, url, kind in EXTERNAL_ASSETS:
        checks.append({"name": name, "url": url, "kind": "asset", "asset_kind": kind})
    return checks


def run_check(spec: dict, base_url: str, timeout: float, retries: int) -> CheckResult:
    started = time.monotonic()
    try:
        limit = MAX_HTML_BYTES if spec["kind"] in ("page", "sitemap", "robots") else MAX_ASSET_BYTES
        response = fetch_url(
            spec["url"], timeout=timeout, retries=retries, max_bytes=limit,
            allow_truncate=spec["kind"] == "asset",
        )
        kind = spec["kind"]
        if kind == "page":
            require_content_type(response, {"text/html"}, spec["name"])
            detail = validate_page_html(response.body, spec["spec"], base_url)
        elif kind == "sitemap":
            require_content_type(response, {"application/xml", "text/xml"}, spec["name"])
            detail = validate_sitemap(response.body, base_url)
        elif kind == "robots":
            require_content_type(response, {"text/plain"}, spec["name"])
            detail = validate_robots(response.body, base_url)
        else:
            detail = validate_asset(response, spec["asset_kind"], spec["name"])
        return CheckResult(spec["name"], spec["url"], True, detail, int((time.monotonic() - started) * 1000))
    except Exception as error:
        return CheckResult(
            spec["name"], spec["url"], False, str(error),
            int((time.monotonic() - started) * 1000),
        )


def markdown_cell(value: str) -> str:
    return value.replace("|", "\\|").replace("\r", " ").replace("\n", " ")


def write_summary(results: list[CheckResult], elapsed_ms: int, base_url: str) -> None:
    passed = sum(result.ok for result in results)
    failed = len(results) - passed
    overall = "PASS" if failed == 0 else "FAIL"
    lines = [
        "## Prahalad Tools — Production availability",
        "",
        f"**Result:** {overall} · **Checks:** {passed}/{len(results)} passed · "
        f"**Duration:** {elapsed_ms / 1000:.1f}s",
        "",
        f"**Target:** {base_url}",
        "",
        "| Check | Status | Time | Details |",
        "|---|---:|---:|---|",
    ]
    for result in results:
        status = "PASS" if result.ok else "FAIL"
        lines.append(
            f"| {markdown_cell(result.name)} | {status} | {result.elapsed_ms} ms | "
            f"{markdown_cell(result.detail)} |"
        )
    if failed:
        lines.extend(["", "### Failed checks"])
        for result in results:
            if not result.ok:
                lines.append(
                    f"- **{markdown_cell(result.name)}** — {markdown_cell(result.url)}: "
                    f"{markdown_cell(result.detail)}"
                )
    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary_path:
        with open(summary_path, "a", encoding="utf-8") as summary:
            summary.write("\n".join(lines) + "\n")
    print("\n".join(lines))


def main() -> int:
    parser = argparse.ArgumentParser(description="Check Prahalad Tools production availability.")
    parser.add_argument(
        "--base-url", default=os.environ.get("PRAHALAD_TOOLS_BASE_URL", SITE_BASE),
        help="Site base URL (defaults to the published GitHub Pages URL).",
    )
    parser.add_argument("--timeout", type=float, default=DEFAULT_TIMEOUT, help="Per-request timeout in seconds.")
    parser.add_argument("--retries", type=int, default=DEFAULT_RETRIES, help="Retries for transient network/5xx failures.")
    args = parser.parse_args()
    if args.timeout <= 0 or args.retries < 0 or args.retries > 5:
        parser.error("--timeout must be positive and --retries must be between 0 and 5")
    try:
        base_url = ensure_base_url(args.base_url)
    except ValueError as error:
        parser.error(str(error))

    checks = build_checks(base_url)
    print(f"Prahalad Tools production monitor — {len(checks)} checks")
    print(f"Target: {base_url} | timeout: {args.timeout}s | retries: {args.retries}")
    started = time.monotonic()
    with ThreadPoolExecutor(max_workers=6) as executor:
        results = list(executor.map(
            lambda item: run_check(item, base_url, args.timeout, args.retries), checks
        ))
    elapsed_ms = int((time.monotonic() - started) * 1000)
    for result in results:
        status = "PASS" if result.ok else "FAIL"
        stream = sys.stdout if result.ok else sys.stderr
        print(
            f"{status} | {result.name} | {result.url} | "
            f"{result.elapsed_ms} ms | {result.detail}",
            file=stream,
        )
        if not result.ok:
            annotation = result.detail.replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")
            print(f"::error::{result.name}: {annotation}")
    write_summary(results, elapsed_ms, base_url)
    failed = [result for result in results if not result.ok]
    print(f"\nFinal result: {len(results) - len(failed)}/{len(results)} checks passed.")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())

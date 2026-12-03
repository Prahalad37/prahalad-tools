#!/usr/bin/env python3
"""Safe local tests for the production monitor; no public endpoint is modified."""
from __future__ import annotations

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import monitor_production as monitor  # noqa: E402


class FixtureHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/redirect":
            self.send_response(302)
            self.send_header("Location", "/ok")
            self.end_headers()
            return
        if self.path == "/missing.css":
            self.send_response(404)
            self.send_header("Content-Type", "text/plain")
            self.end_headers()
            self.wfile.write(b"not found")
            return
        if self.path == "/bad.html":
            body = b"<!doctype html><html><head><title>Wrong title</title></head><body><h1>Unexpected content</h1><p>" + (b"fixture " * 50) + b"</p></body></html>"
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        body = b"/* fixture stylesheet */"
        self.send_response(200)
        self.send_header("Content-Type", "text/css")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format, *args):
        return


class ProductionMonitorTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), FixtureHandler)
        cls.thread = Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.base = f"http://127.0.0.1:{cls.server.server_port}/"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=2)

    def test_unexpected_redirect_is_rejected(self):
        with self.assertRaisesRegex(monitor.MonitorError, "unexpected redirect: HTTP 302"):
            monitor.fetch_url(self.base + "redirect", timeout=2, retries=0)

    def test_missing_resource_reports_http_404(self):
        with self.assertRaisesRegex(monitor.MonitorError, "HTTP 404"):
            monitor.fetch_url(self.base + "missing.css", timeout=2, retries=0)

    def test_wrong_page_title_is_detected(self):
        response = monitor.fetch_url(self.base + "bad.html", timeout=2, retries=0)
        spec = {
            "title": "Expected production title",
            "h1": "Expected heading",
            "tool_id": "sample-tool",
        }
        with self.assertRaisesRegex(monitor.MonitorError, "page title mismatch"):
            monitor.validate_page_html(response.body, spec, self.base)

    def test_homepage_static_links_are_checked(self):
        links = "".join(
            f'<a href="tools/{slug}/">{slug}</a>'
            for slug, _, _, _ in monitor.TOOLS
        )
        markup = (
            '<!doctype html><html><head><title>Prahalad Tools — Free Everyday Online Utilities</title>'
            '<link rel="stylesheet" href="assets/css/app.css"></head><body>'
            '<h1>Everyday tools.<br>Less friction.</h1><div id="toolGrid"></div>'
            '<script src="assets/js/app.js"></script>' + links + ('<p>content</p>' * 20)
            + '</body></html>'
        )
        spec = {
            "title": monitor.HOME_PAGE["title"],
            "h1": monitor.HOME_PAGE["h1"],
            "tool_id": None,
        }
        detail = monitor.validate_page_html(markup.encode("utf-8"), spec, self.base)
        self.assertIn("title and heading match", detail)

    def test_valid_asset_content_type_is_accepted(self):
        response = monitor.fetch_url(self.base + "ok", timeout=2, retries=0)
        detail = monitor.validate_asset(response, "css", "Fixture stylesheet")
        self.assertIn("HTTP 200", detail)


if __name__ == "__main__":
    unittest.main(verbosity=2)

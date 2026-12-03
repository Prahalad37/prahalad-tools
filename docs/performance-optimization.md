# Phase 3.2 — Performance optimization

## Current architecture and findings

Prahalad Tools is a static GitHub Pages project with one shared JavaScript runtime and one shared stylesheet. Every utility processes user-provided files in the browser.

The previous HTML eagerly requested PDF and QR dependencies across several unrelated routes. The homepage loaded libraries it did not use. PDF.js initialized during initial navigation on PDF-oriented pages even when the user did not start a PDF render operation.

## Optimizations in this branch

- Homepage requests only the shared application runtime and stylesheet.
- Image resize, compression and conversion pages no longer request pdf-lib, JSZip, QRCode.js or PDF.js.
- Images-to-PDF, PDF merge and PDF split pages load only pdf-lib.
- PDF compressor and PDF-to-images load pdf-lib; PDF-to-images also loads JSZip.
- PDF.js is injected by the shared runtime only when a PDF rendering action is invoked.
- QR generator loads QRCode.js, but not PDF or ZIP libraries.
- Static QA and Playwright enforce these dependency rules and PDF.js lazy loading.
- Files remain local to the browser. No upload endpoint or analytics code was introduced.

## Reproduce Lighthouse lab measurements

Requirements: Node.js 24 and Chromium.

Install Lighthouse locally without adding it to the production package manifest:

```bash
npm install --no-save --no-audit --no-fund lighthouse@12.8.2
npx playwright install chromium
```

Representative matrix (mobile + desktop):

```bash
PERFORMANCE_AUDIT_MODE=smoke node scripts/performance_audit.js
```

Full matrix (all 16 routes × mobile and desktop = 32 lab runs):

```bash
PERFORMANCE_AUDIT_MODE=full node scripts/performance_audit.js
```

Each run writes JSON and HTML Lighthouse reports to `performance-reports/`, along with `summary.json` and `summary.md`.

In GitHub Actions, open **Performance Audit** and choose **Run workflow**. Select `full` for all routes or `smoke` for representative routes. Pull requests that touch pages/assets also run the smoke matrix automatically.

## Metrics and interpretation

Lab values include Performance score, LCP, CLS, FCP, Total Blocking Time, Speed Index and total transfer weight. Navigation-mode Lighthouse does not provide a reliable field INP measurement; the report marks INP as unavailable.

PageSpeed Insights can show CrUX field data for eligible origins/URLs. Low-traffic routes may have no field data. Missing field data must remain unavailable, not inferred from Lighthouse lab timings.

References:
- https://developers.google.com/speed/docs/insights/v5/reference/pagespeedapi/runpagespeed
- https://developers.google.com/speed/docs/insights/v5/about
- https://developer.chrome.com/docs/crux/guides/pagespeed-insights

## Initial informational budgets

These are early regression tripwires, not release acceptance claims:
- Performance score: 75+
- Lab LCP: 4,000 ms or less
- Lab CLS: 0.15 or less
- Total transfer: 700 KB or less
- Total Blocking Time: 500 ms or less

Use several identical runs before tightening budgets. Field Core Web Vitals targets remain LCP ≤ 2.5 seconds, INP ≤ 200 milliseconds and CLS ≤ 0.1 at the 75th percentile.

## Known limitations and next opportunities

- GitHub Pages does not let this repository set arbitrary Cache-Control headers or enable server-side Brotli/gzip.
- CSS is a single ~15.7 KB shared stylesheet. Avoid splitting it until diagnostics show render-path value.
- The shared runtime is ~47 KB of source text; minification could be considered after repeatable measurements.
- The stylesheet uses system font stacks, so no external font transfer or font swap is required.
- There are no large first-party image assets in the repository, so image lazy-loading is not a current opportunity.
- PDF and large-image transformations are CPU/memory intensive by nature; they run only after user action and remain local to the browser.
- The full Lighthouse matrix is expensive and scores vary with runner/network conditions. Budgets remain informational initially.

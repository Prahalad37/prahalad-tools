# Prahalad Tools

**Everyday computer utilities, simplified.**

Prahalad Tools is a lightweight, mobile-friendly collection of 15 everyday utilities for image work, PDFs, development, marketing, security and calculations.

## Live site

Once GitHub Pages is enabled and the deployment workflow succeeds:

- https://prahalad37.github.io/prahalad-tools/

## Included utilities

### Images
1. Image resize and crop
2. Image compression
3. Image format conversion

### PDF
4. Merge PDFs
5. Extract / split PDF pages
6. Compress PDF (rasterized output; searchable text and vector quality are not preserved)
7. Convert images to PDF
8. Convert PDF pages to images

### Developer
9. JSON formatter / validator / minifier
10. Text comparison (diff)

### Marketing
11. QR code generator
12. UTM campaign URL builder

### Security and everyday work
13. Password generator (Web Crypto)
14. UUID v4 and SHA-256 file hash
15. Unit, date and time calculator

## Run locally

No build step or package installation is required.

With Python installed:

```bash
python3 -m http.server 8000
```

Open http://localhost:8000 in your browser.

You can also open `index.html` directly, though some browser features (such as clipboard access) work best over localhost or HTTPS.

## Deploy to GitHub Pages

The repository includes a GitHub Actions workflow at `.github/workflows/deploy.yml`.

1. Open **Settings → Pages** in this repository.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Push changes to `main` or run **Deploy to GitHub Pages** manually from the Actions tab.
4. Check the workflow run and its deployment environment for the published URL.

Every successful push to `main` triggers a new deployment.

## Privacy and external dependencies

- The app is designed for local-first processing: selected files are processed in the browser and are not intentionally uploaded to a Prahalad Tools backend.
- Third-party JavaScript libraries are loaded from public CDNs (cdnjs, unpkg and jsDelivr). An internet connection is required to load those dependencies.
- QR generation, PDF operations and PDF rendering depend on those external libraries.
- Do not use this MVP with highly sensitive files until you have reviewed the code, network activity and dependencies in your own browser.
- Password generation uses the browser's Web Crypto API. Never share generated passwords.

## Known limitations

- The PDF compression utility rasterizes pages to create a smaller PDF; text search, selectable text, links and vector sharpness may be lost.
- Very large images or PDFs can exceed browser memory limits.
- Browser support varies. Use a current version of Chrome, Edge, Firefox or Safari, preferably over HTTPS.
- This is an MVP. Validate outputs with representative files before relying on it for business-critical work.

## Project status

Priority A MVP: 15 utilities implemented in a single static page. Additional testing, accessibility review, dependency pinning and performance work are recommended before broad production use.

## License

No open-source license has been added yet. Until a license is chosen and committed, normal copyright applies; public visibility does not by itself grant permission to reuse the code.


## Automated browser regression tests

This repository runs two quality gates before every GitHub Pages deployment:

1. **Static QA** checks the HTML structure, all 15 tool registrations, accessibility metadata and JavaScript syntax.
2. **Playwright browser QA** opens the actual site in Chromium, selects sample files, runs the utilities, checks downloaded outputs and validates calculations. Deployment is blocked if either gate fails.

Run the browser suite locally:

```bash
npm install
npx playwright install chromium
npm test
```

The browser suite covers all 15 Priority A utilities plus a mobile-layout smoke test. GitHub Actions uploads the Playwright HTML report, screenshots, videos and traces as a workflow artifact when available.


## Phase 1 — Minimal interface

The Phase 1 UI refresh keeps the 15 tool-processing functions intact while simplifying the homepage and utility workspace.

- Compact header with direct navigation and a local-first indicator.
- Plain-language headline and concise product summary.
- Searchable tool directory with category filters.
- Reduced visual decoration, consistent cards, controls and statuses.
- Responsive mobile layout and reduced-motion support.
- Automated browser coverage for the homepage plus all 15 utilities.

Development takes place on `phase-1/minimal-ui-redesign`. Feature-branch and pull-request runs execute QA without publishing a preview; GitHub Pages deployment remains restricted to a verified push on `main`.


## Phase 2 — Dedicated tool pages and SEO

The first batch publishes standalone, crawlable pages for all fifteen tools:

- `/tools/image-resize/`
- `/tools/image-compressor/`
- `/tools/image-converter/`
- `/tools/pdf-merger/`
- `/tools/pdf-splitter/`
- `/tools/pdf-compressor/`
- `/tools/images-to-pdf/`
- `/tools/pdf-to-images/`
- `/tools/json-formatter/`
- `/tools/text-diff/`
- `/tools/qr-code-generator/`
- `/tools/utm-builder/`
- `/tools/password-generator/`
- `/tools/uuid-hash/`
- `/tools/unit-date-time-calculator/`

The pages use one shared CSS and JavaScript runtime while keeping unique, source-rendered titles, descriptions, canonical URLs, breadcrumb structured data, instructions and tool-specific limitations. The homepage uses direct anchor links to all fifteen published pages.

The pages are static GitHub Pages documents. Selected files continue to be processed in the browser; no file-processing backend is introduced. All fifteen utilities now have dedicated, crawlable tool pages. The PDF compressor page explains its rasterized output, file/page limits and the fact that output size is not guaranteed to decrease. The Images to PDF page documents A4, US Letter and image-fit page sizes, white backgrounds for transparency, and browser-memory limits. The PDF to Images page documents PNG-in-ZIP output, 0.75×–3× rendering scale, the 100 MB / 100-page limits, and the loss of selectable document elements in raster images. The JSON Formatter page documents JSON syntax validation, pretty printing, minification, clipboard/download actions and in-browser processing. The Text & Code Diff page documents line-based comparison, unchanged/add/delete output, the 1,200,000 line-count product guard and local processing. The QR Code Generator page documents text/URL input, 100–1,000 px output sizing, error-correction levels, static-code limitations and CDN-based browser generation. The UTM Campaign Builder page documents six UTM fields, HTTP/HTTPS URL validation, preserving existing query parameters, and avoiding personal or sensitive values in visible campaign URLs. The Password Generator page documents 8–128 character length, selectable character groups, Web Crypto randomness and safe password handling. The UUID & SHA-256 page documents random UUID v4 identifiers, 64-character SHA-256 digests, local file processing and the 300 MB in-memory limit. The Unit, Date & Time Calculator page documents length, weight, temperature, digital storage and time conversions, absolute date gaps, approximate month calculations and overnight time durations.

# Phase 3.1 — Production monitoring

Prahalad Tools uses a dependency-free Python HTTP monitor for basic production availability. It is separate from the deployment workflow and does not run the Playwright browser suite on each scheduled check.

## What is checked

Each run performs 26 checks:

- Homepage and all 15 published tool routes: HTTP 200 without redirects, expected page title and H1, shared CSS/runtime references, and the homepage's 15 crawlable tool links.
- \`sitemap.xml\`: valid XML and all 16 expected page URLs.
- \`robots.txt\`: wildcard user-agent, site-wide allow rule, and sitemap reference.
- Shared local assets: \`assets/css/app.css\`, \`assets/js/app.js\`, and \`assets/js/pdfjs-loader.js\`.
- Pinned browser dependencies: pdf-lib, JSZip, QRCode.js, and the PDF.js module and worker.

The monitor checks HTTP status, final URL, basic content type, and required page markers. It does not execute JavaScript in a browser or submit user input/files.

## Schedule and manual run

GitHub Actions runs the monitor hourly at minute 17 UTC (minute 17 of every hour). GitHub schedules can be delayed during platform load, so this is an hourly target rather than a hard real-time guarantee.

To run it manually, open the repository's **Actions** tab, select **Production Availability Monitor**, choose **Run workflow**, select the branch, and start it.

The workflow also runs on pull requests to \`main\`: safe local failure-detection tests run first, followed by a live production check. The existing deployment workflow remains unchanged.

## Results and alerts

Every check prints a PASS/FAIL log line with the exact URL and reason. The workflow job summary contains a readable result table and a separate list of failures. Any failed check exits non-zero and fails the Actions run.

GitHub can send built-in web or email notifications for workflow runs. In GitHub **Settings → Notifications → System → Actions**, enable **On GitHub** or **Email**, and choose **Only notify for failed workflows** to reduce noise. Make sure the repository is watched and review the notification recipient shown for scheduled workflows.

No webhook, Slack, WhatsApp, or third-party alert secret is configured by this change. Slack/Teams delivery would require the relevant GitHub integration and subscription; a custom webhook, Telegram bot, or WhatsApp Business provider would require its endpoint/token credentials stored as GitHub Actions secrets. None is needed for the built-in GitHub notification path.

## Local use and safe failure tests

The monitor uses only the Python standard library:

\`\`\`bash
python scripts/monitor_production.py
python tests/test_production_monitor.py
\`\`\`

A different HTTP(S) target can be supplied for controlled testing with \`--base-url\`. The automated failure tests use a temporary local HTTP server to simulate a redirect, a missing resource (404), and incorrect page content. They do not modify or probe a third-party site.

## Operational limits

- The check runs from GitHub-hosted runners and represents availability from that runner's network path, not every user's ISP, device, or geography.
- Hourly checks can miss short outages between runs.
- External dependency checks verify reachability and content type, not JavaScript execution or compatibility. The existing Playwright suite remains the browser/functionality gate.
- GitHub scheduled workflows run only from the default branch and may be delayed by GitHub Actions load.

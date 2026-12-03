#!/usr/bin/env node
/* Reproducible Lighthouse lab audit for Prahalad Tools. */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const BASE_URL = process.env.PRAHALAD_TOOLS_BASE_URL || 'https://prahalad37.github.io/prahalad-tools/';
const OUTPUT_DIR = process.env.LIGHTHOUSE_OUTPUT_DIR || 'performance-reports';
const MODE = process.env.PERFORMANCE_AUDIT_MODE || 'smoke';
const STRATEGIES = ['mobile', 'desktop'];

const ROUTES = [
  { name: 'homepage', path: '' },
  { name: 'image-resize', path: 'tools/image-resize/' },
  { name: 'image-compressor', path: 'tools/image-compressor/' },
  { name: 'image-converter', path: 'tools/image-converter/' },
  { name: 'images-to-pdf', path: 'tools/images-to-pdf/' },
  { name: 'pdf-merger', path: 'tools/pdf-merger/' },
  { name: 'pdf-splitter', path: 'tools/pdf-splitter/' },
  { name: 'pdf-compressor', path: 'tools/pdf-compressor/' },
  { name: 'pdf-to-images', path: 'tools/pdf-to-images/' },
  { name: 'json-formatter', path: 'tools/json-formatter/' },
  { name: 'text-diff', path: 'tools/text-diff/' },
  { name: 'qr-code-generator', path: 'tools/qr-code-generator/' },
  { name: 'utm-builder', path: 'tools/utm-builder/' },
  { name: 'password-generator', path: 'tools/password-generator/' },
  { name: 'uuid-hash', path: 'tools/uuid-hash/' },
  { name: 'unit-date-time-calculator', path: 'tools/unit-date-time-calculator/' }
];

const SMOKE_ROUTES = new Set([
  'homepage', 'image-resize', 'images-to-pdf', 'pdf-to-images',
  'json-formatter', 'qr-code-generator', 'password-generator'
]);

const BUDGETS = {
  performanceScore: 75,
  lcpMs: 4000,
  cls: 0.15,
  totalTransferBytes: 700000,
  totalBlockingTimeMs: 500
};

function mkdir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function runLighthouse(url, strategy, routeName) {
  const outputPrefix = path.join(OUTPUT_DIR, `${routeName}-${strategy}.report`);
  const args = [
    'lighthouse', url,
    '--output=json', '--output=html',
    `--output-path=${outputPrefix}`,
    '--chrome-flags=--headless --no-sandbox --disable-dev-shm-usage',
    '--quiet', `--form-factor=${strategy}`,
    '--only-categories=performance',
    '--throttling-method=simulate',
    '--max-wait-for-load=45000'
  ];

  const result = spawnSync('npx', args, {
    encoding: 'utf8',
    timeout: 180000,
    maxBuffer: 20 * 1024 * 1024
  });

  if (result.error || result.status !== 0) {
    const reason = result.error ? result.error.message : (result.stderr || result.stdout || `exit ${result.status}`);
    throw new Error(`Lighthouse failed for ${routeName} (${strategy}): ${reason.trim()}`);
  }

  const jsonPath = `${outputPrefix}.json`;
  const htmlPath = `${outputPrefix}.html`;
  if (!fs.existsSync(jsonPath)) throw new Error(`Missing Lighthouse JSON: ${jsonPath}`);
  if (!fs.existsSync(htmlPath)) throw new Error(`Missing Lighthouse HTML: ${htmlPath}`);
  return JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
}

function numeric(audits, id) {
  const item = audits[id];
  return item && item.numericValue != null ? item.numericValue : null;
}

function metricRow(route, strategy, report) {
  const audits = report.audits || {};
  return {
    page: route.name,
    url: new URL(route.path, BASE_URL).href,
    device: strategy,
    performanceScore: report.categories?.performance?.score == null
      ? null : Math.round(report.categories.performance.score * 100),
    lcpMs: numeric(audits, 'largest-contentful-paint'),
    cls: numeric(audits, 'cumulative-layout-shift'),
    fcpMs: numeric(audits, 'first-contentful-paint'),
    tbtMs: numeric(audits, 'total-blocking-time'),
    speedIndexMs: numeric(audits, 'speed-index'),
    totalTransferBytes: numeric(audits, 'total-byte-weight'),
    inpMs: null,
    fieldData: 'Not measured by Lighthouse lab run; inspect PSI/CrUX separately.'
  };
}

function toMarkdown(rows) {
  const lines = [
    '# Prahalad Tools — Lighthouse performance audit',
    '',
    `Mode: **${MODE}**`,
    `Target: ${BASE_URL}`,
    `Generated: ${new Date().toISOString()}`,
    '',
    '> Lighthouse lab measurements from a GitHub-hosted runner; not real-user field data.',
    '',
    '| Page | Device | Perf | LCP ms | INP | CLS | FCP ms | TBT ms | Transfer bytes |',
    '|---|---|---:|---:|---|---:|---:|---:|---:|'
  ];
  for (const row of rows) {
    lines.push(
      `| ${row.page} | ${row.device} | ${row.performanceScore ?? 'n/a'} | ` +
      `${row.lcpMs == null ? 'n/a' : Math.round(row.lcpMs)} | n/a | ` +
      `${row.cls == null ? 'n/a' : row.cls.toFixed(3)} | ` +
      `${row.fcpMs == null ? 'n/a' : Math.round(row.fcpMs)} | ` +
      `${row.tbtMs == null ? 'n/a' : Math.round(row.tbtMs)} | ` +
      `${row.totalTransferBytes == null ? 'n/a' : Math.round(row.totalTransferBytes)} |`
    );
  }
  lines.push('', '## Informational budgets', '');
  lines.push(`- Performance score: ${BUDGETS.performanceScore}+`);
  lines.push(`- Lab LCP: ${BUDGETS.lcpMs} ms or less`);
  lines.push(`- Lab CLS: ${BUDGETS.cls} or less`);
  lines.push(`- Total transfer: ${BUDGETS.totalTransferBytes} bytes or less`);
  lines.push(`- Total Blocking Time: ${BUDGETS.totalBlockingTimeMs} ms or less`);
  lines.push('', '## Field data', '');
  lines.push('INP and real-user Core Web Vitals are not inferred from these lab runs. Missing CrUX data remains unavailable.');
  return lines.join('\n');
}

async function main() {
  mkdir(OUTPUT_DIR);
  const selected = MODE === 'full' ? ROUTES : ROUTES.filter(route => SMOKE_ROUTES.has(route.name));
  const rows = [];
  const unavailable = [];

  for (const route of selected) {
    for (const strategy of STRATEGIES) {
      const url = new URL(route.path, BASE_URL).href;
      console.log(`\nAuditing ${route.name} (${strategy}): ${url}`);
      try {
        const report = runLighthouse(url, strategy, route.name);
        const row = metricRow(route, strategy, report);
        rows.push(row);
        const warnings = [];
        if (row.performanceScore != null && row.performanceScore < BUDGETS.performanceScore) warnings.push('performance score');
        if (row.lcpMs != null && row.lcpMs > BUDGETS.lcpMs) warnings.push('lab LCP');
        if (row.cls != null && row.cls > BUDGETS.cls) warnings.push('lab CLS');
        if (row.totalTransferBytes != null && row.totalTransferBytes > BUDGETS.totalTransferBytes) warnings.push('transfer');
        if (row.tbtMs != null && row.tbtMs > BUDGETS.totalBlockingTimeMs) warnings.push('TBT');
        console.log(`${row.performanceScore}/100 | LCP ${row.lcpMs} | CLS ${row.cls} | TBT ${row.tbtMs} | transfer ${row.totalTransferBytes}`);
        if (warnings.length) console.warn(`::warning::${route.name} (${strategy}) informational budget warnings: ${warnings.join(', ')}`);
      } catch (error) {
        unavailable.push({ page: route.name, device: strategy, error: error.message });
        console.warn(`::warning::${error.message}`);
      }
    }
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    mode: MODE,
    budgets: BUDGETS,
    labResults: rows,
    unavailableRuns: unavailable,
    fieldData: {
      status: 'not-measured-by-this-script',
      note: 'Use PageSpeed Insights/CrUX. No field INP or CrUX metrics are synthesized.'
    }
  };
  fs.writeFileSync(path.join(OUTPUT_DIR, 'summary.json'), JSON.stringify(summary, null, 2));
  fs.writeFileSync(path.join(OUTPUT_DIR, 'summary.md'), toMarkdown(rows) + '\n');

  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, toMarkdown(rows) + '\n');
  }
  if (unavailable.length && process.env.FAIL_ON_LIGHTHOUSE_ERROR === 'true') process.exitCode = 1;
  console.log(`\nCompleted ${rows.length} Lighthouse runs; ${unavailable.length} unavailable.`);
}

main().catch(error => {
  console.error(error.stack || error.message || String(error));
  process.exit(1);
});

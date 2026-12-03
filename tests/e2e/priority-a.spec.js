const { test, expect } = require('@playwright/test');
const { PDFDocument, rgb, StandardFonts } = require('pdf-lib');
const JSZip = require('jszip');
const { PNG } = require('pngjs');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');

const BLUE = { r: 32, g: 91, b: 220, seed: 37 };
const ORANGE = { r: 232, g: 145, b: 35, seed: 91 };

function makePng(palette) {
  const width = 480;
  const height = 640;
  const image = new PNG({ width, height });
  let state = palette.seed >>> 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const noise = (state >>> 27) & 15;
      const stripe = Math.floor(y / 64) % 2 === 0 ? 0 : 8;
      const offset = (y * width + x) * 4;
      image.data[offset] = Math.min(255, palette.r + noise + stripe);
      image.data[offset + 1] = Math.min(255, palette.g + noise + stripe);
      image.data[offset + 2] = Math.min(255, palette.b + noise + stripe);
      image.data[offset + 3] = 255;
    }
  }
  return PNG.sync.write(image);
}

async function makePdfPage(width, height, palette, label, imageBytes) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([width, height]);
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);
  if (imageBytes) {
    const embedded = await pdf.embedPng(imageBytes);
    page.drawImage(embedded, { x: 0, y: 0, width, height });
  } else {
    page.drawRectangle({
      x: 0,
      y: 0,
      width,
      height,
      color: rgb(palette.r / 255, palette.g / 255, palette.b / 255)
    });
    page.drawText(label, {
      x: 40,
      y: height - 90,
      size: 28,
      font,
      color: rgb(1, 1, 1)
    });
  }
  return Buffer.from(await pdf.save());
}

async function makeTwoPageImagePdf(bluePng, orangePng) {
  const pdf = await PDFDocument.create();
  const blue = await pdf.embedPng(bluePng);
  const orange = await pdf.embedPng(orangePng);
  const pageA = pdf.addPage([612, 792]);
  pageA.drawImage(blue, { x: 0, y: 0, width: 612, height: 792 });
  const pageB = pdf.addPage([720, 900]);
  pageB.drawImage(orange, { x: 0, y: 0, width: 720, height: 900 });
  return Buffer.from(await pdf.save());
}

function fileUpload(name, mimeType, buffer) {
  return { name, mimeType, buffer };
}

async function readDownload(download) {
  const filePath = await download.path();
  if (!filePath) throw new Error('Browser did not create a downloadable file.');
  return fs.readFile(filePath);
}

async function openTool(page, id) {
  await page.locator('[data-tool="' + id + '"]').click();
  await expect(page.locator('#workView')).toHaveClass(/show/);
}

async function waitForPdfLibraries(page, includeZip = false) {
  await page.waitForFunction(
    (requireZip) => Boolean(window.PDFLib && (!requireZip || window.JSZip)),
    includeZip,
    { timeout: 30000 }
  );
}

async function waitForPdfRenderer(page) {
  await page.waitForFunction(
    () => Boolean(window.pdfjsLib),
    null,
    { timeout: 30000 }
  );
}

let bluePng;
let orangePng;
let bluePdf;
let orangePdf;
let twoPagePdf;

test.beforeAll(async () => {
  bluePng = makePng(BLUE);
  orangePng = makePng(ORANGE);
  bluePdf = await makePdfPage(612, 792, BLUE, 'BLUE TEST PAGE');
  orangePdf = await makePdfPage(720, 900, ORANGE, 'ORANGE TEST PAGE');
  twoPagePdf = await makeTwoPageImagePdf(bluePng, orangePng);
});

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#toolGrid [data-tool]')).toHaveCount(15);
});

test('01 Image resize and crop creates a PNG with the requested dimensions', async ({ page }) => {
  await openTool(page, 'image-resize');
  await page.locator('#imgFile').setInputFiles(fileUpload('qa-blue.png', 'image/png', bluePng));
  await expect(page.locator('#toolStatus')).toContainText('Loaded');
  await page.locator('#outW').fill('300');
  await page.locator('#outH').fill('400');
  await page.locator('#cropX').fill('0');
  await page.locator('#cropY').fill('0');
  await page.locator('#cropW').fill('100');
  await page.locator('#cropH').fill('100');
  await page.locator('#processImage').click();
  await expect(page.locator('#imageOutput')).toContainText('300 × 400');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#downloadImage').click();
  const output = await readDownload(await downloadPromise);
  const decoded = PNG.sync.read(output);
  expect(decoded.width).toBe(300);
  expect(decoded.height).toBe(400);
});

test('02 Image compressor produces a smaller-width WebP file', async ({ page }) => {
  await openTool(page, 'image-compress');
  await page.locator('#imgFile').setInputFiles(fileUpload('qa-blue.png', 'image/png', bluePng));
  await expect(page.locator('#toolStatus')).toContainText('Loaded');
  await page.locator('#maxWidth').fill('240');
  await page.locator('#quality').evaluate((element) => {
    element.value = '0.7';
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.locator('#imgOutFormat').selectOption('image/webp');
  await page.locator('#processImage').click();
  await expect(page.locator('#imageOutput')).toContainText('240 × 320');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#downloadImage').click();
  const output = await readDownload(await downloadPromise);
  expect(output.subarray(0, 4).toString()).toBe('RIFF');
  expect(output.subarray(8, 12).toString()).toBe('WEBP');
  expect(output.length).toBeGreaterThan(100);
});

test('03 Image format converter exports a real JPEG file', async ({ page }) => {
  await openTool(page, 'image-convert');
  await page.locator('#imgFile').setInputFiles(fileUpload('qa-blue.png', 'image/png', bluePng));
  await expect(page.locator('#toolStatus')).toContainText('Loaded');
  await page.locator('#imgOutFormat').selectOption('image/jpeg');
  await page.locator('#processImage').click();
  await expect(page.locator('#imageOutput')).toContainText('480 × 640');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#downloadImage').click();
  const output = await readDownload(await downloadPromise);
  expect(output[0]).toBe(0xff);
  expect(output[1]).toBe(0xd8);
  expect(output.length).toBeGreaterThan(100);
});

test('04 PDF merger accumulates files, reorders, removes and merges them in queue order', async ({ page }) => {
  await openTool(page, 'pdf-merge');
  const input = page.locator('#pdfFiles');
  await input.setInputFiles(fileUpload('qa-blue.pdf', 'application/pdf', bluePdf));
  await expect(page.locator('.pdf-queue-item')).toHaveCount(1);
  await input.setInputFiles(fileUpload('qa-orange.pdf', 'application/pdf', orangePdf));
  await expect(page.locator('.pdf-queue-item')).toHaveCount(2);

  await page.locator('.pdf-queue-item').nth(1).getByRole('button', { name: 'Move qa-orange.pdf up' }).click();
  await expect(page.locator('.pdf-queue-info strong').nth(0)).toContainText('qa-orange.pdf');
  await page.locator('.pdf-queue-item').nth(0).getByRole('button', { name: 'Move qa-orange.pdf down' }).click();
  await expect(page.locator('.pdf-queue-info strong').nth(0)).toContainText('qa-blue.pdf');

  await page.locator('.pdf-queue-item').nth(1).getByRole('button', { name: 'Remove qa-orange.pdf' }).click();
  await expect(page.locator('.pdf-queue-item')).toHaveCount(1);
  await input.setInputFiles(fileUpload('qa-orange.pdf', 'application/pdf', orangePdf));
  await expect(page.locator('.pdf-queue-item')).toHaveCount(2);

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#mergePdf').click();
  const output = await readDownload(await downloadPromise);
  const merged = await PDFDocument.load(output);
  expect(merged.getPageCount()).toBe(2);
  expect(merged.getPage(0).getWidth()).toBeCloseTo(612, 1);
  expect(merged.getPage(1).getWidth()).toBeCloseTo(720, 1);
});

test('05 PDF split extracts the requested page only', async ({ page }) => {
  await openTool(page, 'pdf-split');
  await page.locator('#pdfFile').setInputFiles(fileUpload('qa-two-page.pdf', 'application/pdf', twoPagePdf));
  await page.locator('#pageRanges').fill('2');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#extractPdf').click();
  const output = await readDownload(await downloadPromise);
  const extracted = await PDFDocument.load(output);
  expect(extracted.getPageCount()).toBe(1);
  expect(extracted.getPage(0).getWidth()).toBeCloseTo(720, 1);
  expect(extracted.getPage(0).getHeight()).toBeCloseTo(900, 1);
});

test('06 PDF compressor returns a valid rasterized PDF with all pages', async ({ page }) => {
  await openTool(page, 'pdf-compress');
  await waitForPdfLibraries(page);
  await page.locator('#pdfFile').setInputFiles(fileUpload('qa-two-page.pdf', 'application/pdf', twoPagePdf));
  await expect.poll(() => page.evaluate(() => Boolean(window.pdfjsLib))).toBe(false);
  await page.locator('#pdfScale').fill('1.2');
  await page.locator('#pdfQuality').fill('0.65');
  await page.locator('#compressPdf').click();
  await waitForPdfRenderer(page);
  await expect(page.locator('#toolStatus')).toContainText('Finished');
  await expect(page.locator('#pdfOutput')).toContainText('Compact PDF created');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#downloadPdf').click();
  const output = await readDownload(await downloadPromise);
  const compact = await PDFDocument.load(output);
  expect(compact.getPageCount()).toBe(2);
  expect(compact.getPage(0).getWidth()).toBeCloseTo(612, 1);
  expect(compact.getPage(1).getWidth()).toBeCloseTo(720, 1);
});

test('07 Images to PDF creates one A4 page per selected image', async ({ page }) => {
  await openTool(page, 'images-pdf');
  await page.locator('#imageFiles').setInputFiles([
    fileUpload('qa-blue.png', 'image/png', bluePng),
    fileUpload('qa-orange.png', 'image/png', orangePng)
  ]);
  await page.locator('#pageSize').selectOption('a4');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#imagesToPdf').click();
  await expect(page.locator('#toolStatus')).toContainText('Created a 2-page PDF');
  const output = await readDownload(await downloadPromise);
  const pdf = await PDFDocument.load(output);
  expect(pdf.getPageCount()).toBe(2);
  expect(pdf.getPage(0).getWidth()).toBeCloseTo(595.28, 0);
  expect(pdf.getPage(0).getHeight()).toBeCloseTo(841.89, 0);
});

test('08 PDF to images exports every page into a PNG ZIP', async ({ page }) => {
  await openTool(page, 'pdf-images');
  await waitForPdfLibraries(page, true);
  await expect.poll(() => page.evaluate(() => Boolean(window.pdfjsLib))).toBe(false);
  await page.locator('#pdfFile').setInputFiles(fileUpload('qa-two-page.pdf', 'application/pdf', twoPagePdf));
  await page.locator('#renderScale').fill('1.5');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#renderPdf').click();
  await waitForPdfRenderer(page);
  await expect(page.locator('#toolStatus')).toContainText('Rendered 2 pages');
  const output = await readDownload(await downloadPromise);
  const zip = await JSZip.loadAsync(output);
  const names = Object.keys(zip.files).filter((name) => !zip.files[name].dir).sort();
  expect(names).toEqual(['page-001.png', 'page-002.png']);
  const firstBytes = await zip.file('page-001.png').async('nodebuffer');
  const secondBytes = await zip.file('page-002.png').async('nodebuffer');
  const first = PNG.sync.read(firstBytes);
  const second = PNG.sync.read(secondBytes);
  expect(first.width).toBeGreaterThan(500);
  expect(first.height).toBeGreaterThan(700);
  expect(second.width).toBeGreaterThan(500);
  expect(second.height).toBeGreaterThan(700);
  const firstIndex = ((Math.floor(first.height / 2) * first.width) + Math.floor(first.width / 2)) * 4;
  const secondIndex = ((Math.floor(second.height / 2) * second.width) + Math.floor(second.width / 2)) * 4;
  expect(first.data[firstIndex + 2]).toBeGreaterThan(first.data[firstIndex] * 1.4);
  expect(second.data[secondIndex]).toBeGreaterThan(second.data[secondIndex + 2] * 1.4);
});

test('09 JSON formatter validates, formats, minifies and downloads JSON', async ({ page }) => {
  await openTool(page, 'json');
  await page.locator('#jsonInput').fill('{"name":"Prahalad","tools":15,"active":true}');
  await page.locator('#jsonPretty').click();
  await expect(page.locator('#toolStatus')).toContainText('Valid JSON');
  let value = JSON.parse(await page.locator('#jsonOutputText').inputValue());
  expect(value.name).toBe('Prahalad');
  expect(value.tools).toBe(15);

  await page.locator('#jsonMinify').click();
  value = JSON.parse(await page.locator('#jsonOutputText').inputValue());
  expect(value.active).toBe(true);
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#jsonDownload').click();
  const output = await readDownload(await downloadPromise);
  expect(JSON.parse(output.toString('utf8')).name).toBe('Prahalad');

  await page.locator('#jsonInput').fill('{"broken":');
  await page.locator('#jsonPretty').click();
  await expect(page.locator('#toolStatus')).toHaveClass(/error/);
});

test('10 Text diff reports additions and deletions', async ({ page }) => {
  await openTool(page, 'diff');
  await page.locator('#diffA').fill('alpha\nremove this\nkeep this');
  await page.locator('#diffB').fill('alpha\nadd this\nkeep this');
  await page.locator('#compareDiff').click();
  await expect(page.locator('#diffSummary')).toContainText('1 additions');
  await expect(page.locator('#diffSummary')).toContainText('1 deletions');
  await expect(page.locator('.diff-add')).toContainText('add this');
  await expect(page.locator('.diff-del')).toContainText('remove this');
  await page.locator('#clearDiff').click();
  await expect(page.locator('#diffOutput')).toBeHidden();
});

test('11 QR generator creates and downloads a valid PNG', async ({ page }) => {
  await openTool(page, 'qr');
  await page.locator('#qrText').fill('https://example.com/prahalad-tools');
  await page.locator('#makeQr').click();
  await expect(page.locator('#toolStatus')).toContainText('QR code generated');
  await expect(page.locator('#downloadQr')).toBeEnabled();
  await expect(page.locator('#qrResult img')).toBeVisible();
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#downloadQr').click();
  const output = await readDownload(await downloadPromise);
  const decoded = PNG.sync.read(output);
  expect(decoded.width).toBe(320);
  expect(decoded.height).toBe(320);
});

test('12 UTM builder preserves the destination and adds campaign parameters', async ({ page }) => {
  await openTool(page, 'utm');
  await page.locator('#utmUrl').fill('https://example.com/product?ref=homepage');
  await page.locator('#utmSource').fill('instagram');
  await page.locator('#utmMedium').fill('social');
  await page.locator('#utmCampaign').fill('automated-qa');
  await page.locator('#utmTerm').fill('tools');
  await page.locator('#utmContent').fill('hero banner');
  await page.locator('#buildUtm').click();
  await expect(page.locator('#toolStatus')).toContainText('Campaign URL is ready');
  const result = new URL(await page.locator('#utmOutput').inputValue());
  expect(result.origin).toBe('https://example.com');
  expect(result.pathname).toBe('/product');
  expect(result.searchParams.get('ref')).toBe('homepage');
  expect(result.searchParams.get('utm_source')).toBe('instagram');
  expect(result.searchParams.get('utm_medium')).toBe('social');
  expect(result.searchParams.get('utm_campaign')).toBe('automated-qa');
  expect(result.searchParams.get('utm_content')).toBe('hero banner');
});

test('13 Password generator creates a 20-character password with every selected set', async ({ page }) => {
  await openTool(page, 'password');
  await page.locator('#passLength').fill('20');
  await page.locator('#makePassword').click();
  await expect(page.locator('#toolStatus')).toContainText('Password generated using Web Crypto');
  const password = await page.locator('#passOutput').inputValue();
  expect(password).toHaveLength(20);
  expect(password).toMatch(/[a-z]/);
  expect(password).toMatch(/[A-Z]/);
  expect(password).toMatch(/[0-9]/);
  expect(password).toMatch(/[!@#$%^&*()\-_=+\[\]{}:,.?]/);
});

test('14 UUID v4 and SHA-256 hash produce correctly formatted results', async ({ page }) => {
  await openTool(page, 'uuid-hash');
  await page.locator('#makeUuid').click();
  const uuid = await page.locator('#uuidOutput').inputValue();
  expect(uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);

  const fixture = Buffer.from('Prahalad Tools SHA-256 automated test fixture', 'utf8');
  await page.locator('#hashFile').setInputFiles(fileUpload('qa-hash.txt', 'text/plain', fixture));
  await page.locator('#makeHash').click();
  await expect(page.locator('#toolStatus')).toContainText('SHA-256 calculated');
  const expected = crypto.createHash('sha256').update(fixture).digest('hex');
  await expect(page.locator('#hashOutput')).toHaveValue(expected);
});

test('15 Unit, date and time calculator returns correct conversions', async ({ page }) => {
  await openTool(page, 'calculator');
  await page.locator('#unitValue').fill('1000');
  await expect(page.locator('#unitResult')).toHaveValue('1');
  await page.locator('#unitType').selectOption('temperature');
  await page.locator('#unitFrom').selectOption('C');
  await page.locator('#unitTo').selectOption('F');
  await page.locator('#unitValue').fill('0');
  await expect(page.locator('#unitResult')).toHaveValue('32');

  await page.locator('#dateA').fill('2026-11-01');
  await page.locator('#dateB').fill('2026-11-15');
  await expect(page.locator('#dateResult .metric b').first()).toHaveText('14');

  await page.locator('#timeA').fill('23:00');
  await page.locator('#timeB').fill('01:15');
  await page.locator('#overnight').check();
  await expect(page.locator('#timeResult .metric b').first()).toHaveText('2h 15m');
  await expect(page.locator('#timeResult .metric b').nth(1)).toHaveText('2.25');
});

test('Responsive mobile layout keeps search and tool cards usable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('#searchInput')).toBeVisible();
  await expect(page.locator('#toolGrid [data-tool]')).toHaveCount(15);
  const columns = await page.locator('#toolGrid').evaluate((element) => getComputedStyle(element).gridTemplateColumns);
  expect(columns.trim().split(/\s+/)).toHaveLength(1);
  await page.locator('#searchInput').fill('JSON');
  await expect(page.locator('#toolGrid [data-tool]')).toHaveCount(1);
  await expect(page.locator('#toolGrid [data-tool]')).toContainText('JSON formatter');
});

test('Minimal homepage presents a clean directory with simple navigation', async ({ page }) => {
  await expect(page.locator('h1')).toContainText('Everyday tools.');
  await expect(page.locator('h1')).toContainText('Less friction.');
  await expect(page.locator('.hero-art')).toHaveCount(0);
  await expect(page.locator('.top-nav a[href="#directory"]')).toHaveText('All tools');
  await expect(page.locator('.privacy-pill')).toContainText('Local-first');
  await expect(page.locator('#searchInput')).toHaveAttribute('placeholder', 'Search tools by name or task…');
  await expect(page.locator('#toolGrid [data-tool]')).toHaveCount(15);
  const columns = await page.locator('#toolGrid').evaluate((element) => getComputedStyle(element).gridTemplateColumns);
  expect(columns.trim().split(/ +/)).toHaveLength(4);
});


test('The published tools have crawlable dedicated SEO routes', async ({ page }) => {
  const routes = [
    { slug: 'image-resize', title: 'Free Image Resizer & Crop Tool | Prahalad Tools', h1: 'Resize images online', selector: '#imgFile' },
    { slug: 'image-compressor', title: 'Free Image Compressor Online | Prahalad Tools', h1: 'Compress images online', selector: '#maxWidth' },
    { slug: 'image-converter', title: 'Free Image Format Converter: PNG, JPG & WebP | Prahalad Tools', h1: 'Convert image formats online', selector: '#imgOutFormat' },
    { slug: 'pdf-merger', title: 'Merge PDF Files Online Free | Prahalad Tools', h1: 'Merge PDF files online', selector: '#pdfFiles' },
    { slug: 'pdf-splitter', title: 'Split PDF & Extract Pages Online | Prahalad Tools', h1: 'Split a PDF and extract pages', selector: '#pageRanges' },
    { slug: 'pdf-compressor', title: 'Compress PDF Online | Prahalad Tools', h1: 'Compress a PDF online', selector: '#pdfScale' },
    { slug: 'images-to-pdf', title: 'Convert Images to PDF Online | Prahalad Tools', h1: 'Convert images to PDF', selector: '#imageFiles' },
    { slug: 'pdf-to-images', title: 'Convert PDF to PNG Images Online | Prahalad Tools', h1: 'Convert PDF pages to PNG images', selector: '#renderScale' },
    { slug: 'json-formatter', title: 'Free JSON Formatter & Validator Online | Prahalad Tools', h1: 'Format and validate JSON online', selector: '#jsonInput' },
    { slug: 'text-diff', title: 'Free Text Diff Checker Online | Prahalad Tools', h1: 'Compare text and code online', selector: '#diffA' },
    { slug: 'qr-code-generator', title: 'Free QR Code Generator Online | Prahalad Tools', h1: 'Generate a QR code online', selector: '#qrText' },
    { slug: 'utm-builder', title: 'Free UTM Campaign URL Builder | Prahalad Tools', h1: 'Build UTM campaign URLs online', selector: '#utmUrl' },
    { slug: 'password-generator', title: 'Secure Password Generator Online | Prahalad Tools', h1: 'Generate a password online', selector: '#passLength' },
    { slug: 'uuid-hash', title: 'UUID v4 Generator & SHA-256 File Hash | Prahalad Tools', h1: 'Generate UUID v4 and SHA-256 hashes', selector: '#uuidOutput' },
    { slug: 'unit-date-time-calculator', title: 'Unit Converter, Date Difference & Time Calculator | Prahalad Tools', h1: 'Convert units, dates and time online', selector: '#unitType' }
  ];
  for (const route of routes) {
    await page.goto('/tools/' + route.slug + '/');
    await expect(page).toHaveTitle(route.title);
    await expect(page.locator('h1')).toHaveText(route.h1);
    await expect(page.locator('#workView')).toHaveClass(/show/);
    await expect(page.locator(route.selector)).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href',
      'https://prahalad37.github.io/prahalad-tools/tools/' + route.slug + '/');
    const schemaText = await page.locator('script[type="application/ld+json"]').textContent();
    expect(JSON.parse(schemaText)['@type']).toBe('BreadcrumbList');
    await expect(page.locator('.seo-intro')).toBeVisible();
  }
});

test('Homepage and lightweight pages do not request heavyweight CDN libraries', async ({ page }) => {
  const requests = [];
  page.on('request', request => requests.push(request.url()));
  await page.goto('/');
  await expect(page.locator('#toolGrid [data-tool]')).toHaveCount(15);
  expect(requests.some(url => /pdf-lib|jszip|qrcodejs|pdfjs-dist/.test(url))).toBe(false);

  for (const slug of ['json-formatter', 'text-diff', 'utm-builder', 'password-generator', 'uuid-hash', 'unit-date-time-calculator']) {
    requests.length = 0;
    await page.goto('/tools/' + slug + '/');
    await expect(page.locator('#workView')).toHaveClass(/show/);
    expect(requests.some(url => /pdf-lib|jszip|qrcodejs|pdfjs-dist/.test(url))).toBe(false);
  }
});

test('Homepage exposes direct crawlable links to all fifteen published tool pages', async ({ page }) => {
  await page.goto('/');
  const routes = [
    ['image-resize', 'tools/image-resize/'],
    ['image-compress', 'tools/image-compressor/'],
    ['image-convert', 'tools/image-converter/'],
    ['pdf-merge', 'tools/pdf-merger/'],
    ['pdf-split', 'tools/pdf-splitter/'],
    ['pdf-compress', 'tools/pdf-compressor/'],
    ['images-pdf', 'tools/images-to-pdf/'],
    ['pdf-images', 'tools/pdf-to-images/'],
    ['json', 'tools/json-formatter/'],
    ['diff', 'tools/text-diff/'],
    ['qr', 'tools/qr-code-generator/'],
    ['utm', 'tools/utm-builder/'],
    ['password', 'tools/password-generator/'],
    ['uuid-hash', 'tools/uuid-hash/'],
    ['calculator', 'tools/unit-date-time-calculator/']
  ];
  for (const [id, href] of routes) {
    await expect(page.locator('#toolGrid a[data-tool="' + id + '"]')).toHaveAttribute('href', href);
  }
});

test('Sitemap and robots files expose the fifteen published tool URLs', async ({ page }) => {
  const sitemapResponse = await page.request.get('/sitemap.xml');
  expect(sitemapResponse.ok()).toBeTruthy();
  const sitemap = await sitemapResponse.text();
  for (const slug of ['image-resize', 'image-compressor', 'image-converter', 'pdf-merger', 'pdf-splitter', 'pdf-compressor', 'images-to-pdf', 'pdf-to-images', 'json-formatter', 'text-diff', 'qr-code-generator', 'utm-builder', 'password-generator', 'uuid-hash', 'unit-date-time-calculator']) {
    expect(sitemap).toContain('/tools/' + slug + '/');
  }
  const robotsResponse = await page.request.get('/robots.txt');
  expect(robotsResponse.ok()).toBeTruthy();
  expect(await robotsResponse.text()).toContain('sitemap.xml');
});

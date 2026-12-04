// Render the HTML sheets to A4 PDFs (and PNG previews) with Playwright.
const { chromium } = require('playwright');
const path = require('path');

const jobs = [
  ['sheets.html', 'AJ-truck-stickers-A4.pdf'],
  ['taillift-sheet.html', 'AJ-taillift-stickers-A4.pdf'],
  ['truck-guide-sheet.html', 'AJ-truck-guide-stickers-A4.pdf'],
];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 3 });
  for (const [html, pdf] of jobs) {
    await page.goto('file://' + path.join(__dirname, html), { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.pdf({ path: path.join(__dirname, pdf), format: 'A4', printBackground: true, preferCSSPageSize: true });
    console.log('wrote', pdf);
  }
  // previews of each page for checking
  await page.goto('file://' + path.join(__dirname, 'sheets.html'), { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const pages = await page.$$('.page');
  for (let i = 0; i < pages.length; i++) {
    await pages[i].screenshot({ path: path.join(process.argv[2] || __dirname, `preview-${i + 1}.png`) });
  }
  await browser.close();
})();

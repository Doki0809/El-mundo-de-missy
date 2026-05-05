'use strict';
/**
 * Renders an HTML card file headlessly and exports each .card element as PNG.
 * Usage: node src/tools/card-exporter.js <html-file> <output-dir>
 */
const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

async function exportCards(htmlFile, outputDir) {
  if (!fs.existsSync(htmlFile)) throw new Error(`HTML file not found: ${htmlFile}`);
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900, deviceScaleFactor: 2 });
  await page.goto(`file://${path.resolve(htmlFile)}`, { waitUntil: 'networkidle0', timeout: 30000 });

  // Wait for fonts and images to load
  await page.waitForTimeout(2000);

  const cardCount = await page.$$eval('.card, [data-card]', els => els.length);
  const slug = path.basename(htmlFile, '.html').replace(/^cards-/, '');
  const exported = [];

  for (let i = 0; i < cardCount; i++) {
    const card = (await page.$$('.card, [data-card]'))[i];
    if (!card) continue;

    const outFile = path.join(outputDir, `carbot-${slug}-card-${i + 1}.png`);
    await card.screenshot({ path: outFile, type: 'png' });
    exported.push(outFile);
    console.log(`Exported: ${outFile}`);
  }

  await browser.close();
  return exported;
}

// CLI usage
if (require.main === module) {
  const [, , htmlFile, outputDir = 'output'] = process.argv;
  if (!htmlFile) {
    console.error('Usage: node card-exporter.js <html-file> [output-dir]');
    process.exit(1);
  }
  exportCards(htmlFile, outputDir)
    .then(files => {
      console.log(`Done. ${files.length} card(s) exported.`);
      process.exit(0);
    })
    .catch(err => {
      console.error('Export failed:', err.message);
      process.exit(1);
    });
}

module.exports = { exportCards };

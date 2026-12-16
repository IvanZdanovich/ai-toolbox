/**
 * The extension's icons, drawn from the two sources beside this script:
 * `icons/icon-small.svg` for the 16 and 32 px toolbar sizes, where detail
 * blurs away, and `icons/icon.svg` for 48 and 128. Rendered by the Chromium
 * Playwright already installs for the e2e suite. `npm run icons`.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '../..');
const SOURCES = resolve(import.meta.dirname, 'icons');
const OUT = resolve(ROOT, 'chrome-extension/icons');
const SIZES = {
  16: 'icon-small.svg',
  32: 'icon-small.svg',
  48: 'icon.svg',
  128: 'icon.svg',
};

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const [size, source] of Object.entries(SIZES)) {
    const svg = readFileSync(resolve(SOURCES, source), 'utf8').replace(
      '<svg ',
      `<svg width="${size}" height="${size}" `
    );
    await page.setViewportSize({ width: Number(size), height: Number(size) });
    await page.setContent(
      `<style>html,body{margin:0;background:transparent}svg{display:block}</style>${svg}`
    );
    await page.locator('svg').screenshot({
      path: resolve(OUT, `icon-${size}.png`),
      omitBackground: true,
    });
    console.log(`icons/icon-${size}.png`);
  }
} finally {
  await browser.close();
}

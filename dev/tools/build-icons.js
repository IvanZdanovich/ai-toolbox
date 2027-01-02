/**
 * The extension's icons, scaled from the one source beside this script:
 * `icons/icon.png`, the toolbox on a transparent square. Each size keeps the
 * margins the toolbar and the store expect (art of 16, 31, 46 and 120 px in
 * 16, 32, 48 and 128). The picture is halved step by step before its last
 * scaling, so fine edges stay smooth even at 16 px. Rendered by the Chromium
 * Playwright already installs for the e2e suite. `npm run icons`.
 */

/* global Image, document -- the scaling runs in the page. */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '../..');
const SOURCE = resolve(import.meta.dirname, 'icons/icon.png');
const OUT = resolve(ROOT, 'chrome-extension/icons');
// Icon size: the art's size within it.
const SIZES = { 16: 16, 32: 31, 48: 46, 128: 120 };

const source = `data:image/png;base64,${readFileSync(SOURCE).toString('base64')}`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const icons = await page.evaluate(
    async ({ source, sizes }) => {
      const image = new Image();
      image.src = source;
      await image.decode();
      const canvasOf = (size) =>
        Object.assign(document.createElement('canvas'), {
          width: size,
          height: size,
        });
      const scaled = (from, size) => {
        const canvas = canvasOf(size);
        const context = canvas.getContext('2d');
        context.imageSmoothingQuality = 'high';
        context.drawImage(from, 0, 0, size, size);
        return canvas;
      };
      return Object.entries(sizes).map(([size, art]) => {
        let step = image;
        for (let at = image.width / 2; at >= art * 2; at /= 2) {
          step = scaled(step, at);
        }
        const icon = canvasOf(Number(size));
        const margin = (size - art) / 2;
        icon.getContext('2d').imageSmoothingQuality = 'high';
        icon.getContext('2d').drawImage(step, margin, margin, art, art);
        return [size, icon.toDataURL('image/png')];
      });
    },
    { source, sizes: SIZES }
  );
  for (const [size, url] of icons) {
    writeFileSync(
      resolve(OUT, `icon-${size}.png`),
      Buffer.from(url.split(',')[1], 'base64')
    );
    console.log(`icons/icon-${size}.png`);
  }
} finally {
  await browser.close();
}

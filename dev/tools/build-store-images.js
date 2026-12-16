/**
 * The Chrome Web Store images, built from the README screenshots in
 * docs/screenshots/: five 1280×800 screenshots, each a panel shot beside its
 * caption, and the 440×280 small promo tile. Written to docs/store/. Rendered
 * by the Chromium Playwright installs for the e2e suite.
 * `npm run store-images`.
 */

import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '../..');
const SHOTS = resolve(ROOT, 'docs/screenshots');
const OUT = resolve(ROOT, 'docs/store');

const SCREENS = [
  {
    file: 'templates.png',
    title: 'Reusable prompt templates',
    text: 'Save the prompts you repeat, with fields you fill in each time. A starter library is ready on first launch.',
  },
  {
    file: 'workflows.png',
    title: 'Agentic workflows',
    text: 'Chain prompts, saved templates and tool-using agents into one run you can repeat.',
  },
  {
    file: 'workflow-run.png',
    title: 'Watch every step run',
    text: 'Fill in the inputs, see each step and the tools an agent calls, and stop or continue at any point.',
  },
  {
    file: 'workflow-edit.png',
    title: 'Build steps without code',
    text: 'Ask the AI, let an agent work, or run a saved template. Insert buttons write the references for you.',
  },
  {
    file: 'settings.png',
    title: 'Your models, your keys',
    text: 'OpenAI, Claude, Gemini and more, or local models through Ollama and LM Studio. Keys stay on this device. Choose what the right-click menu and shortcut run.',
  },
];

const dataUrl = (path) =>
  `data:image/png;base64,${readFileSync(path).toString('base64')}`;

const icon = dataUrl(resolve(ROOT, 'chrome-extension/icons/icon-128.png'));

const BASE = `
  html, body { margin: 0; }
  body {
    font-family: -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
    background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%);
    color: #fff;
    display: flex; align-items: center; overflow: hidden;
  }
`;

const screenshotPage = ({ file, title, text }) => `
  <style>${BASE}
    body { width: 1280px; height: 800px; gap: 72px; padding: 0 96px; box-sizing: border-box; }
    .copy { flex: 1; }
    .brand { display: flex; align-items: center; gap: 14px; font-size: 24px; font-weight: 600; opacity: .9; }
    .brand img { width: 48px; height: 48px; }
    h1 { font-size: 52px; line-height: 1.15; margin: 32px 0 20px; }
    p { font-size: 26px; line-height: 1.45; margin: 0; opacity: .92; }
    .shot { max-height: 700px; max-width: 620px; border-radius: 14px; box-shadow: 0 24px 60px rgba(0,0,0,.35); }
  </style>
  <div class="copy">
    <div class="brand"><img src="${icon}">AI Toolbox</div>
    <h1>${title}</h1>
    <p>${text}</p>
  </div>
  <img class="shot" src="${dataUrl(resolve(SHOTS, file))}">
`;

const promoPage = `
  <style>${BASE}
    body { width: 440px; height: 280px; flex-direction: column; justify-content: center; gap: 14px; text-align: center; }
    img { width: 96px; height: 96px; }
    h1 { font-size: 34px; margin: 0; }
    p { font-size: 17px; margin: 0; opacity: .92; }
  </style>
  <img src="${icon}">
  <h1>AI Toolbox</h1>
  <p>Prompt templates and agentic workflows</p>
`;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage();

  await page.setViewportSize({ width: 1280, height: 800 });
  for (const [index, screen] of SCREENS.entries()) {
    await page.setContent(screenshotPage(screen));
    const path = resolve(OUT, `screenshot-${index + 1}.png`);
    await page.screenshot({ path });
    console.log(`docs/store/screenshot-${index + 1}.png`);
  }

  await page.setViewportSize({ width: 440, height: 280 });
  await page.setContent(promoPage);
  await page.screenshot({ path: resolve(OUT, 'promo-small.png') });
  console.log('docs/store/promo-small.png');
} finally {
  await browser.close();
}

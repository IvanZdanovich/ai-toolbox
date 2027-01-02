/**
 * The README screenshots in docs/screenshots/, taken from the extension
 * itself in dark mode: the side panel at 420×820 (templates, workflows, a
 * workflow's run form, its editor, the toolbox giving a tip) and the settings
 * page at 900×810. Loads chrome-extension/ unpacked into the Chromium
 * Playwright installs for the e2e suite, on a fresh profile, so the starter
 * library and the Mock AI provider are what show. Before each shot the toolbox
 * is stood still in its corner, so no fidget is caught half-way.
 * `npm run screenshots`; then `npm run store-images` for the store's copies.
 */

/* global URL, document -- Node's URL; document in the page. */

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '../..');
const EXTENSION = resolve(ROOT, 'chrome-extension');
const OUT = resolve(ROOT, 'docs/screenshots');
const PANEL = { width: 420, height: 820 };
const SETTINGS = { width: 900, height: 810 };
// The assistant shares a tip after this long left alone (assistant-remarks.js).
const TIP_WAIT_MS = 13_000;
const WORKFLOW = 'Research to Claude Skill';
const RUN_INPUTS = {
  'Enter theme...': 'Playwright end-to-end test flakiness',
  'Enter skill task...':
    'writing and de-flaking Playwright end-to-end tests for a React web app',
  'Enter nearby skills...':
    'visual-regression-testing, javascript-test-driven-development',
};

// Stands the toolbox still: no reaction under way, every loop at its start.
async function standStill(page) {
  await page.evaluate(() => {
    const figure = document.querySelector('.assistant-layer .toolbox');
    if (!figure) {
      return;
    }
    for (const name of [...figure.classList]) {
      if (/^(do|is|holds)-/.test(name)) {
        figure.classList.remove(name);
      }
    }
    for (const animation of figure.getAnimations({ subtree: true })) {
      animation.pause();
      animation.currentTime = 0;
    }
  });
  await page.waitForTimeout(300);
}

async function shot(page, file) {
  await standStill(page);
  await page.screenshot({ path: resolve(OUT, file) });
  console.log(`docs/screenshots/${file}`);
}

async function openPanel(context, id) {
  const page = await context.newPage();
  await page.setViewportSize(PANEL);
  await page.goto(`chrome-extension://${id}/sidepanel/sidepanel.html`);
  await page.locator('#templatesList .template-card').first().waitFor();
  // Let its entrance finish.
  await page.waitForTimeout(1500);
  return page;
}

async function openRunForm(page) {
  await page.getByRole('tab', { name: 'Workflows' }).click();
  await page
    .locator('#workflowsList .template-card-open', { hasText: WORKFLOW })
    .click();
  await page.getByPlaceholder('Enter theme...').waitFor();
}

const profile = mkdtempSync(join(tmpdir(), 'ai-toolbox-shots-'));
const context = await chromium.launchPersistentContext(profile, {
  // The full Chromium: the headless shell loads no extensions.
  channel: 'chromium',
  colorScheme: 'dark',
  viewport: PANEL,
  args: [
    `--disable-extensions-except=${EXTENSION}`,
    `--load-extension=${EXTENSION}`,
  ],
});
try {
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent('serviceworker'));
  const id = new URL(worker.url()).host;

  const page = await openPanel(context, id);
  await shot(page, 'templates.png');

  await page.getByRole('tab', { name: 'Workflows' }).click();
  await page.waitForTimeout(400);
  await shot(page, 'workflows.png');

  // Its tip, beside the empty run form waiting for its first field.
  await openRunForm(page);
  await page.getByPlaceholder('Enter theme...').focus();
  const tip = page.locator('.assistant-remark.is-tip').first();
  await tip.waitFor({ timeout: TIP_WAIT_MS + 10_000 });
  await page.waitForTimeout(600);
  await shot(page, 'assistant-tip.png');
  await tip.click();
  await tip.waitFor({ state: 'detached' });

  for (const [placeholder, text] of Object.entries(RUN_INPUTS)) {
    await page.getByPlaceholder(placeholder).fill(text);
  }
  await page.locator(':focus').blur();
  await shot(page, 'workflow-run.png');

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByText('Steps', { exact: true }).waitFor();
  // The editor focuses its name a moment after it opens.
  await page.waitForTimeout(600);
  await page.locator(':focus').blur();
  // Its corner falls on the editor's buttons: this shot is of the editor.
  await page.addStyleTag({ content: '.assistant-layer{visibility:hidden}' });
  await shot(page, 'workflow-edit.png');

  const settings = await context.newPage();
  await settings.setViewportSize(SETTINGS);
  await settings.goto(`chrome-extension://${id}/settings/settings.html`);
  await settings.waitForTimeout(1500);
  await shot(settings, 'settings.png');
} finally {
  await context.close();
  rmSync(profile, { recursive: true, force: true });
}

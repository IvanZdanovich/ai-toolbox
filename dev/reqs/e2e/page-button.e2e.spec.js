/**
 * Using the button beside selected text, in a real browser.
 *
 * One flow: turn the button on for a site in Settings, select a word there,
 * point at the button, run an action, read the answer. It answers what jsdom
 * cannot: that Chrome injects the script into that site and no other, and
 * where the button, its list and the card land on screen. The demo provider
 * answers, so no key and no network are needed.
 */

import { expect, extensionUrl, test } from '../support/playwright.driver.js';

test.use({ siteAccess: true });

const HTML = `<!doctype html><title>Otters</title>
<body style="margin:0;font:18px/1.6 Georgia,serif">
<p style="margin:60px 40px">Sea <b id="top">otters</b> hold hands while they sleep, so that they do not drift apart.</p>
<p style="position:absolute;bottom:4px;right:4px;margin:0">A word in the <b id="corner">corner</b></p>
</body>`;

// The button is drawn in a closed shadow root, which page scripts and
// Playwright's locators cannot enter; the DevTools protocol can.
async function inLayer(page, className) {
  const cdp = await page.context().newCDPSession(page);
  try {
    const { root } = await cdp.send('DOM.getDocument', {
      depth: -1,
      pierce: true,
    });
    const found = [];
    const walk = (node) => {
      const attributes = node.attributes ?? [];
      const classes = attributes[attributes.indexOf('class') + 1] ?? '';
      if (
        attributes.includes('class') &&
        classes.split(' ').includes(className)
      ) {
        found.push(node);
      }
      [...(node.children ?? []), ...(node.shadowRoots ?? [])].forEach(walk);
    };
    walk(root);
    return await Promise.all(
      found.map(async ({ nodeId }) => {
        const { object } = await cdp.send('DOM.resolveNode', { nodeId });
        const { result } = await cdp.send('Runtime.callFunctionOn', {
          objectId: object.objectId,
          returnByValue: true,
          functionDeclaration: `function () {
            const { x, y, width, height } = this.getBoundingClientRect();
            return { text: this.innerText, x, y, width, height };
          }`,
        });
        return result.value;
      })
    );
  } finally {
    await cdp.detach();
  }
}

async function shown(page, className) {
  let boxes = [];
  await expect
    .poll(async () => {
      boxes = (await inLayer(page, className)).filter(({ width }) => width > 0);
      return boxes.length;
    })
    .toBeGreaterThan(0);
  return boxes;
}

const centre = ({ x, y, width, height }) => [x + width / 2, y + height / 2];

function expectOnScreen(page, { x, y, width, height }) {
  const size = page.viewportSize();
  expect(x).toBeGreaterThanOrEqual(0);
  expect(y).toBeGreaterThanOrEqual(0);
  expect(x + width).toBeLessThanOrEqual(size.width);
  expect(y + height).toBeLessThanOrEqual(size.height);
}

test.describe('PageButton: Given the button turned on for one site in Settings', () => {
  let page;

  test.beforeAll(async ({ extensionContext, extensionId }) => {
    await extensionContext.route(/\.example\//, (route) =>
      route.fulfill({ contentType: 'text/html', body: HTML })
    );
    const settings = await extensionContext.newPage();
    await settings.goto(extensionUrl(extensionId, 'settings/settings.html'));
    await settings.getByLabel('Turn it on for a site').fill('reader.example');
    await settings
      .getByRole('button', { name: 'Turn on', exact: true })
      .click();
    await expect(
      settings.getByRole('button', { name: 'Turn off on reader.example' })
    ).toBeVisible();
    await settings.close();

    page = await extensionContext.newPage();
    await page.goto('https://reader.example/otters');
  });

  test('PageButton: Then pointing at it lists the starters, and one answers beside the text', async () => {
    await page.locator('#top').dblclick();
    const [trigger] = await shown(page, 'ai-toolbox-bubble-trigger');
    await page.mouse.move(...centre(trigger));
    const actions = await shown(page, 'ai-toolbox-bubble-action');
    expect(actions.map(({ text }) => text)).toEqual([
      'Define in Context',
      'Explain an Idiom',
      'Idiom Localization',
      'Fact-Check a Claim',
      'Find the Source',
      'Change this list',
    ]);
    await page.screenshot({ path: test.info().outputPath('list.png') });

    await page.mouse.click(...centre(actions[0]));

    await expect
      .poll(
        async () => (await inLayer(page, 'ai-toolbox-card-answer'))[0].text,
        {
          timeout: 20000,
        }
      )
      .toContain('placeholder from the demo provider');
    const [card] = await shown(page, 'ai-toolbox-card');
    expectOnScreen(page, card);
    await page.screenshot({ path: test.info().outputPath('answer.png') });
    await page.keyboard.press('Escape');
    await expect
      .poll(async () => (await inLayer(page, 'ai-toolbox-card')).length)
      .toBe(0);
  });

  test('PageButton: Then a workflow runs there too, without the side panel', async () => {
    await page.locator('#top').dblclick();
    const [trigger] = await shown(page, 'ai-toolbox-bubble-trigger');
    await page.mouse.move(...centre(trigger));
    const actions = await shown(page, 'ai-toolbox-bubble-action');
    const check = actions.find(({ text }) => text === 'Fact-Check a Claim');

    await page.mouse.click(...centre(check));

    await expect
      .poll(
        async () => (await inLayer(page, 'ai-toolbox-card-answer'))[0].text,
        { timeout: 20000 }
      )
      .toContain('placeholder from the demo provider');
    await page.keyboard.press('Escape');
  });

  test('PageButton: Then in the corner of the window the list opens inwards, clear of the edge', async () => {
    await page.locator('#corner').dblclick();
    const [trigger] = await shown(page, 'ai-toolbox-bubble-trigger');
    expectOnScreen(page, trigger);
    await page.mouse.move(...centre(trigger));

    const [list] = await shown(page, 'ai-toolbox-bubble-list');
    expectOnScreen(page, list);
    const [after] = await shown(page, 'ai-toolbox-bubble-trigger');
    expect(Math.abs(after.x - trigger.x)).toBeLessThan(2);
    expect(Math.abs(after.y - trigger.y)).toBeLessThan(2);
    await page.screenshot({ path: test.info().outputPath('corner.png') });
  });

  test('PageButton: Then another site never gets it', async ({
    extensionContext,
  }) => {
    const other = await extensionContext.newPage();
    await other.goto('https://other.example/otters');
    await other.locator('#top').dblclick();
    // As long as the button took to appear where it is on, and more.
    await other.waitForTimeout(1000);

    expect(await inLayer(other, 'ai-toolbox-bubble')).toEqual([]);
    await other.close();
  });
});

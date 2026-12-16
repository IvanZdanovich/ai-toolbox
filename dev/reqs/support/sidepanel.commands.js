/**
 * The side panel's UI commands — the multi-step things a user does, each one
 * named after the deed rather than the clicks it takes: open a section, write
 * a template, run the open one, clear the history.
 *
 * A case calls these and asserts on what the user then sees, so the sequence
 * of clicks lives in one place and a case stays a statement about the flow
 *. Nothing here asserts a requirement; a command
 * waits for the UI to settle and returns what the case needs to assert on
 *.
 */

import {
  confirmModal,
  editorTab,
  sidePanel,
  templateEditor,
  templateRunner,
} from './sidepanel.selectors.js';
import l10n from './en.localization.js';

/** Brings one of the three main sections to the front. */
export async function sidePanel_OpenSection(page, section) {
  await page.click(sidePanel.sections[section]);
  await page.waitForSelector(`#${section}.section.active`);
}

/**
 * Writes a template through the editor the way a user does — New Template,
 * fill the form, Save — and returns once the library shows it.
 */
export async function sidePanel_CreateTemplate(page, template) {
  await sidePanel_OpenSection(page, 'templates');
  await page.click(sidePanel.templates.create);
  await page.waitForSelector(`${editorTab.open} ${templateEditor.form}`);

  await page.fill(`${editorTab.open} ${templateEditor.name}`, template.name);
  if (template.description) {
    await page.fill(
      `${editorTab.open} ${templateEditor.description}`,
      template.description
    );
  }
  await page.fill(
    `${editorTab.open} ${templateEditor.prompt}`,
    template.prompt
  );
  await page.click(`${editorTab.open} ${templateEditor.save}`);

  await sidePanel_OpenSection(page, 'templates');
  await page.waitForSelector(
    `${sidePanel.templates.cards}:has-text("${template.name}")`
  );
}

/** Types into the name field without saving, for the cases about its cap. */
export async function sidePanel_OpenTemplateEditor(page, { name } = {}) {
  await sidePanel_OpenSection(page, 'templates');
  await page.click(sidePanel.templates.create);
  await page.waitForSelector(`${editorTab.open} ${templateEditor.form}`);
  if (name !== undefined) {
    await page.fill(`${editorTab.open} ${templateEditor.name}`, name);
  }
}

/** Opens a template's run tab by clicking its card, as a user does. */
export async function sidePanel_OpenTemplateRun(page, name) {
  await sidePanel_OpenSection(page, 'templates');
  await page.click(`${sidePanel.templates.cards}:has-text("${name}")`);
  await page.waitForSelector(`${editorTab.open} ${templateRunner.form}`);
  await page.waitForFunction(
    ([selector, prefix]) =>
      document.querySelector(selector)?.textContent.startsWith(prefix),
    [`${editorTab.open} ${editorTab.title}`, l10n.templateRunner.titlePrefix]
  );
}

/**
 * Fills the open run tab's fields, addressed by the label a user reads.
 * getByLabel resolves the accessible name however the field earns it — a
 * <label for> or an aria-label — so this says what it means rather than
 * pinning one attribute.
 */
export async function templateRun_FillInputs(page, values) {
  for (const [label, value] of Object.entries(values)) {
    await page
      .locator(`${editorTab.open} ${templateRunner.inputs}`)
      .getByLabel(label, { exact: true })
      .fill(value);
  }
}

/**
 * Presses Run on the open tab and returns the answer the panel shows, or null
 * if the panel shows an error instead.
 */
export async function templateRun_Execute(page) {
  await page.click(`${editorTab.open} ${templateRunner.run}`);

  const settled = await page.waitForFunction(
    ([openTab, result, error]) => {
      const shown = (selector) => {
        const el = document.querySelector(`${openTab} ${selector}`);
        return el && !el.classList.contains('hidden');
      };
      if (shown(result)) {
        return 'result';
      }
      return shown(error) ? 'error' : null;
    },
    [editorTab.open, templateRunner.result, templateRunner.error],
    { timeout: 30000 }
  );

  if ((await settled.jsonValue()) !== 'result') {
    return null;
  }
  return page.textContent(`${editorTab.open} ${templateRunner.resultContent}`);
}

/** Empties the history through the UI, confirming the dialog it raises. */
export async function sidePanel_ClearHistory(page) {
  await sidePanel_OpenSection(page, 'history');
  await page.click(sidePanel.history.clear);
  await page.click(`${confirmModal.overlay} ${confirmModal.confirm}`);
  await page.waitForSelector(sidePanel.history.empty, { state: 'visible' });
}

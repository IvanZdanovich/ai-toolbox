import { IconHelper, rememberUse, sanitizeText } from '../shared/index.js';
import { EditorTab, Modal } from '../shared/components/index.js';

const OPEN_TABS_KEY = 'aiToolbox.openEditorTabs';

/**
 * The second row of tabs: template/workflow editors, runs and chats, any number
 * of which — including several for the same item — can be open at once, instead
 * of one modal blocking everything else.
 *
 * `onSelect(uid)` asks the panel to show a tab, or its own lists for `null`.
 */
export class EditorTabs {
  constructor({ row, content, onSelect }) {
    this.row = row;
    this.content = content;
    this.onSelect = onSelect;
    this.open = new Map();
  }

  /** The editor behind a tab id, if it is one of these. */
  get(uid) {
    return this.open.get(uid)?.tab;
  }

  add(type, mode, id = null, prefillInputs = null, entryId = null) {
    const tab = new EditorTab({
      type,
      mode,
      id,
      prefillInputs,
      entryId,
      onTitleChange: ({ uid }) => this.updateLabel(uid),
      onOpen: (...request) => this.add(...request),
    });

    const section = tab.render();
    this.content.appendChild(section);

    const navTab = this.createNavTab(tab);
    this.row.appendChild(navTab);

    this.open.set(tab.uid, { tab, navTab, section });
    this.renumber();
    this.onSelect(tab.uid);
    // What Settings can open the panel on next time.
    if (mode === 'run' && id) {
      rememberUse(type, id).catch((error) =>
        console.error('Failed to note the last one used:', error)
      );
    }

    // Without this, opening an editor leaves focus on <body> and a keyboard
    // user has to tab in from the top of the panel to reach the form. Waits
    // on `ready` because the fields do not exist until the tab has loaded
    // its template/workflow, and skips anything hidden — the header's
    // Duplicate/Export buttons start that way and cannot take focus.
    void tab.ready.then(() => {
      const firstShown = (selector) =>
        [...section.querySelectorAll(selector)].find(
          (element) => element.offsetParent !== null
        );
      // A field over a button: Duplicate and Edit come first in the markup.
      (
        firstShown('input, textarea, select') ||
        firstShown('.editor-actions button') ||
        navTab
      ).focus();
    });
  }

  createNavTab(tab) {
    const navTab = document.createElement('button');
    navTab.type = 'button';
    navTab.className = 'nav-tab nav-tab-editor';
    navTab.id = `tab-${tab.uid}`;
    navTab.dataset.section = tab.uid;
    navTab.setAttribute('role', 'tab');
    navTab.setAttribute('aria-controls', tab.uid);
    navTab.tabIndex = -1;
    // The × is a pointer affordance only: a real button nested inside this
    // role="tab" button would be invalid markup, and its `title` leaked into
    // the tab's accessible name ("1 Create Template Close"). Keyboard users
    // close the focused tab with Delete/Backspace, advertised via
    // aria-keyshortcuts and the tab's tooltip.
    navTab.setAttribute('aria-keyshortcuts', 'Delete');
    navTab.title = `${tab.title} — press Delete to close`;
    navTab.innerHTML = `
      <span class="nav-tab-order" aria-hidden="true"></span>
      <span class="nav-tab-label">${sanitizeText(tab.title)}</span>
      <span class="nav-tab-close" aria-hidden="true">${IconHelper.iconHTML('close', 'xs')}</span>
    `;
    navTab.addEventListener('click', (e) => {
      if (e.target.closest('.nav-tab-close')) {
        void this.close(tab.uid);
      } else {
        this.onSelect(tab.uid);
      }
    });
    navTab.addEventListener('keydown', (e) => {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        void this.close(tab.uid);
      }
    });
    return navTab;
  }

  updateLabel(uid) {
    const entry = this.open.get(uid);
    if (entry) {
      const { tab, navTab } = entry;
      navTab.querySelector('.nav-tab-label').textContent = tab.title;
      navTab.title = `${tab.title} — press Delete to close`;
      // Its name may have grown past the end of the row.
      if (navTab.classList.contains('active')) {
        navTab.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      }
    }
  }

  // Keeps each tab's badge showing its left-to-right position, and the row
  // itself out of the way while it is empty.
  renumber() {
    this.row.classList.toggle('hidden', this.open.size === 0);
    this.row.querySelectorAll('.nav-tab-order').forEach((badge, index) => {
      badge.textContent = index + 1;
    });
  }

  // Kept for this page to reopen when it is replaced by Settings and comes
  // back: the same tabs, the lists still in front. Only for as long as the
  // panel stays open.
  remember() {
    const tabs = [...this.open.values()]
      .map(({ tab }) => tab.restorable())
      .filter(Boolean);
    window.sessionStorage.setItem(OPEN_TABS_KEY, JSON.stringify(tabs));
  }

  /** Reopens what remember() kept; returns whether there was anything kept. */
  restore() {
    const kept = window.sessionStorage.getItem(OPEN_TABS_KEY);
    const tabs = JSON.parse(kept ?? '[]');
    window.sessionStorage.removeItem(OPEN_TABS_KEY);
    tabs.forEach(({ type, mode, id, inputs, entryId }) =>
      this.add(type, mode, id, inputs, entryId)
    );
    if (tabs.length > 0) {
      this.onSelect(null);
    }
    return kept !== null;
  }

  hasUnsavedChanges() {
    return [...this.open.values()].some(({ tab }) => tab.hasUnsavedChanges());
  }

  /** Resolves to whether it is fine to throw away what hasn't been saved. */
  async confirmDiscard(hasChanges) {
    return (
      !hasChanges ||
      Modal.confirm(
        'Discard unsaved changes?',
        'What you typed has not been saved and will be lost.',
        { confirmText: 'Discard', confirmClass: 'btn-danger' }
      )
    );
  }

  async close(uid) {
    const entry = this.open.get(uid);
    if (
      !entry ||
      !(await this.confirmDiscard(entry.tab.hasUnsavedChanges())) ||
      !this.open.delete(uid)
    ) {
      return;
    }

    const { tab, navTab, section } = entry;
    const neighbour =
      navTab.nextElementSibling || navTab.previousElementSibling;
    const hadFocus = navTab.contains(document.activeElement);
    const wasSelected = navTab.classList.contains('active');

    tab.destroy();
    navTab.remove();
    section.remove();
    this.renumber();

    if (wasSelected) {
      this.onSelect(neighbour?.dataset.section ?? null);
    }
    if (hadFocus) {
      (
        neighbour ||
        document.querySelector('.nav-tabs [role="tab"][tabindex="0"]')
      )?.focus();
    }
  }
}

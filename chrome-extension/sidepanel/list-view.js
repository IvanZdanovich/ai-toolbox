/** One of the panel's lists on screen, with its two ways of being empty. */
export class ListView {
  constructor(name, entryHTML) {
    this.entryHTML = entryHTML;
    this.container = document.getElementById(`${name}List`);
    this.empty = document.getElementById(`${name}Empty`);
    this.noMatches = document.getElementById(`${name}NoMatches`);
    this.shown = '';
  }

  show(entries, query) {
    const isEmpty = entries.length === 0;
    this.empty.classList.toggle('hidden', !isEmpty || query !== '');
    this.noMatches.classList.toggle('hidden', !isEmpty || query === '');
    this.noMatches.querySelector('.no-matches-query').textContent = query;

    // Left alone when nothing changed, and otherwise redrawn around whatever
    // has focus: this also runs for changes the user didn't just make.
    const html = entries.map(this.entryHTML).join('');
    if (html !== this.shown) {
      this.shown = html;
      this.redraw(html);
    }
  }

  redraw(html) {
    const { container } = this;
    const focused = container.contains(document.activeElement)
      ? document.activeElement
      : null;
    const entry = focused?.closest('[data-id]');
    const position = [...container.children].indexOf(entry);

    container.innerHTML = html;
    if (!focused) {
      return;
    }

    // The same control on the same entry; failing that, on whichever entry took
    // its place; and with none left, the button above the list.
    const entries = [...container.children];
    const next =
      entries.find(({ dataset }) => dataset.id === entry?.dataset.id) ||
      entries[Math.min(position, entries.length - 1)];
    const { action } = focused.dataset;
    const control =
      (action && next?.querySelector(`[data-action="${action}"]`)) ||
      next?.querySelector('button') ||
      container.closest('.section').querySelector('.section-header button');
    control.focus();
  }
}

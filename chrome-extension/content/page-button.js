// The button beside text selected on a page, and its list of actions. Loaded
// after page-layer.js, which it draws in, and page-card.js, which shows the
// answers, on the sites the user turned the button on for
// (background/page-button.js).
{
  const layer = globalThis.aiToolboxLayer;
  const { make, showOnTop, clamp, GAP } = layer;

  const OPEN_DELAY_MS = 120;
  // Long enough to cross from the button to the list, or back after a slip.
  const CLOSE_DELAY_MS = 350;
  const MAX_LINKS = 5;
  const BLOCKS =
    'p, li, td, th, dd, dt, blockquote, figcaption, pre, h1, h2, h3, h4, h5, h6, article, section, div';

  const TOOLBOX_ICON = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h18v10H3zM8 9V5h8v4M3 13h7M14 13h7M10 11.5h4v3h-4z"/></svg>`;

  // The selection on the page itself. Text inside a form field is left alone:
  // the button never reads what someone types into one.
  function pageSelection() {
    const selection = globalThis.getSelection();
    if (
      !selection?.rangeCount ||
      /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)
    ) {
      return null;
    }
    const text = selection.toString().trim();
    const range = selection.getRangeAt(0);
    return text && !layer.contains(range.commonAncestorContainer)
      ? { text, range: range.cloneRange() }
      : null;
  }

  // The paragraph the selection is in, cut to `max` characters with the
  // selection in the middle, and the links in it. A link with a query is left
  // out: it can hold a token, or do something when opened, as "unsubscribe".
  function textAround({ text, range }, max) {
    const node = range.commonAncestorContainer;
    const block = (node.closest ? node : node.parentElement)?.closest(BLOCKS);
    if (!block) {
      return '';
    }
    const whole = (block.innerText ?? block.textContent)
      .replace(/\s+/g, ' ')
      .trim();
    const at = Math.max(0, whole.indexOf(text.replace(/\s+/g, ' ')));
    const links = [...block.querySelectorAll('a[href]')]
      .filter(
        ({ protocol, search }) => /^https?:$/.test(protocol) && search === ''
      )
      .slice(0, MAX_LINKS)
      .map(({ href, textContent }) => `${textContent.trim()}: ${href}`);
    const listed =
      links.length > 0 ? `\nLinks in it:\n${links.join('\n')}` : '';
    const room = Math.max(0, max - listed.length);
    const from = Math.max(
      0,
      Math.min(at - Math.floor((room - text.length) / 2), whole.length - room)
    );
    return `${whole.slice(from, from + room)}${listed}`;
  }

  class PageButton {
    constructor() {
      this.bubble = null;
      this.card = new globalThis.aiToolboxCard();
      this.selected = null;
      this.listening = new AbortController();
    }

    // False once stopped, or once the extension was reloaded or removed.
    alive() {
      return !this.listening.signal.aborted && Boolean(chrome.runtime?.id);
    }

    start() {
      const { signal } = this.listening;
      const on = (target, type, listener, options) =>
        target.addEventListener(type, listener, { signal, ...options });

      on(document, 'pointerup', (event) => {
        if (!layer.contains(event.target)) {
          // A click on selected text clears it only after this event.
          setTimeout(() => void this.offer(), 0);
        }
      });
      on(document, 'keyup', (event) => {
        if (event.shiftKey || event.key === 'Shift') {
          void this.offer();
        }
      });
      on(document, 'selectionchange', () => {
        if (this.bubble && !pageSelection()) {
          this.hideBubble();
        }
      });
      on(document, 'keydown', (event) => {
        if (event.key === 'Escape') {
          this.stepBack();
        }
      });
      const follow = () => this.placeBubble();
      on(globalThis, 'scroll', follow, { capture: true, passive: true });
      on(globalThis, 'resize', follow);
    }

    stop() {
      this.listening.abort();
      this.hideBubble();
      this.card.close();
    }

    async offer() {
      const selected = pageSelection();
      if (!selected || selected.text === this.selected?.text) {
        return;
      }
      this.hideBubble();
      this.selected = selected;
      let answer;
      try {
        answer = await chrome.runtime.sendMessage({ action: 'pageActions' });
      } catch {
        answer = { on: this.alive() };
      }
      if (answer?.on === false) {
        // Turned off for this site, or the extension has gone.
        this.stop();
        return;
      }
      if (!answer?.actions) {
        // The worker could not say this time; the next selection asks again.
        this.hideBubble();
        return;
      }
      if (this.selected !== selected || !pageSelection()) {
        return;
      }
      layer.useStyles(answer.css);
      this.maxAround = answer.maxAround;
      this.showBubble(answer.actions);
    }

    showBubble(actions) {
      const bubble = make('div', 'ai-toolbox-bubble');
      const trigger = make('button', 'ai-toolbox-bubble-trigger');
      const list = make('div', 'ai-toolbox-bubble-list');
      trigger.innerHTML = TOOLBOX_ICON;
      trigger.setAttribute('aria-label', 'AI Toolbox actions for this text');
      trigger.setAttribute('aria-expanded', 'false');
      list.hidden = true;

      for (const action of actions) {
        const item = make(
          'button',
          'ai-toolbox-bubble-action',
          `${action.name}${action.inPanel ? '…' : ''}`
        );
        item.addEventListener('click', () => this.choose(action));
        list.append(item);
      }
      const settings = make(
        'button',
        'ai-toolbox-bubble-action ai-toolbox-bubble-settings',
        actions.length > 0 ? 'Change this list' : 'Choose what to list here'
      );
      settings.addEventListener('click', () => {
        layer.send({ action: 'openPageSettings' });
        this.hideBubble();
      });
      list.append(settings);
      bubble.append(trigger, list);

      // Pressing a button would otherwise clear the selection it is about.
      bubble.addEventListener('mousedown', (event) => event.preventDefault());
      trigger.addEventListener('click', () => this.openList());
      bubble.addEventListener('pointerenter', ({ pointerType }) => {
        // A finger has no hover: its tap is the click above.
        if (pointerType !== 'touch') {
          this.later(() => this.openList(), OPEN_DELAY_MS);
        }
      });
      bubble.addEventListener('pointerleave', ({ pointerType }) => {
        if (pointerType !== 'touch') {
          this.later(() => this.closeList(), CLOSE_DELAY_MS);
        }
      });

      this.bubble = bubble;
      this.trigger = trigger;
      this.list = list;
      showOnTop(bubble);
      this.placeBubble();
    }

    later(work, delay) {
      clearTimeout(this.hoverTimer);
      this.hoverTimer = setTimeout(work, delay);
    }

    // At the end of the selection, where the pointer was let go.
    placeBubble() {
      if (!this.bubble) {
        return;
      }
      this.closeList();
      const rect = [...this.selected.range.getClientRects()].at(-1);
      const { innerWidth, innerHeight } = globalThis;
      const gone = !rect || rect.bottom < 0 || rect.top > innerHeight;
      const { style, offsetWidth, offsetHeight } = this.bubble;
      style.visibility = gone ? 'hidden' : 'visible';
      if (gone) {
        return;
      }
      const fitsBelow = rect.bottom + GAP + offsetHeight <= innerHeight - GAP;
      const top = fitsBelow ? rect.bottom + GAP : rect.top - GAP - offsetHeight;
      style.inset = 'auto';
      style.left = `${clamp(rect.right, innerWidth - offsetWidth - GAP)}px`;
      style.top = `${clamp(top, innerHeight - offsetHeight - GAP)}px`;
    }

    // Opens towards the side with room, so the button stays under the pointer.
    openList() {
      clearTimeout(this.hoverTimer);
      if (!this.bubble || !this.list.hidden) {
        return;
      }
      const at = this.trigger.getBoundingClientRect();
      this.list.hidden = false;
      this.trigger.setAttribute('aria-expanded', 'true');
      const { style, offsetWidth, offsetHeight, classList } = this.bubble;
      const { innerWidth, innerHeight } = globalThis;
      if (
        at.top + offsetHeight > innerHeight - GAP &&
        at.top > innerHeight / 2
      ) {
        classList.add('ai-toolbox-bubble-up');
        style.top = 'auto';
        style.bottom = `${innerHeight - at.bottom}px`;
      }
      if (at.left + offsetWidth > innerWidth - GAP) {
        classList.add('ai-toolbox-bubble-left');
        style.left = 'auto';
        style.right = `${innerWidth - at.right}px`;
      }
    }

    closeList() {
      clearTimeout(this.hoverTimer);
      if (!this.bubble || this.list.hidden) {
        return;
      }
      const at = this.trigger.getBoundingClientRect();
      this.list.hidden = true;
      this.trigger.setAttribute('aria-expanded', 'false');
      this.bubble.classList.remove(
        'ai-toolbox-bubble-up',
        'ai-toolbox-bubble-left'
      );
      this.bubble.style.inset = `${at.top}px auto auto ${at.left}px`;
    }

    hideBubble() {
      clearTimeout(this.hoverTimer);
      this.bubble?.remove();
      this.bubble = null;
      this.selected = null;
    }

    // Escape closes one thing at a time, the newest first.
    stepBack() {
      if (this.bubble && !this.list.hidden) {
        this.closeList();
      } else if (this.bubble) {
        this.hideBubble();
      } else {
        this.card.close();
      }
    }

    choose(action) {
      const { selected } = this;
      const rect = this.trigger.getBoundingClientRect();
      if (action.inPanel) {
        layer.send({
          action: 'openPageAction',
          key: action.key,
          text: selected.text,
        });
        this.hideBubble();
        return;
      }
      const request = {
        key: action.key,
        text: selected.text,
        around: textAround(selected, this.maxAround),
      };
      this.hideBubble();
      this.card.open(action.name, rect, request);
    }
  }

  // The worker also loads this into pages already open, which may have it: a
  // working one is left as it is, one of a reloaded extension is replaced.
  const existing = globalThis.aiToolboxPageButton;
  if (!existing?.alive()) {
    existing?.stop();
    globalThis.aiToolboxPageButton = new PageButton();
    globalThis.aiToolboxPageButton.start();
  }
}

// The card that shows an action's progress and answer beside the text it is
// about. Loaded between page-layer.js, which it draws in, and page-button.js,
// which opens it.
{
  const layer = globalThis.aiToolboxLayer;
  const { make, showOnTop, clamp, GAP } = layer;

  globalThis.aiToolboxCard ??= class PageCard {
    constructor() {
      this.card = null;
      this.port = null;
    }

    /** Opens at `rect` and runs `request` for the action called `name`. */
    open(name, rect, request) {
      this.close();
      this.focusedBefore = document.activeElement;
      const card = make('section', 'ai-toolbox-card');
      card.setAttribute('role', 'dialog');
      card.setAttribute('aria-label', name);
      const header = make('div', 'ai-toolbox-header');
      const close = make('button', 'ai-toolbox-close', '×');
      close.setAttribute('aria-label', 'Close');
      close.addEventListener('click', () => this.close());
      header.append(make('h3', '', name), close);

      // There from the start, so that what is written into it is read out.
      this.status = make('p', 'ai-toolbox-card-status');
      this.status.setAttribute('role', 'status');
      this.answer = make('div', 'ai-toolbox-card-answer');
      this.answer.tabIndex = 0;
      this.answer.hidden = true;
      this.buttons = make('div', 'ai-toolbox-card-buttons');
      card.append(header, this.status, this.answer, this.buttons);

      this.card = card;
      this.cardAt = rect;
      showOnTop(card);
      this.place();
      close.focus({ preventScroll: true });
      this.run(request);
    }

    place() {
      const { style, offsetWidth, offsetHeight } = this.card;
      const { innerWidth, innerHeight } = globalThis;
      style.inset = 'auto';
      style.left = `${clamp(this.cardAt.left, innerWidth - offsetWidth - GAP)}px`;
      style.top = `${clamp(this.cardAt.top, innerHeight - offsetHeight - GAP)}px`;
    }

    close() {
      if (!this.card) {
        return;
      }
      this.hangUp();
      this.card.remove();
      this.card = null;
      this.focusedBefore?.focus?.({ preventScroll: true });
    }

    // Closing the port is what stops a run in the worker.
    hangUp() {
      const { port } = this;
      this.port = null;
      port?.disconnect();
    }

    showInCard(status, buttons, { failed = false } = {}) {
      this.status.textContent = status;
      this.status.classList.toggle('ai-toolbox-card-failed', failed);
      const hadFocus = this.buttons.contains(layer.focused());
      this.buttons.replaceChildren(
        ...buttons.map(([label, work]) => {
          const button = make(
            'button',
            'ai-toolbox-btn ai-toolbox-btn-secondary',
            label
          );
          button.addEventListener('click', work);
          return button;
        })
      );
      if (hadFocus) {
        this.buttons.querySelector('button')?.focus();
      }
      this.place();
    }

    run(request) {
      const again = ['Try again', () => this.run(request)];
      this.answer.hidden = true;
      this.showInCard('Working…', [
        [
          'Stop',
          () => {
            this.hangUp();
            this.showInCard('Stopped.', [again]);
          },
        ],
      ]);

      let port;
      try {
        port = chrome.runtime.connect({ name: 'page-button' });
      } catch {
        this.showInCard(
          'AI Toolbox was updated. Reload this page to use it here.',
          [],
          { failed: true }
        );
        return;
      }
      this.port = port;
      const finish = (...shown) => {
        this.hangUp();
        this.showInCard(...shown);
      };
      port.onMessage.addListener((message) => {
        if (this.port !== port) {
          return;
        }
        if (message.type === 'progress') {
          this.status.textContent = message.text;
        } else if (message.type === 'result') {
          // Made by the worker's markdownHTML, which escapes everything first.
          this.answer.innerHTML = message.html;
          this.answer.hidden = false;
          finish('Written by AI. Check what matters before you rely on it.', [
            ['Copy', () => this.copy(message.text)],
          ]);
        } else if (message.type === 'needs-access') {
          finish(
            'This action looks things up on other websites, which AI Toolbox is not allowed to do yet.',
            [
              [
                'Allow it in Settings',
                () => layer.send({ action: 'openPageSettings' }),
              ],
              again,
            ]
          );
        } else if (message.type === 'error') {
          finish(message.message, [again], { failed: true });
        }
      });
      port.onDisconnect.addListener(() => {
        if (this.port === port) {
          finish('The run was cut off before it finished.', [again], {
            failed: true,
          });
        }
      });
      port.postMessage(request);
    }

    copy(text) {
      navigator.clipboard.writeText(text).then(
        () => layer.showToast('Result copied to clipboard', 'success'),
        () =>
          layer.showToast(
            'Could not copy the result. Select it and copy it yourself.',
            'error'
          )
      );
    }
  };
}

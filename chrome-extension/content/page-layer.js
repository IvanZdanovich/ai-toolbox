// Where the content script draws on a page: a closed shadow root on a host
// element of its own. The page's scripts cannot read the selection or the
// result from it, and the page's stylesheets cannot reach in, so the worker
// hands over content.css as text (useStyles).
//
// The worker injects this file just before content.js, which finds it as
// globalThis.aiToolboxLayer. Kept on globalThis and made once, so injecting
// both files again into the same page reuses the layer already there.
globalThis.aiToolboxLayer ??= (() => {
  let css = '';
  let host = null;
  let root = null;
  let style = null;

  // Made on first use, and put back if the page has removed it.
  function shadowRoot() {
    if (!root) {
      host = document.createElement('ai-toolbox-layer');
      root = host.attachShadow({ mode: 'closed' });
      style = document.createElement('style');
      style.textContent = css;
      root.append(style);
    }
    if (!host.isConnected) {
      document.documentElement.append(host);
    }
    return root;
  }

  const GAP = 8;

  return {
    // The least space kept to the window's edge, and to the selection.
    GAP,

    /** `value`, kept between the gap and `max`. */
    clamp: (value, max) => Math.max(GAP, Math.min(value, max)),

    make(tag, className, text = '') {
      const element = document.createElement(tag);
      element.className = className;
      element.textContent = text;
      if (tag === 'button') {
        element.type = 'button';
      }
      return element;
    },

    /** Shows an element above everything the page has. As a manual popover:
     * an `auto` one would close the page's own. */
    showOnTop(element) {
      element.setAttribute('popover', 'manual');
      shadowRoot().append(element);
      element.showPopover?.();
    },

    /** Tells the worker something that needs no answer. */
    send(message) {
      // Nothing to tell the user when the extension has just been reloaded.
      chrome.runtime.sendMessage(message)?.catch?.(() => {});
    },

    useStyles(text) {
      css = String(text ?? '');
      if (style) {
        style.textContent = css;
      }
    },

    append(element) {
      shadowRoot().append(element);
    },

    // A click inside the layer reaches the page as one on its host.
    contains(target) {
      return host !== null && target === host;
    },

    // Inside a shadow root the document sees only the host as focused.
    focused() {
      return root?.activeElement ?? null;
    },

    showToast(message, type = 'info') {
      const toast = document.createElement('div');
      toast.className = `ai-toolbox-toast ai-toolbox-toast-${type}`;
      toast.textContent = message;
      toast.style.cursor = 'pointer';

      const closeToast = () => {
        toast.classList.remove('visible');
        setTimeout(() => toast.remove(), 200);
      };
      toast.addEventListener('click', closeToast);
      shadowRoot().append(toast);

      setTimeout(() => toast.classList.add('visible'), 10);
      setTimeout(closeToast, 4000);
    },
  };
})();

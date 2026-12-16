import { generateId, sanitizeText } from '../helpers.js';
import { assistantShown, signalMood } from './assistant/assistant-signals.js';

class Toast {
  constructor() {
    this.container = null;
    this.toasts = new Map();
    this.init();
  }

  init() {
    this.container = document.getElementById('toastContainer');
    if (!this.container) {
      console.warn('Toast container not found');
    }
  }

  show(message, type = 'success', duration = null) {
    if (!this.container) {
      console.warn('Toast container not available');
      return;
    }

    // Errors and warnings stay until dismissed: they say what went wrong and
    // what to do about it, which not everyone can read against a clock.
    if (duration === null) {
      duration = type === 'error' || type === 'warning' ? 0 : 3000;
    }

    // The same thing said again takes the place of the first: errors stay until
    // dismissed, and trying again would pile them up.
    this.container.querySelectorAll('.toast-message').forEach((shown) => {
      if (shown.textContent === String(message)) {
        const toast = shown.closest('.toast');
        this.toasts.delete(toast.dataset.toastId);
        toast.remove();
      }
    });

    const id = generateId();
    const toast = this.createToastElement(id, message, type);

    this.container.appendChild(toast);
    this.toasts.set(id, toast);
    signalMood(type);

    setTimeout(() => {
      this.animateIn(toast);
    }, 10);

    if (duration > 0) {
      setTimeout(() => {
        this.hide(id);
      }, duration);
    }

    return id;
  }

  hide(id) {
    const toast = this.toasts.get(id);
    if (!toast) {
      return;
    }

    this.animateOut(toast, () => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
      this.toasts.delete(id);
    });
  }

  createToastElement(id, message, type) {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.setAttribute('data-toast-id', id);

    const icon = this.getIcon(type);

    // The glyph is decorative — the type is already in the message and in the
    // border colour, and "✓" read aloud before every success is noise.
    toast.innerHTML = `
      <div class="toast-content">
        <span class="toast-icon" aria-hidden="true">${icon}</span>
        <p class="toast-message">${sanitizeText(message)}</p>
        <button type="button" class="toast-close" aria-label="Dismiss notification">&times;</button>
      </div>
    `;

    // Click anywhere to dismiss stays for the pointer; the close button is
    // what makes the same action reachable from the keyboard.
    toast.addEventListener('click', () => {
      this.hide(id);
    });

    // Add hover effect to indicate clickability
    toast.style.cursor = 'pointer';

    return toast;
  }

  // Honour prefers-reduced-motion. These animations run through the Web
  // Animations API, which the CSS media query in base.css cannot reach.
  animationDuration(ms) {
    // Optional-called: the happy-dom test environment has no matchMedia, and
    // a missing one only means "no stated preference".
    return window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
      ? 0
      : ms;
  }

  getIcon(type) {
    const icons = {
      success: '✓',
      error: '✗',
      warning: '⚠',
      info: 'ℹ',
    };
    return icons[type] || icons.info;
  }

  // With the toolbox assistant on, a notification is something it says: it
  // grows out of the toolbox, above or below it, rather than sliding in from
  // the side.
  enterFrom() {
    if (!assistantShown()) {
      return 'translateX(100%)';
    }
    const below = this.container?.closest('.assistant-bubbles.below');
    return `translateY(${below ? -12 : 12}px) scale(0.6)`;
  }

  animateIn(toast) {
    const from = this.enterFrom();
    toast.style.opacity = '0';
    toast.style.transform = from;

    const animation = toast.animate(
      [
        { opacity: 0, transform: from },
        { opacity: 1, transform: 'translateX(0)' },
      ],
      {
        duration: this.animationDuration(300),
        easing: assistantShown()
          ? 'cubic-bezier(0.3, 1.4, 0.6, 1)'
          : 'cubic-bezier(0.4, 0, 0.2, 1)',
        fill: 'forwards',
      }
    );

    animation.onfinish = () => {
      toast.style.opacity = '1';
      toast.style.transform = 'translateX(0)';
    };
  }

  animateOut(toast, callback) {
    const animation = toast.animate(
      [
        { opacity: 1, transform: 'translateX(0)' },
        { opacity: 0, transform: this.enterFrom() },
      ],
      {
        duration: this.animationDuration(200),
        easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
        fill: 'forwards',
      }
    );

    animation.onfinish = callback;
  }
}

const toast = new Toast();
export default toast;

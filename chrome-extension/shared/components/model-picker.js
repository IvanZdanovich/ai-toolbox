import { writeText } from './text-editing.js';
import { sanitizeText } from '../helpers.js';

const BUTTON_BAR_PX = 56;

/**
 * A text box with a list of suggestions behind an arrow: any model id can be
 * typed, and the known ones picked. A <datalist> was not enough — it shows no
 * arrow, and with a model filled in it offers only that one.
 *
 * `attributes` go on the input, which needs an id.
 */
export function modelPickerHTML({ id, value = '', attributes = '' }) {
  return `
    <div class="combo">
      <input type="text" id="${id}" class="form-input" value="${sanitizeText(value)}"
        role="combobox" aria-autocomplete="list" aria-expanded="false"
        aria-controls="${id}-list" autocomplete="off" spellcheck="false" ${attributes} />
      <button type="button" class="combo-toggle" tabindex="-1" aria-label="Show models"></button>
      <div class="combo-list hidden" id="${id}-list" role="listbox" aria-label="Models"></div>
    </div>`;
}

/** Brings the markup above to life. `getModels()` is asked on every opening. */
export function bindModelPicker(input, getModels) {
  const combo = input.closest('.combo');
  const list = combo.querySelector('.combo-list');
  const options = () => [...list.querySelectorAll('[role="option"]')];
  let active = -1;

  function close() {
    list.classList.add('hidden');
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    active = -1;
  }

  // The panel scrolls between its tabs and its footer, with the form's buttons
  // over the last stretch of it; a list opening down there would be cut off.
  function fitsBelow() {
    const area = input.closest('.sidepanel-content')?.getBoundingClientRect();
    const top = area ? area.top : 0;
    const bottom = area ? area.bottom - BUTTON_BAR_PX : window.innerHeight;
    const box = input.getBoundingClientRect();
    const below = bottom - box.bottom;
    return below >= list.offsetHeight || below >= box.top - top;
  }

  // Opening shows every model; only typing narrows them down.
  function open(filter = '') {
    const wanted = filter.trim().toLowerCase();
    const models = getModels().filter((model) =>
      model.toLowerCase().includes(wanted)
    );
    if (models.length === 0) {
      close();
      return;
    }

    list.innerHTML = models
      .map(
        (model, index) => `
      <div class="combo-option" id="${list.id}-${index}" role="option"
        data-value="${sanitizeText(model)}"
        aria-selected="${model === input.value.trim()}">${sanitizeText(model)}</div>`
      )
      .join('');
    list.classList.remove('hidden');
    list.classList.toggle('above', !fitsBelow());
    input.setAttribute('aria-expanded', 'true');
    input.removeAttribute('aria-activedescendant');
    active = -1;
    list
      .querySelector('[aria-selected="true"]')
      ?.scrollIntoView?.({ block: 'nearest' });
  }

  function move(by) {
    const all = options();
    const start = active === -1 && by < 0 ? 0 : active;
    active = (start + by + all.length) % all.length;
    all.forEach((option, index) => {
      option.classList.toggle('active', index === active);
    });
    input.setAttribute('aria-activedescendant', all[active].id);
    all[active].scrollIntoView?.({ block: 'nearest' });
  }

  function choose(option) {
    writeText(input, option.dataset.value);
    close();
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  const isOpen = () => !list.classList.contains('hidden');

  input.addEventListener('input', () => open(input.value));
  input.addEventListener('click', () => {
    if (!isOpen()) {
      open();
    }
  });
  input.addEventListener('blur', close);

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen()) {
        open();
      }
      if (isOpen()) {
        move(e.key === 'ArrowDown' ? 1 : -1);
      }
    } else if (e.key === 'Enter' && options()[active]) {
      // Only then: with nothing highlighted, Enter submits the form as usual.
      e.preventDefault();
      choose(options()[active]);
    } else if (e.key === 'Escape' && isOpen()) {
      e.preventDefault();
      close();
    }
  });

  // mousedown, not click: the blur it would cause closes the list first.
  combo.addEventListener('mousedown', (e) => {
    const option = e.target.closest('[role="option"]');
    if (option) {
      e.preventDefault();
      choose(option);
    } else if (e.target.closest('.combo-toggle')) {
      e.preventDefault();
      const wasOpen = isOpen();
      input.focus();
      if (wasOpen) {
        close();
      } else {
        open();
      }
    } else if (e.target.closest('.combo-list')) {
      // The scrollbar, or the padding around the options.
      e.preventDefault();
    }
  });
}

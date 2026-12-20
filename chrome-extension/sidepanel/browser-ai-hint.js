import {
  CHROME_PAGES,
  OFFER_TEXT,
  chromeModelOffer,
  downloadChromeModel,
  storage,
} from '../shared/index.js';
import { Toast, signalMood } from '../shared/components/index.js';

// Offers Chrome's built-in AI above the lists until it is ready, or until the
// user says no. In a browser that can't have it, nothing is shown at all: the
// provider in Settings answers, or the demo one.

const ACTION = {
  downloadable: 'Download the model',
  update: 'Update Chrome',
  settings: "Open Chrome's AI settings",
  'turned-off': 'Open Chrome flags',
};

async function download(hint, button) {
  const text = hint.querySelector('.browser-ai-hint-text');
  button.disabled = true;
  try {
    await downloadChromeModel((loaded) => {
      text.textContent = `Downloading Chrome's built-in model… ${Math.round(loaded * 100)}%`;
    });
  } catch (error) {
    text.textContent = `The download did not finish: ${error.message}`;
    button.disabled = false;
    return;
  }
  hint.classList.add('hidden');
  Toast.show(
    "Chrome's built-in AI is ready: chats and templates now run on this computer.",
    'success'
  );
}

export async function offerBrowserAi() {
  const { useFirst, hintHidden } = await storage.getBrowserAi();
  const { offer } = await chromeModelOffer();
  if (!offer || hintHidden || !useFirst) {
    return;
  }

  const hint = document.getElementById('browserAiHint');
  hint.querySelector('.browser-ai-hint-text').textContent = OFFER_TEXT[offer];
  const action = hint.querySelector('[data-hint-action]');
  action.textContent = ACTION[offer] || '';
  action.classList.toggle('hidden', !ACTION[offer]);
  action.onclick = () => {
    if (offer === 'downloadable') {
      void download(hint, action);
    } else {
      void chrome.tabs.create({ url: CHROME_PAGES[offer] });
    }
  };
  hint.querySelector('[data-hint-hide]').onclick = () => {
    hint.classList.add('hidden');
    void storage.setBrowserAi({ hintHidden: true });
  };
  hint.classList.remove('hidden');
  signalMood('info');
}

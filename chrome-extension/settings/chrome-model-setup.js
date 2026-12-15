import {
  CHROME_PAGES,
  OFFER_TEXT,
  chromeModelOffer,
  downloadChromeModel,
  storage,
} from '../shared/index.js';

// The Chrome built-in AI section: whether it can be used here, downloading it
// (Chrome allows that only from a click) and whether to use it first. In a
// browser that can't have it, the section stays hidden.

const READY = 'Ready. It runs on this computer, so nothing you send leaves it.';

const OPEN_LABEL = {
  update: 'Update Chrome',
  settings: "Open Chrome's AI settings",
  'turned-off': 'Open Chrome flags',
};

const element = (id) => document.getElementById(id);
const show = (id, shown) => element(id).classList.toggle('hidden', !shown);

async function showStatus() {
  const { status, offer } = await chromeModelOffer();
  show('browserAiSection', status === 'available' || Boolean(offer));
  element('chromeModelStatus').textContent =
    status === 'available' ? READY : OFFER_TEXT[offer] || '';
  show(
    'browserAiUseFirstGroup',
    status === 'available' ||
      offer === 'downloadable' ||
      offer === 'downloading'
  );
  show('chromeModelDownloadBtn', offer === 'downloadable');
  show('chromeModelOpenBtn', Boolean(CHROME_PAGES[offer]));
  element('chromeModelOpenBtn').textContent = OPEN_LABEL[offer] || '';
  show(
    'chromeModelActions',
    offer === 'downloadable' || Boolean(CHROME_PAGES[offer])
  );
  element('chromeModelOpenBtn').dataset.offer = offer || '';
  element('browserAiUseFirst').checked = (
    await storage.getBrowserAi()
  ).useFirst;
}

async function download() {
  const button = element('chromeModelDownloadBtn');
  const progress = element('chromeModelProgress');
  button.disabled = true;
  progress.classList.remove('hidden');
  progress.value = 0;
  try {
    await downloadChromeModel((loaded) => {
      progress.value = loaded;
    });
  } catch (error) {
    element('chromeModelStatus').textContent =
      `The download did not finish: ${error.message}`;
    return;
  } finally {
    button.disabled = false;
    progress.classList.add('hidden');
  }
  await showStatus();
}

let bound = false;

export async function setUpChromeModel() {
  if (!bound) {
    bound = true;
    element('chromeModelDownloadBtn').addEventListener('click', () => {
      void download();
    });
    element('chromeModelOpenBtn').addEventListener('click', (event) => {
      void chrome.tabs.create({
        url: CHROME_PAGES[event.currentTarget.dataset.offer],
      });
    });
    element('browserAiUseFirst').addEventListener('change', (event) => {
      void storage.setBrowserAi({ useFirst: event.target.checked });
    });
  }
  await showStatus();
}

import {
  askForSiteAccess,
  browserLanguage,
  entryKey,
  getPageButton,
  giveUpSiteAccess,
  hasSiteAccess,
  pageEntries,
  setPageButton,
  sitePattern,
  storage,
  LIMITS,
  STORAGE_KEYS,
} from '../shared/index.js';
import { Toast } from '../shared/components/index.js';
import { bindChecklist, loadLibrary, menuChecklist } from './quick-access.js';

// The "Button on pages" section of Settings: the sites the button beside
// selected text is on, what it lists, and the language it answers in. Saved as
// soon as one is changed, as the section on the right-click menu is.

const hostOf = (pattern) => pattern.replace(/^(https?:\/\/)|\/\*$/g, '');

/** The site of what someone types: an address, or just "example.com". */
function typedSite(text) {
  const typed = text.trim();
  try {
    const url = new URL(
      /^https?:\/\//i.test(typed) ? typed : `https://${typed}`
    );
    return typed && /[.:]|^localhost$/.test(url.hostname)
      ? sitePattern(url.href)
      : null;
  } catch {
    return null;
  }
}

async function save(changes, message) {
  if (await setPageButton(changes)) {
    Toast.show(message, 'success');
    return true;
  }
  Toast.show('Could not save: Chrome storage refused it', 'error');
  return false;
}

/** Fills in and wires the section, whose element is `section`. */
export async function bindPageButton(section) {
  const find = (id) => section.querySelector(`#${id}`);
  const list = find('pageSites');
  const address = find('pageSiteAddress');
  const actions = find('pageActions');
  const language = find('pageLanguage');
  const lookUp = find('pageLookUpBtn');

  const showSites = async () => {
    const { sites } = await getPageButton();
    find('pageSitesEmpty').classList.toggle('hidden', sites.length > 0);
    list.replaceChildren(
      ...sites.map((site) => {
        const row = document.createElement('li');
        const name = document.createElement('span');
        const remove = document.createElement('button');
        name.textContent = hostOf(site);
        remove.type = 'button';
        remove.className = 'btn btn-small btn-secondary';
        remove.textContent = 'Turn off';
        remove.setAttribute('aria-label', `Turn off on ${hostOf(site)}`);
        remove.addEventListener('click', () => void turnOff(site));
        row.append(name, remove);
        return row;
      })
    );
  };

  const turnOff = async (site) => {
    const { sites } = await getPageButton();
    const left = sites.filter((other) => other !== site);
    if (await save({ sites: left }, `The button is off on ${hostOf(site)}`)) {
      await giveUpSiteAccess(site);
      await showSites();
      address.focus();
    }
  };

  const turnOn = async () => {
    const site = typedSite(address.value);
    if (!site) {
      Toast.show('Type a web address, such as example.com', 'error');
      address.focus();
      return;
    }
    // Before anything else is awaited: Chrome asks only from a click.
    if (!(await askForSiteAccess([site]))) {
      Toast.show(
        `The button needs access to ${hostOf(site)}. Turn it on again and choose Allow.`,
        'error'
      );
      return;
    }
    const { sites } = await getPageButton();
    const added = [...new Set([...sites, site])];
    if (await save({ sites: added }, `The button is on for ${hostOf(site)}`)) {
      address.value = '';
      await showSites();
    }
  };

  const showLookUp = async () => {
    const allowed = await hasSiteAccess();
    lookUp.classList.toggle('hidden', allowed);
    find('pageLookUpStatus').textContent = allowed
      ? 'Allowed: actions such as Fact-Check a Claim can read other websites.'
      : 'Actions such as Fact-Check a Claim and Find the Source read other websites. Chrome will ask you to allow it. The button itself still appears only on the sites above.';
  };

  find('pageSiteAddBtn').addEventListener('click', () => void turnOn());
  address.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      // Enter would otherwise save the whole Settings form.
      event.preventDefault();
      void turnOn();
    }
  });
  lookUp.addEventListener('click', async () => {
    await askForSiteAccess();
    await showLookUp();
  });
  // A site can also be turned on from a page's right-click menu.
  storage.onChanged((keys) => {
    if (keys.has(STORAGE_KEYS.PAGE_BUTTON)) {
      void showSites();
    }
  });

  const [library, choices] = await Promise.all([
    loadLibrary(),
    getPageButton(),
  ]);
  const listed = pageEntries(choices, library).map(({ type, item }) =>
    entryKey(type, item.id)
  );
  actions.innerHTML = menuChecklist(library, listed);
  // What is listed goes first, in its order: in sight, and kept when saved.
  const rows = [...actions.children];
  actions.prepend(
    ...listed.map((key) =>
      rows.find((row) => row.querySelector('input').value === key)
    )
  );
  const checklist = bindChecklist(actions, LIMITS.MAX_PAGE_ACTIONS);
  actions.addEventListener('change', () =>
    save({ actions: checklist.picked() }, 'List saved')
  );
  language.value = choices.language;
  language.placeholder = browserLanguage();
  language.addEventListener('change', () =>
    save({ language: language.value.trim() }, 'Language saved')
  );
  await Promise.all([showSites(), showLookUp()]);
}

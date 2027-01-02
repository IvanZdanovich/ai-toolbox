// The extension is installed with access to its AI providers only. Access to
// other websites is optional, asked for when a feature first needs it: the
// agent's tools for reading and fetching pages, and a provider address the
// user types. Chrome asks only from a click, so callers ask before their first
// await, and asking for access already given shows nothing.

const ALL_SITES = ['<all_urls>'];

// The optional permission the browser tool drives its tab with.
export const BROWSER_PERMISSION = 'debugger';

/** The match pattern covering `url`'s host, for any port. */
export function sitePattern(url) {
  const { protocol, hostname } = new URL(url);
  return `${protocol}//${hostname}/*`;
}

/** Whether the extension may reach these sites; every site by default. */
export async function hasSiteAccess(origins = ALL_SITES) {
  try {
    return await chrome.permissions.contains({ origins });
  } catch {
    return false;
  }
}

/** Asks Chrome for access, which asks the user; resolves to whether it was
 * given. `permissions` are optional API permissions asked for in the same
 * prompt, since only the first request after a click can show one. */
export async function askForSiteAccess(origins = ALL_SITES, permissions = []) {
  try {
    return await chrome.permissions.request(
      permissions.length > 0 ? { origins, permissions } : { origins }
    );
  } catch {
    return false;
  }
}

/** Gives back access to one site, unless every site is allowed: that was
 * given for the agent's tools, not for this site. */
export async function giveUpSiteAccess(pattern) {
  try {
    if (!(await hasSiteAccess())) {
      await chrome.permissions.remove({ origins: [pattern] });
    }
  } catch (error) {
    // Access the extension is installed with cannot be given back.
    console.warn('Site access was kept:', error);
  }
}

// Said to the model, which passes it on: what the user can do about it.
export async function assertSiteAccess() {
  if (!(await hasSiteAccess())) {
    throw new Error(
      'AI Toolbox is not allowed to open websites. Run the workflow again and choose Allow when Chrome asks.'
    );
  }
}

/** Throws, for the model to pass on, unless the browser tab may be driven. */
export async function assertBrowserControl() {
  const allowed = await chrome.permissions
    .contains({ permissions: [BROWSER_PERMISSION] })
    .catch(() => false);
  if (!allowed) {
    throw new Error(
      'AI Toolbox is not allowed to control a browser tab. Run the workflow again and choose Allow when Chrome asks.'
    );
  }
}

// What the model and the user are told when a step should browse signed out
// but Chrome keeps the extension out of incognito windows.
export const INCOGNITO_OFF =
  'Browsing signed out opens an incognito window, which Chrome lets AI Toolbox do only once "Allow in Incognito" is on in its details at chrome://extensions. Turn it on, or tick "Browse signed in" on the step.';

/** Whether a workflow has a step that browses signed out, in incognito. */
export function workflowBrowsesSignedOut(workflow) {
  return (workflow?.steps ?? []).some(
    (step) =>
      (step.tools ?? []).includes('browser') && step.browserSignedIn !== true
  );
}

/** Throws INCOGNITO_OFF if the workflow browses signed out and Chrome keeps
 * the extension out of incognito windows: said before the run, not midway. */
export async function assertIncognitoBrowsing(workflow) {
  if (
    workflowBrowsesSignedOut(workflow) &&
    !(await chrome.extension.isAllowedIncognitoAccess())
  ) {
    throw new Error(INCOGNITO_OFF);
  }
}

/** Whether a workflow has a step that drives a browser tab. */
export function workflowNeedsBrowser(workflow) {
  return (workflow?.steps ?? []).some((step) =>
    (step.tools ?? []).includes('browser')
  );
}

/** Whether a workflow has a step that reads or fetches web pages. */
export function workflowNeedsSites(workflow) {
  return (workflow?.steps ?? []).some((step) =>
    (step.tools ?? []).some(
      (tool) =>
        tool === 'fetch_url' || tool === 'read_page' || tool === 'browser'
    )
  );
}

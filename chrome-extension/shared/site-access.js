// The extension is installed with access to its AI providers only. Access to
// other websites is optional, asked for when a feature first needs it: the
// agent's tools for reading and fetching pages, and a provider address the
// user types. Chrome asks only from a click, so callers ask before their first
// await, and asking for access already given shows nothing.

const ALL_SITES = ['<all_urls>'];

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
 * given. */
export async function askForSiteAccess(origins = ALL_SITES) {
  try {
    return await chrome.permissions.request({ origins });
  } catch {
    return false;
  }
}

/** Whether a workflow has a step that reads or fetches web pages. */
export function workflowNeedsSites(workflow) {
  return (workflow?.steps ?? []).some((step) =>
    (step.tools ?? []).some(
      (tool) => tool === 'fetch_url' || tool === 'read_page'
    )
  );
}

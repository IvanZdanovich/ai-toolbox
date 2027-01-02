/**
 * Where an agent's fetch tool may go.
 *
 * The model picks the address, and what it picks can be steered by text on any
 * page it reads. So the tool stays off the user's own network, and once a run
 * has read the open page — which the user may be signed in to — it only
 * follows addresses the run was shown, never one the model composed, since a
 * composed address can carry the page's contents out in its query string.
 */

// [first address, prefix length] of every IPv4 range that is not public.
const PRIVATE_IPV4 = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8],
  ['169.254.0.0', 16], // link-local, cloud metadata
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
  ['224.0.0.0', 3], // multicast and reserved
].map(([address, prefix]) => [toNumber(address), 2 ** (32 - prefix)]);

// Without a regex: one anchored at the end is tried from every position.
function trimEnd(text, characters) {
  let end = text.length;
  while (end > 0 && characters.includes(text[end - 1])) {
    end -= 1;
  }
  return text.slice(0, end);
}

function parseUrl(url) {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

// The fetch tool asks for every address over https, so an address is known by
// its https form: one shown as http is the same address.
function overHttps(url) {
  const parsed = parseUrl(url);
  if (!parsed) {
    return null;
  }
  parsed.protocol = 'https:';
  return parsed.href;
}

// A host without its leading www., which names the same site.
function siteOf(url) {
  return (parseUrl(url)?.hostname ?? '').replace(/^www\./, '');
}

// docs.a.test and a.test are one site; a.test and b.test are not.
function sameSite(a, b) {
  return a !== '' && (a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`));
}

function toNumber(ipv4) {
  return ipv4.split('.').reduce((sum, octet) => sum * 256 + Number(octet), 0);
}

// `hostname` comes from URL, which has already turned every spelling of an
// IPv4 address (decimal, hex, short) into four plain octets.
function isPrivateHost(hostname) {
  const host = hostname.replace(/\.$/, '');

  if (host.startsWith('[')) {
    return !/^\[[23]/.test(host); // public IPv6 is 2000::/3
  }

  if (/^[\d.]+$/.test(host)) {
    const address = toNumber(host);
    return PRIVATE_IPV4.some(
      ([first, size]) => address >= first && address < first + size
    );
  }

  return !host.includes('.') || /\.(localhost|local|internal)$/.test(host);
}

/** Returns the parsed URL, or throws when it is not a public http(s) one. */
export function assertPublicUrl(url) {
  const target = parseUrl(url);
  if (!target) {
    throw new Error('Not a valid URL');
  }
  if (!/^https?:$/.test(target.protocol)) {
    throw new Error('Only http(s) URLs can be fetched');
  }
  if (isPrivateHost(target.hostname)) {
    throw new Error('Addresses on a private network cannot be fetched');
  }
  return target;
}

/** The addresses one workflow run may fetch, given what it has read so far. */
export class FetchScope {
  /**
   * @param {string[]} texts what the user wrote: prompts and inputs
   * @param {{fromPage?: boolean}} options `fromPage`: the run's inputs are
   *   text from a page, which may steer the model. It then follows addresses
   *   it was shown, and composes its own only for sites the prompts name.
   */
  constructor(texts, { fromPage = false } = {}) {
    this.fromPage = fromPage;
    this.hasReadPage = false;
    this.shown = new Set();
    this.namedSites = new Set();
    texts.forEach((text) => this.name(text));
  }

  /** Adds the addresses in `text`, as ones the run was shown. */
  show(text) {
    const urls = [];
    for (const [match] of String(text).matchAll(
      /https?:\/\/[^\s"'<>()[\]]+/g
    )) {
      const url = overHttps(trimEnd(match, '.,;:!?'));
      if (url) {
        this.shown.add(url);
        urls.push(url);
      }
    }
    return urls;
  }

  /** Adds the addresses in what the user wrote, and their sites as ones the
   * user named. */
  name(text) {
    for (const url of this.show(text)) {
      this.namedSites.add(siteOf(url));
    }
  }

  pageRead(text) {
    this.hasReadPage = true;
    this.show(text);
  }

  allows(url) {
    if (this.shown.has(overHttps(url))) {
      return true;
    }
    return !this.hasReadPage && (!this.fromPage || this.isNamedSite(url));
  }

  /** Names the site of `url` as the user's choice, as for the page the user
   * had open when they ran the workflow. */
  nameSite(url) {
    const site = siteOf(url);
    if (site) {
      this.namedSites.add(site);
    }
  }

  /** Whether `url` is on a site the user named, or within one. */
  isNamedSite(url) {
    const site = siteOf(url);
    return [...this.namedSites].some((named) => sameSite(named, site));
  }

  /**
   * Whether the browser tab may go to `url` from `currentUrl`. The tab
   * carries the user's sign-ins, so a page it reads must not lead it to
   * another site the user is signed in to: it goes to sites the user named,
   * and follows links within the site it shows.
   */
  allowsSite(url, currentUrl) {
    const site = siteOf(url);
    return (
      this.namedSites.has(site) ||
      (Boolean(currentUrl) && sameSite(site, siteOf(currentUrl)))
    );
  }
}

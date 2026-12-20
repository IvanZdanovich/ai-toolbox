// Pre-consent network audit. Usage: node preconsent_audit.mjs URL [seconds] [--allow=host1,host2] [--allow-keys=name1,name2] [--block]
// Loads URL in a fresh Chromium profile, takes no consent action, lists every request to a host other than the page host.
// --block aborts every third-party request after recording it, so the audit sends nothing to vendors.
// Exit 1 when any third-party request, a cookie, or a storage key exists before consent. Needs: npm i playwright.
import { chromium } from 'playwright';
const [url, secArg] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const allow = (process.argv.find(a => a.startsWith('--allow='))?.slice(8) || '').split(',').filter(Boolean);
const allowKeys = (process.argv.find(a => a.startsWith('--allow-keys='))?.slice(13) || '').split(',').filter(Boolean);
const seconds = Number(secArg || 6);
const block = process.argv.includes('--block');
if (!url) { console.error('usage: node preconsent_audit.mjs URL [seconds] [--allow=host,host]'); process.exit(2); }
const pageHost = new URL(url).hostname;
const browser = await chromium.launch();
const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36' });
// Some SDKs (posthog-js) send nothing to a browser that looks automated, so hide the three signals they check.
await ctx.addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); Object.defineProperty(navigator, 'userAgentData', { get: () => undefined }); });
if (block) await ctx.route(u => new URL(u).hostname !== pageHost, route => route.abort());
const page = await ctx.newPage();
const hits = [];
page.on('request', r => {
  const h = new URL(r.url()).hostname;
  if (h !== pageHost && !allow.some(a => h === a || h.endsWith('.' + a)) && /^https?:/.test(r.url())) hits.push({ host: h, method: r.method(), type: r.resourceType(), url: r.url().slice(0, 140) });
});
await page.goto(url, { waitUntil: 'load' });
await page.waitForTimeout(seconds * 1000);
const cookies = (await ctx.cookies()).map(c => c.name).filter(n => !allowKeys.includes(n));
const ls = (await page.evaluate(() => Object.keys(localStorage)).catch(() => [])).filter(n => !allowKeys.includes(n));
const ss = (await page.evaluate(() => Object.keys(sessionStorage)).catch(() => [])).filter(n => !allowKeys.includes(n));
await browser.close();
const hosts = [...new Set(hits.map(h => h.host))];
console.log(JSON.stringify({ page: url, seconds, requests_seen_to_other_hosts: hits.length, hosts, cookies, localStorage: ls, sessionStorage: ss }, null, 1));
process.exit(hits.length || cookies.length || ls.length || ss.length ? 1 : 0);

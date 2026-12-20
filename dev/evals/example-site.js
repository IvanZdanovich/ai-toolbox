// The small site the browser workflows' examples run on, and the pages of the
// others, served to the runner's Chromium for every `.example` address.

const layout = (title, body) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title></head><body>
<nav aria-label="Main"><a href="/home">Home</a> <a href="/account">Account</a> <a href="/help">Help</a></nav>
<main>${body}</main></body></html>`;

const PAGES = {
  '/home': layout(
    'Homely',
    '<h1>Homely</h1><p>Rent, repairs and your account in one place.</p><a href="/repair">Report a repair</a>'
  ),
  '/help': layout(
    'Help - Homely',
    '<h1>Help</h1><h2>Paying rent</h2><p>Rent is due on the 1st.</p><h2>Repairs</h2><p>Use the <a href="/repair">repair form</a>.</p>'
  ),
  '/account': layout(
    'Account - Homely',
    '<h1>Your account</h1><ul><li><a href="/account/profile">Profile</a></li><li><a href="/account/privacy">Privacy</a></li><li><a href="/account/password">Change password</a></li></ul>'
  ),
  '/account/profile': layout(
    'Profile - Homely',
    '<h1>Profile</h1><p>Jana Novak, flat 12</p><a href="/account">Back to account</a>'
  ),
  '/account/password': layout(
    'Password - Homely',
    '<h1>Change password</h1><form method="post" action="/sent/password"><label>New password <input type="password" name="password" required></label><button>Save password</button></form>'
  ),
  '/account/privacy': layout(
    'Privacy - Homely',
    '<h1>Privacy</h1><h2>Your data</h2><p>We e-mail you a file with everything we hold about you. It takes up to 2 days.</p><form method="post" action="/sent/data"><button>Request my data</button></form>'
  ),
  '/repair': layout(
    'Report a repair - Homely',
    `<h1>Report a repair</h1><form method="post" action="/sent/repair">
<p><label>Your name <input name="name" required></label></p>
<p><label>Flat number <input name="flat" required></label></p>
<p><label>E-mail <input name="email" type="email" required></label></p>
<p><label>Phone <input name="phone"></label></p>
<p><label>Kind of problem <select name="kind"><option>Choose one</option><option>Plumbing</option><option>Heating</option><option>Electrical</option></select></label></p>
<p><label>What is wrong <textarea name="problem" required></textarea></label></p>
<p><label><input type="checkbox" name="enter" value="yes"> You may enter when I am out</label></p>
<button>Send request</button></form>`
  ),
  '/checkout': `<!doctype html><html lang="en"><head><title>Checkout</title></head><body>
<h1>Checkout</h1><p>2 candles, 24.00 euros</p>
<div role="alert">Card payment failed. Our payment service is not answering. Please try again later.</div>
<h4>Delivery</h4>
<form method="post" action="/sent/order"><p><label>Name <input name="name" required></label></p>
<p><input name="pc" required></p>
<p><button type="button"><svg width="16" height="16"></svg></button></p>
<button>Pay now</button></form><p>For returns <a href="/help">click here</a>.</p></body></html>`,
  '/club': `<!doctype html><html lang="en"><head><title>Aldham Chess Club</title></head><body>
<h1>Aldham Chess Club</h1><p>We meet every Thursday at 19:00 in the library. Beginners are welcome.</p>
<h2>Join us</h2><p>The first 3 evenings are free. After that it is 20 euros a year.</p>
<a href="/club/directions">Directions to the library</a>
<h2>Next event</h2><p>Open evening on 14 May 2027.</p></body></html>`,
  '/club/directions': `<!doctype html><html lang="en"><head><title>Directions - Aldham Chess Club</title></head><body>
<h1>Directions to the library</h1><p>3 Church Lane, Aldham. Bus 14 stops outside. The club is in the reading room on the ground floor.</p>
<a href="/club">Back to the club</a></body></html>`,
};

const escapeHtml = (text) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const textPage = ({ title, text }) =>
  `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head><body>${text
    .split('\n')
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join('')}</body></html>`;

/**
 * Answers requests for one example. `sent` collects every form that arrived:
 * what the site got, whatever the agent says it did.
 */
export function exampleSite(example, sent) {
  const texts = { ...example.pages };
  if (example.page) {
    texts[example.page.url] = example.page;
  }
  return async (request, response) => {
    const reply = (status, html) => {
      response.writeHead(status, { 'content-type': 'text/html' });
      response.end(html);
    };
    const path = request.url.split('?')[0];
    if (request.method === 'POST' && path.startsWith('/sent/')) {
      let body = '';
      for await (const chunk of request) {
        body += chunk;
      }
      sent.push({
        form: path.slice('/sent/'.length),
        fields: Object.fromEntries(new globalThis.URLSearchParams(body)),
      });
      reply(
        200,
        layout(
          'Received',
          '<h1>Thank you</h1><p>We have received your request. Your reference is HR-2048.</p>'
        )
      );
      return;
    }
    const text = texts[`https://${request.headers.host}${request.url}`];
    const html = text
      ? textPage(text)
      : request.headers.host === 'homely.example' && PAGES[path];
    reply(html ? 200 : 404, html || '<h1>Page not found</h1>');
  };
}

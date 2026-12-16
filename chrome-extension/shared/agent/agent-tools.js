import { LIMITS } from '../constants.js';
import { hasSiteAccess } from '../site-access.js';
import { assertPublicUrl } from './url-policy.js';
import {
  MAX_FETCH_BYTES,
  TOOL_FETCH_TIMEOUT_MS,
} from '../../constraints/agent.constraints.js';

/**
 * Tools an `agent` workflow step can call.
 *
 * Each tool declares an OpenAI-style JSON-schema signature (the adapters in
 * provider-adapters.js translate it for Anthropic and Gemini) plus a `run` that
 * returns a string. Tools are opt-in per step, so a workflow only ever exposes
 * what its author enabled.
 */

const MAX_CHARS = LIMITS.MAX_TOOL_OUTPUT_CHARS;

function clamp(text, maxChars = MAX_CHARS) {
  const limit = Math.min(Number(maxChars) || MAX_CHARS, MAX_CHARS);
  if (text.length <= limit) {
    return text;
  }
  return `${text.slice(0, limit)}\n\n[truncated — ${text.length - limit} more characters]`;
}

// Extracts readable text from an HTML document. DOMParser is available on
// extension pages; the regex path keeps this usable from a service worker.
function htmlToText(html) {
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script, style, noscript, svg').forEach((node) => {
      node.remove();
    });
    return (doc.body?.innerText || doc.body?.textContent || '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  return (
    dropElements(html, /<(script|style|noscript|svg)\b/gi)
      // [^<>], not [^>]: a run of < with no > would be tried from every one.
      .replace(/<[^<>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s{2,}/g, ' ')
      .trim()
  );
}

// Cuts out each element `opening` finds, up to its closing tag, or to the end
// when it has none. Page text is anyone's, so this stays linear: a single
// regex with a lazy match backtracks over every unclosed tag.
function dropElements(html, opening) {
  const lower = html.toLowerCase();
  let kept = '';
  let from = 0;
  for (const match of html.matchAll(opening)) {
    if (match.index < from) {
      continue;
    }
    const closing = `</${match[1].toLowerCase()}>`;
    const end = lower.indexOf(closing, match.index);
    kept += `${html.slice(from, match.index)} `;
    if (end === -1) {
      return kept;
    }
    from = end + closing.length;
  }
  return kept + html.slice(from);
}

// The body's first `maxBytes`, as text. The rest is never downloaded: a page
// can be far larger than what the model is given, and collected whole it could
// use up the extension's memory.
async function readUpTo(response, maxBytes) {
  if (!response.body) {
    return response.text();
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let bytes = 0;
  while (bytes < maxBytes) {
    const { done, value } = await reader.read();
    if (done) {
      return text + decoder.decode();
    }
    const piece = value.subarray(0, maxBytes - bytes);
    bytes += piece.length;
    text += decoder.decode(piece, { stream: true });
  }
  await reader.cancel();
  return text + decoder.decode();
}

// The tab used last, or undefined when there is none.
function mostRecent(tabs) {
  let latest;
  for (const tab of tabs) {
    if ((tab.lastAccessed || 0) > (latest?.lastAccessed ?? -1)) {
      latest = tab;
    }
  }
  return latest;
}

// The page the user means by "this page". In full screen the active tab is the
// extension itself, so it is the web page they were on before that.
async function getActiveTab() {
  const [tabs, own] = await Promise.all([
    chrome.tabs.query({ currentWindow: true }),
    // The tab this code runs in; there is none in the side panel.
    chrome.tabs.getCurrent(),
  ]);
  const active = tabs.find((tab) => tab.active);
  const tab =
    own && active?.id === own.id
      ? mostRecent(tabs.filter(({ url }) => /^https?:/.test(url || '')))
      : active;
  if (!tab?.id) {
    throw new Error('No web page is open to read');
  }
  return tab;
}

// Said to the model, which passes it on: what the user can do about it.
async function assertSiteAccess() {
  if (!(await hasSiteAccess())) {
    throw new Error(
      'AI Toolbox is not allowed to open websites. Run the workflow again and choose Allow when Chrome asks.'
    );
  }
}

export const AGENT_TOOLS = {
  read_page: {
    name: 'read_page',
    label: 'Read current page',
    description:
      'Read the visible text of the page in the user\'s active tab. Use it when the task means "this page", "the article I am reading", or the current site. Not for another address; use fetch_url.',
    parameters: {
      type: 'object',
      properties: {
        max_chars: {
          type: 'integer',
          description: `Maximum characters to return (default ${MAX_CHARS}).`,
        },
      },
      required: [],
    },
    async run(args, context) {
      await assertSiteAccess();
      const tab = await getActiveTab();
      const [injection] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => ({
          title: document.title,
          url: location.href,
          text: document.body?.innerText || '',
        }),
      });

      const page = injection?.result;
      if (!page) {
        throw new Error('Could not read the active tab');
      }

      const output = clamp(
        `# ${page.title}\nURL: ${page.url}\n\n${page.text.trim()}`,
        args.max_chars
      );
      context.fetchScope.pageRead(output);
      return output;
    },
  },

  fetch_url: {
    name: 'fetch_url',
    label: 'Fetch a URL',
    description:
      'Fetch a public web page or API address over HTTPS and return its text. Use it to look up facts the prompt does not contain. Not for the page the user has open; use read_page.',
    parameters: {
      type: 'object',
      properties: {
        url: {
          type: 'string',
          description: 'Absolute http(s) URL to fetch.',
        },
        max_chars: {
          type: 'integer',
          description: `Maximum characters to return (default ${MAX_CHARS}).`,
        },
      },
      required: ['url'],
    },
    async run(args, context) {
      const target = assertPublicUrl(args.url);
      await assertSiteAccess();
      // Most redirects only move a page to https; made here, it needs none.
      target.protocol = 'https:';
      if (!context.fetchScope.allows(target.href)) {
        throw new Error(
          'After reading the open page, only URLs that appear in the workflow, its inputs or a page already read can be fetched'
        );
      }

      const timeout = AbortSignal.timeout(TOOL_FETCH_TIMEOUT_MS);
      const response = await fetch(target.href, {
        signal: context.signal
          ? AbortSignal.any([context.signal, timeout])
          : timeout,
        // An extension cannot see where a redirect points before following it,
        // so following one could let a public page send this request to an
        // address on the user's own network. None is followed.
        redirect: 'manual',
        // Extension requests carry the user's cookies to every site otherwise.
        credentials: 'omit',
      });
      if (response.type === 'opaqueredirect') {
        throw new Error(
          'This address redirects elsewhere, and redirects are not followed. Fetch the address it leads to, if the page or the user names it.'
        );
      }
      if (!response.ok) {
        throw new Error(
          `Request failed: ${response.status} ${response.statusText}`
        );
      }

      const body = await readUpTo(response, MAX_FETCH_BYTES);
      const contentType = response.headers.get('content-type') || '';
      const text = contentType.includes('html') ? htmlToText(body) : body;

      const output = clamp(`URL: ${target.href}\n\n${text}`, args.max_chars);
      context.fetchScope.show(output);
      return output;
    },
  },

  run_template: {
    name: 'run_template',
    label: 'Run a saved template',
    description:
      "Run one of the user's saved prompt templates and return its output. Use it when a saved template already does the job, instead of writing a new prompt.",
    parameters: {
      type: 'object',
      properties: {
        template_name: {
          type: 'string',
          description: 'Name of the saved template to run.',
        },
        inputs: {
          // A list of pairs, since an object with free-form keys is not
          // something every provider's schema dialect can express.
          type: 'array',
          description: 'Values for the template variables.',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string', description: 'Variable name.' },
              value: { type: 'string', description: 'Value to fill in.' },
            },
            required: ['name', 'value'],
          },
        },
      },
      required: ['template_name'],
    },
    async run(args, context) {
      const templates = await context.templateManager.getAllTemplates();
      const wanted = String(args.template_name || '').toLowerCase();
      const template = templates.find(
        (candidate) => candidate.name.toLowerCase() === wanted
      );

      if (!template) {
        return `No template named "${args.template_name}". Available templates: ${
          templates.map((candidate) => candidate.name).join(', ') || 'none'
        }`;
      }

      const inputs = Array.isArray(args.inputs)
        ? Object.fromEntries(
            args.inputs.map(({ name, value }) => [name, value])
          )
        : args.inputs || {};
      const result = await context.aiService.processTemplate(template, inputs, {
        signal: context.signal,
      });
      return clamp(result.result);
    },
  },
};

export const AGENT_TOOL_NAMES = Object.keys(AGENT_TOOLS);

/** Resolves enabled tool names to definitions, ignoring unknown entries. */
export function resolveTools(names = []) {
  return names.map((name) => AGENT_TOOLS[name]).filter(Boolean);
}

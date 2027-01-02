import { sanitizeText } from '../helpers.js';

/**
 * The Markdown that models write most — paragraphs, lists, code, bold,
 * italics, headings, quotes, tables and links — as HTML. Everything is escaped
 * before any tag is added, so no HTML in a reply ever reaches the page, and
 * links open only http(s) addresses, in a new tab.
 */

const FENCE = /^\s*```/;
const BULLET = /^\s*[-*+]\s+/;
const NUMBERED = /^\s*\d+[.)]\s+/;
const HEADING = /^#{1,6}\s+/;
const QUOTE = /^>\s?/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_RULE = /^[\s|:-]+$/;

// A [label](address), or an address on its own. The text is escaped by now, so
// an address ends at an escaped bracket or quote too; brackets inside one, as
// in Wikipedia's, come in pairs.
const LINK =
  /\[([^[\]]+)\]\((https?:\/\/(?:\([^\s()]*\)|[^\s()])+)\)|https?:\/\/(?:\([^\s()<]*\)|(?!&(?:lt|gt|quot|#39);)[^\s()<])+/g;

function linkHTML(match, label, address) {
  const end = address ? '' : /[.,;:!?*|]*$/.exec(match)[0];
  const url = address ?? match.slice(0, match.length - end.length);
  return `<a href="${url}" target="_blank" rel="noopener noreferrer">${label ?? url}</a>${end}`;
}

function emphasis(text) {
  return (
    text
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      // From one star to the next, and only where a word starts: not in 2 * 3.
      .replace(/\*([^*]+)\*/g, (match, inner, offset, all) =>
        /[\s]/.test(inner[0]) || /\w/.test(all[offset - 1] ?? '')
          ? match
          : `<em>${inner}</em>`
      )
      .replace(LINK, linkHTML)
  );
}

// Inline code is kept as it is written: no bold inside backticks.
function inlineHTML(text) {
  return sanitizeText(text)
    .split(/(`[^`]+`)/)
    .map((part, index) =>
      index % 2 === 1 ? `<code>${part.slice(1, -1)}</code>` : emphasis(part)
    )
    .join('');
}

const isSpecial = (line) =>
  FENCE.test(line) ||
  BULLET.test(line) ||
  NUMBERED.test(line) ||
  HEADING.test(line) ||
  QUOTE.test(line) ||
  TABLE_ROW.test(line);

// The lines from `start` on that `matches`, and where they end.
function takeWhile(lines, start, matches) {
  let end = start;
  while (end < lines.length && matches(lines[end])) {
    end += 1;
  }
  return { taken: lines.slice(start, end), end };
}

function listHTML(tag, items, marker) {
  const entries = items.map(
    (item) => `<li>${inlineHTML(item.replace(marker, ''))}</li>`
  );
  return `<${tag}>${entries.join('')}</${tag}>`;
}

const cellsOf = (row) =>
  row
    .trim()
    .slice(1, -1)
    .split('|')
    .map((cell) => inlineHTML(cell.trim()));

// Rows under a header when the second line rules it off, else all alike.
function tableHTML(rows) {
  const headed = rows.length > 1 && TABLE_RULE.test(rows[1]);
  const rowHTML = (tag) => (row) =>
    `<tr>${cellsOf(row)
      .map((cell) => `<${tag}>${cell}</${tag}>`)
      .join('')}</tr>`;
  const head = headed ? `<thead>${rowHTML('th')(rows[0])}</thead>` : '';
  const body = (headed ? rows.slice(2) : rows).map(rowHTML('td')).join('');
  return `<table>${head}<tbody>${body}</tbody></table>`;
}

// One block starting at `start`: its HTML and the line after it.
function blockAt(lines, start) {
  const line = lines[start];
  if (FENCE.test(line)) {
    const { taken, end } = takeWhile(lines, start + 1, (l) => !FENCE.test(l));
    return {
      html: `<pre><code>${sanitizeText(taken.join('\n'))}</code></pre>`,
      next: end + 1,
    };
  }
  if (BULLET.test(line) || NUMBERED.test(line)) {
    const marker = BULLET.test(line) ? BULLET : NUMBERED;
    const { taken, end } = takeWhile(lines, start, (l) => marker.test(l));
    return {
      html: listHTML(marker === BULLET ? 'ul' : 'ol', taken, marker),
      next: end,
    };
  }
  if (HEADING.test(line)) {
    return {
      html: `<p class="md-heading">${inlineHTML(line.replace(HEADING, ''))}</p>`,
      next: start + 1,
    };
  }
  if (QUOTE.test(line)) {
    const { taken, end } = takeWhile(lines, start, (l) => QUOTE.test(l));
    const text = taken.map((l) => inlineHTML(l.replace(QUOTE, '')));
    return { html: `<blockquote>${text.join('<br>')}</blockquote>`, next: end };
  }
  if (TABLE_ROW.test(line)) {
    const { taken, end } = takeWhile(lines, start, (l) => TABLE_ROW.test(l));
    return { html: tableHTML(taken), next: end };
  }
  const { taken, end } = takeWhile(
    lines,
    start,
    (l) => l.trim() !== '' && !isSpecial(l)
  );
  return { html: `<p>${taken.map(inlineHTML).join('<br>')}</p>`, next: end };
}

export function markdownHTML(text) {
  const lines = String(text ?? '').split(/\r?\n/);
  const blocks = [];
  let index = 0;
  while (index < lines.length) {
    if (lines[index].trim() === '') {
      index += 1;
      continue;
    }
    const { html, next } = blockAt(lines, index);
    blocks.push(html);
    index = next;
  }
  return blocks.join('');
}

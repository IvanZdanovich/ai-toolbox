/**
 * What a reply's Markdown turns into, and what it never lets through.
 */

import { describe, expect, it } from 'vitest';
import { markdownHTML } from '../../../chrome-extension/shared/components/markdown.js';

describe('Markdown: Given a reply written in Markdown', () => {
  describe('Markdown: When it is shown', () => {
    it('Markdown: Then paragraphs split on blank lines and keep their line breaks', () => {
      expect(markdownHTML('One\ntwo\n\nThree')).toBe(
        '<p>One<br>two</p><p>Three</p>'
      );
    });

    it('Markdown: Then bold, italics and inline code are drawn', () => {
      expect(markdownHTML('**Bold**, *soft* and `a*b*c`')).toBe(
        '<p><strong>Bold</strong>, <em>soft</em> and <code>a*b*c</code></p>'
      );
    });

    it('Markdown: Then a fenced block keeps its text exactly, language line dropped', () => {
      expect(markdownHTML('```js\nif (a < b) {\n  **x**\n}\n```')).toBe(
        '<pre><code>if (a &lt; b) {\n  **x**\n}</code></pre>'
      );
    });

    it('Markdown: Then an unclosed fence runs to the end', () => {
      expect(markdownHTML('```\ncode')).toBe('<pre><code>code</code></pre>');
    });

    it('Markdown: Then bullets and numbers become lists', () => {
      expect(markdownHTML('- a\n* b\n\n1. one\n2) two')).toBe(
        '<ul><li>a</li><li>b</li></ul><ol><li>one</li><li>two</li></ol>'
      );
    });

    it('Markdown: Then headings and quotes are set apart', () => {
      expect(markdownHTML('## Plan\n> said\n> twice')).toBe(
        '<p class="md-heading">Plan</p><blockquote>said<br>twice</blockquote>'
      );
    });

    it('Markdown: Then links open web addresses in a new tab', () => {
      expect(markdownHTML('[docs](https://example.com/a?b=1&c=2)')).toBe(
        '<p><a href="https://example.com/a?b=1&amp;c=2" target="_blank" rel="noopener noreferrer">docs</a></p>'
      );
    });

    it('Markdown: Then an address on its own is a link, without the full stop after it', () => {
      expect(markdownHTML('See https://a.test/b_(c)?d=1&e=2.')).toBe(
        '<p>See <a href="https://a.test/b_(c)?d=1&amp;e=2" target="_blank" rel="noopener noreferrer">https://a.test/b_(c)?d=1&amp;e=2</a>.</p>'
      );
    });

    it.each([
      ['<https://a.test/x>', '&gt;'],
      ['"https://a.test/x"', '&quot;'],
      ['**https://a.test/x**', '</strong>'],
      ['(https://a.test/x)', ')'],
    ])(
      'Markdown: Then the address in %s ends where it should',
      (text, after) => {
        expect(markdownHTML(text)).toContain(`>https://a.test/x</a>${after}`);
      }
    );

    it('Markdown: Then a table is drawn with its header', () => {
      expect(markdownHTML('| A | B |\n|---|:-:|\n| 1 | **2** |\nAfter')).toBe(
        '<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td><strong>2</strong></td></tr></tbody></table><p>After</p>'
      );
    });

    it('Markdown: Then snake_case and a lone star stay as written', () => {
      expect(markdownHTML('use my_var_name, 2 * 3')).toBe(
        '<p>use my_var_name, 2 * 3</p>'
      );
    });
  });

  describe('Markdown: When a reply carries HTML or scripts', () => {
    it.each([
      ['<img src=x onerror=alert(1)>', '&lt;img'],
      ['<script>alert(1)</script>', '&lt;script&gt;'],
      ['[x](javascript:alert(1))', '[x](javascript:alert(1))'],
      ['[x](https://a.com" onclick="alert(1))', '</a>&quot; onclick='],
      ['https://a.test/"onclick="alert(1)', '</a>&quot;onclick'],
      ['| <img src=x onerror=alert(1)> |', '<td>&lt;img'],
      ['`<b>`', '<code>&lt;b&gt;</code>'],
    ])('Markdown: Then %s is shown as text', (reply, shown) => {
      const html = markdownHTML(reply);

      expect(html).toContain(shown);
      expect(html).not.toMatch(/<(img|script)|href="javascript|onclick="/);
    });

    it('Markdown: Then nothing at all gives nothing', () => {
      expect(markdownHTML(undefined)).toBe('');
      expect(markdownHTML('\n\n')).toBe('');
    });
  });
});

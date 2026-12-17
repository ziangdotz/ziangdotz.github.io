/**
 * A small Markdown renderer.
 *
 * The site has no dependencies and no bundler, so article bodies are authored
 * as `.md` and rendered to HTML by `scripts/sync.cjs` (run locally or by CI
 * via `npm run build`). This module is the renderer: a deliberately small
 * subset that covers writing, not a CommonMark implementation.
 *
 * Supported:
 *
 *   - ATX headings (`#` … `######`), given stable ids for the table of
 *     contents; `#` is rendered as `h2` so articles keep a single `h1`
 *   - paragraphs, hard line breaks inside a paragraph
 *   - unordered and ordered lists, one level of nesting
 *   - fenced code blocks with an optional language class
 *   - blockquotes
 *   - horizontal rules
 *   - pipe tables with an alignment row
 *   - inline code, links, images, **strong**, *emphasis*
 *
 * Everything is HTML-escaped before any tag is emitted, so a stray `<` in the
 * prose is text, never markup. Raw HTML is intentionally not supported: the
 * source of truth is Markdown, and one syntax is easier to keep honest.
 */

const { escapeHtml } = require('./html.cjs');

/* ------------------------------------------------------------------ ids */

/** Plain text of an inline HTML fragment, used for heading ids and the TOC. */
function headingText(html) {
  return html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

/** Stable heading id derived from the heading text (FNV-1a, 32-bit). */
function headingId(text) {
  let hash = 0x811c9dc5;
  for (const byte of Buffer.from(headingText(text), 'utf8')) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `h-${hash.toString(16).padStart(8, '0')}`;
}

/* --------------------------------------------------------------- inline */

const PLACEHOLDER = '\u0000';

/**
 * Inline spans.
 *
 * Code spans are lifted out first: their contents must not be touched by the
 * emphasis or link rules, and `` `a*b*c` `` has to stay literal. They come back
 * after escaping, so a `<` inside code still renders as text.
 */
function inline(text) {
  const codes = [];
  let out = text.replace(/`([^`]+)`/g, (_, code) => {
    codes.push(code);
    return `${PLACEHOLDER}${codes.length - 1}${PLACEHOLDER}`;
  });

  out = escapeHtml(out);

  /* Images before links: `![a](b)` also matches the link pattern. */
  out = out.replace(
    /!\[([^\]]*)\]\(([^)\s]+)\)/g,
    (_, alt, src) =>
      `<img src="${src}" alt="${alt}" loading="lazy" decoding="async" />`
  );
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
    const external = /^[a-z]+:/i.test(href) && !href.startsWith('mailto:');
    const attrs = external ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `<a href="${href}"${attrs}>${label}</a>`;
  });

  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');

  out = out.replace(
    new RegExp(`${PLACEHOLDER}(\\d+)${PLACEHOLDER}`, 'g'),
    (_, index) => `<code>${escapeHtml(codes[Number(index)])}</code>`
  );

  return out;
}

/* ---------------------------------------------------------------- blocks */

const RE = {
  heading: /^(#{1,6})\s+(.*)$/,
  fence: /^```(\S*)\s*$/,
  hr: /^\s*(?:---+|\*\*\*+|___+)\s*$/,
  quote: /^>\s?(.*)$/,
  ul: /^(\s*)[-*+]\s+(.*)$/,
  ol: /^(\s*)(\d+)\.\s+(.*)$/,
  tableRow: /^\s*\|(.+)\|\s*$/,
  tableAlign: /^\s*\|(?:\s*:?-{2,}:?\s*\|)+\s*$/,
};

function listItemHtml(indent, content, ordered, start) {
  return { indent, content, ordered, start };
}

/**
 * Build nested lists from a flat run of items.
 *
 * Indentation depth is normalised to steps of two spaces; deeper items nest
 * inside the previous `<li>`, which is enough for the two-level lists that
 * appear in prose. A list ends at the first non-item line.
 */
function renderList(items) {
  let html = '';
  const stack = [];

  for (const item of items) {
    const depth = Math.floor(item.indent / 2);
    const tag = item.ordered ? 'ol' : 'ul';

    while (stack.length && stack[stack.length - 1].depth > depth) {
      html += `</li></${stack.pop().tag}>`;
    }

    if (!stack.length || stack[stack.length - 1].depth < depth) {
      const start = item.ordered && item.start !== 1 ? ` start="${item.start}"` : '';
      html += `<${tag}${start}>`;
      stack.push({ depth, tag });
    } else if (stack[stack.length - 1].tag !== tag) {
      /* A different marker at the same depth starts a new list. */
      html += `</li></${stack.pop().tag}>`;
      const start = item.ordered && item.start !== 1 ? ` start="${item.start}"` : '';
      html += `<${tag}${start}>`;
      stack.push({ depth, tag });
    } else {
      html += '</li>';
    }

    html += `<li>${inline(item.content)}`;
  }

  while (stack.length) html += `</li></${stack.pop().tag}>`;
  return html;
}

function renderTable(rows) {
  const cells = (row) =>
    row
      .replace(/^\s*\|/, '')
      .replace(/\|\s*$/, '')
      .split('|')
      .map((cell) => cell.trim());

  const head = cells(rows[0]);
  const aligns = cells(rows[1]).map((cell) => {
    const left = cell.startsWith(':');
    const right = cell.endsWith(':');
    if (left && right) return 'center';
    if (right) return 'right';
    if (left) return 'left';
    return '';
  });

  const body = rows.slice(2).map(cells);
  const attr = (index) =>
    aligns[index] ? ` style="text-align: ${aligns[index]}"` : '';

  return [
    '<div class="table-wrap">',
    '<table>',
    '<thead>',
    `<tr>${head.map((cell, i) => `<th${attr(i)}>${inline(cell)}</th>`).join('')}</tr>`,
    '</thead>',
    '<tbody>',
    ...body.map(
      (row) => `<tr>${row.map((cell, i) => `<td${attr(i)}>${inline(cell)}</td>`).join('')}</tr>`
    ),
    '</tbody>',
    '</table>',
    '</div>',
  ].join('\n');
}

/**
 * Render a Markdown document to HTML.
 *
 * `options.ids` may be a Set that receives every heading id emitted, so the
 * caller can build a table of contents without parsing the output again.
 */
function renderMarkdown(source, options = {}) {
  const ids = options.ids || new Set();
  /* Two headings can share their text; ids still have to be unique on the
     page, so repeats get a numeric suffix and the TOC keeps working. */
  const used = options.used || new Map();
  const uniqueId = (text) => {
    const base = headingId(text);
    const seen = used.get(base) || 0;
    used.set(base, seen + 1);
    return seen ? `${base}-${seen + 1}` : base;
  };

  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let index = 0;

  const flushParagraph = (buffer) => {
    if (!buffer.length) return;
    /* A hard break is two trailing spaces or a backslash; soft wraps join. */
    const html = buffer
      .map((line, i) => {
        const hard = / {2,}$/.test(line) || /\\$/.test(line);
        const text = line.replace(/ {2,}$/, '').replace(/\\$/, '');
        return inline(text) + (hard && i < buffer.length - 1 ? '<br />' : '');
      })
      .join(' ');
    out.push(`<p>${html}</p>`);
    buffer.length = 0;
  };

  let paragraph = [];
  let listBuffer = [];

  const flushList = () => {
    if (!listBuffer.length) return;
    out.push(renderList(listBuffer));
    listBuffer = [];
  };

  while (index < lines.length) {
    const line = lines[index];

    /* Fenced code: consume until the closing fence, verbatim. */
    const fence = line.match(RE.fence);
    if (fence) {
      flushParagraph(paragraph);
      flushList();
      const lang = fence[1];
      const body = [];
      index += 1;
      while (index < lines.length && !RE.fence.test(lines[index])) {
        body.push(lines[index]);
        index += 1;
      }
      index += 1;
      const cls = lang ? ` class="language-${escapeHtml(lang)}"` : '';
      out.push(`<pre><code${cls}>${escapeHtml(body.join('\n'))}</code></pre>`);
      continue;
    }

    /* Blank line: every open block closes. */
    if (!line.trim()) {
      flushParagraph(paragraph);
      flushList();
      index += 1;
      continue;
    }

    const heading = line.match(RE.heading);
    if (heading) {
      flushParagraph(paragraph);
      flushList();
      const level = heading[1].length;
      const text = heading[2].trim();
      const id = uniqueId(text);
      ids.add(id);
      /* h1 belongs to the page header, so a `#` in the body becomes h2. */
      const tag = `h${Math.max(2, level)}`;
      out.push(`<${tag} id="${id}">${inline(text)}</${tag}>`);
      index += 1;
      continue;
    }

    if (RE.hr.test(line)) {
      flushParagraph(paragraph);
      flushList();
      out.push('<hr />');
      index += 1;
      continue;
    }

    const quote = line.match(RE.quote);
    if (quote) {
      flushParagraph(paragraph);
      flushList();
      const body = [];
      while (index < lines.length && RE.quote.test(lines[index])) {
        body.push(lines[index].match(RE.quote)[1]);
        index += 1;
      }
      out.push(`<blockquote>\n${renderMarkdown(body.join('\n'), { ids, used })}\n</blockquote>`);
      continue;
    }

    /* Tables: a header row, an alignment row, then body rows. */
    if (RE.tableRow.test(line) && index + 1 < lines.length && RE.tableAlign.test(lines[index + 1])) {
      flushParagraph(paragraph);
      flushList();
      const rows = [];
      while (index < lines.length && RE.tableRow.test(lines[index])) {
        rows.push(lines[index]);
        index += 1;
      }
      out.push(renderTable(rows));
      continue;
    }

    const ul = line.match(RE.ul);
    if (ul) {
      flushParagraph(paragraph);
      listBuffer.push(listItemHtml(ul[1].length, ul[2], false, 1));
      index += 1;
      continue;
    }

    const ol = line.match(RE.ol);
    if (ol) {
      flushParagraph(paragraph);
      listBuffer.push(listItemHtml(ol[1].length, ol[3], true, Number(ol[2])));
      index += 1;
      continue;
    }

    /* A list interrupted by prose ends the list. */
    flushList();
    paragraph.push(line);
    index += 1;
  }

  flushParagraph(paragraph);
  flushList();

  return out.join('\n');
}

module.exports = {
  renderMarkdown,
  headingText,
  headingId,
};

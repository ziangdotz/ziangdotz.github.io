/**
 * Text escaping shared by every generator.
 *
 * Kept in its own module so `markdown.cjs` can use it without importing
 * `articles.cjs` (which imports the Markdown renderer in turn).
 */

function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function escapeXml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

module.exports = { escapeHtml, escapeXml };

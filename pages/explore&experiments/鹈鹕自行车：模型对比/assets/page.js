/* Page-specific behaviour for 「鹈鹕自行车：模型对比」.
 *
 * Optional: `npm run sync` adds a deferred <script> tag when this file exists.
 * Runs after the shared `assets/js/site.js`, which owns the theme and the
 * homepage accordion; this file should only touch its own page's markup. */

(() => {
  const note = document.querySelector('.pelican-note');
  if (!note) return;

  /* A small demonstration that the script is live: stamp the page title. */
  note.dataset.enhanced = 'true';
})();

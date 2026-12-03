/* Theme, navigation state and small enhancements. Loaded in <head>. */
(() => {
  const root = document.documentElement;
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const storageKey = 'site-theme';
  let explicit = null;

  try {
    const saved = window.localStorage.getItem(storageKey);
    if (saved === 'light' || saved === 'dark') explicit = saved;
  } catch {
    /* Storage may be unavailable; the preference then lasts for this page view. */
  }

  function currentTheme() {
    if (explicit) return explicit;
    return media.matches ? 'dark' : 'light';
  }

  function applyTheme() {
    const theme = currentTheme();
    root.dataset.theme = theme;

    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.content = theme === 'dark' ? '#0f0f0f' : '#ffffff';

    const toggle = document.getElementById('theme-toggle');
    if (!toggle) return;
    toggle.hidden = false;
    const label = theme === 'dark' ? '切换到浅色主题' : '切换到深色主题';
    toggle.setAttribute('aria-label', label);
    toggle.setAttribute('title', label);
  }

  /* Apply before first paint so a stored theme never flashes. */
  applyTheme();

  media.addEventListener('change', () => {
    if (!explicit) applyTheme();
  });

  /* ---------------------------------------------------------------- *
   * Scroll spy
   *
   * Position based instead of IntersectionObserver: a band in the
   * middle of the viewport can never be reached by the last section,
   * so the previous implementation left the final tab unhighlighted
   * and could get stuck after a click. Here the active section is the
   * last one whose top edge crossed the reading line, with the final
   * section forced once the page is scrolled to the bottom.
   * ---------------------------------------------------------------- */
  function initScrollSpy() {
    const links = Array.from(document.querySelectorAll('.site-nav [data-section]'));
    const sections = links
      .map((link) => document.getElementById(link.dataset.section))
      .filter(Boolean);
    if (!sections.length) return;

    const header = document.querySelector('.site-header');
    let current = null;
    let releaseAt = 0;
    let frame = 0;

    function setActive(id) {
      if (id === current) return;
      current = id;
      links.forEach((link) => {
        const active = link.dataset.section === id;
        link.classList.toggle('is-active', active);
        if (active) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    }

    function readingLine() {
      const headerHeight = header ? header.getBoundingClientRect().height : 0;
      return headerHeight + 24;
    }

    function update() {
      frame = 0;
      /* Let a click own the highlight while the smooth scroll settles. */
      if (performance.now() < releaseAt) return;

      const line = readingLine();
      let active = sections[0].id;
      for (const section of sections) {
        if (section.getBoundingClientRect().top <= line) active = section.id;
      }

      const doc = document.documentElement;
      const atBottom = window.scrollY + window.innerHeight >= doc.scrollHeight - 2;
      if (atBottom) active = sections[sections.length - 1].id;

      setActive(active);
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    links.forEach((link) => {
      link.addEventListener('click', () => {
        setActive(link.dataset.section);
        releaseAt = performance.now() + 900;
      });
    });

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    window.addEventListener('hashchange', () => {
      const id = location.hash.slice(1);
      if (id && sections.some((section) => section.id === id)) {
        setActive(id);
        releaseAt = performance.now() + 900;
      }
    });

    update();
  }

  document.addEventListener('DOMContentLoaded', () => {
    applyTheme();

    const toggle = document.getElementById('theme-toggle');
    if (toggle) {
      toggle.addEventListener('click', () => {
        explicit = root.dataset.theme === 'dark' ? 'light' : 'dark';
        applyTheme();
        try {
          window.localStorage.setItem(storageKey, explicit);
        } catch {
          /* The selected theme still works without persistence. */
        }
      });
    }

    document.querySelectorAll('[data-current-year]').forEach((node) => {
      node.textContent = String(new Date().getFullYear());
    });

    initScrollSpy();
  });
})();

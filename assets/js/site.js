/* Theme, navigation state and small enhancements. Loaded with defer. */
(() => {
  const root = document.documentElement;
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const storageKey = 'site-theme';
  const MODES = ['system', 'light', 'dark'];
  let explicit = null;

  try {
    const saved = window.localStorage.getItem(storageKey);
    if (saved === 'light' || saved === 'dark') explicit = saved;
  } catch {
    /* Storage may be unavailable; the preference then lasts for this page view. */
  }

  function currentMode() {
    return explicit || 'system';
  }

  function nextMode() {
    const index = MODES.indexOf(currentMode());
    return MODES[(index + 1) % MODES.length];
  }

  function effectiveTheme() {
    if (explicit) return explicit;
    return media.matches ? 'dark' : 'light';
  }

  function applyTheme() {
    if (explicit) root.dataset.theme = explicit;
    else delete root.dataset.theme;

    const theme = effectiveTheme();
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.content = theme === 'dark' ? '#0f0f0f' : '#ffffff';

    const toggle = document.getElementById('theme-toggle');
    if (!toggle) return;
    toggle.hidden = false;
    const mode = currentMode();
    toggle.dataset.mode = mode;
    const label =
      mode === 'system'
        ? '当前跟随系统，切换到浅色主题'
        : mode === 'light'
          ? '当前浅色主题，切换到深色主题'
          : '当前深色主题，切换到跟随系统';
    toggle.setAttribute('aria-label', label);
    toggle.setAttribute('title', label);
  }

  /* The inline bootstrap already set the theme before first paint; sync the UI. */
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

  /* ---------------------------------------------------------------- *
   * Explore tabs
   *
   * Each item in the homepage explore list is a real link to its own
   * page. With JS available the click switches the preview panel on
   * the right instead; the "进入探索页面" link inside the preview is
   * the way through to the full page. Without JS the links navigate
   * directly, so the section still works.
   * ---------------------------------------------------------------- */
  function initExploreTabs() {
    const list = document.querySelector('.explore-list');
    if (!list) return;
    const tabs = Array.from(list.querySelectorAll('[role="tab"]'));
    if (!tabs.length) return;
    const panels = Array.from(document.querySelectorAll('[data-explore-panel]'));

    function select(tab, focus) {
      const target = tab.dataset.exploreTarget;
      tabs.forEach((item) => {
        const active = item === tab;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-selected', active ? 'true' : 'false');
        item.tabIndex = active ? 0 : -1;
      });
      panels.forEach((panel) => {
        panel.hidden = panel.dataset.explorePanel !== target;
      });
      if (focus) tab.focus();
    }

    tabs.forEach((tab, index) => {
      tab.tabIndex = tab.getAttribute('aria-selected') === 'true' ? 0 : -1;

      tab.addEventListener('click', (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        select(tab, false);
      });

      tab.addEventListener('keydown', (event) => {
        let next = null;
        if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
          next = tabs[(index + 1) % tabs.length];
        } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
          next = tabs[(index - 1 + tabs.length) % tabs.length];
        } else if (event.key === 'Home') {
          next = tabs[0];
        } else if (event.key === 'End') {
          next = tabs[tabs.length - 1];
        }
        if (!next) return;
        event.preventDefault();
        select(next, true);
      });
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    applyTheme();

    const toggle = document.getElementById('theme-toggle');
    if (toggle) {
      toggle.addEventListener('click', () => {
        const next = nextMode();
        explicit = next === 'system' ? null : next;
        applyTheme();
        try {
          if (explicit) window.localStorage.setItem(storageKey, explicit);
          else window.localStorage.removeItem(storageKey);
        } catch {
          /* The selected theme still works without persistence. */
        }
      });
    }

    document.querySelectorAll('[data-current-year]').forEach((node) => {
      node.textContent = String(new Date().getFullYear());
    });

    initScrollSpy();
    initExploreTabs();
  });
})();

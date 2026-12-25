/* Theme, navigation state and small enhancements. Loaded with defer. */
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
    toggle.dataset.mode = explicit || 'system';

    /* The label names the visible theme and the outcome of the next click. */
    const next = theme === 'dark' ? '浅色' : '深色';
    const label = `当前${theme === 'dark' ? '深色' : '浅色'}主题，切换到${next}主题`;
    toggle.setAttribute('aria-label', label);
    toggle.setAttribute(
      'title',
      explicit ? `${label}（Shift + 点击恢复跟随系统）` : `${label}（跟随系统）`
    );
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
   * Hero spotlight
   *
   * Modelled on MiMo's hero. An inverted copy of the headline covers the
   * whole hero; the pointer cuts a liquid capsule out of it:
   *
   *   - six points are eased towards the pointer, each a little slower than
   *     the one before, so they trail behind like a drop of liquid
   *   - the head and the tail become the two ends of a half-circle sweep,
   *     which turns the trail into a capsule instead of a circle
   *   - the polygon is written to clip-path every frame
   *
   * Leaving the hero pushes the target outside the box, so the capsule slides
   * away instead of snapping shut. Coarse pointers and reduced motion skip the
   * whole thing; the layer then keeps its zero-size clip and stays invisible.
   * ---------------------------------------------------------------- */
  function initHeroSpotlight() {
    const host = document.querySelector('[data-hero-spotlight]');
    if (!host) return;
    const layer = host.querySelector('[data-hero-spotlight-layer]');
    if (!layer) return;

    const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!fine.matches || calm.matches) return;

    const TRAIL = 6;
    const SEGMENTS = 48;
    const IDLE = 'circle(0px at -300px -300px)';
    const EXIT_MS = 460;

    let target = { x: -300, y: -300 };
    let trail = Array.from({ length: TRAIL }, () => ({ x: -300, y: -300 }));
    let inside = false;
    let frame = 0;
    let last = null;
    let previous = null;
    /* The capsule radius follows the hero height, a step smaller than MiMo's. */
    let radius = 108;
    /* 1 while following the pointer, eased to 0 while the capsule exits. */
    let scale = 1;
    let exit = null;
    let exitTimer = 0;

    function scaleRadius(box) {
      radius = Math.max(72, Math.min(170, box.height * 0.34));
      return radius;
    }

    function polygon() {
      for (let i = 0; i < TRAIL; i += 1) {
        const lead = i === 0 ? target : trail[i - 1];
        const ease = 0.7 - 0.04 * i;
        trail[i].x += (lead.x - trail[i].x) * ease;
        trail[i].y += (lead.y - trail[i].y) * ease;
      }

      const head = trail[0];
      const tail = trail[TRAIL - 1];
      const angle = Math.atan2(head.y - tail.y, head.x - tail.x);
      const reach = radius * scale;
      const points = [];

      for (let i = 0; i <= SEGMENTS; i += 1) {
        const a = angle - Math.PI / 2 + (Math.PI * i) / SEGMENTS;
        points.push(`${head.x + reach * Math.cos(a)}px ${head.y + reach * Math.sin(a)}px`);
      }
      for (let i = 0; i <= SEGMENTS; i += 1) {
        const a = angle + Math.PI / 2 + (Math.PI * i) / SEGMENTS;
        points.push(`${tail.x + reach * Math.cos(a)}px ${tail.y + reach * Math.sin(a)}px`);
      }
      return `polygon(${points.join(', ')})`;
    }

    function render(now) {
      frame = 0;

      if (exit) {
        /* Glide out along the direction the pointer left, shrinking as it goes. */
        const progress = Math.min(1, (now - exit.start) / EXIT_MS);
        const eased = 1 - (1 - progress) ** 3;
        target = {
          x: exit.from.x + exit.dir.x * exit.distance * eased,
          y: exit.from.y + exit.dir.y * exit.distance * eased,
        };
        /* The size follows a square root so the shrink is felt early and reads
           as one continuous gesture rather than a pop at the end. */
        scale = Math.sqrt(1 - eased);
        layer.style.clipPath = polygon();
        if (progress < 1) {
          frame = requestAnimationFrame(render);
          return;
        }
        finishExit();
        return;
      }

      layer.style.clipPath = polygon();

      const tail = trail[TRAIL - 1];
      const moving =
        Math.abs(target.x - tail.x) > 1 || Math.abs(target.y - tail.y) > 1 || inside;
      if (moving) frame = requestAnimationFrame(render);
    }

    /* rAF can be throttled to a standstill (background tab, low power mode).
       A timer guarantees the layer always ends up hidden, never mid-fade. */
    function finishExit() {
      exit = null;
      scale = 1;
      inside = false;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      layer.style.clipPath = IDLE;
      clearTimeout(exitTimer);
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(render);
    }

    function track(event) {
      const box = host.getBoundingClientRect();
      scaleRadius(box);
      const point = { x: event.clientX - box.left, y: event.clientY - box.top };
      previous = last;
      last = point;
      target = point;
      schedule();
    }

    host.addEventListener('pointerenter', (event) => {
      inside = true;
      exit = null;
      clearTimeout(exitTimer);
      scale = 1;
      const box = host.getBoundingClientRect();
      scaleRadius(box);
      const point = { x: event.clientX - box.left, y: event.clientY - box.top };
      /* Start the trail at the pointer so the first frame is a dot, not a swipe. */
      target = point;
      previous = null;
      last = point;
      trail = Array.from({ length: TRAIL }, () => ({ ...point }));
      host.dataset.spotlightActive = '';
      schedule();
    });
    host.addEventListener('pointermove', track, { passive: true });
    host.addEventListener('pointerleave', () => {
      inside = false;
      delete host.dataset.spotlightActive;

      /* Leave the way the pointer went; fall back to the outward radial. */
      const box = host.getBoundingClientRect();
      const head = trail[0];
      let dir = null;
      if (previous && last) {
        const dx = last.x - previous.x;
        const dy = last.y - previous.y;
        const length = Math.hypot(dx, dy);
        if (length > 2) dir = { x: dx / length, y: dy / length };
      }
      if (!dir) {
        const dx = head.x - box.width / 2;
        const dy = head.y - box.height / 2;
        const length = Math.hypot(dx, dy) || 1;
        dir = { x: dx / length, y: dy / length };
      }

      exit = {
        from: { x: head.x, y: head.y },
        dir,
        /* A short glide: far enough to clear the capsule, close enough to read
           as leaving from the edge the pointer crossed. */
        distance: radius * 1.1 + 60,
        start: performance.now(),
      };
      previous = null;
      /* The animation may never run (throttled tab), so guarantee the end state. */
      clearTimeout(exitTimer);
      exitTimer = setTimeout(finishExit, EXIT_MS + 120);
      schedule();
    });

    /* A coarse pointer can appear later (hybrid devices): stop and hide. */
    fine.addEventListener('change', (event) => {
      if (event.matches) return;
      finishExit();
      delete host.dataset.spotlightActive;
    });
  }

  /* ---------------------------------------------------------------- *
   * Single-line titles with a marquee
   *
   * Both the explore rails and the project rows want the same thing: a
   * headline that never wraps, and — only when it genuinely does not fit —
   * drifts back and forth so the whole name stays readable.
   *
   * The measurement is the fragile part. `scrollWidth` only tells the truth
   * when the wrapper is as wide as the space it is allowed to occupy, so the
   * caller has to stretch it (`align-self: stretch` in CSS); a shrunk flex
   * item reports scrollWidth === clientWidth and never overflows.
   *
   * Distance and duration go to CSS as custom properties: the animation then
   * moves exactly as far as needed, and a fixed px-per-second speed keeps a
   * short name and a long one feeling alike.
   * ---------------------------------------------------------------- */
  const TITLE_SPEED = 26; // px per second
  const TITLE_MIN_DURATION = 3.2;

  function initTitleMarquee(wrapper, textSelector, options = {}) {
    const titles = Array.from(wrapper.querySelectorAll(textSelector)).filter((title) =>
      title.querySelector('.title-text')
    );
    if (!titles.length) return;

    function measure() {
      for (const title of titles) {
        const text = title.querySelector('.title-text');
        /* Mid-transition the box is too narrow to judge; a wrapped layout has
           room to spare, so CSS takes over and the marquee stays off. */
        if (title.clientWidth === 0) {
          delete title.dataset.overflow;
          continue;
        }

        const distance = Math.round(text.scrollWidth - title.clientWidth);
        if (distance <= 1) {
          delete title.dataset.overflow;
          continue;
        }

        title.dataset.overflow = '';
        title.style.setProperty('--scroll-distance', `${-distance}px`);
        title.style.setProperty(
          '--scroll-duration',
          `${Math.max(TITLE_MIN_DURATION, distance / TITLE_SPEED).toFixed(2)}s`
        );
      }
    }

    measure();

    /* The first measurement can run against the fallback face; the Latin
       subset changes the width of any name that contains English. */
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(measure).catch(() => {});
    }

    let pending = 0;
    const schedule = () => {
      clearTimeout(pending);
      pending = setTimeout(measure, options.settle ?? 560);
    };

    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(schedule);
      observer.observe(wrapper);
      titles.forEach((title) => observer.observe(title));
    } else {
      window.addEventListener('resize', schedule);
    }

    /* Six marquees running off-screen is wasted work. */
    if ('IntersectionObserver' in window) {
      const visibility = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) delete wrapper.dataset.offscreen;
          else wrapper.dataset.offscreen = '';
        }
      });
      visibility.observe(wrapper);
    }

    return { measure, schedule };
  }

  /* ---------------------------------------------------------------- *
   * Explore accordion
   *
   * The cards sit in one row and the open one grows. Hover opens a card,
   * the way MiMo's product matrix does — and, like MiMo, leaving it does
   * not close it, so the row settles on whatever was touched last.
   *
   * Hover is driven by `pointermove`, not `pointerenter`, and that is the
   * whole trick. Opening a card resizes every sibling, so the layout slides
   * under a stationary cursor; Chromium then fires `pointerenter` on whatever
   * card ends up under it, which opens that one, which resizes again — a
   * cascade that settles on the wrong card. `pointermove` only fires on real
   * pointer movement, so reflow cannot trigger it.
   *
   * The other inputs:
   *
   *   - focus  → open, but only when it came from the keyboard (`:focus-visible`)
   *   - click  → every explore item opens in a new tab: the head and footer are
   *              native `target="_blank"` anchors, and clicking another part of
   *              the card calls `window.open` with the same URL and safety rel
   *   - hover / focus only previews the card; neither replaces the click target
   *   - Escape → close the row
   *
   * Without JS the headers are plain new-tab links, so the section still works.
   * ---------------------------------------------------------------- */
  function initExploreTabs() {
    const accordion = document.querySelector('.explore-accordion');
    if (!accordion) return;
    const heads = Array.from(accordion.querySelectorAll('[data-explore-head]'));
    if (!heads.length) return;
    const cards = heads.map((head) => head.closest('.explore-item'));
    const headOf = new Map(cards.map((card, index) => [card, heads[index]]));

    /* `head` may be null: that is the "everything closed" state. */
    function open(head, focus) {
      heads.forEach((item, index) => {
        const isOpen = item === head;
        cards[index].classList.toggle('is-active', isOpen);
        item.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      });
      if (head && focus) head.focus();
    }

    /* One listener on the row instead of one per card: pointermove bubbles, and
       the card under the pointer is just `event.target`'s ancestor.
       `buttons === 0` excludes a drag: scrolling the page with a finger or a
       held pen fires pointermove too, and expanding mid-scroll would shift the
       layout under the user's thumb. */
    accordion.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
      if (event.buttons !== 0) return;
      const card = event.target.closest('.explore-item');
      if (!card || !headOf.has(card)) return;
      if (card.classList.contains('is-active')) return;
      open(headOf.get(card), false);
    });

    heads.forEach((head, index) => {
      const card = cards[index];
      const isOpen = () => card.classList.contains('is-active');

      /* The keyboard equivalent of hover. A mouse click also focuses the link,
         so gate on :focus-visible to keep the pointer path separate. */
      head.addEventListener('focus', () => {
        if (!head.matches(':focus-visible')) return;
        if (isOpen()) return;
        open(head, false);
      });

      /* The head is a native target="_blank" anchor; leave every click and
         modifier key to the browser so it always opens the item in a new tab. */

      /* The head and footer links handle themselves. Clicking any other part
         of the item (rail motif, summary, empty space) follows the same target
         in a new tab instead of only cycling the preview. */
      card.addEventListener('click', (event) => {
        if (event.target.closest('a')) return;
        if (!head.href) return;
        window.open(head.href, '_blank', 'noopener,noreferrer');
      });

      head.addEventListener('keydown', (event) => {
        let next = null;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
          next = heads[(index + 1) % heads.length];
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
          next = heads[(index - 1 + heads.length) % heads.length];
        } else if (event.key === 'Home') {
          next = heads[0];
        } else if (event.key === 'End') {
          next = heads[heads.length - 1];
        } else if (event.key === 'Escape') {
          open(null, false);
          return;
        }
        if (!next) return;
        event.preventDefault();
        open(next, true);
      });
    });

    /* --- Title marquee ---------------------------------------------------
     *
     * Every rail title is one line, so a 100px rail will usually overflow.
     * The shared helper measures the overflow and writes the distance to CSS;
     * re-measured on resize, because opening a card changes every rail's width.
     * ------------------------------------------------------------------ */
    const marquee = initTitleMarquee(accordion, '.explore-item__title');
    heads.forEach((head) => head.addEventListener('focus', marquee.schedule));
    accordion.addEventListener('pointermove', marquee.schedule, { passive: true });
  }

  /* ---------------------------------------------------------------- *
   * Project rows
   *
   * A repository name is a single token, so `overflow-wrap` used to break it
   * mid-word at the most unhelpful place. It gets the same one-line marquee as
   * the explore rails instead.
   * ---------------------------------------------------------------- */
  function initProjectTitles() {
    document.querySelectorAll('.project-grid').forEach((grid) => {
      initTitleMarquee(grid, '.project-item__title');
    });
  }

  /* ---------------------------------------------------------------- *
   * Archive filters
   *
   * Progressive enhancement: every card is server-rendered and the
   * toolbar ships hidden. Once JS attaches, the toolbar appears and
   * cards are filtered in place. Tags are multi-select OR; search
   * terms are whitespace-separated AND; projects add language and
   * status. State mirrors into the query string with replaceState so
   * a filtered view can be shared or reloaded.
   * ---------------------------------------------------------------- */
  function initArchiveFilters() {
    const archives = Array.from(document.querySelectorAll('[data-archive]'));
    if (!archives.length) return;

    for (const archive of archives) {
      const toolbar = archive.querySelector('[data-archive-toolbar]');
      const list = archive.querySelector('[data-archive-list]');
      const search = archive.querySelector('[data-archive-search]');
      const language = archive.querySelector('[data-archive-language]');
      const status = archive.querySelector('[data-archive-status]');
      const facetsBox = archive.querySelector('[data-archive-facets]');
      const count = archive.querySelector('[data-archive-count]');
      const empty = archive.querySelector('[data-archive-empty]');
      const cards = Array.from(archive.querySelectorAll('[data-archive-item]'));
      const resetButtons = Array.from(archive.querySelectorAll('[data-archive-reset]'));
      const chips = facetsBox ? Array.from(facetsBox.querySelectorAll('[data-facet]')) : [];
      if (!toolbar || !list || !cards.length) continue;

      const cardData = cards.map((card) => {
        let facets = [];
        try {
          const parsed = JSON.parse(card.dataset.facets || '[]');
          if (Array.isArray(parsed)) {
            facets = parsed.map((value) => String(value).toLocaleLowerCase());
          }
        } catch {
          facets = [];
        }
        return {
          card,
          facets,
          search: (card.dataset.search || '').toLocaleLowerCase(),
          language: card.dataset.language || '',
          status: card.dataset.status || '',
        };
      });
      const knownFacets = new Set(
        chips.map((chip) => (chip.dataset.facet || '').toLocaleLowerCase())
      );
      const selected = new Set();
      const total = cardData.length;
      const unit = count ? count.dataset.archiveUnit || '' : '';
      const noun = count ? count.dataset.archiveNoun || '' : '';
      let timer = 0;

      const currentQuery = () => (search && search.value ? search.value : '');
      const dirty = () =>
        currentQuery().trim() !== '' ||
        selected.size > 0 ||
        Boolean(language && language.value) ||
        Boolean(status && status.value);

      function syncUrl() {
        const params = new URLSearchParams();
        const query = currentQuery().trim();
        if (query) params.set('q', query);
        for (const chip of chips) {
          const value = chip.dataset.facet || '';
          if (selected.has(value.toLocaleLowerCase())) params.append('tag', value);
        }
        if (language && language.value) params.set('lang', language.value);
        if (status && status.value) params.set('status', status.value);
        const queryString = params.toString();
        const next = `${location.pathname}${queryString ? `?${queryString}` : ''}${location.hash}`;
        const current = `${location.pathname}${location.search}${location.hash}`;
        if (next !== current) {
          try {
            window.history.replaceState(null, '', next);
          } catch {
            /* file:// or restricted history: filtering still works in place. */
          }
        }
      }

      function apply() {
        const tokens = currentQuery()
          .toLocaleLowerCase()
          .split(/\s+/)
          .filter(Boolean);
        let visible = 0;
        for (const data of cardData) {
          const tagsMatch =
            selected.size === 0 || data.facets.some((facet) => selected.has(facet));
          const searchMatch =
            tokens.length === 0 || tokens.every((token) => data.search.includes(token));
          const languageMatch = !language || !language.value || data.language === language.value;
          const statusMatch = !status || !status.value || data.status === status.value;
          const match = tagsMatch && searchMatch && languageMatch && statusMatch;
          data.card.hidden = !match;
          if (match) visible += 1;
        }
        const isDirty = dirty();
        if (count) {
          const totalLabel = `${total} ${unit}${noun}`;
          count.textContent = isDirty ? `显示 ${visible} / 共 ${totalLabel}` : `共 ${totalLabel}`;
        }
        for (const chip of chips) {
          const value = (chip.dataset.facet || '').toLocaleLowerCase();
          chip.setAttribute('aria-pressed', selected.has(value) ? 'true' : 'false');
        }
        for (const button of resetButtons) button.disabled = !isDirty;
        if (empty) empty.hidden = visible !== 0;
        list.hidden = visible === 0;
        syncUrl();
      }

      function hydrate() {
        const params = new URLSearchParams(location.search);
        if (search) search.value = params.get('q') || '';
        selected.clear();
        for (const tag of params.getAll('tag')) {
          const key = tag.toLocaleLowerCase();
          if (knownFacets.has(key)) selected.add(key);
        }
        if (language) {
          const value = params.get('lang') || '';
          const known = Array.from(language.options).some((option) => option.value === value);
          language.value = known ? value : '';
        }
        if (status) {
          const value = params.get('status') || '';
          const known = Array.from(status.options).some((option) => option.value === value);
          status.value = known ? value : '';
        }
      }

      toolbar.hidden = false;

      if (search) {
        search.addEventListener('input', () => {
          clearTimeout(timer);
          timer = setTimeout(apply, 120);
        });
        /* Native clear (× / Escape) and Enter fire `search`, not always `input`. */
        search.addEventListener('search', () => {
          clearTimeout(timer);
          apply();
        });
      }
      for (const chip of chips) {
        chip.addEventListener('click', () => {
          const key = (chip.dataset.facet || '').toLocaleLowerCase();
          if (selected.has(key)) selected.delete(key);
          else selected.add(key);
          apply();
        });
      }
      if (language) language.addEventListener('change', apply);
      if (status) status.addEventListener('change', apply);
      for (const button of resetButtons) {
        button.addEventListener('click', () => {
          clearTimeout(timer);
          const fromEmpty = Boolean(empty && empty.contains(button));
          const shouldRefocus = fromEmpty || document.activeElement === button;
          if (search) search.value = '';
          if (language) language.value = '';
          if (status) status.value = '';
          selected.clear();
          apply();
          /* The empty-state action hides itself with the message and the
             toolbar action becomes disabled; hand focus to the first restored
             card instead of dropping it on <body>. */
          if (shouldRefocus) {
            const firstLink = cards.find((card) => !card.hidden)?.querySelector('a');
            if (firstLink) firstLink.focus({ preventScroll: true });
          }
        });
      }

      hydrate();
      apply();
    }
  }

  /* ---------------------------------------------------------------- *
   * GitHub contribution refresh
   *
   * The site stays static: the browser never asks GitHub for anything. On
   * the local preview server the button POSTs to the same-origin refresh
   * endpoint, which runs contributions → repos → sync → build, and then reads
   * the updated snapshot. On the deployed site there is no backend, so the
   * button only re-reads the deployed snapshot and redraws the card; fresh
   * data arrives with every deploy (push, manual dispatch or the 6-hour
   * schedule).
   *
   * The drawing mirrors `renderContributions()` in scripts/sync.cjs: the
   * same 26-week Sunday-aligned window, month spans, stats and labels.
   * ---------------------------------------------------------------- */
  const CONTRIBUTION_WEEKS = 26;
  const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  /* Assembled instead of written out so this script stays free of URL
     literals; commit links are built from the same-origin repository snapshot. */
  const REPO_ORIGIN = 'https:' + '//github.com/ziangdotz/';

  function setupContributionTooltip(aside, grid) {
    const graph = grid.closest('.contrib-graph');
    if (!graph) return () => {};

    let tooltip = graph.querySelector('.contrib-tooltip');
    if (!tooltip) {
      tooltip = document.createElement('div');
      tooltip.className = 'contrib-tooltip';
      tooltip.setAttribute('aria-hidden', 'true');
      tooltip.hidden = true;
      graph.appendChild(tooltip);
    }
    let active = null;

    function labelFor(cell) {
      const date = cell.dataset.date || '';
      const count = Number(cell.dataset.count || '0');
      if (date) return count > 0 ? `${date} · ${count} 次贡献` : `${date} · 无贡献`;
      return cell.title || '';
    }

    function hide() {
      active = null;
      tooltip.hidden = true;
    }

    function show(cell) {
      const text = labelFor(cell);
      if (!text) return;
      active = cell;
      tooltip.textContent = text;
      tooltip.hidden = false;

      const graphRect = graph.getBoundingClientRect();
      const cellRect = cell.getBoundingClientRect();
      const tipRect = tooltip.getBoundingClientRect();
      const center = cellRect.left - graphRect.left + cellRect.width / 2;
      const margin = 4;
      const half = tipRect.width / 2;
      const min = half + margin;
      const max = graphRect.width - half - margin;
      const x = max < min ? graphRect.width / 2 : Math.min(Math.max(center, min), max);
      let y = cellRect.top - graphRect.top - tipRect.height - 6;
      /* Flip under the cell when the row sits too close to the graph top. */
      if (y < 0) y = cellRect.bottom - graphRect.top + 6;
      tooltip.style.left = `${x}px`;
      tooltip.style.top = `${y}px`;
    }

    function cellAt(target) {
      const cell = target instanceof Element ? target.closest('.contrib-cell[data-date]') : null;
      return cell && grid.contains(cell) ? cell : null;
    }

    /* The native title attribute stays in generated HTML for no-JS users.
       Once the styled tooltip is wired up, drop titles to avoid a duplicate
       delayed browser tooltip appearing alongside it. */
    function sync() {
      grid.querySelectorAll('.contrib-cell[title]').forEach((cell) => {
        cell.removeAttribute('title');
      });
      if (active && !active.isConnected) hide();
    }

    grid.addEventListener('pointerover', (event) => {
      if (event.pointerType === 'touch') return;
      const cell = cellAt(event.target);
      if (cell && active !== cell) show(cell);
    });
    grid.addEventListener('pointerdown', (event) => {
      const cell = cellAt(event.target);
      if (cell) show(cell);
      else hide();
    });
    graph.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'touch') return;
      hide();
    });
    document.addEventListener('pointerdown', (event) => {
      if (!active) return;
      if (!(event.target instanceof Node) || !graph.contains(event.target)) hide();
    });
    aside.addEventListener('focusout', hide);
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') hide();
    });
    window.addEventListener('scroll', hide, { passive: true });
    window.addEventListener('resize', hide);

    sync();
    return sync;
  }

  function initContributionRefresh() {
    const button = document.querySelector('[data-contrib-refresh]');
    if (!button) return;
    const aside = button.closest('.hero-aside');
    if (!aside) return;
    const status = aside.querySelector('[data-contrib-status]');
    const updated = aside.querySelector('[data-contrib-updated]');
    const monthsBox = aside.querySelector('[data-contrib-months]');
    const grid = aside.querySelector('[data-contrib-grid]');
    const stats = {
      total: aside.querySelector('[data-contrib-stat="total"]'),
      active: aside.querySelector('[data-contrib-stat="active"]'),
      streak: aside.querySelector('[data-contrib-stat="streak"]'),
    };
    if (!updated || !monthsBox || !grid || !stats.total || !stats.active || !stats.streak) return;

    const syncTooltip = setupContributionTooltip(aside, grid);

    /* Without JS the control is pointless, so it starts hidden and appears
       only once the handler is attached. */
    button.hidden = false;

    const local = ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(location.hostname);
    let busy = false;
    let idleNote = updated.textContent;

    function say(message, state) {
      if (!status) return;
      status.textContent = message;
      if (state) status.dataset.state = state;
      else delete status.dataset.state;
    }

    function setNote(text, state) {
      updated.textContent = text;
      if (state) updated.dataset.state = state;
      else delete updated.dataset.state;
    }

    /** Local time as `YYYY.MM.DD HH:MM:SS`, independent of locale settings. */
    function stamp(date) {
      const pad = (value) => String(value).padStart(2, '0');
      return (
        `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())} ` +
        `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
      );
    }

    function contributionColumns(days) {
      const columns = [];
      let column = [];
      for (const day of days) {
        const weekday = new Date(`${day[0]}T00:00:00Z`).getUTCDay();
        if (weekday === 0 && column.length) {
          columns.push(column);
          column = [];
        }
        column.push(day);
      }
      if (column.length) columns.push(column);
      return columns.slice(-CONTRIBUTION_WEEKS);
    }

    function monthSpans(columns) {
      const months = [];
      for (const column of columns) {
        const month = Number(column[0][0].slice(5, 7));
        const last = months.at(-1);
        if (last && last.month === month) last.span += 1;
        else months.push({ month, span: 1 });
      }
      return months;
    }

    function contributionTitle([date, , count]) {
      return count ? `${date} · ${count} 次贡献` : `${date} · 无贡献`;
    }

    function validSnapshot(data) {
      if (!data || typeof data.fetched !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data.fetched)) {
        return false;
      }
      if (!Array.isArray(data.days) || !data.days.length) return false;
      return data.days.every(
        (day) =>
          Array.isArray(day) &&
          typeof day[0] === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(day[0]) &&
          Number.isInteger(day[1]) &&
          day[1] >= 0 &&
          day[1] <= 4 &&
          Number.isFinite(day[2]) &&
          day[2] >= 0
      );
    }

    function render(data) {
      const columns = contributionColumns(data.days);
      const days = columns.flat();
      const total = days.reduce((sum, day) => sum + day[2], 0);
      const activeDays = days.filter((day) => day[2] > 0).length;
      const from = days[0][0];
      const to = days.at(-1)[0];
      const months = monthSpans(columns);

      let longestStreak = 0;
      let streak = 0;
      for (const day of days) {
        streak = day[2] > 0 ? streak + 1 : 0;
        longestStreak = Math.max(longestStreak, streak);
      }

      stats.total.textContent = String(total);
      stats.active.textContent = String(activeDays);
      stats.streak.textContent = String(longestStreak);

      monthsBox.replaceChildren(
        ...months.map((month) => {
          const label = document.createElement('span');
          label.style.gridColumn = `span ${month.span}`;
          label.textContent = MONTH_LABELS[month.month - 1];
          return label;
        })
      );

      grid.setAttribute(
        'aria-label',
        `最近 ${CONTRIBUTION_WEEKS} 周（${from} 至 ${to}）共 ${total} 次贡献，${activeDays} 个活跃日。`
      );
      grid.replaceChildren(
        ...days.map((day) => {
          const cell = document.createElement('span');
          cell.className = 'contrib-cell';
          cell.dataset.level = String(day[1]);
          cell.dataset.date = day[0];
          cell.dataset.count = String(day[2]);
          cell.title = contributionTitle(day);
          return cell;
        })
      );
      syncTooltip();
    }

    async function loadSnapshot() {
      const response = await fetch(`assets/data/contributions.json?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) throw new Error(`快照读取失败（${response.status}）`);
      const data = await response.json();
      if (!validSnapshot(data)) throw new Error('快照格式不正确');
      return data;
    }

    /** Only repository URLs under the owner's GitHub account become commit links. */
    function repoBaseUrl(value) {
      if (typeof value !== 'string') return '';
      const url = value.trim().replace(/\/+$/, '');
      if (!url.startsWith(REPO_ORIGIN)) return '';
      const name = url.slice(REPO_ORIGIN.length);
      return /^[A-Za-z0-9._-]+$/.test(name) ? url : '';
    }

    function validRepositories(data) {
      if (!data || typeof data.fetched !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data.fetched)) {
        return false;
      }
      if (!Array.isArray(data.repos) || !data.repos.length) return false;
      return data.repos.every(
        (repo) =>
          repo &&
          typeof repo.name === 'string' &&
          repo.name.length > 0 &&
          repoBaseUrl(repo.url) !== '' &&
          typeof repo.pushed === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(repo.pushed) &&
          (repo.commit === '' || (typeof repo.commit === 'string' && /^[0-9a-f]{40}$/.test(repo.commit))) &&
          (repo.language === undefined || typeof repo.language === 'string') &&
          (repo.license === undefined || typeof repo.license === 'string') &&
          (repo.archived === undefined || typeof repo.archived === 'boolean')
      );
    }

    /** Mirrors `RECENT_CUTOFF` in scripts/sync.cjs, anchored on the snapshot date. */
    function recentCutoff(fetched) {
      const cutoff = new Date(`${fetched}T00:00:00Z`);
      cutoff.setUTCMonth(cutoff.getUTCMonth() - 6);
      return cutoff.toISOString().slice(0, 10);
    }

    function renderProjectDescription(node, repo, cutoff) {
      if (repo.commit) {
        const link = document.createElement('a');
        link.className = 'project-commit';
        link.href = `${repoBaseUrl(repo.url)}/commit/${repo.commit}`;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';

        const short = document.createElement('span');
        short.className = 'mono';
        short.lang = 'en';
        short.textContent = repo.commit.slice(0, 7);

        const hint = document.createElement('span');
        hint.className = 'visually-hidden';
        hint.textContent = '（新窗口打开）';

        link.append(short, hint);
        node.replaceChildren(document.createTextNode('最新提交 '), link);
        return;
      }

      const facts = [
        repo.language ? `${repo.language} 项目` : '公开仓库',
        repo.license ? `${repo.license} 许可` : '',
        repo.archived ? '已归档只读' : repo.pushed >= cutoff ? '近半年有提交' : '近半年无提交',
      ].filter(Boolean);
      node.textContent = facts.join('，') + '。';
    }

    async function loadRepositories() {
      const response = await fetch(`assets/data/repos.json?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) throw new Error(`仓库快照读取失败（${response.status}）`);
      const data = await response.json();
      if (!validRepositories(data)) throw new Error('仓库快照格式不正确');
      return data;
    }

    function renderProjects(data) {
      const projectGrid = document.querySelector('.project-grid');
      if (!projectGrid) return;
      const cards = [...projectGrid.querySelectorAll('.project-item')];
      const cutoff = recentCutoff(data.fetched);
      for (const repo of data.repos) {
        const card = cards.find((item) => item.dataset.repo === repo.name);
        if (!card) continue;
        const description = card.querySelector('.project-description');
        if (description) renderProjectDescription(description, repo, cutoff);
      }
    }

    /** Both snapshots move together: contributions and project commit ids. */
    async function applySnapshots() {
      const [data, repositories] = await Promise.all([loadSnapshot(), loadRepositories()]);
      render(data);
      renderProjects(repositories);
      return data;
    }

    async function refresh() {
      if (busy) return;
      busy = true;
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      idleNote = updated.textContent;
      setNote('updating…', 'updating');
      say('');

      try {
        if (local) {
          const response = await fetch('/__refresh', {
            method: 'POST',
            headers: { Accept: 'application/json' },
          });
          let result = null;
          try {
            result = await response.json();
          } catch {
            result = null;
          }
          if (!response.ok || !result || !result.ok) {
            const step = result && result.step ? `（${result.step}）` : '';
            const detail = (result && result.error) || `HTTP ${response.status}`;
            throw new Error(`刷新失败${step}：${detail}`);
          }
          const data = await applySnapshots();
          setNote(`updated ${stamp(new Date())}`, 'updated');
        } else {
          const data = await applySnapshots();
          /* The deployed snapshots can be hours old, so online keeps the
             contribution snapshot's date instead of pretending it was
             refreshed just now. */
          setNote(`updated ${data.fetched.replaceAll('-', '.')}`, 'updated');
          say('已读取线上快照；新数据随每次部署与每 6 小时的定时刷新更新', 'ok');
        }
      } catch (error) {
        setNote(idleNote);
        say(error && error.message ? error.message : '刷新失败', 'error');
      } finally {
        busy = false;
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    }

    button.addEventListener('click', refresh);
  }

  document.addEventListener('DOMContentLoaded', () => {
    applyTheme();

    const toggle = document.getElementById('theme-toggle');
    if (toggle) {
      toggle.addEventListener('click', (event) => {
        /* Plain click flips the visible theme; Shift-click returns to the system. */
        if (event.shiftKey) {
          explicit = null;
        } else {
          explicit = effectiveTheme() === 'dark' ? 'light' : 'dark';
        }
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
    initProjectTitles();
    initArchiveFilters();
    initContributionRefresh();
    initHeroSpotlight();
  });
})();

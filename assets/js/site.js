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
   *   - click  → open a closed card; on an open card it is a no-op, because the
   *              body's "进入探索页面" link is the way through and a stray click
   *              right after hovering should not navigate away
   *   - Escape → close the row
   *
   * Without JS the headers are plain links, so the section still works.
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

      head.addEventListener('click', (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        /* `detail === 0` is Enter/Space on a link: follow it. */
        if (event.detail === 0) return;
        /* Already open: let the link do its job. On touch this makes the card a
           two-step control — first tap expands, second tap enters — which is
           the pattern people expect from a disclosure that is also a link. */
        if (isOpen()) return;
        event.preventDefault();
        open(head, false);
      });

      /* A collapsed rail is a big target: clicking its motif or empty space
         should open it too, not just the header. */
      card.addEventListener('click', (event) => {
        if (isOpen()) return;
        if (event.target.closest('a')) return;
        open(head, false);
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
    const grid = document.querySelector('.project-grid');
    if (!grid) return;
    initTitleMarquee(grid, '.project-item__title');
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
    initHeroSpotlight();
  });
})();

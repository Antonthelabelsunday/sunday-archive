(function () {
  const data = window.ARCHIVE || { categories: [] };
  const cats = data.categories;
  const EDITORIAL = ['shoots'];         // categories shown as magazine spreads
  const CAMPAIGNS = ['creator-content']; // categories shown as clips with stats
  const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
  const app = document.getElementById('app');
  const nav = document.getElementById('nav');
  const lb = document.getElementById('lightbox');
  const stage = lb.querySelector('.lb-stage');
  const count = lb.querySelector('.lb-count');

  let current = null; // category being viewed (null = home)
  let open = null;    // [item, media] index pair shown in the lightbox

  function el(tag, attrs, children) {
    const n = document.createElement(tag);
    for (const k in attrs || {}) {
      if (k === 'class') n.className = attrs[k];
      else if (k in n && typeof attrs[k] !== 'string') n[k] = attrs[k];
      else n.setAttribute(k, attrs[k]);
    }
    (children || []).forEach(c => n.append(c));
    return n;
  }

  const mediaOf = item => (item.type === 'set' ? item.media : [item]);

  const watch = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) e.target.play().catch(() => {});
      else e.target.pause();
    });
  }, { threshold: 0.5 });

  // Background media: videos loop silently while on screen
  function media(m) {
    if (m.type === 'image') {
      return el('img', { src: m.src, alt: '', loading: 'lazy', decoding: 'async' });
    }
    const v = el('video', { src: m.src, muted: true, loop: true, playsInline: true, preload: 'metadata' });
    v.muted = true;
    if (m.poster) v.poster = m.poster;
    watch.observe(v);
    return v;
  }

  // Full-screen slide with a big red name across it
  function slide(m, label, onClick, href) {
    const s = el(href ? 'a' : 'button', { class: 'slide' });
    if (href) s.href = href;
    if (m) s.append(media(m));
    if (label) s.append(el('div', { class: 'slide-name' }, [el('span', {}, [label])]));
    if (onClick) s.addEventListener('click', onClick);
    return s;
  }

  // One magazine spread per project: first photo big on one half,
  // name + the rest as small photos on the other. Sides alternate per project.
  function spreads(cat, item, n) {
    const all = mediaOf(item);
    const page = el('section', { class: 'spread' + (n % 2 ? ' flip' : '') });
    const photo = (m, at, cls) => {
      const b = el('button', { class: cls, 'aria-label': item.name || 'Open' });
      b.append(media(m));
      b.addEventListener('click', () => go(cat.slug, n, at));
      return b;
    };
    const side = el('div', { class: 'sp-side' });
    if (item.name) side.append(el('h2', { class: 'sp-name' }, [item.name]));
    const bottom = el('div', { class: 'sp-bottom' });
    if (item.text) bottom.append(slashText(item.text, 'sp-text'));
    bottom.append(el('div', { class: 'sp-thumbs' }, all.slice(1).map((m, j) => photo(m, j + 1, 'sp-img'))));
    side.append(bottom);
    page.append(photo(all[0], 0, 'sp-img sp-hero'), side);
    return [page];
  }

  // Full screen of text before the work: first paragraph big, the rest small
  function intro(cat) {
    const [main, ...rest] = cat.intro.split(/\n\s*\n/);
    return el('section', { class: 'intro' }, [
      el('div', { class: 'intro-label' }, [cat.name]),
      el('div', {}, [
        el('p', { class: 'intro-text' }, [main]),
        ...rest.map(t => el('p', { class: 'intro-sub' }, [t.trim() + ' ↓'])),
      ]),
    ]);
  }

  // Text page: one continuous text, paragraph by paragraph
  function offer(cat) {
    return el('section', { class: 'offer' }, [
      el('div', { class: 'intro-label' }, [cat.name]),
      el('div', { class: 'offer-body' },
        (cat.intro || '').split(/\n\s*\n/).map(t => el('p', {}, [t.trim()]))),
    ]);
  }

  // Creator content: one page per song. Name and numbers on top, clips in a row below.
  function campaign(cat, item, n) {
    const clips = mediaOf(item);

    const head = el('div', { class: 'cc-head' }, [el('h2', { class: 'cc-name' }, [item.name || ''])]);
    if (item.song) head.append(el('span', { class: 'cc-song' }, ['“' + item.song + '”']));

    const stat = (k, cls) => el('div', { class: 'cc-stat ' + cls }, [
      el('div', { class: 'cc-num' }, [compact.format(item[k])]),
      el('div', { class: 'cc-label' }, [k === 'views' ? 'Total views' : k]),
    ]);
    const numbers = el('div', { class: 'cc-numbers' },
      [['views', 'main'], ['likes', ''], ['shares', '']].filter(([k]) => item[k]).map(([k, c]) => stat(k, c)));

    const row = el('div', { class: 'cc-clips' }, clips.map((m, at) => {
      const b = el('button', { class: 'sp-img', 'aria-label': item.name || 'Open' });
      b.append(media(m));
      b.addEventListener('click', () => go(cat.slug, n, at));
      const cap = el('figcaption', {}, [
        el('b', {}, [m.views ? compact.format(m.views) + ' views' : '']),
        el('span', {}, [m.likes ? compact.format(m.likes) + ' likes' : '']),
      ]);
      return el('figure', { class: 'cc-clip' }, [b, cap]);
    }));

    const parts = [head, numbers];
    if (item.text) parts.push(el('p', { class: 'cc-text' }, [item.text]));
    parts.push(el('div', { class: 'cc-label cc-row-label' }, ['Examples']), row);
    return [el('section', { class: 'cc' }, parts)];
  }

  // "A / B / C" text: parts never split, and a slash at a line break is hidden
  function slashText(text, cls) {
    const p = el('p', { class: cls + ' slashed' });
    text.split(/\s+\/\s+/).forEach((part, i) => {
      // line may break after the slash; only the slash itself is ever hidden
      if (i) p.append(el('span', { class: 'sep' }, ['\u00a0', el('span', { class: 'slash' }, ['/']), ' ']));
      p.append(el('span', { class: 'part' }, [part]));
    });
    return p;
  }

  function hideBreakSlashes() {
    app.querySelectorAll('.slashed .sep').forEach(sep => {
      const prev = sep.previousElementSibling, next = sep.nextElementSibling;
      sep.firstElementChild.style.visibility = next.offsetTop > prev.offsetTop ? 'hidden' : '';
    });
  }

  // Size the small photos so a whole shoot always fits on one screen
  function fitThumbs() {
    const phone = matchMedia('(max-width: 600px)').matches;
    app.querySelectorAll('.sp-thumbs').forEach(g => {
      const count = g.children.length;
      if (!count) return;
      if (phone) { g.style.gridTemplateColumns = ''; return; }
      const side = g.closest('.sp-side');
      const nameH = (side.querySelector('.sp-name')?.offsetHeight || 0)
        + (side.querySelector('.sp-text')?.offsetHeight || 0);
      const W = side.clientWidth - 2 * parseFloat(getComputedStyle(side).paddingLeft);
      const H = side.clientHeight - nameH - 2 * parseFloat(getComputedStyle(side).paddingTop) - 24;
      const gap = 10, ratio = 1.25; // 4:5 portrait
      let best = 0, bestCols = 1;
      for (let cols = 1; cols <= count; cols++) {
        const rows = Math.ceil(count / cols);
        const w = Math.min((W - gap * (cols - 1)) / cols, (H - gap * (rows - 1)) / rows / ratio);
        if (w > best) { best = w; bestCols = cols; }
      }
      best = Math.min(best, innerWidth * 0.13); // keep white space around small photos
      g.style.gridTemplateColumns = 'repeat(' + bestCols + ', ' + Math.floor(best) + 'px)';
    });
  }

  // Scale each red name so it spans the full width of the picture
  // Big view count spans exactly the width of the clip row below it.
  // Measures the visible ink (not the letter box) so both edges line up optically.
  const ink = document.createElement('canvas').getContext('2d');
  function fitNumbers() {
    app.querySelectorAll('.cc').forEach(page => {
      const num = page.querySelector('.cc-stat.main .cc-num');
      const row = page.querySelector('.cc-clips');
      if (!num || !row) return;
      const cs = getComputedStyle(num);
      ink.font = cs.fontWeight + ' 100px ' + cs.fontFamily;
      ink.letterSpacing = '-6px'; // matches letter-spacing: -0.06em at 100px
      const m = ink.measureText(num.textContent);
      const width = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
      const size = Math.min(100 * row.offsetWidth / width, innerHeight * 0.24);
      num.style.fontSize = size + 'px';
      num.style.marginLeft = (m.actualBoundingBoxLeft * size / 100) + 'px';
    });
  }

  function fitText() {
    fitThumbs();
    fitNumbers();
    hideBreakSlashes();
    app.querySelectorAll('.slide-name span').forEach(span => {
      span.style.fontSize = '100px';
      const room = span.parentElement.clientWidth - 0.012 * innerWidth;
      const size = Math.min(100 * room / span.offsetWidth, innerHeight * 0.32);
      span.style.fontSize = size + 'px';
    });
  }

  // The first screen shouldn't wait for lazy loading
  function eagerFirst() {
    (app.firstElementChild?.querySelectorAll('img') || []).forEach(i => { i.loading = 'eager'; });
  }

  function renderNav(slug) {
    nav.replaceChildren(
      ...cats.map(c =>
        el('a', { href: '#/' + c.slug, class: c.slug === slug ? 'active' : '' }, [c.name])),
      el('a', { href: '#/', class: 'home' + (slug ? '' : ' active') }, ['SUNDAY ARCHIVE'])
    );
  }

  // Front page: the How We Work text first, then scroll down to the categories
  function renderHome() {
    current = null;
    renderNav(null);
    document.documentElement.classList.remove('editorial', 'campaigns');
    document.title = 'SUNDAY ARCHIVE';
    const home = cats.find(c => c.type === 'text');
    app.replaceChildren(
      ...(home ? [offer(home)] : []),
      ...cats.filter(c => c.type !== 'text').map(c => {
        const s = slide(c.items[0] && mediaOf(c.items[0])[0], c.name, null, '#/' + c.slug);
        s.classList.add('blurred');
        return s;
      }));
    fitText();
  }

  function renderCategory(cat) {
    current = cat;
    renderNav(cat.slug);
    const editorial = EDITORIAL.includes(cat.slug);
    document.documentElement.classList.toggle('editorial', editorial);
    document.documentElement.classList.toggle('campaigns', CAMPAIGNS.includes(cat.slug));
    document.title = cat.name + ' — SUNDAY ARCHIVE';
    let pages;
    if (cat.type === 'text') pages = [offer(cat)];
    else if (!cat.items.length) pages = [slide(null, 'Coming soon')];
    else if (editorial) pages = cat.items.flatMap((item, n) => spreads(cat, item, n));
    else if (CAMPAIGNS.includes(cat.slug)) pages = cat.items.flatMap((item, n) => campaign(cat, item, n));
    else pages = cat.items.map((item, n) =>
      slide(mediaOf(item)[0], item.name, () => go(cat.slug, n)));
    if (cat.intro && cat.type !== 'text') pages.unshift(intro(cat));
    app.replaceChildren(...pages);
    eagerFirst();
    fitText();
  }

  // Lightbox steps through a project's photos, or through the category's pieces
  function positions(n) {
    const item = current.items[n];
    return item.type === 'set'
      ? item.media.map((_, m) => [n, m])
      : current.items.map((_, k) => [k, 0]);
  }

  function openLightbox(n, m) {
    const item = current.items[n];
    const list = mediaOf(item);
    m = Math.min(m, list.length - 1);
    open = [n, m];
    const it = list[m];
    const node = it.type === 'image'
      ? el('img', { src: it.src, alt: item.name || '' })
      : el('video', { src: it.src, controls: true, autoplay: true, playsInline: true });
    if (it.poster && node.tagName === 'VIDEO') node.poster = it.poster;
    if (node.tagName === 'VIDEO' && CAMPAIGNS.includes(current.slug)) { node.muted = true; node.loop = true; }
    app.querySelectorAll('video').forEach(v => v.pause());
    stage.replaceChildren(node);
    const pos = positions(n);
    const at = pos.findIndex(p => p[0] === n && p[1] === m);
    count.textContent = pos.length > 1 ? (at + 1) + ' / ' + pos.length : '';
    lb.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeLightbox() {
    open = null;
    stage.replaceChildren();
    lb.hidden = true;
    document.body.style.overflow = '';
  }

  // URL is the source of truth: #/slug, #/slug/3 or #/slug/3/5 (piece 3, photo 5)
  function hashFor(slug, n, m) {
    return '#/' + slug + (n == null ? '' : '/' + (n + 1) + (m ? '/' + (m + 1) : ''));
  }
  function go(slug, n, m) { location.hash = hashFor(slug, n, m); }

  function route() {
    const [slug, a, b] = location.hash.replace(/^#\/?/, '').split('/');
    const cat = cats.find(c => c.slug === slug);
    if (!cat) {
      closeLightbox();
      if (current !== null || !app.children.length) { renderHome(); window.scrollTo(0, 0); }
      return;
    }
    const n = parseInt(a, 10) - 1;
    const m = Math.max(0, (parseInt(b, 10) || 1) - 1);
    if (current !== cat) { renderCategory(cat); window.scrollTo(0, 0); }
    if (n >= 0 && n < cat.items.length) openLightbox(n, m);
    else if (open) closeLightbox();
  }

  function step(d) {
    if (!current || !open) return;
    const pos = positions(open[0]);
    const at = pos.findIndex(p => p[0] === open[0] && p[1] === open[1]);
    const [n, m] = pos[((at + d) % pos.length + pos.length) % pos.length];
    history.replaceState(null, '', hashFor(current.slug, n, m));
    openLightbox(n, m);
  }

  lb.querySelector('.lb-close').addEventListener('click', () => go(current.slug));
  lb.querySelector('.lb-prev').addEventListener('click', () => step(-1));
  lb.querySelector('.lb-next').addEventListener('click', () => step(1));
  stage.addEventListener('click', e => { if (e.target === stage) go(current.slug); });
  document.addEventListener('keydown', e => {
    if (lb.hidden) return;
    if (e.key === 'Escape') go(current.slug);
    if (e.key === 'ArrowRight') step(1);
    if (e.key === 'ArrowLeft') step(-1);
  });

  // Swipe between items on phones
  let x0 = null;
  lb.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', e => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
    x0 = null;
  });

  window.addEventListener('hashchange', route);
  window.addEventListener('resize', fitText);
  if (document.fonts) document.fonts.ready.then(fitText);
  route();
})();

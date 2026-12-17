// Motion pulled from waaw.design (see ./waaw/SOURCE.md).
// The logic in each block is copied from site.js; only selectors and the Astro
// page lifecycle are adapted so the same behaviour runs on QORVA.

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));

let pageCleanups = [];
let chromeReady = false;

/* ---------- Top bar (site.js 72-107) ---------- */
const bar = $('[data-nav-bar]');
let dropOpen = false;

function initChrome() {
  if (chromeReady || !bar) return;
  chromeReady = true;

  let lastY = Math.max(0, window.scrollY);
  let barTicking = false;
  const updateBar = () => {
    barTicking = false;
    const y = Math.max(0, window.scrollY);
    const dy = y - lastY;
    bar.classList.toggle('is-scrolled', y > 8);
    if (dropOpen || y <= 160) {
      bar.classList.remove('is-hidden');
      lastY = y;
    } else if (dy > 8) {
      bar.classList.add('is-hidden');
      lastY = y;
    } else if (dy < -8) {
      bar.classList.remove('is-hidden');
      lastY = y;
    }
  };
  window.addEventListener('scroll', () => {
    if (!barTicking) { barTicking = true; requestAnimationFrame(updateBar); }
  }, { passive: true });
  updateBar();
  bar.addEventListener('focusin', () => bar.classList.remove('is-hidden'));

  /* ---------- Services menu (site.js 149-203) ---------- */
  const dropBtn = $('[data-drop-toggle]');
  const drop = $('[data-drop]');
  if (dropBtn && drop) {
    let dropTimer = 0, dropPointer = '';
    const setDrop = open => {
      window.clearTimeout(dropTimer);
      if (open === dropOpen) return;
      dropOpen = open;
      drop.classList.toggle('is-open', open);
      dropBtn.setAttribute('aria-expanded', String(open));
      if (open && bar) bar.classList.remove('is-hidden');
    };
    const dropLater = () => {
      window.clearTimeout(dropTimer);
      dropTimer = window.setTimeout(() => setDrop(false), 180);
    };
    [dropBtn, drop].forEach(el => {
      el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') setDrop(true); });
      el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') dropLater(); });
    });
    dropBtn.addEventListener('pointerdown', e => { dropPointer = e.pointerType; });
    dropBtn.addEventListener('click', e => {
      if (e.detail !== 0 && dropPointer === 'mouse') setDrop(true);
      else setDrop(!dropOpen);
    });
    $$('a', drop).forEach(a => a.addEventListener('click', () => setDrop(false)));
    document.addEventListener('click', e => {
      if (dropOpen && !drop.contains(e.target) && !dropBtn.contains(e.target)) setDrop(false);
    });
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || !dropOpen) return;
      const inside = drop.contains(document.activeElement);
      setDrop(false);
      if (inside) dropBtn.focus();
    });
    const dropFocusOut = () => {
      window.setTimeout(() => {
        const el = document.activeElement;
        if (dropOpen && el && el !== document.body && !drop.contains(el) && !dropBtn.contains(el)) setDrop(false);
      }, 0);
    };
    dropBtn.addEventListener('focusout', dropFocusOut);
    drop.addEventListener('focusout', dropFocusOut);
  }
}

/* ---------- Reveal on scroll (site.js 579-601) ---------- */
function initReveal() {
  const revealEls = $$('[data-reveal]');
  if (!('IntersectionObserver' in window) || reduce) {
    revealEls.forEach(el => el.classList.add('is-in'));
  } else {
    const io = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    revealEls.forEach(el => {
      if (el.getAttribute('data-reveal') === 'load') {
        requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('is-in')));
      } else io.observe(el);
    });
    pageCleanups.push(() => io.disconnect());
  }
}

/* ---------- Service cards: the light under the pointer (site.js 1431-1442) ---------- */
function initSvcLight() {
  $$('.svc-card, .cta-band').forEach(card => {
    const move = e => {
      if (e.pointerType === 'touch') return;
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      card.style.setProperty('--my', (e.clientY - r.top) + 'px');
    };
    card.addEventListener('pointermove', move);
    pageCleanups.push(() => card.removeEventListener('pointermove', move));
  });
}

/* ---------- Process dial (site.js 921-1003) ---------- */
function initProcess() {
  const process = $('[data-process]');
  if (!process) return;
  const steps = $$('[data-step]', process);
  const dial = $('[data-dial]', process);
  const ticks = [];
  const SVGNS = 'http://www.w3.org/2000/svg';
  const N = 56;
  const cx = 500, cy = 520, r1 = 420, r2 = 486;
  const a0 = Math.PI * 1.055, a1 = Math.PI * 1.945;

  const rodW = 8, rodL = r2 - r1 + rodW;
  const rect = (x, y, w, h, cls) => {
    const el = document.createElementNS(SVGNS, 'rect');
    el.setAttribute('x', x.toFixed(2));
    el.setAttribute('y', y.toFixed(2));
    el.setAttribute('width', w.toFixed(2));
    el.setAttribute('height', h.toFixed(2));
    el.setAttribute('rx', (h / 2).toFixed(2));
    el.setAttribute('class', cls);
    return el;
  };
  if (dial) {
    for (let i = 0; i < N; i++) {
      const a = a0 + (a1 - a0) * (i / (N - 1));
      const rod = document.createElementNS(SVGNS, 'g');
      rod.setAttribute('class', 'tick');
      rod.setAttribute('transform', `translate(${cx} ${cy}) rotate(${(a * 180 / Math.PI).toFixed(2)})`);
      rod.appendChild(rect(r1 - rodW / 2, -rodW / 2, rodL, rodW, 'tick-body'));
      rod.appendChild(rect(r1 + 2, -rodW / 2 + 1.4, rodL - rodW - 4, rodW * 0.26, 'tick-shine'));
      dial.appendChild(rod);
      ticks.push(rod);
    }
  }

  if (!reduce && dial && steps.length) {
    process.classList.add('is-live');
    let activeIndex = 0;
    let pTicking = false;
    const paint = () => {
      pTicking = false;
      const r = process.getBoundingClientRect();
      const total = r.height - window.innerHeight;
      const p = total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 0;
      const idx = Math.min(steps.length - 1, Math.floor(p * steps.length));
      if (idx !== activeIndex) {
        steps[activeIndex].classList.remove('is-active');
        steps[idx].classList.add('is-active');
        activeIndex = idx;
      }
      const head = p * (N - 1);
      for (let j = 0; j < N; j++) {
        const t = ticks[j];
        const lit = j <= head + 0.5;
        t.classList.toggle('is-lit', lit);
        t.style.opacity = lit ? String(Math.max(0.55, 1 - (head - j) / 16).toFixed(3)) : '';
      }
    };
    const queuePaint = () => {
      if (!pTicking) { pTicking = true; requestAnimationFrame(paint); }
    };
    const wrapEl = $('.dial-wrap', process), copyEl = $('.process-copy', process);
    const room = () => {
      if (!wrapEl || !copyEl) return;
      const hang = copyEl.getBoundingClientRect().bottom - wrapEl.getBoundingClientRect().bottom;
      process.style.setProperty('--dial-air', Math.max(48, Math.ceil(hang) + 28) + 'px');
    };
    room();
    window.addEventListener('resize', room);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(room);
    paint();
    window.addEventListener('scroll', queuePaint, { passive: true });
    window.addEventListener('resize', queuePaint);
    pageCleanups.push(() => {
      window.removeEventListener('resize', room);
      window.removeEventListener('scroll', queuePaint);
      window.removeEventListener('resize', queuePaint);
    });
  }
}

function onPage() {
  pageCleanups.forEach(fn => fn());
  pageCleanups = [];
  if (bar) {
    bar.classList.remove('is-hidden');
    bar.classList.toggle('is-scrolled', window.scrollY > 8);
  }
  initReveal();
  initSvcLight();
  initProcess();
}

initChrome();
document.addEventListener('astro:before-swap', () => {
  pageCleanups.forEach(fn => fn());
  pageCleanups = [];
});
document.addEventListener('astro:page-load', onPage);

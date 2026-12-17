import { initHero } from './hero.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(pointer:fine)').matches;
let cleanups = [];

/* ---- Runs once (header and chat persist between pages) ---- */
const menuBtn = document.querySelector('.menu-btn');
menuBtn?.addEventListener('click', () => {
  const open = document.body.classList.toggle('menu-open');
  menuBtn.setAttribute('aria-expanded', String(open));
  menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') document.body.classList.remove('menu-open'); });

/* ---- Runs on every page ---- */
function onPage() {
  document.body.classList.remove('menu-open');
  menuBtn?.setAttribute('aria-expanded', 'false');

  // active nav link
  const path = location.pathname.replace(/\/?$/, '/');
  document.querySelectorAll('.nav > a').forEach(a => {
    const href = a.getAttribute('href');
    const on = href === '/' ? path === '/' : path.startsWith(href);
    on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  });
  const navDrop = document.querySelector('.nav-drop');
  if (navDrop) navDrop.classList.toggle('is-current', path.startsWith('/services/'));

  // logo dot pulses once per session
  try {
    if (!sessionStorage.getItem('qv')) {
      sessionStorage.setItem('qv', '1');
      const pulse = () => document.querySelector('.logo')?.classList.add('pulse');
      document.documentElement.classList.contains('is-loading') ? document.addEventListener('qorva:ready', pulse, { once: true }) : pulse();
    }
  } catch (e) {}

  // reading progress + gentle parallax (case-study pages)
  const bar = document.querySelector('[data-progress]');
  const par = document.querySelector('[data-parallax] img');
  if (bar || (par && !reduce)) {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      if (bar) bar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
      if (par && !reduce) { const r = par.parentElement.getBoundingClientRect(); par.style.transform = `translateY(${(-r.top * 0.08).toFixed(1)}px)`; }
    };
    addEventListener('scroll', onScroll, { passive: true }); onScroll();
    cleanups.push(() => removeEventListener('scroll', onScroll));
  }

  // cursor pill on project cards
  const pill = document.querySelector('.cursor-pill');
  if (pill && fine && !reduce) {
    document.querySelectorAll('[data-cursor]').forEach(el => {
      el.addEventListener('mouseenter', () => { pill.textContent = el.dataset.cursor; pill.classList.add('on'); });
      el.addEventListener('mouseleave', () => pill.classList.remove('on'));
    });
    const mv = e => { pill.style.transform = `translate(${e.clientX}px,${e.clientY}px)${pill.classList.contains('on') ? '' : ' scale(.4)'}`; };
    addEventListener('pointermove', mv);
    cleanups.push(() => { removeEventListener('pointermove', mv); pill.classList.remove('on'); });
  }

  // work filters
  const fg = document.querySelector('[data-filter-group]');
  if (fg) fg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    fg.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    document.querySelectorAll('[data-cat]').forEach(c => { c.hidden = b.dataset.f !== 'all' && c.dataset.cat !== b.dataset.f; });
  });

  // enquiry form: opens an email (or WhatsApp while no email is configured)
  const form = document.querySelector('[data-brief]');
  if (form) form.addEventListener('submit', e => {
    e.preventDefault();
    const msg = form.querySelector('.form-msg');
    const f = new FormData(form);
    const services = f.getAll('service').join(', ');
    if (!services) { msg.textContent = 'Choose at least one area.'; return; }
    const body = `Hi QORVA,\n\nI'm ${f.get('name')}.\nEmail: ${f.get('email')}\nProject areas: ${services}\nTiming: ${f.get('timeline') || 'Not specified'}\nContact detail: ${f.get('handle') || 'Not provided'}\n\nProject context:\n${f.get('details')}\n\nSent from the QORVA website.`;
    const { email, wa } = form.dataset;
    const url = email ? `mailto:${email}?subject=${encodeURIComponent('QORVA project enquiry: ' + services)}&body=${encodeURIComponent(body)}` : `https://wa.me/${wa}?text=${encodeURIComponent(body)}`;
    msg.textContent = email ? 'Your email app will open with the brief ready to send.' : 'WhatsApp will open with your brief ready to send.';
    window.open(url, email ? '_self' : '_blank', 'noopener');
  });

  cleanups.push(initHero());
}

/* ---- Loading screen (full page loads only, never between in-site pages) ---- */
function initLoader() {
  const html = document.documentElement, loader = document.querySelector('.loader');
  if (!loader || !html.classList.contains('is-loading')) return;
  const bar = loader.querySelector('.loader-bar i'), count = loader.querySelector('.loader-count b');
  const start = performance.now(), minTime = reduce ? 350 : 1400;
  let loaded = false, p = 0;
  const fonts = document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2500))]) : Promise.resolve();
  const win = document.readyState === 'complete' ? Promise.resolve() : new Promise(r => addEventListener('load', r, { once: true }));
  Promise.all([win, fonts]).then(() => { loaded = true; });
  const exit = () => {
    bar.style.transform = 'scaleX(1)'; count.textContent = '100';
    loader.classList.add('out'); html.classList.remove('is-loading');
    document.dispatchEvent(new Event('qorva:ready'));
    setTimeout(() => loader.classList.remove('out'), 1200);
  };
  const tick = () => {
    const t = performance.now() - start;
    const target = Math.min(t / minTime, loaded ? 1 : 0.9);
    p += (target - p) * 0.12;
    if (loaded && t >= minTime && p > 0.99) return exit();
    bar.style.transform = `scaleX(${p.toFixed(3)})`; count.textContent = Math.round(p * 100);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
initLoader();

document.addEventListener('astro:before-swap', e => {
  e.newDocument.documentElement.classList.add('js'); // Astro swaps the <html> attributes; keep ours
  cleanups.forEach(fn => fn()); cleanups = [];
});
document.addEventListener('astro:page-load', onPage);

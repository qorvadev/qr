/* Smooth scroll, on every page (loaded from _partials/footer.html).

   A mouse wheel or trackpad no longer jumps the page in steps: each wheel movement sets
   where the page should go, and the page glides there, easing in to land (the same kind of
   glide as Lenis, written here so the site keeps no extra library). The page itself still
   scrolls, so everything that listens to scrolling (the pinned project strip, the reveals,
   the carousel, the word fills) keeps working exactly as before, only smoother.

   Same-page links (href="#…") glide to their target too.

   Left alone, on purpose:
   - phones and tablets: touch scrolling already has its own momentum;
   - "reduce motion": the page scrolls normally;
   - pinch zoom (ctrl + wheel), sideways scrolling, and the keyboard and scrollbar;
   - anything that scrolls inside itself (the phone menu, a sideways row, a chat log) while
     it still has room to scroll; mark any other such box with data-scroll-native;
   - while the phone menu is open (the page is locked).

   To tune the feel, change EASE below: higher lands sooner, lower glides longer. */
(function () {
  "use strict";

  var EASE = 16;        // how quickly the page closes the gap to where the wheel sent it (8.5 until 7 December 2026; the owner asked for a lighter glide: the page now lands in about 0.2s, not 0.35s)
  var LINE = 16;        // pixels per "line" when a mouse reports wheel movement in lines

  var mq = function (q) { return window.matchMedia && window.matchMedia(q).matches; };
  if (mq("(prefers-reduced-motion: reduce)") || !mq("(hover: hover) and (pointer: fine)")) return;

  var doc = document.documentElement;
  var target = window.scrollY, pos = target, set = target, raf = 0, last = 0;

  doc.classList.add("has-smooth");   // site.css turns the browser's own smooth scrolling off, so the two don't fight

  var maxY = function () { return Math.max(0, doc.scrollHeight - window.innerHeight); };
  var clamp = function (y) { return Math.min(maxY(), Math.max(0, y)); };

  var frame = function (now) {
    raf = 0;
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    pos += (target - pos) * (1 - Math.exp(-dt * EASE));
    if (Math.abs(target - pos) < 0.5) pos = target;
    set = Math.round(pos * 100) / 100;
    window.scrollTo(0, set);
    if (pos !== target) raf = requestAnimationFrame(frame);
    else last = 0;
  };
  var go = function (y) {
    if (!raf) { pos = window.scrollY; last = 0; }
    target = clamp(y);
    if (!raf) raf = requestAnimationFrame(frame);
  };
  var stop = function () {
    if (raf) cancelAnimationFrame(raf);
    raf = 0; last = 0;
    pos = target = set = window.scrollY;
  };

  // Can something between the pointer and the page still scroll in this direction?
  var innerScroller = function (el, dy) {
    for (; el && el !== document.body && el !== doc; el = el.parentElement) {
      if (el.hasAttribute && el.hasAttribute("data-scroll-native")) return true;
      if (el.scrollHeight <= el.clientHeight + 1) continue;
      var oy = window.getComputedStyle(el).overflowY;
      if (oy !== "auto" && oy !== "scroll") continue;
      if (dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
    }
    return false;
  };

  window.addEventListener("wheel", function (e) {
    if (e.defaultPrevented || e.ctrlKey || doc.classList.contains("is-locked")) return;
    var dy = e.deltaY, dx = e.deltaX;
    if (e.deltaMode === 1) { dy *= LINE; dx *= LINE; }
    else if (e.deltaMode === 2) { dy *= window.innerHeight; dx *= window.innerWidth; }
    if (!dy || Math.abs(dx) > Math.abs(dy)) return;
    if (innerScroller(e.target, dy)) return;
    e.preventDefault();
    if (!raf) target = window.scrollY;
    go(target + dy);
  }, { passive: false });

  // Something else moved the page (the keyboard, the scrollbar, find on page, a script):
  // let go, and carry on from wherever it is now.
  window.addEventListener("scroll", function () {
    if (Math.abs(window.scrollY - set) > 2) { if (raf) stop(); else pos = target = set = window.scrollY; }
  }, { passive: true });
  window.addEventListener("resize", function () { target = clamp(target); });
  ["mousedown", "keydown", "touchstart"].forEach(function (t) {
    window.addEventListener(t, function () { if (raf) stop(); }, { passive: true });
  });

  // Same-page links glide to their target. The skip link keeps its normal jump, since it
  // also has to move the keyboard focus.
  document.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest("a[href*='#']");
    if (!a || a.classList.contains("skip-link") || a.target) return;
    var url;
    try { url = new URL(a.href, location.href); } catch (err) { return; }
    if (url.origin !== location.origin || url.pathname !== location.pathname || !url.hash) return;
    var id = decodeURIComponent(url.hash.slice(1));
    var el = id ? document.getElementById(id) : null;
    if (!el && id !== "top") return;
    e.preventDefault();
    var y = el ? el.getBoundingClientRect().top + window.scrollY - (parseFloat(window.getComputedStyle(el).scrollMarginTop) || 0) : 0;
    window.setTimeout(function () { go(y); }, 0);   // after the click's own handlers (the phone menu closing, say)
    if (history.pushState) history.pushState(null, "", url.hash);
  });

  window.WAAWSmooth = { to: go, stop: stop };
})();

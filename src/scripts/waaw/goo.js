/* Liquid buttons: the hover on every button (.btn) and the top bar's "Let's talk".

   After the "glass recorder" reference, kept subtle: the button's edge reacts to the pointer
   like the skin of a drop of liquid. Whichever edge the pointer is near (either end, the
   top or the bottom) pushes out a few pixels toward it and the corner nearest the pointer
   softens a little; in the middle of the button nothing moves. A quick movement pushes a
   touch more. When the pointer leaves, the edge settles back with a small wobble, and
   pressing squeezes it.

   It works by changing the button's corner curves and its scale on springs, so the glossy
   rim and the sheen (which follow the button's corners) bend with it, and the label is kept
   at its own shape. At rest the buttons are exactly as before. Mouse and trackpad only:
   phones and "reduce motion" keep the buttons still. To change the feel, edit the numbers
   below. */
(function () {
  "use strict";

  var mq = function (q) { return window.matchMedia && window.matchMedia(q).matches; };
  if (mq("(prefers-reduced-motion: reduce)") || !mq("(hover: hover) and (pointer: fine)")) return;

  var SEL = ".btn, .nav-cta";
  var FOLLOW = { k: 160, d: 18 };   // how the response follows the pointer around the edge
  var SHAPE = { k: 180, d: 13 };    // how the edge swells and settles: less damping, more wobble
  var REACH = 4;                    // how far, in px, the nearest edge pushes out (the top and bottom edges half that)
  var CAP = 0.22;                   // how much the nearest corner's curve softens (0.22 = 22% longer)

  var live = [], raf = 0, last = 0;
  var spring = function (s, target, cfg, dt) { s.v += ((target - s.x) * cfg.k - s.v * cfg.d) * dt; s.x += s.v * dt; };
  var S = function (x) { return { x: x, v: 0 }; };

  function Goo(btn) {
    this.btn = btn;
    this.nx = S(0); this.ny = S(0);      // where the pull points, -1..1 across and down the button
    this.amt = S(0);                     // how strongly it is pulled (0 at rest)
    this.press = S(0);
    this.tx = 0; this.ty = 0; this.over = false; this.down = false; this.fling = 0;
    this.lastX = 0; this.lastT = 0;
    this.kids = [].slice.call(btn.children);
  }
  Goo.prototype.measure = function () {
    this.btn.style.transform = ""; this.btn.style.borderRadius = "";
    var r = this.btn.getBoundingClientRect();
    this.r = r; this.w = r.width; this.h = r.height;
  };
  Goo.prototype.point = function (e) {
    var x = (e.clientX - this.r.left) / this.w * 2 - 1, y = (e.clientY - this.r.top) / this.h * 2 - 1;
    this.tx = Math.max(-1, Math.min(1, x));
    this.ty = Math.max(-1, Math.min(1, y));
    // a quick movement pulls harder for a moment
    var now = performance.now();
    if (this.lastT) {
      var speed = Math.abs(e.clientX - this.lastX) / Math.max(8, now - this.lastT);   // px per ms
      this.fling = Math.min(0.25, Math.max(this.fling, speed * 0.12));
    }
    this.lastX = e.clientX; this.lastT = now;
  };
  Goo.prototype.step = function (dt) {
    spring(this.nx, this.over ? this.tx : this.nx.x, FOLLOW, dt);
    spring(this.ny, this.over ? this.ty : 0, FOLLOW, dt);
    spring(this.amt, this.over ? 1 + this.fling : 0, SHAPE, dt);
    spring(this.press, this.down ? 1 : 0, { k: 420, d: 24 }, dt);
    this.fling *= Math.exp(-dt * 6);

    var a = this.amt.x, w = this.w, h = this.h, r = h / 2;
    var nx = this.nx.x, ny = this.ny.x;
    // how close the pointer is to each side: 0 in the middle, 1 right at the edge
    var ease = function (t) { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
    var ex = ease((Math.abs(nx) - 0.45) / 0.55) * a;            // near the left or right end
    var ey = ease((Math.abs(ny) - 0.2) / 0.8) * a;              // near the top or bottom edge
    // the edge nearest the pointer pushes out toward it, a few pixels, and only that edge
    var pushX = REACH * ex, pushY = REACH * 0.55 * ey;
    var sx = (w + pushX) / w, sy = (h + pushY) / h;
    // and the curve of the corner nearest the pointer softens a little, like liquid
    var cx = r * (1 + CAP * ex), cy = r * (1 + CAP * 0.5 * ey);
    var L = nx < 0 ? cx : r, R = nx < 0 ? r : cx;
    var T = ny < 0 ? cy : r, B = ny < 0 ? r : cy;
    this.btn.style.borderRadius =
      L.toFixed(1) + "px " + R.toFixed(1) + "px " + R.toFixed(1) + "px " + L.toFixed(1) + "px / " +
      T.toFixed(1) + "px " + T.toFixed(1) + "px " + B.toFixed(1) + "px " + B.toFixed(1) + "px";
    var pr = this.press.x * 0.03;
    this.btn.style.transformOrigin = (nx < 0 ? "100%" : "0%") + " " + (ny < 0 ? "100%" : "0%");
    this.btn.style.transform = "scale(" + (sx - pr).toFixed(4) + "," + (sy - pr).toFixed(4) + ")";
    // the label keeps its shape: only the glass stretches
    var inv = "scale(" + (1 / (sx - pr)).toFixed(4) + "," + (1 / (sy - pr)).toFixed(4) + ")";
    for (var i = 0; i < this.kids.length; i++) this.kids[i].style.transform = inv;

    var still = !this.over && Math.abs(a) < 0.003 && Math.abs(this.amt.v) < 0.02 && Math.abs(this.press.x) < 0.003 && Math.abs(this.press.v) < 0.02;
    if (still) {
      this.btn.style.transform = ""; this.btn.style.borderRadius = ""; this.btn.style.transformOrigin = "";
      for (var i = 0; i < this.kids.length; i++) this.kids[i].style.transform = "";
      this.btn.classList.remove("is-goo");
      this.lastT = 0;
    }
    return !still;
  };

  var tick = function (now) {
    raf = 0;
    var dt = last ? Math.min(0.032, (now - last) / 1000) : 1 / 60;
    last = now;
    live = live.filter(function (g) { g.step(dt / 2); return g.step(dt / 2); });   // two half steps keep the springs steady
    if (live.length) raf = requestAnimationFrame(tick); else last = 0;
  };
  var wake = function (g) { if (live.indexOf(g) < 0) live.push(g); if (!raf) raf = requestAnimationFrame(tick); };
  var find = function (e) { return e.target.closest ? e.target.closest(SEL) : null; };

  document.addEventListener("pointerover", function (e) {
    if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
    var btn = find(e);
    if (!btn || btn.contains(e.relatedTarget)) return;
    var g = btn._goo || (btn._goo = new Goo(btn));
    if (!g.over && Math.abs(g.amt.x) < 0.05) g.measure();
    g.point(e);
    if (Math.abs(g.amt.x) < 0.05) { g.nx.x = g.tx; g.nx.v = 0; }   // a fresh entry pulls from where the pointer came in
    g.over = true;
    btn.classList.add("is-goo");
    wake(g);
  });
  document.addEventListener("pointermove", function (e) {
    var btn = find(e);
    if (!btn || !btn._goo || !btn._goo.over) return;
    btn._goo.point(e); wake(btn._goo);
  }, { passive: true });
  document.addEventListener("pointerout", function (e) {
    var btn = find(e);
    if (!btn || !btn._goo || btn.contains(e.relatedTarget)) return;
    var g = btn._goo; g.over = false; g.down = false; wake(g);
  });
  document.addEventListener("pointerdown", function (e) {
    var btn = find(e);
    if (btn && btn._goo) { btn._goo.down = true; wake(btn._goo); }
  });
  document.addEventListener("pointerup", function () {
    live.forEach(function (g) { g.down = false; });
    if (live.length && !raf) raf = requestAnimationFrame(tick);
  });
  window.addEventListener("scroll", function () {
    live.forEach(function (g) { if (g.over) { var t = g.btn.style.transform, b = g.btn.style.borderRadius; g.measure(); g.btn.style.transform = t; g.btn.style.borderRadius = b; } });
  }, { passive: true });
})();

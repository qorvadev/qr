  /* ---------- Process dial (About page, "How we work") ---------- */
  var process = $("[data-process]");
  if (process) {
    var steps = $$("[data-step]", process);
    var dial = $("[data-dial]", process);
    var ticks = [];
    var SVGNS = "http://www.w3.org/2000/svg";
    var N = 56;
    var cx = 500, cy = 520, r1 = 420, r2 = 486;
    var a0 = Math.PI * 1.055, a1 = Math.PI * 1.945;

    // Each tick is a small glass rod: a capsule filled with a gradient across its width
    // (#tick-glass, or #tick-glass-lit once lit), a fine lit rim, and a thin shine along
    // one edge. The rod is drawn along x and turned into place, so the gradient and the
    // shine sit the same way on every rod.
    var rodW = 8, rodL = r2 - r1 + rodW;
    var rect = function (x, y, w, h, cls) {
      var el = document.createElementNS(SVGNS, "rect");
      el.setAttribute("x", x.toFixed(2));
      el.setAttribute("y", y.toFixed(2));
      el.setAttribute("width", w.toFixed(2));
      el.setAttribute("height", h.toFixed(2));
      el.setAttribute("rx", (h / 2).toFixed(2));
      el.setAttribute("class", cls);
      return el;
    };
    if (dial) {
      for (var i = 0; i < N; i++) {
        var a = a0 + (a1 - a0) * (i / (N - 1));
        var rod = document.createElementNS(SVGNS, "g");
        rod.setAttribute("class", "tick");
        rod.setAttribute("transform", "translate(" + cx + " " + cy + ") rotate(" + (a * 180 / Math.PI).toFixed(2) + ")");
        rod.appendChild(rect(r1 - rodW / 2, -rodW / 2, rodL, rodW, "tick-body"));
        rod.appendChild(rect(r1 + 2, -rodW / 2 + 1.4, rodL - rodW - 4, rodW * 0.26, "tick-shine"));
        dial.appendChild(rod);
        ticks.push(rod);
      }
    }

    if (!reduceMotion && dial && steps.length) {
      process.classList.add("is-live");
      var activeIndex = 0;
      var pTicking = false;
      var paint = function () {
        pTicking = false;
        var r = process.getBoundingClientRect();
        var total = r.height - window.innerHeight;
        var p = total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 0;
        var idx = Math.min(steps.length - 1, Math.floor(p * steps.length));
        if (idx !== activeIndex) {
          steps[activeIndex].classList.remove("is-active");
          steps[idx].classList.add("is-active");
          activeIndex = idx;
        }
        // rods up to the head turn deeper warm-grey resin, fading behind the leading one
        var head = p * (N - 1);
        for (var j = 0; j < N; j++) {
          var t = ticks[j];
          var lit = j <= head + 0.5;
          t.classList.toggle("is-lit", lit);
          t.style.opacity = lit ? String(Math.max(0.55, 1 - (head - j) / 16).toFixed(3)) : "";
        }
      };
      var queuePaint = function () {
        if (!pTicking) { pTicking = true; requestAnimationFrame(paint); }
      };
      // The pinned stage is shorter than the screen (site.css, "--stage"). The step text hangs
      // below the dial, further on a phone, so tell the stylesheet how much room to keep
      // under the dial, whatever the width or the wording.
      var wrapEl = $(".dial-wrap", process), copyEl = $(".process-copy", process);
      var room = function () {
        if (!wrapEl || !copyEl) return;
        var hang = copyEl.getBoundingClientRect().bottom - wrapEl.getBoundingClientRect().bottom;
        process.style.setProperty("--dial-air", Math.max(48, Math.ceil(hang) + 28) + "px");
      };
      room();
      window.addEventListener("resize", room);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(room);
      paint();
      window.addEventListener("scroll", queuePaint, { passive: true });
      window.addEventListener("resize", queuePaint);    }
  }


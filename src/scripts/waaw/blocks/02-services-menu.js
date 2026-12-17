  /* ---------- Services menu (top bar) ---------- */
  // "Services" in the bar is a button, not a link, so it never leaves the page. Pointing at
  // it opens a panel with the three services, and each of those opens its page. A click, a
  // tap or Enter opens it too (a tap or Enter again shuts it). It shuts a moment after the
  // pointer leaves both the word and the panel, on Escape, on a click anywhere else, and
  // when keyboard focus moves on. While it is open the bar stays put (see updateBar).
  var dropBtn = $("[data-drop-toggle]");
  var drop = $("[data-drop]");
  if (dropBtn && drop) {
    var dropTimer = 0, dropPointer = "";
    var setDrop = function (open) {
      window.clearTimeout(dropTimer);
      if (open === dropOpen) return;
      dropOpen = open;
      drop.classList.toggle("is-open", open);
      dropBtn.setAttribute("aria-expanded", String(open));
      if (open && bar) bar.classList.remove("is-hidden");
    };
    var dropLater = function () {
      window.clearTimeout(dropTimer);
      dropTimer = window.setTimeout(function () { setDrop(false); }, 180);
    };
    [dropBtn, drop].forEach(function (el) {
      el.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") setDrop(true); });
      el.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") dropLater(); });
    });
    dropBtn.addEventListener("pointerdown", function (e) { dropPointer = e.pointerType; });
    dropBtn.addEventListener("click", function (e) {
      // with a mouse the pointer is already on the word, so the panel is open: a click keeps it open
      if (e.detail !== 0 && dropPointer === "mouse") setDrop(true);
      else setDrop(!dropOpen);
    });
    $$("a", drop).forEach(function (a) {
      a.addEventListener("click", function () { setDrop(false); });
    });
    document.addEventListener("click", function (e) {
      if (dropOpen && !drop.contains(e.target) && !dropBtn.contains(e.target)) setDrop(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape" || !dropOpen) return;
      var inside = drop.contains(document.activeElement);
      setDrop(false);
      if (inside) dropBtn.focus();
    });
    // keyboard: once focus has left both the word and the panel, shut it
    var dropFocusOut = function () {
      window.setTimeout(function () {
        var el = document.activeElement;
        if (dropOpen && el && el !== document.body && !drop.contains(el) && !dropBtn.contains(el)) setDrop(false);
      }, 0);
    };
    dropBtn.addEventListener("focusout", dropFocusOut);
    drop.addEventListener("focusout", dropFocusOut);
  }


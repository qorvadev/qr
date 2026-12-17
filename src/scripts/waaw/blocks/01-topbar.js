  /* ---------- Top bar ---------- */
  // Frosted once you leave the top. Tucks away while you scroll down and
  // comes straight back when you scroll up, or when anything in it gets focus.
  var bar = $("[data-nav-bar]");
  var sheet = $("[data-sheet]");
  var menuToggle = $("[data-menu-toggle]");
  var menuWord = $("[data-menu-word]");
  var sheetOpen = false;
  var dropOpen = false;   // the services menu in the bar (see "Services menu" below)

  if (bar) {
    var lastY = Math.max(0, window.scrollY);
    var barTicking = false;
    var updateBar = function () {
      barTicking = false;
      var y = Math.max(0, window.scrollY);
      var dy = y - lastY;
      bar.classList.toggle("is-scrolled", y > 8);
      if (sheetOpen || dropOpen || y <= 160) {
        bar.classList.remove("is-hidden");
        lastY = y;
      } else if (dy > 8) {
        bar.classList.add("is-hidden");
        lastY = y;
      } else if (dy < -8) {
        bar.classList.remove("is-hidden");
        lastY = y;
      }
    };
    window.addEventListener("scroll", function () {
      if (!barTicking) { barTicking = true; requestAnimationFrame(updateBar); }
    }, { passive: true });
    updateBar();
    bar.addEventListener("focusin", function () { bar.classList.remove("is-hidden"); });
  }

  /* Phone menu sheet */
  var setSheet = function (open) {
    if (!sheet || !menuToggle) return;
    sheetOpen = open;
    sheet.classList.toggle("is-open", open);
    menuToggle.setAttribute("aria-expanded", String(open));
    if (menuWord) menuWord.textContent = open ? "Close" : "Menu";
    doc.classList.toggle("is-locked", open);
    if (bar) bar.classList.remove("is-hidden");
    // the Services row starts shut, except on a service page, where its three links are the way around
    setSub(open && !!subBtn && subBtn.classList.contains("is-current"));
    if (open) {
      var firstLink = $("a, button", sheet);
      window.setTimeout(function () { if (firstLink) firstLink.focus({ preventScroll: true }); }, 350);
    }
  };
  // Phone menu: "Services" is a row that opens in place to show the three services.
  var subBtn = sheet ? $("[data-sheet-sub]", sheet) : null;
  function setSub(open) {
    if (!subBtn) return;
    subBtn.setAttribute("aria-expanded", String(open));
    subBtn.parentNode.classList.toggle("is-open", open);
  }
  if (subBtn) {
    subBtn.addEventListener("click", function () { setSub(subBtn.getAttribute("aria-expanded") !== "true"); });
  }
  if (menuToggle) {
    menuToggle.addEventListener("click", function (e) {
      e.stopPropagation();
      setSheet(!sheetOpen);
    });
  }
  if (sheet) {
    $$("a", sheet).forEach(function (a) {
      a.addEventListener("click", function () { setSheet(false); });
    });
  }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && sheetOpen) { setSheet(false); menuToggle.focus(); }
  });


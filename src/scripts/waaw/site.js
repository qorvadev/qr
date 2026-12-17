/* WAAW Design — v3 site behaviour. No dependencies. */
(function () {
  "use strict";

  var doc = document.documentElement;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var EMAIL = "hello@waaw.design";

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ---------- Booking: the cal.com call opens on the page ---------- */
  // Every "Book a call" link points at the studio's cal.com page, so it still works without
  // script. With script, a click opens the booking calendar in a window over the page
  // instead. cal.com's embed script is fetched on the first click only, so it costs
  // nothing until someone books. A "?notes=" on the link is passed on as the booking's
  // note. A modified click (new tab) is left alone.
  var CAL_LINK = "waaw-design-studio/30min";
  var CAL_URL = "https://cal.com/" + CAL_LINK;
  var calReady = false;
  var loadCal = function () {
    if (calReady) return;
    calReady = true;
    // cal.com's own loader: it queues calls until embed.js has arrived
    (function (C, A, L) {
      var p = function (a, ar) { a.q.push(ar); };
      var d = C.document;
      C.Cal = C.Cal || function () {
        var cal = C.Cal, ar = arguments;
        if (!cal.loaded) { cal.ns = {}; cal.q = cal.q || []; d.head.appendChild(d.createElement("script")).src = A; cal.loaded = true; }
        if (ar[0] === L) {
          var api = function () { p(api, arguments); };
          var namespace = ar[1];
          api.q = api.q || [];
          if (typeof namespace === "string") { cal.ns[namespace] = cal.ns[namespace] || api; p(cal.ns[namespace], ar); p(cal, ["initNamespace", namespace]); }
          else p(cal, ar);
          return;
        }
        p(cal, ar);
      };
    })(window, "https://app.cal.com/embed/embed.js", "init");
    window.Cal("init", "waaw", { origin: "https://cal.com" });
    // black, like the site's dark cards, with the chosen day and the buttons in white; the
    // calendar and the times only, without cal.com's column describing the call
    window.Cal.ns.waaw("ui", {
      theme: "dark", hideEventTypeDetails: true, layout: "month_view",
      cssVarsPerTheme: { dark: { "cal-brand": "#f3f2ef", "cal-brand-text": "#0b0b0b", "cal-bg": "#121212", "cal-bg-muted": "#1a1a1a", "cal-bg-emphasis": "#262626", "cal-border": "#2a2a2a", "cal-border-subtle": "#222222" } }
    });
  };
  document.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a || a.href.indexOf(CAL_URL) !== 0) return;
    e.preventDefault();
    loadCal();
    var config = { layout: "month_view", theme: "dark" };
    var notes = new URL(a.href).searchParams.get("notes");
    if (notes) config.notes = notes;
    window.Cal.ns.waaw("modal", { calLink: CAL_LINK, config: config });
  });

  /* ---------- Current page in nav ---------- */
  var page = document.body.getAttribute("data-page");
  if (page) {
    $$('[data-nav="' + page + '"]').forEach(function (el) { el.setAttribute("aria-current", "page"); });
    // "Services" is not a page of its own: it is marked while one of its three pages is open
    $$("[data-nav-group]").forEach(function (el) {
      if ((" " + el.getAttribute("data-nav-group") + " ").indexOf(" " + page + " ") > -1) el.classList.add("is-current");
    });
  }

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

  /* ---------- Contact page: the brief form ---------- */
  // Sends the brief through Web3Forms, using the key on the form. With no key it opens the
  // visitor's own email app with the same details instead. A link can pre-fill it:
  // contact.html?need=Brand%20sprints picks that chip, ?service=... starts the message.
  var brief = $("[data-brief-form]");
  if (brief) {
    var chips = $$(".brief-chip", brief);
    var nameIn = $('[name="name"]', brief), emailIn = $('[name="email"]', brief), messageIn = $('[name="message"]', brief);
    var trap = $('[name="botcheck"]', brief);
    var briefError = $("[data-brief-error]", brief);
    var sendBtn = $('[type="submit"]', brief), sendLabel = $("[data-brief-label]", brief);
    var sentPanel = $("[data-brief-sent]");
    var sendText = sendLabel.textContent;

    chips.forEach(function (b) {
      b.addEventListener("click", function () { b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true")); });
    });
    var asked = new URLSearchParams(location.search);
    chips.forEach(function (b) { if (b.textContent === asked.get("need")) b.setAttribute("aria-pressed", "true"); });
    if (asked.get("service")) messageIn.value = "Interested in: " + asked.get("service") + ".\n\n";

    var complain = function (msg, field) {
      briefError.textContent = msg || "";
      briefError.hidden = !msg;
      [nameIn, emailIn].forEach(function (el) { el.setAttribute("aria-invalid", String(el === field)); });
      if (field) field.focus();
    };
    [nameIn, emailIn].forEach(function (el) {
      el.addEventListener("input", function () { if (el.getAttribute("aria-invalid") === "true") complain(""); });
    });

    brief.addEventListener("submit", function (e) {
      e.preventDefault();
      var name = nameIn.value.trim(), email = emailIn.value.trim(), message = messageIn.value.trim();
      if (!name) return complain("Could you add your name and email, please?", nameIn);
      if (!email) return complain("Could you add your name and email, please?", emailIn);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return complain("That email doesn’t look quite right. Could you check it?", emailIn);
      complain("");
      var needs = chips.filter(function (b) { return b.getAttribute("aria-pressed") === "true"; }).map(function (b) { return b.textContent; });
      var key = brief.getAttribute("data-web3forms-key");
      if (!key) {
        var body = ["Name: " + name, "Email: " + email, "What do you need: " + (needs.join(", ") || "Not sure yet"), "", message].join("\n");
        location.href = "mailto:" + EMAIL + "?subject=" + encodeURIComponent("Project brief from " + name) + "&body=" + encodeURIComponent(body);
        return;
      }
      sendBtn.disabled = true;
      sendBtn.setAttribute("aria-busy", "true");
      sendLabel.textContent = "Sending…";
      fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          access_key: key, subject: "New project brief from " + name, from_name: "WAAW Design website",
          name: name, email: email, services: needs.join(", ") || "Not sure yet", message: message || "No message", botcheck: trap.checked,
        }),
      })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (!d.success) throw new Error(d.message);
          brief.hidden = true;
          sentPanel.hidden = false;
          sentPanel.focus();
        })
        .catch(function () { complain("Sorry, that didn’t go through. Please try again, or email us at " + EMAIL + "."); })
        .then(function () { sendBtn.disabled = false; sendBtn.removeAttribute("aria-busy"); sendLabel.textContent = sendText; });
    });
  }

  /* ---------- Careers: the application form ---------- */
  // One form for every role, at the foot of careers.html. It offers each open role (read
  // from the role titles on the page) and "Open application"; an "Apply for this role"
  // button scrolls here with its role picked. It is sent from inside the page to Web3Forms
  // (the key on the form, the contact form's), which emails it to hello@waaw.design, and to
  // the studio's Google Sheet as a new row (the address on the form, data-sheet-url); then
  // the thank-you shows. If both sends fail, the form says so and gives the email address,
  // so nobody is left on an error page. With a CV attached (a PDF, up to 10 MB) the whole
  // application goes to the sheet's script instead, which emails it to the studio with the
  // PDF attached and adds the row. This script checks the fields first: a role, a name, a
  // good email, and a CV or a portfolio link, or both.
  var apply = $("[data-apply-form]");
  if (apply) {
    var applySent = $("[data-apply-sent]");
    // scroll to the section's eyebrow, not its top, so the heading and the whole form fit the
    // screen; a phone has no room for the heading too, so there it scrolls to the form itself
    var applyTop = (window.matchMedia("(max-width: 520px)").matches && $(".apply-card")) || $("#apply .eyebrow") || $("#apply");

    var roleBox = $("[data-apply-roles]", apply), roleIn = $('[name="role"]', apply);
    var roleNames = $$(".role-title").map(function (el) { return el.textContent.trim(); });
    roleNames.push("Open application");
    var roleChips = roleNames.map(function (n) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "brief-chip"; b.textContent = n;
      b.setAttribute("aria-pressed", "false");
      roleBox.appendChild(b);
      return b;
    });
    var aName = $('[name="name"]', apply), aEmail = $('[name="email"]', apply);
    var aLink = $('[name="portfolio"]', apply), aNote = $('[name="message"]', apply);
    var aFile = $('[name="cvfile"]', apply), aDrop = $("[data-apply-drop]", apply);
    var aFileName = $("[data-apply-file-name]", apply), aFileHint = $("[data-apply-file-hint]", apply), aClear = $("[data-apply-file-clear]", apply);
    var aTrap = $('[name="botcheck"]', apply);
    var aError = $("[data-apply-error]", apply), aBtn = $('[type="submit"]', apply), aLabel = $("[data-apply-label]", apply);
    var aText = aLabel.textContent;
    var fileText = aFileName.textContent, hintText = aFileHint.textContent;
    var MAX = 10 * 1024 * 1024;

    var aComplain = function (msg, field) {
      aError.textContent = msg || "";
      aError.hidden = !msg;
      [aName, aEmail, aLink, aDrop].forEach(function (el) { el.setAttribute("aria-invalid", String(el === field)); });
      if (field === aDrop) aFile.focus();
      else if (field) field.focus();
    };
    var pickRole = function (n) {
      roleChips.forEach(function (b) { b.setAttribute("aria-pressed", String(b.textContent === n)); });
      roleIn.value = n;
      if (aError.getAttribute("data-about") === "role") { aComplain(""); aError.removeAttribute("data-about"); }
    };
    roleChips.forEach(function (b) { b.addEventListener("click", function () { pickRole(b.textContent); }); });
    if (roleNames.length === 1) pickRole("Open application");
    $$(".role-apply").forEach(function (a) {
      var role = a.closest(".role"), title = role && $(".role-title", role);
      if (!title) return;
      a.setAttribute("href", "#apply");
      a.addEventListener("click", function (e) {
        e.preventDefault();
        apply.hidden = false; applySent.hidden = true;
        pickRole(title.textContent.trim());
        applyTop.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
        window.setTimeout(function () { aName.focus({ preventScroll: true }); }, reduceMotion ? 0 : 700);
      });
    });
    [aName, aEmail, aLink].forEach(function (el) {
      el.addEventListener("input", function () { if (el.getAttribute("aria-invalid") === "true") aComplain(""); });
    });

    // The CV: show the chosen file's name and size; anything but a PDF under 10 MB is refused.
    var size = function (b) { return b < 1024 * 1024 ? Math.max(1, Math.round(b / 1024)) + " KB" : (b / 1024 / 1024).toFixed(1) + " MB"; };
    var clearFile = function () {
      aFile.value = "";
      aDrop.classList.remove("has-file");
      aFileName.textContent = fileText; aFileHint.textContent = hintText;
      aClear.hidden = true;
    };
    var showFile = function () {
      var f = aFile.files && aFile.files[0];
      if (!f) { clearFile(); return; }
      var isPdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name);
      if (!isPdf) { clearFile(); aComplain("Please attach your CV as a PDF.", aDrop); return; }
      if (f.size > MAX) { clearFile(); aComplain("That PDF is over 10 MB. Could you send a smaller one, or a link instead?", aDrop); return; }
      aDrop.classList.add("has-file");
      aFileName.textContent = f.name; aFileHint.textContent = size(f.size);
      aClear.hidden = false;
      if (aDrop.getAttribute("aria-invalid") === "true") aComplain("");
    };
    aFile.addEventListener("change", showFile);
    aClear.addEventListener("click", function () { clearFile(); aFile.focus(); });
    // A PDF dropped anywhere on the form is taken as the CV: the button lights up while a
    // file is over the form, and a near miss never makes the browser open the file instead
    // (which would lose what was typed).
    var carriesFile = function (e) { var t = e.dataTransfer && e.dataTransfer.types; return !!t && Array.prototype.indexOf.call(t, "Files") > -1; };
    var over = function (on) {
      aDrop.classList.toggle("is-over", on);
      if (!aDrop.classList.contains("has-file")) aFileName.textContent = on ? "Drop to attach" : fileText;
    };
    ["dragenter", "dragover"].forEach(function (t) {
      apply.addEventListener(t, function (e) { if (!carriesFile(e)) return; e.preventDefault(); over(true); });
    });
    apply.addEventListener("dragleave", function (e) { if (!apply.contains(e.relatedTarget)) over(false); });
    apply.addEventListener("drop", function (e) {
      if (!carriesFile(e)) return;
      e.preventDefault();
      over(false);
      if (!e.dataTransfer.files.length) return;
      try { aFile.files = e.dataTransfer.files; } catch (err) { return; }
      showFile();
    });
    // The PDF as text (base64), which is how it travels to the sheet's script.
    var asBase64 = function (f) {
      return new Promise(function (done, fail) {
        var r = new FileReader();
        r.onload = function () { done(String(r.result).replace(/^data:[^,]*,/, "")); };
        r.onerror = function () { fail(r.error || new Error("read")); };
        r.readAsDataURL(f);
      });
    };

    // A link as typed ("behance.net/me") becomes one that opens from the email.
    var asLink = function (v) {
      v = v.trim();
      return v && !/^[a-z][a-z0-9+.-]*:\/\//i.test(v) ? "https://" + v : v;
    };
    var linkOk = function (v) { return /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(v); };

    apply.addEventListener("submit", function (e) {
      e.preventDefault();
      var role = roleIn.value;
      var name = aName.value.trim(), email = aEmail.value.trim();
      var work = asLink(aLink.value), note = aNote.value.trim();
      var file = (aFile.files && aFile.files[0]) || null;
      if (!role) { aComplain("Which role are you applying for?"); aError.setAttribute("data-about", "role"); roleChips[0].focus(); return; }
      if (!name) return aComplain("Could you add your name and email, please?", aName);
      if (!email) return aComplain("Could you add your name and email, please?", aEmail);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return aComplain("That email doesn’t look quite right. Could you check it?", aEmail);
      if (!file && !work) return aComplain("Could you attach your CV, or add a link to your work?", aDrop);
      if (work && !linkOk(work)) return aComplain("That link doesn’t look quite right. Could you check it?", aLink);
      aComplain("");
      var subject = (role === "Open application" ? "Open application" : "Application: " + role) + " from " + name;
      var key = apply.getAttribute("data-web3forms-key");
      var sheetUrl = apply.getAttribute("data-sheet-url");
      if (!key) {
        var body = ["Role: " + role, "Name: " + name, "Email: " + email, "Portfolio: " + (work || "Not given"), "", note].join("\n");
        location.href = "mailto:" + EMAIL + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
        return;
      }
      aBtn.disabled = true;
      aBtn.setAttribute("aria-busy", "true");
      aLabel.textContent = file && sheetUrl ? "Uploading your CV…" : "Sending…";

      // The email, through Web3Forms. It cannot carry a file, so "cv" is words or a link.
      var mail = function (cv) {
        return fetch("https://api.web3forms.com/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            access_key: key, subject: subject, from_name: "WAAW Design website",
            role: role, name: name, email: email, cv: cv, portfolio: work || "Not given", message: note || "No message", botcheck: aTrap.checked,
          }),
        })
          .then(function (r) { return r.json(); })
          .then(function (d) { if (!d.success) throw new Error(d.message); });
      };
      // The sheet's script (a small Google Apps Script; its code is kept in
      // _dev/careers-sheet/). text/plain keeps this a "simple" request: Apps Script answers
      // no preflight. With a PDF in it the request is too big for "keepalive".
      var sheet = function (pdf) {
        var data = {
          token: apply.getAttribute("data-sheet-token") || "", role: role, name: name, email: email,
          portfolio: work, message: note, page: location.host + location.pathname, botcheck: aTrap.checked,
        };
        if (pdf) data.file = { name: file.name, data: pdf };
        return fetch(sheetUrl, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          keepalive: !pdf,
          body: JSON.stringify(data),
        })
          .then(function (r) { return r.json(); })
          .then(function (d) { if (!d.ok) throw new Error(d.error); return d; });
      };
      var thanks = function () {
        apply.hidden = true;
        applySent.hidden = false;
        clearFile();
        applyTop.scrollIntoView({ block: "start" });
        applySent.focus({ preventScroll: true });
      };
      var done = function () { aBtn.disabled = false; aBtn.removeAttribute("aria-busy"); aLabel.textContent = aText; };

      if (file && sheetUrl) {
        // With a CV: everything goes to the script, which emails the application with the
        // PDF attached and adds the row. If its email fails, the script says no and the
        // applicant is told, so a CV is never dropped quietly.
        asBase64(file)
          .then(sheet)
          .then(thanks)
          .catch(function () { aComplain("Sorry, your CV didn’t upload. Please try again, or remove the file and add a link instead.", aDrop); })
          .then(done);
        return;
      }
      // Without a CV: two sends, side by side, the email and the row. Either one arriving
      // counts, so one service being down no longer loses an application. The email
      // normally answers first and the thank-you shows then; the row finishes in the
      // background.
      var mailed = mail(file ? "A PDF was chosen (" + file.name + ") but could not be sent. Please request it from the applicant." : "Not attached");
      var logged = sheetUrl ? sheet(null) : Promise.reject(new Error("no sheet"));
      logged.catch(function () {});
      mailed
        .catch(function () { return logged; })
        .then(thanks)
        .catch(function () { aComplain("Sorry, that didn’t go through. Please try again, or email us at " + EMAIL + "."); })
        .then(done);
    });
  }

  /* ---------- Contact page: the brief's steps ---------- */
  // Each numbered step becomes a blue tick once it is filled in (a need chosen; a name and a
  // good email; a few words about the project), the header counts them and its line fills,
  // and a field gets a small tick once it is good. "Not sure yet" and the three services
  // exclude each other.
  var briefForm = $("[data-brief-form]");
  if (briefForm) {
    var bSteps = $$("[data-step]", briefForm), bChips = $$(".brief-chip", briefForm), bCount = $("[data-brief-count]", briefForm);
    var bName = $('[name="name"]', briefForm), bEmail = $('[name="email"]', briefForm), bMsg = $('[name="message"]', briefForm);
    var bMark = function () {
      var nameOk = !!bName.value.trim(), emailOk = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(bEmail.value.trim());
      var done = [bChips.some(function (c) { return c.getAttribute("aria-pressed") === "true"; }), nameOk && emailOk, !!bMsg.value.trim()];
      var n = 0;
      bSteps.forEach(function (step, i) { step.classList.toggle("is-done", !!done[i]); if (done[i]) n++; });
      bName.parentNode.classList.toggle("is-ok", nameOk);
      bEmail.parentNode.classList.toggle("is-ok", emailOk);
      briefForm.style.setProperty("--done", n);
      if (bCount) bCount.textContent = n;
    };
    bChips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        if (chip.getAttribute("aria-pressed") !== "true") return;
        var unsure = chip.textContent.trim() === "Not sure yet";
        bChips.forEach(function (o) {
          if (o !== chip && (unsure || o.textContent.trim() === "Not sure yet")) o.setAttribute("aria-pressed", "false");
        });
      });
    });
    briefForm.addEventListener("input", bMark);
    briefForm.addEventListener("click", function () { window.setTimeout(bMark, 0); });
    bMark();
  }

  /* ---------- Copy email ---------- */
  $$("[data-copy]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var text = btn.getAttribute("data-copy") || EMAIL;
      var done = function () {
        var old = btn.textContent;
        btn.textContent = "Copied";
        window.setTimeout(function () { btn.textContent = old; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () {});
      }
    });
  });

  /* ---------- Email links copy ---------- */
  // A plain link to the studio's address (the footer, the menu, the contact list, the legal
  // page) copies the address instead of opening a mail app, and a small note says so. Links
  // that carry a subject (the careers "Apply" buttons) still open the mail app. If the
  // browser won't copy, the link opens the mail app as before.
  var toast;
  var say = function (msg) {
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "copy-toast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.classList.add("is-on");
    window.clearTimeout(say.t);
    say.t = window.setTimeout(function () { toast.classList.remove("is-on"); }, 1800);
  };
  var copyText = function (text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (ok, no) {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;opacity:0;top:0;left:0";
      document.body.appendChild(ta); ta.select();
      var good = false;
      try { good = document.execCommand("copy"); } catch (e) {}
      ta.remove();
      good ? ok() : no();
    });
  };
  $$('a[href^="mailto:"]').forEach(function (a) {
    var addr = a.getAttribute("href").slice(7);
    if (addr.indexOf("?") !== -1) return;
    a.setAttribute("title", "Copy email address");
    a.addEventListener("click", function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      copyText(addr).then(function () { say("Email copied: " + addr); }, function () { location.href = "mailto:" + addr; });
    });
  });

  /* ---------- Reveal on scroll ---------- */
  var revealEls = $$("[data-reveal]");
  if (!("IntersectionObserver" in window) || reduceMotion) {
    revealEls.forEach(function (el) { el.classList.add("is-in"); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-in");
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    // data-reveal="load" fades in with the hero on page load (its --d still sets the order),
    // instead of waiting to be in view: the homepage project strip. Two frames' wait, so it is
    // drawn hidden first and the fade runs, starting with the hero's.
    revealEls.forEach(function (el) {
      if (el.getAttribute("data-reveal") === "load") {
        requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add("is-in"); }); });
      } else io.observe(el);
    });
  }

  /* ---------- Count up ---------- */
  var counters = $$("[data-count]");
  function runCount(el) {
    var to = parseFloat(el.getAttribute("data-count"));
    var suffix = el.getAttribute("data-suffix") || "";
    if (reduceMotion) { el.textContent = to + suffix; return; }
    var start = null;
    var dur = 1400;
    function step(t) {
      if (!start) start = t;
      var p = Math.min(1, (t - start) / dur);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(to * eased) + suffix;
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  if (counters.length) {
    if (!("IntersectionObserver" in window)) {
      counters.forEach(runCount);
    } else {
      var cio = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) { runCount(entry.target); cio.unobserve(entry.target); }
        });
      }, { threshold: 0.6 });
      counters.forEach(function (el) { cio.observe(el); });
    }
  }

  /* ---------- Project strip: pins, then scrolls sideways ---------- */
  // The row holds in the middle of the screen while the page's scroll moves its cards
  // sideways, one pixel across for each pixel down, until the last card is in; then the
  // page carries on. It starts already running off both edges: the first card is pushed
  // part way off the left, by just enough that the slice of it still showing matches the
  // slice of the card cut off on the right (startOffset). The row glides after the scroll
  // rather than jumping with each wheel step (it closes the gap with an exponential ease,
  // so it never overshoots). People can also move it sideways themselves (see "Moving the
  // row by hand" below).
  var strip = $("[data-strip]");
  var stick = strip ? $(".strip-stick", strip) : null;
  var track = stick ? $(".strip-track", stick) : null;
  if (strip && stick && track) {
    var run = 0, start = 0, holdTop = 0, sx = 0, sLast = 0, sRaf = 0;
    var direct = false;   // true while a finger or the mouse is dragging the row: it follows exactly, with no glide
    var tiles = $$(".tile", track);
    // How far to push the row left before it starts: somewhere between a quarter and three
    // quarters of the first card, wherever the first card's visible slice best matches the
    // visible slice of the card cut by the right edge.
    var startOffset = function () {
      if (tiles.length < 2 || !run) return 0;
      var W = stick.clientWidth, first = tiles[0];
      var L0 = first.offsetLeft, w0 = first.offsetWidth;
      var best = 0, bestErr = Infinity;
      for (var o = Math.round(L0 + w0 * 0.25); o <= Math.round(L0 + w0 * 0.75); o += 2) {
        var right = o + W, showR = -1;
        for (var i = 1; i < tiles.length; i++) {
          var a = tiles[i].offsetLeft, b = a + tiles[i].offsetWidth;
          if (a < right && b > right) { showR = right - a; break; }
        }
        if (showR < 0) continue;            // the right edge falls in a gap between cards
        var err = Math.abs((L0 + w0 - o) - showR);
        if (err < bestErr) { bestErr = err; best = o; }
      }
      return Math.min(best, run);
    };
    var measure = function () {
      var h = stick.offsetHeight;
      run = Math.max(0, Math.round(track.scrollWidth - stick.clientWidth));
      start = startOffset();
      holdTop = Math.max(0, (window.innerHeight - h) / 2);
      strip.style.setProperty("--strip-h", h + "px");
      strip.style.setProperty("--strip-run", (run - start) + "px");
      strip.style.setProperty("--strip-top", holdTop.toFixed(1) + "px");
      strip.classList.add("is-pinned");
    };
    var goal = function () {
      var len = run - start;
      if (len <= 0) return -start;
      var p = (holdTop - strip.getBoundingClientRect().top) / len;
      return -(start + Math.min(1, Math.max(0, p)) * len);
    };
    var place = function () { track.style.transform = "translate3d(" + sx.toFixed(2) + "px,0,0)"; };
    var glide = function (now) {
      sRaf = 0;
      var dt = sLast ? Math.min(0.05, (now - sLast) / 1000) : 1 / 60;
      sLast = now;
      var g = goal();
      sx = (reduceMotion || direct) ? g : sx + (g - sx) * (1 - Math.exp(-dt * 9));
      if (Math.abs(g - sx) < 0.25) sx = g;
      place();
      if (sx !== g) sRaf = requestAnimationFrame(glide);
      else sLast = 0;
    };
    var kick = function () { if (!sRaf) sRaf = requestAnimationFrame(glide); };
    measure();
    sx = goal();
    place();
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", function () { measure(); kick(); });
    if (window.ResizeObserver) new ResizeObserver(function () { measure(); kick(); }).observe(track);
    // Tabbing to a card that is still off to the side scrolls the page to where that card
    // sits in the row, instead of letting the browser shift the row underneath us.
    track.addEventListener("focusin", function (e) {
      var tile = e.target.closest && e.target.closest(".tile");
      stick.scrollLeft = 0;
      if (!tile || !run) return;
      var want = Math.min(run, Math.max(start, tile.offsetLeft - (stick.clientWidth - tile.offsetWidth) / 2));
      var y = window.scrollY + strip.getBoundingClientRect().top - holdTop + (want - start);
      window.scrollTo({ top: y, behavior: reduceMotion ? "auto" : "smooth" });
    });

    // Moving the row by hand. Its place is always worked out from the page's scroll, so a
    // sideways swipe on a trackpad, a drag with the mouse and a finger drag on a phone all
    // do the same thing: scroll the page by that many pixels. They only act between the
    // row's first and last card. Before the row holds, the page comes up to where it holds;
    // at either end nothing more happens, so a sideways swipe never runs the page on past
    // the row.
    var nudge = function (d) {
      var len = run - start;
      if (len <= 0 || !d) return false;
      var y = window.scrollY;
      var y0 = y + strip.getBoundingClientRect().top - holdTop;   // the page position where the row starts to move
      var y1 = y0 + len;                                          // and the one where its last card is in
      var to = d > 0 ? Math.min(y + d, Math.max(y1, y)) : Math.max(y + d, Math.min(y0, y));
      if (Math.abs(to - y) < 0.5) return false;
      if (window.WAAWSmooth) window.WAAWSmooth.stop();            // a page glide in progress would pull it back
      window.scrollTo({ top: to, left: window.scrollX, behavior: "instant" });
      return true;
    };
    var drag = null, flingRaf = 0, eatClick = false;
    var stopFling = function () {
      if (flingRaf) cancelAnimationFrame(flingRaf);
      flingRaf = 0;
      if (!drag || !drag.on) direct = false;
    };
    // After a flick the row carries on and slows to a stop (v is in pixels per millisecond).
    var fling = function (v) {
      var t0 = 0;
      var step = function (now) {
        var dt = t0 ? Math.min(50, now - t0) : 16;
        t0 = now;
        var moved = nudge(v * dt);
        v *= Math.exp(-dt / 320);
        if (moved && Math.abs(v) > 0.03) flingRaf = requestAnimationFrame(step);
        else { flingRaf = 0; direct = false; }
      };
      flingRaf = requestAnimationFrame(step);
    };
    // Trackpad or wheel, sideways: up and down is left to the page. Taking the sideways
    // swipe here also keeps it from turning into the browser's "back".
    stick.addEventListener("wheel", function (e) {
      if (e.ctrlKey) return;
      var dx = e.deltaX, dy = e.deltaY;
      if (e.deltaMode === 1) { dx *= 16; dy *= 16; }
      if (!dx || Math.abs(dx) <= Math.abs(dy)) return;
      e.preventDefault();
      stopFling();
      nudge(dx);
    }, { passive: false });
    // Mouse or finger: once the pointer has clearly moved sideways it is a drag, and the row
    // follows it. On a touch screen an up-and-down swipe never gets here: the browser scrolls
    // the page itself (touch-action: pan-y on .strip-stick) and cancels the pointer.
    stick.addEventListener("pointerdown", function (e) {
      if (!e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
      stopFling();
      eatClick = false;
      drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, t: e.timeStamp, v: 0, on: false };
    });
    stick.addEventListener("pointermove", function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.on) {
        var ax = Math.abs(e.clientX - drag.x0), ay = Math.abs(e.clientY - drag.y0);
        if (ax < 6 || ax <= ay) return;
        drag.on = true;
        direct = true;
        strip.classList.add("is-dragging");
        try { stick.setPointerCapture(drag.id); } catch (err) {}
        drag.x = e.clientX;       // start counting from here, so the row doesn't jump by the first few pixels
        drag.t = e.timeStamp;
        return;
      }
      var d = drag.x - e.clientX, dt = Math.max(1, e.timeStamp - drag.t);
      drag.v = drag.v * 0.6 + (d / dt) * 0.4;   // a smoothed speed, for the flick
      drag.x = e.clientX;
      drag.t = e.timeStamp;
      nudge(d);
    });
    var endDrag = function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var d = drag;
      drag = null;
      if (!d.on) return;
      strip.classList.remove("is-dragging");
      try { stick.releasePointerCapture(d.id); } catch (err) {}
      // letting go over a card must not open its case study
      eatClick = true;
      window.setTimeout(function () { eatClick = false; }, 400);
      if (e.type === "pointerup" && !reduceMotion && Math.abs(d.v) > 0.2 && e.timeStamp - d.t < 90) fling(d.v);
      else direct = false;
    };
    stick.addEventListener("pointerup", endDrag);
    stick.addEventListener("pointercancel", endDrag);
    stick.addEventListener("click", function (e) {
      if (!eatClick) return;
      eatClick = false;
      e.preventDefault();
      e.stopPropagation();
    }, true);
    // a mouse drag on a card would otherwise pick up the picture or the link
    stick.addEventListener("dragstart", function (e) { e.preventDefault(); });
  }

  /* ---------- Case study cover ---------- */
  // As the page scrolls away from the full-screen cover, the image drifts down a little and
  // dims (CSS reads --cs-p, 0 at the top to 1 once the cover has left the screen).
  var csIntro = $("[data-cs-intro]");
  if (csIntro && !reduceMotion) {
    var csTick = false;
    var csPaint = function () {
      csTick = false;
      var h = csIntro.offsetHeight || 1;
      var p = Math.min(1, Math.max(0, window.scrollY / h));
      csIntro.style.setProperty("--cs-p", p.toFixed(3));
    };
    window.addEventListener("scroll", function () { if (!csTick) { csTick = true; requestAnimationFrame(csPaint); } }, { passive: true });
    csPaint();
  }

  /* ---------- Videos play only when visible ---------- */
  var videos = $$("video[data-autoplay]");
  if (videos.length && "IntersectionObserver" in window) {
    var vio = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var v = entry.target;
        if (entry.isIntersecting && !reduceMotion) {
          var p = v.play();
          if (p && p.catch) p.catch(function () {});
        } else {
          v.pause();
        }
      });
    }, { threshold: 0.2 });
    videos.forEach(function (v) { vio.observe(v); });
  }

  /* ---------- Dubai clock + weather ---------- */
  var timeEls = $$("[data-dubai-time]");
  var fmt;
  try {
    fmt = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Dubai" });
  } catch (err) { fmt = null; }

  function dubaiHour() {
    try {
      return parseInt(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: "Asia/Dubai" }).format(new Date()), 10) % 24;
    } catch (err) { return 12; }
  }

  function tickClock() {
    if (!fmt) return;
    var t = fmt.format(new Date());
    timeEls.forEach(function (el) { el.textContent = t; });
  }
  if (timeEls.length) {
    tickClock();
    window.setInterval(tickClock, 20000);
  }

  var moodEl = $("[data-mood]");
  var weatherEl = $("[data-weather]");
  var tempWrap = $("[data-temp-wrap]");
  var tempEl = $("[data-temp]");

  function setMood(prefix) {
    if (!moodEl) return;
    var h = dubaiHour();
    var mood = h >= 1 && h < 7 ? "probably still rendering" : "probably rendering";
    if (prefix) {
      weatherEl.textContent = prefix + ", ";
      moodEl.textContent = mood;
    } else {
      weatherEl.textContent = "";
      moodEl.textContent = mood.charAt(0).toUpperCase() + mood.slice(1);
    }
  }

  function describe(code) {
    if (code === 0) return "Clear";
    if (code <= 2) return "Mostly clear";
    if (code === 3) return "Cloudy";
    if (code === 45 || code === 48) return "Hazy";
    if (code >= 51 && code <= 67) return "Rainy";
    if (code >= 80 && code <= 82) return "Showers";
    if (code >= 95) return "Stormy";
    return "Warm";
  }

  if (moodEl || tempEl) {
    setMood("");
    if ("fetch" in window && "AbortController" in window) {
      var ctrl = new AbortController();
      var timer = window.setTimeout(function () { ctrl.abort(); }, 4000);
      fetch("https://api.open-meteo.com/v1/forecast?latitude=25.2048&longitude=55.2708&current=temperature_2m,weather_code", { signal: ctrl.signal })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
          window.clearTimeout(timer);
          if (!data || !data.current) return;
          var temp = Math.round(data.current.temperature_2m);
          if (tempEl && tempWrap && isFinite(temp)) {
            tempEl.textContent = temp + "°";
            tempWrap.hidden = false;
          }
          setMood(describe(data.current.weather_code));
        })
        .catch(function () {});
    }
  }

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

  /* ---------- Archive filters (Work page) ---------- */
  var filterBtns = $$("[data-filter]");
  var shots = $$("[data-project]");
  var emptyNote = $("[data-archive-empty]");
  filterBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var f = btn.getAttribute("data-filter");
      filterBtns.forEach(function (b) { b.setAttribute("aria-pressed", String(b === btn)); });
      var shown = 0;
      shots.forEach(function (s) {
        var match = f === "all" || s.getAttribute("data-project") === f;
        s.hidden = !match;
        if (match) shown++;
      });
      if (emptyNote) emptyNote.hidden = shown > 0;
    });
  });

  /* ---------- Number circles: a liquid blue dot field on hover ---------- */
  // Blue pours into the circle from where the pointer enters and drains back out where it
  // leaves. Inside, a field of white dots flows like a liquid: the field is slowly warped,
  // every dot drifts off its grid point, and the pointer parts them, drags a soft wake and
  // sends out gentle ripples. Everything moves continuously, so nothing flickers:
  //   - each dot's size follows the field smoothly (no swapping of shapes),
  //   - the pour, the pointer, its speed, the pour's centre and the edge's wobble all ease
  //     towards their targets on critically damped springs, so a move can be interrupted
  //     at any moment and carries on from where it is,
  //   - all dots go out in a single fill, so a frame stays cheap.
  // Mouse and pen: hover. Touch: tap to light a circle.
  var stats = $$(".stat");
  if (stats.length) {
    var hash2 = function (x, y, s) {
      var h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
    };
    var vnoise = function (x, y, s) {
      var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      var a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
    var terrain = function (x, y, s) {
      return vnoise(x, y, s) * 0.6 + vnoise(x * 2.1, y * 2.1, s + 7) * 0.28 + vnoise(x * 4.3, y * 4.3, s + 13) * 0.12;
    };
    var smooth = function (a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    // ease a value towards its target: frame-rate independent
    var ease = function (rate, dt) { return 1 - Math.exp(-rate * dt); };
    var TAU = Math.PI * 2;

    stats.forEach(function (stat, n) {
      var fill = document.createElement("span");
      fill.className = "stat-fill";
      fill.setAttribute("aria-hidden", "true");
      var cv = document.createElement("canvas");
      fill.appendChild(cv);
      stat.insertBefore(fill, stat.firstChild);
      var g = cv.getContext("2d");

      var size = 0, cell = 9, cols = 0, fill = "#1500b0", deep = [21, 0, 176], seed = 11 + n * 17;
      var tb = { x: 0.5, y: 0.5, w: 0.3, h: 0.18 };              // where the words sit (centre and half size, 0 to 1)
      var raf = 0, last = 0, time = 0, lit = false, lastType = "mouse";
      var cx = 0.5, cy = 0.5, ocx = 0.5, ocy = 0.5;              // the pour's centre, and where it is heading
      var R = 0, Rv = 0;                                         // the pour: radius in px and its speed
      var wob = 0;                                               // how much the liquid's edge wobbles
      var mx = 0.5, my = 0.5, tx = 0.5, ty = 0.5, vx = 0, vy = 0; // the pointer, smoothed, and its speed

      var setup = function () {
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        size = stat.clientWidth;
        cv.width = Math.round(size * dpr);
        cv.height = Math.round(size * dpr);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        cell = size < 180 ? 8 : 9;
        cols = Math.ceil(size / cell);
        paint();
        textBox();
      };
      // the box around the number and label, padded a little, as fractions of the circle
      var numEl = $(".stat-num", stat), labelEl = $(".stat-label", stat);
      var textBox = function () {
        if (!numEl) return;
        var sb = stat.getBoundingClientRect(), nb = numEl.getBoundingClientRect();
        var lb = labelEl ? labelEl.getBoundingClientRect() : nb;
        if (!sb.width) return;
        var l = Math.min(nb.left, lb.left), r = Math.max(nb.right, lb.right), t = nb.top, b = lb.bottom;
        var pad = sb.width * 0.05;
        tb.x = ((l + r) / 2 - sb.left) / sb.width;
        tb.y = ((t + b) / 2 - sb.top) / sb.height;
        tb.w = ((r - l) / 2 + pad) / sb.width;
        tb.h = ((b - t) / 2 + pad) / sb.height;
      };
      // the liquid is brand-blue glass: a gradient from light blue at the top left to the
      // logo's deep blue at the bottom right (the --sg-* colours on .stat, lifted a little in
      // the dark theme); read again at each pour, so a theme switch is picked up
      var paint = function () {
        var cs = getComputedStyle(stat);
        var grad = g.createLinearGradient(0, 0, size, size);
        grad.addColorStop(0, cs.getPropertyValue("--sg-1").trim() || "#7a6cff");
        grad.addColorStop(0.46, cs.getPropertyValue("--sg-2").trim() || "#3a28ea");
        var d3 = cs.getPropertyValue("--sg-3").trim() || "#1500b0";
        grad.addColorStop(1, d3);
        fill = grad;
        var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(d3);
        if (m) deep = [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
      };

      // The liquid's edge: a circle whose outline breathes a little while the pour moves.
      var edge = function () {
        var p = new Path2D(), steps = 96, ox = cx * size, oy = cy * size;
        for (var s = 0; s <= steps; s++) {
          var a = (s / steps) * TAU;
          var r = R * (1 + wob * (0.6 * Math.sin(3 * a + time * 1.6) + 0.4 * Math.sin(5 * a - time * 2.1)));
          var x = ox + Math.cos(a) * r, y = oy + Math.sin(a) * r;
          if (s) p.lineTo(x, y); else p.moveTo(x, y);
        }
        p.closePath();
        return p;
      };

      // how far the blue has reached over the number and label (0 to 1), for the text colour
      var litNow = -1;
      var setLit = function () {
        var d = Math.sqrt((cx - 0.5) * (cx - 0.5) + (cy - 0.5) * (cy - 0.5)) * size;
        var v = R < 0.5 ? 0 : smooth(d - size * 0.1, d + size * 0.2, R);
        if (Math.abs(v - litNow) > 0.004 || (v === 0) !== (litNow === 0)) {
          litNow = v;
          stat.style.setProperty("--lit", v.toFixed(3));
        }
      };

      var draw = function () {
        setLit();
        g.clearRect(0, 0, size, size);
        if (R < 0.5) return;
        var shape = edge();
        g.save();
        g.fillStyle = fill;
        g.fill(shape);
        g.clip(shape);

        // a soft pool of the deepest blue under the words, so the white text sits on calm glass
        var px = tb.x * size, py = tb.y * size, pr = Math.max(tb.w, tb.h) * size * 1.5;
        var pool = g.createRadialGradient(px, py, 0, px, py, pr);
        var dc = deep[0] + "," + deep[1] + "," + deep[2];
        pool.addColorStop(0, "rgba(" + dc + ",0.5)");
        pool.addColorStop(0.55, "rgba(" + dc + ",0.28)");
        pool.addColorStop(1, "rgba(" + dc + ",0)");
        g.fillStyle = pool;
        g.fillRect(0, 0, size, size);

        var t = time, drift = t * 0.06;
        var speed = Math.min(1.2, Math.sqrt(vx * vx + vy * vy));
        var rMin = cell * 0.05, rMax = cell * 0.22;   // small dots: a texture on the glass, not a pattern
        g.beginPath();
        for (var j = 0; j < cols; j++) {
          for (var i = 0; i < cols; i++) {
            var nx = (i + 0.5) / cols, ny = (j + 0.5) / cols;
            var ex = nx - 0.5, ey = ny - 0.5;
            if (ex * ex + ey * ey > 0.235) continue;
            var dx = nx - mx, dy = ny - my, dist = Math.sqrt(dx * dx + dy * dy) + 1e-4;
            var near = Math.max(0, 1 - dist / 0.36);
            var push = Math.exp(-(dist * dist) / 0.022);

            // the field, slowly warped so the shapes swirl and morph
            var wx = (vnoise(nx * 2.2, ny * 2.2 + t * 0.13, seed + 21) - 0.5) * 0.55;
            var wy = (vnoise(nx * 2.2 + 5, ny * 2.2 - t * 0.11, seed + 29) - 0.5) * 0.55;
            var v = terrain(nx * 3.2 + wx + drift, ny * 3.2 + wy - drift * 0.6, seed) + near * near * 0.42 - 0.47;
            v += 0.07 * Math.sin(dist * 24 - t * 3.6) * Math.exp(-dist * 5) * (0.35 + speed * 0.8); // ripples

            // each dot drifts off its grid point, parts around the pointer and follows its wake
            var ox = (vnoise(i * 0.21, j * 0.21 + t * 0.32, seed + 3) - 0.5) * cell * 1.0;
            var oy = (vnoise(i * 0.21 + 7, j * 0.21 - t * 0.28, seed + 5) - 0.5) * cell * 1.0;
            ox += (dx / dist) * push * cell * 1.4 + vx * push * cell * 1.8;
            oy += (dy / dist) * push * cell * 1.4 + vy * push * cell * 1.8;
            var x = (i + 0.5) * cell + ox, y = (j + 0.5) * cell + oy;

            // no dots behind the words: inside the box around the number and label (a rounded
            // rectangle, measured from the text) they fade right out, with a soft edge around it
            var qx = (x / size - tb.x) / tb.w, qy = (y / size - tb.y) / tb.h;
            var q = Math.sqrt(Math.sqrt(qx * qx * qx * qx + qy * qy * qy * qy));
            var calm = 1 - smooth(0.85, 1.4, q);
            if (calm > 0.985) continue;
            var r = (rMin + (rMax - rMin) * smooth(-0.12, 0.42, v)) * (1 - calm);
            g.moveTo(x + r, y);
            g.arc(x, y, r, 0, TAU);
          }
        }
        g.fillStyle = "#ffffff";
        g.globalAlpha = 0.2;   // very faint (was 0.8 until 5 December 2026): the blue leads, the dots only shimmer
        g.fill();
        g.restore();
        g.globalAlpha = 1;
      };

      var loop = function (now) {
        raf = 0;
        var dt = last ? Math.min(1 / 30, (now - last) / 1000) : 1 / 60;
        last = now;
        time += dt;

        // the pointer glides; its speed is smoothed so the wake never jitters
        var pmx = mx, pmy = my;
        mx += (tx - mx) * ease(8, dt);
        my += (ty - my) * ease(8, dt);
        vx += ((mx - pmx) / dt - vx) * ease(3.5, dt);
        vy += ((my - pmy) / dt - vy) * ease(3.5, dt);

        // the pour's centre slides to its new point instead of jumping
        cx += (ocx - cx) * ease(10, dt);
        cy += (ocy - cy) * ease(10, dt);

        // the pour: a critically damped spring, so it fills and drains in one clean,
        // unhurried motion and can turn round at any moment without a bounce
        var k = lit ? 26 : 34, target = lit ? size * 1.55 : 0;
        Rv += (k * (target - R) - 2 * Math.sqrt(k) * Rv) * dt;
        R += Rv * dt;
        if (R < 0) { R = 0; Rv = 0; }

        // the edge wobbles only while the pour is moving, and eases in and out of it
        var wobTarget = Math.min(0.05, Math.abs(Rv) / (size * 14)) + 0.008;
        wob += (wobTarget - wob) * ease(6, dt);

        draw();
        if (lit || R > 0.5) raf = requestAnimationFrame(loop);
        else { last = 0; vx = vy = 0; wob = 0; R = 0; setLit(); g.clearRect(0, 0, size, size); }
      };

      var light = function (on, e) {
        if (size !== stat.clientWidth) setup();
        else if (on && R < 1) { paint(); textBox(); }
        if (e && e.clientX !== undefined) {
          var r = stat.getBoundingClientRect();
          var fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
          ocx = fx; ocy = fy; tx = fx; ty = fy;
          if (R < 1) { cx = fx; cy = fy; }                     // a fresh pour starts right at the pointer
          if (on && R < 1) { mx = fx; my = fy; vx = 0; vy = 0; }
        }
        lit = on;
        stat.classList.toggle("is-lit", on);
        if (reduceMotion) {
          R = on ? size * 1.55 : 0;
          cx = ocx; cy = ocy; time = 2;
          draw();
          return;
        }
        if (!raf) { last = 0; raf = requestAnimationFrame(loop); }
      };
      stat._light = light;

      stat.addEventListener("pointerdown", function (e) { lastType = e.pointerType; });
      stat.addEventListener("pointerenter", function (e) { if (e.pointerType !== "touch") light(true, e); });
      stat.addEventListener("pointerleave", function (e) { if (e.pointerType !== "touch") light(false, e); });
      stat.addEventListener("pointermove", function (e) {
        if (!lit || e.pointerType === "touch") return;
        var r = stat.getBoundingClientRect();
        tx = (e.clientX - r.left) / r.width;
        ty = (e.clientY - r.top) / r.height;
      });
      stat.addEventListener("click", function (e) {
        if (lastType !== "touch") return;
        var was = lit;
        stats.forEach(function (other) { if (other !== stat && other._light) other._light(false); });
        light(!was, e);
      });
      window.addEventListener("resize", function () { if (size && size !== stat.clientWidth) { setup(); if (!raf) draw(); } });
    });
  }

  /* ---------- Work covers: play the site recording on hover ---------- */
  $$("[data-hover-play]").forEach(function (video) {
    var card = video.closest(".work-card");
    if (!card || reduceMotion) return;
    card.addEventListener("pointerenter", function (e) {
      if (e.pointerType === "touch") return;
      video.preload = "auto";
      var started = video.play();
      if (started && started.then) started.then(function () { card.classList.add("is-playing"); }, function () {});
      else card.classList.add("is-playing");
    });
    card.addEventListener("pointerleave", function () {
      card.classList.remove("is-playing");
      window.setTimeout(function () {
        if (!card.classList.contains("is-playing")) { video.pause(); video.currentTime = 0; }
      }, 500);
    });
  });

  /* ---------- How we use AI: the dotted dunes ---------- */
  // The AI card's picture is the team card's pen drawing, printed as dots. This reads the
  // three ridge lines from that drawing, shades the ground under each one, and prints the
  // shading with an ordered dither, so the two cards always show the same landscape.
  $$("[data-dither]").forEach(function (canvas) {
    var ctx = canvas.getContext && canvas.getContext("2d");
    var lines = $$("[data-ridge]");
    if (!ctx || !lines.length || typeof Path2D !== "function") return;
    var VW = 560, VH = 250;   // the drawing's own size
    var CELL = 2;             // one dot, in CSS pixels
    var BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
      3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
    var frame = canvas.parentNode;
    var cols = 0, rows = 0, px = 1, field = null, shown = false;

    // How dark each dot's place is, 0 to 1.
    function build() {
      var w = frame.clientWidth, h = frame.clientHeight;
      if (!w || !h) return false;
      cols = Math.ceil(w / CELL);
      rows = Math.ceil(h / CELL);
      px = Math.max(1, Math.round(CELL * Math.min(window.devicePixelRatio || 1, 3)));
      canvas.width = cols * px;
      canvas.height = rows * px;
      // a whole number of dots, never stretched: the frame crops the last part-dot
      canvas.style.width = cols * CELL + "px";
      canvas.style.height = rows * CELL + "px";
      var off = document.createElement("canvas");
      off.width = cols;
      off.height = rows;
      var o = off.getContext("2d");
      // where each ridge sits in every column of dots, nearest ridge first
      var layers = lines.map(function (el) {
        o.setTransform(1, 0, 0, 1, 0, 0);
        o.clearRect(0, 0, cols, rows);
        o.setTransform(cols / VW, 0, 0, rows / VH, 0, 0);
        o.fill(new Path2D(el.getAttribute("d") + "Z"));
        var a = o.getImageData(0, 0, cols, rows).data, top = [];
        for (var x = 0; x < cols; x++) {
          var y = 0;
          while (y < rows && a[(y * cols + x) * 4 + 3] < 128) y++;
          top.push(y);
        }
        var spec = (el.getAttribute("data-ridge") || "").split(" ");
        return { top: top, dark: parseFloat(spec[0]) || 0.5, deep: (parseFloat(spec[1]) || 120) * rows / VH };
      }).reverse();
      field = new Float32Array(cols * rows);
      for (var y = 0; y < rows; y++) {
        for (var x = 0; x < cols; x++) {
          var v = -1;
          for (var i = 0; i < layers.length && v < 0; i++) {
            var d = (y - layers[i].top[x]) / layers[i].deep;
            if (d >= 0) v = d < 1 ? layers[i].dark * Math.pow(1 - d, 1.35) * (0.8 + 0.4 * grain(x * 0.09, y * 0.13)) : 0;
          }
          if (v < 0) {
            // open sky: a faint glow behind the tallest crest
            var dx = (x * VW / cols - 250) / 130, dy = (y * VH / rows - 62) / 54, far = Math.sqrt(dx * dx + dy * dy);
            v = far < 1 ? 0.16 * (1 - far) * (1 - far) : 0;
          }
          field[y * cols + x] = v;
        }
      }
      return true;
    }

    // Soft, repeatable unevenness, so the shading isn't perfectly smooth.
    function speck(x, y) { var n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); }
    function grain(x, y) {
      var x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
      fx = fx * fx * (3 - 2 * fx);
      fy = fy * fy * (3 - 2 * fy);
      var a = speck(x0, y0), b = speck(x0 + 1, y0), c = speck(x0, y0 + 1), e = speck(x0 + 1, y0 + 1);
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + e) * fx * fy;
    }

    // Print the dots. "amount" runs 0 to 1 while the picture develops, left side first.
    function paint(amount) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!field || amount <= 0) return;
      ctx.fillStyle = getComputedStyle(canvas).color;
      for (var y = 0; y < rows; y++) {
        for (var x = 0; x < cols; x++) {
          var v = field[y * cols + x];
          if (!v) continue;
          var k = amount >= 1 ? 1 : Math.max(0, Math.min(1, amount * 1.5 - (x / cols) * 0.5));
          if (v * k > (BAYER[(y & 7) * 8 + (x & 7)] + 0.5) / 64) ctx.fillRect(x * px, y * px, px, px);
        }
      }
    }

    function develop() {
      if (shown) return;
      shown = true;
      if (!field && !build()) return;
      if (reduceMotion) { paint(1); return; }
      var start = null;
      requestAnimationFrame(function step(t) {
        if (start === null) start = t;
        var p = Math.min(1, (t - start) / 1600);
        paint(1 - Math.pow(1 - p, 3));
        if (p < 1) requestAnimationFrame(step);
      });
    }

    function redraw() { if (build()) paint(shown ? 1 : 0); }
    redraw();
    if ("ResizeObserver" in window) new ResizeObserver(redraw).observe(frame);
    else window.addEventListener("resize", redraw);
    // the dots take the colour of the theme
    new MutationObserver(function () { paint(shown ? 1 : 0); }).observe(doc, { attributes: true, attributeFilter: ["data-theme"] });
    if ("IntersectionObserver" in window) {
      var dio = new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) { dio.disconnect(); develop(); }
      }, { threshold: 0.3 });
      dio.observe(canvas);
    } else {
      develop();
    }
  });

  /* ---------- How we use AI: the before-and-after divider ---------- */
  // On the team card the divider between the dotted draft and the finished photo follows
  // the mouse across the picture, and goes back to its place when the mouse leaves.
  // Mouse and pen only; on touch screens it stays where it is.
  $$("[data-wipe]").forEach(function (art) {
    art.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch") return;
      var r = art.getBoundingClientRect();
      if (!r.width) return;
      var x = Math.max(0.06, Math.min(0.94, (e.clientX - r.left) / r.width));
      art.classList.add("is-drag");
      art.style.setProperty("--wipe", (x * 100).toFixed(2) + "%");
    });
    art.addEventListener("pointerleave", function () {
      art.classList.remove("is-drag");
      art.style.removeProperty("--wipe");
    });
  });

  /* ---------- Service cards and the closing band: the light under the pointer ---------- */
  // Tells each card where the pointer is, so its soft light (.svc-card::after) can sit
  // there. Mouse and pen only; on touch screens the cards stay still.
  $$(".svc-card, .cta-band").forEach(function (card) {
    card.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch") return;
      var r = card.getBoundingClientRect();
      card.style.setProperty("--mx", (e.clientX - r.left) + "px");
      card.style.setProperty("--my", (e.clientY - r.top) + "px");
    });
  });

  /* ---------- How we use AI: the relay ---------- */
  // The diagram draws itself once, when it is a third of the way into view (the drawing is
  // CSS; this only adds .is-run). When the drawing has finished it adds .is-settled, which
  // starts the quiet loop of hand-offs. With "reduce motion" it is simply shown.
  $$("[data-relay]").forEach(function (relay) {
    if (reduceMotion || !("IntersectionObserver" in window)) { relay.classList.add("is-run"); return; }
    var rio = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      rio.disconnect();
      relay.classList.add("is-run");
      window.setTimeout(function () { relay.classList.add("is-settled"); }, 3200);
    }, { threshold: 0.3 });
    rio.observe(relay);
  });

  /* ---------- How we use AI: the contact sheet ---------- */
  // Plays four beats on the small screen, in step with the four lines beside it: the drafts
  // fill in, the cursor picks one, it becomes three formats, the cursor ticks each. It plays
  // while it is on screen and starts again after a pause. With "reduce motion" it shows the
  // finished state and stays still.
  $$("[data-pick]").forEach(function (root) {
    var stage = $(".pick-stage", root), grid = $(".pick-grid", root), cursor = $(".pick-cursor", root);
    var beats = $$(".pick-beat", root), thumbs = $$(".pick-thumb", root), frames = $$(".pick-frame", root);
    var chip = $("[data-pick-chip]", root), title = $("[data-pick-title]", root);
    if (!stage || !grid || !cursor || thumbs.length < 6) return;
    var PICK = 5, timers = [], running = false;
    var at = function (ms, fn) { timers.push(window.setTimeout(fn, ms)); };
    var clear = function () { timers.forEach(function (t) { window.clearTimeout(t); }); timers = []; };
    var beat = function (k) { beats.forEach(function (b, j) { b.classList.toggle("is-on", j === k); b.classList.toggle("is-done", j < k); }); };
    var say = function (text, final) { if (!chip) return; chip.textContent = text; chip.classList.toggle("is-final", !!final); };
    var go = function (el, fx, fy) {
      var s = stage.getBoundingClientRect(), r = el.getBoundingClientRect();
      cursor.style.transform = "translate(" + Math.round(r.left - s.left + r.width * fx) + "px," + Math.round(r.top - s.top + r.height * fy) + "px)";
    };
    var click = function () { cursor.classList.add("is-click"); window.setTimeout(function () { cursor.classList.remove("is-click"); }, 180); };
    var reset = function () {
      clear();
      thumbs.forEach(function (t) { t.classList.remove("is-in", "is-picked"); });
      frames.forEach(function (f) { f.classList.remove("is-in", "is-ok"); });
      grid.classList.remove("has-pick"); stage.classList.remove("is-versions"); cursor.classList.remove("is-on");
      if (title) title.textContent = "Rough options";
      say("Generating");
    };
    var finish = function () {
      thumbs.forEach(function (t, j) { t.classList.add("is-in"); t.classList.toggle("is-picked", j === PICK); });
      frames.forEach(function (f) { f.classList.add("is-in", "is-ok"); });
      grid.classList.add("has-pick"); stage.classList.add("is-versions"); cursor.classList.remove("is-on");
      if (title) title.textContent = "Versions";
      say("Signed off", true); beat(beats.length);
    };
    var run = function () {
      reset(); running = true; beat(0);
      thumbs.forEach(function (t, j) { at(250 + j * 170, function () { t.classList.add("is-in"); }); });
      at(1750, function () { say(thumbs.length + " drafts"); });
      at(2100, function () { beat(1); go(stage, 0.9, 0.92); cursor.classList.add("is-on"); });
      at(2300, function () { go(thumbs[PICK], 0.55, 0.55); });
      at(3150, function () { click(); thumbs[PICK].classList.add("is-picked"); grid.classList.add("has-pick"); say("1 chosen"); });
      at(4200, function () { beat(2); stage.classList.add("is-versions"); if (title) title.textContent = "Versions"; say("Resizing"); go(stage, 0.9, 0.86); });
      frames.forEach(function (f, j) { at(4600 + j * 240, function () { f.classList.add("is-in"); }); });
      at(5450, function () { say(frames.length + " formats"); beat(3); });
      frames.forEach(function (f, j) {
        at(5750 + j * 640, function () { go(f, 0.56, 0.56); });
        at(6220 + j * 640, function () { click(); f.classList.add("is-ok"); });
      });
      var end = 6220 + frames.length * 640;
      at(end, function () { say("Signed off", true); beat(beats.length); cursor.classList.remove("is-on"); });
      at(end + 5200, function () { if (running) run(); });
    };
    root.classList.add("is-live");
    if (reduceMotion || !("IntersectionObserver" in window)) { finish(); return; }
    new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting) { if (!running) run(); }
      else { running = false; clear(); }
    }, { threshold: 0.35 }).observe(root);
  });

  /* ---------- How we use AI: two lines ---------- */
  // One pair is lit at a time, and its sentence shows underneath. It moves on by itself
  // every few seconds while on screen; pointing at a pair, or tapping it, lights that one
  // and holds it until the pointer leaves. With "reduce motion" it does not move on.
  $$("[data-duo]").forEach(function (duo) {
    var pairs = $$(".duo-pair", duo), notes = $$(".duo-note", duo), k = 0, held = false, seen = false;
    if (!pairs.length) return;
    var show = function (i) {
      k = (i + pairs.length) % pairs.length;
      pairs.forEach(function (p, j) { p.classList.toggle("is-on", j === k); });
      notes.forEach(function (n, j) { n.classList.toggle("is-on", j === k); });
    };
    duo.classList.add("is-live");
    show(0);
    pairs.forEach(function (p, j) {
      p.addEventListener("pointerenter", function (e) { if (e.pointerType !== "touch") { held = true; show(j); } });
      p.addEventListener("click", function () { held = true; show(j); });
    });
    duo.addEventListener("pointerleave", function () { held = false; });
    if (reduceMotion) return;
    if ("IntersectionObserver" in window) new IntersectionObserver(function (entries) { seen = entries[0].isIntersecting; }, { threshold: 0.3 }).observe(duo);
    else seen = true;
    window.setInterval(function () { if (seen && !held && !document.hidden) show(k + 1); }, 3200);
  });

  /* ---------- How we use AI: two data cards ---------- */
  // Each card plays once when it scrolls into view (the heat-map fills, the slider glides
  // and the four decisions tick), and again when a mouse comes onto it. The motion itself
  // is CSS; this only adds .is-run, rewinding first for a replay.
  $$(".aidata-card").forEach(function (card) {
    if (reduceMotion || !("IntersectionObserver" in window)) { card.classList.add("is-run"); return; }
    var busy = 0;
    var runCard = function () {
      window.clearTimeout(busy);
      card.classList.add("is-rewind");
      card.classList.remove("is-run");
      void card.offsetWidth;
      card.classList.remove("is-rewind");
      card.classList.add("is-run");
      busy = window.setTimeout(function () { busy = 0; }, 3200);
    };
    var cardIO = new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting) { cardIO.disconnect(); runCard(); }
    }, { threshold: 0.45 });
    cardIO.observe(card);
    card.addEventListener("pointerenter", function (e) {
      if (e.pointerType === "touch" || busy) return;     // not while it is still playing
      runCard();
    });
  });

  /* ---------- How we use AI: the sheet ---------- */
  // Plays once when the sheet scrolls into view, in two passes. AI's: the prompt types,
  // Generate is pressed, its column loads under the aurora and resolves, rows marked
  // "AI draft". The team's: the WAAW cursor visits each cell of the team's column, selects
  // it, the decision writes in and the row's status becomes the team's word. The button
  // stops a run (jumping to the finished sheet) or plays it again. With reduced motion the
  // finished sheet just shows.
  var aiSheet = $("[data-aisheet]");
  if (aiSheet) {
    var sRows = $$("[data-aisheet-row]", aiSheet);
    var sGrid = $(".aisheet-grid", aiSheet), sAurora = $(".aisheet-aurora", aiSheet), sCursor = $(".aisheet-cursor", aiSheet);
    var sTyped = $("[data-aisheet-typed]", aiSheet), sRef = $("[data-aisheet-ref]", aiSheet);
    var sRun = $("[data-aisheet-run]", aiSheet), sLabel = $("[data-aisheet-label]", aiSheet);
    var sChips = sRows.map(function (r) { return $(".aisheet-chip", r); });
    var sDone = sChips.map(function (c) { return c.textContent; });
    var sPrompt = sTyped.textContent, sTimers = [], sRunning = false;
    var sLater = function (fn, ms) { sTimers.push(window.setTimeout(fn, ms)); };
    var sClear = function () { sTimers.forEach(window.clearTimeout); sTimers = []; };
    var sState = function (state) {
      aiSheet.setAttribute("data-state", state);
      sLabel.textContent = state === "idle" ? "Generate" : state === "run" ? "Stop" : "Run again";
      sRun.classList.toggle("btn-line", state !== "idle");
      sRun.setAttribute("aria-label", state === "done" ? "Play the demonstration again" : "Skip to the finished sheet");
    };
    // put the cursor on a point inside an element (fractions of its box)
    var sPoint = function (el, fx, fy) {
      var s = aiSheet.getBoundingClientRect(), b = el.getBoundingClientRect();
      sCursor.style.transform = "translate(" + (b.left - s.left + b.width * fx).toFixed(1) + "px," + (b.top - s.top + b.height * fy).toFixed(1) + "px)";
    };
    // the aurora sits over AI's cells
    var sAura = function () {
      var g = sGrid.getBoundingClientRect();
      var a = $(".aisheet-ai", sRows[0]).getBoundingClientRect(), z = $(".aisheet-ai", sRows[sRows.length - 1]).getBoundingClientRect();
      sAurora.style.setProperty("--au-x", (a.left - g.left) + "px");
      sAurora.style.setProperty("--au-y", (a.top - g.top) + "px");
      sAurora.style.setProperty("--au-w", a.width + "px");
      sAurora.style.setProperty("--au-h", (z.bottom - a.top) + "px");
    };
    var sFinish = function () {
      sClear();
      sRunning = false;
      aiSheet.classList.remove("is-armed", "is-gen", "is-review");
      sRows.forEach(function (r, i) {
        r.classList.add("ai-on", "team-on");
        $(".aisheet-team", r).classList.remove("is-sel");
        sChips[i].classList.remove("is-draft");
        sChips[i].textContent = sDone[i];
      });
      sTyped.textContent = sPrompt;
      sCursor.classList.remove("is-on");
      sRef.textContent = "C" + sRows.length;
      sState("done");
    };
    var sPlay = function () {
      sClear();
      sRunning = true;
      sRows.forEach(function (r, i) {
        r.classList.remove("ai-on", "team-on");
        $(".aisheet-team", r).classList.remove("is-sel");
        sChips[i].classList.add("is-draft");
        sChips[i].textContent = "AI draft";
      });
      aiSheet.classList.remove("is-gen", "is-review");
      aiSheet.classList.add("is-armed");
      sTyped.textContent = "";
      sRef.textContent = "B1";
      sState("idle");
      sPoint(sRun, 0.5, 0.6);
      sCursor.classList.add("is-on");

      // the prompt types itself
      var t = 350;
      for (var c = 0; c < sPrompt.length; c++) {
        (function (n) { sLater(function () { sTyped.textContent = sPrompt.slice(0, n); }, t + n * 15); })(c + 1);
      }
      t += sPrompt.length * 15 + 380;
      // Generate is pressed; AI's pass
      sLater(function () { sRun.classList.add("is-press"); }, t);
      t += 170;
      sLater(function () {
        sRun.classList.remove("is-press");
        sState("run");
        sAura();
        aiSheet.classList.add("is-gen");
        sRef.textContent = "B1:B" + sRows.length;
      }, t);
      t += 1150;
      sRows.forEach(function (r, i) { sLater(function () { r.classList.add("ai-on"); }, t + i * 230); });
      t += sRows.length * 230 + 520;
      // the team's pass
      sLater(function () { aiSheet.classList.remove("is-gen"); aiSheet.classList.add("is-review"); }, t);
      sRows.forEach(function (r, i) {
        var cell = $(".aisheet-team", r), at = t + 200 + i * 780;
        sLater(function () { sPoint(cell, 0.64, 0.56); sRef.textContent = "C" + (i + 1); }, at);
        sLater(function () {
          sRows.forEach(function (o) { $(".aisheet-team", o).classList.remove("is-sel"); });
          cell.classList.add("is-sel");
        }, at + 430);
        sLater(function () { r.classList.add("team-on"); }, at + 520);
        sLater(function () { sChips[i].classList.remove("is-draft"); sChips[i].textContent = sDone[i]; }, at + 700);
      });
      t += 200 + sRows.length * 780 + 350;
      sLater(sFinish, t);
    };
    if (reduceMotion || !("IntersectionObserver" in window)) {
      aiSheet.classList.add("is-static");
    } else {
      sState("done");
      sRun.addEventListener("click", function () { if (sRunning) sFinish(); else sPlay(); });
      var sIO = new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) { sIO.disconnect(); sPlay(); }
      }, { threshold: 0.4 });
      sIO.observe(aiSheet);
    }
  }

  /* ---------- Questions (FAQ) ---------- */
  // One answer open at a time: opening a question closes the one that was open. Each
  // button says whether its answer is open (aria-expanded), for screen readers.
  var faq = $("[data-faq]");
  if (faq) {
    var faqItems = $$(".faq-item", faq);
    var setFaq = function (item, on) {
      item.classList.toggle("is-open", on);
      $(".faq-q button", item).setAttribute("aria-expanded", String(on));
    };
    faqItems.forEach(function (item) {
      $(".faq-q button", item).addEventListener("click", function () {
        var opening = !item.classList.contains("is-open");
        faqItems.forEach(function (other) { if (other !== item) setFaq(other, false); });
        setFaq(item, opening);
      });
    });
  }

  /* ---------- Careers: the role count, and opening a linked role ---------- */
  // Shows "3 open" beside the heading (hidden when there are none), and opens the role a
  // link points to (careers.html#role-brand-designer).
  var rolesBox = $("[data-roles]");
  if (rolesBox) {
    var roleEls = $$(".role", rolesBox), countEl = $("[data-roles-count]");
    if (countEl && roleEls.length) { countEl.textContent = roleEls.length + " open"; countEl.hidden = false; }
    var openLinked = function () {
      var hit = location.hash && document.getElementById(location.hash.slice(1));
      if (hit && hit.classList.contains("role")) hit.open = true;
    };
    openLinked();
    window.addEventListener("hashchange", openLinked);
  }

  /* ---------- Client quotes ---------- */
  // One quote shows at a time. The arrows under it step through them and wrap around; the
  // line between the arrows (its bright piece slides to the quote on show), the count kept
  // for screen readers and the name and role above them follow (read from data-name and
  // data-role on the quote). A photo is set only if the page has a [data-quote-photo]
  // frame, which it has not for now. With a single quote the arrows are off. On each step
  // the line's piece slides, the name and role ease in and the quote's words rise in one
  // after another (all in site.css; this only sets the place and marks the block "is-swap").
  // A quote off show is only hidden (it keeps its room), so the block never changes height.
  $$("[data-quotes]").forEach(function (root) {
    var slides = $$("[data-quote]", root);
    var now = $("[data-quote-now]", root), total = $("[data-quote-total]", root);
    var prev = $("[data-quote-prev]", root), next = $("[data-quote-next]", root);
    var card = $("[data-quote-card]", root), line = $("[data-quote-line]", root);
    var nameEl = $("[data-quote-name]", root), roleEl = $("[data-quote-role]", root);
    var photoBox = $("[data-quote-photo]", root), photoImg = photoBox && $("img", photoBox);
    var n = slides.length, i = 0, shown = false;
    if (!n) return;
    var setPhoto = function (src, alt) {
      if (!photoBox) return;
      if (src && !photoImg) {
        photoImg = document.createElement("img");
        photoImg.decoding = "async";
        photoImg.addEventListener("error", function () { setPhoto("", ""); });
        photoBox.appendChild(photoImg);
      }
      if (photoImg) {
        if (src) { photoImg.alt = alt; photoImg.src = src; }
        photoImg.hidden = !src;
      }
      photoBox.classList.toggle("has-photo", !!src);
    };
    var two = function (k) { return (k < 10 ? "0" : "") + k; };
    // Each word of a quote gets its own span and its place in line, so the words can come
    // up one after another when the quote comes on show (.quote-w in site.css).
    slides.forEach(function (s) {
      var bq = $("blockquote", s);
      if (!bq || reduceMotion) return;
      var words = bq.textContent.trim().split(/\s+/);
      bq.textContent = "";
      words.forEach(function (w, k) {
        var sp = document.createElement("span");
        sp.className = "quote-w";
        sp.style.setProperty("--i", k);
        sp.textContent = w;
        bq.appendChild(sp);
        if (k < words.length - 1) bq.appendChild(document.createTextNode(" "));
      });
    });
    var show = function (k) {
      i = (k + n) % n;
      slides.forEach(function (s, j) { s.hidden = j !== i; });
      if (now) now.textContent = two(i + 1);
      if (line) line.style.setProperty("--q", i);
      var who = slides[i], name = who.getAttribute("data-name") || "";
      if (nameEl && name) nameEl.textContent = name;
      if (roleEl && who.hasAttribute("data-role")) roleEl.textContent = who.getAttribute("data-role");
      if (who.hasAttribute("data-photo")) setPhoto(who.getAttribute("data-photo"), name);
      if (card && shown) { card.classList.remove("is-swap"); void card.offsetWidth; card.classList.add("is-swap"); }
      shown = true;
    };
    if (total) total.textContent = two(n);
    if (line) line.style.setProperty("--qn", n);
    [prev, next].forEach(function (b, d) {
      if (!b) return;
      b.disabled = n < 2;
      b.addEventListener("click", function () { show(i + (d ? 1 : -1)); });
    });
    show(0);
  });

})();

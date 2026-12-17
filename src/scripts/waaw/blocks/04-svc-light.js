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


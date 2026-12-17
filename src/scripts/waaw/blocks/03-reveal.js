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


// Hover motion for the glass icons (.gi, drawn inline by _partials/apply.py).
//
// Each Jiggicons icon has its own small choreography: its parts (the layers tagged
// data-rig-layer) push, swing and settle on springs. The motion engine bakes that into
// Web Animations keyframes, the first time an icon plays. An icon plays when the pointer
// enters, or keyboard focus lands in, the card, row or item it belongs to, so the whole
// card is the trigger, not just the small icon. With reduced motion on, nothing moves.
import { bake, keyframesOf } from "./vendor/jiggicons-motion.js";
import motions from "./glass-motion-data.js";

const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
const TRIGGER = ".svc-card, .ai-item, .handoff-row, .aisheet-row, .relay-step, .principles > li, .contact-list > li, .cs-facts > div, .cs-scope, a, button";

const baked = new Map();
function framesOf(name) {
  if (!baked.has(name)) {
    const { ms, layers } = motions[name];
    baked.set(name, bake(layers, ms).map((channels) => keyframesOf(channels, ms)));
  }
  return baked.get(name);
}

const running = new WeakMap();
function play(icon) {
  const name = icon.dataset.glass;
  if (reduce.matches || !motions[name]) return;
  (running.get(icon) || []).forEach((a) => a.cancel());
  const frames = framesOf(name);
  const { ms } = motions[name];
  const anims = [];
  icon.querySelectorAll("[data-rig-layer]").forEach((layer) => {
    const f = frames[Number(layer.dataset.rigLayer)];
    if (f && layer.animate) anims.push(layer.animate(f, { duration: ms }));
  });
  running.set(icon, anims);
}

// data-glass-delay (ms) holds an icon back, so two icons in one row can play in turn.
document.querySelectorAll(".gi[data-glass]").forEach((icon) => {
  const trigger = icon.closest(TRIGGER) || icon;
  const delay = Number(icon.dataset.glassDelay) || 0;
  let timer = 0;
  const start = () => {
    clearTimeout(timer);
    if (delay) timer = setTimeout(() => play(icon), delay);
    else play(icon);
  };
  trigger.addEventListener("pointerenter", start);
  trigger.addEventListener("focusin", (e) => {
    if (e.target.matches && e.target.matches(":focus-visible")) start();
  });
});

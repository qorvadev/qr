// Live hero: a tangle of lines that untangles into a clean grid, over a soft coral shader that follows the pointer.
// Safeguards: paused off-screen and in background tabs, DPR capped, shader at reduced resolution, static frame for reduced motion.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const rng = seed => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function initHero() {
  const host = document.querySelector('[data-hero-fx]');
  if (!host) return () => {};
  const hero = host.parentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let W = 0, H = 0, dpr = 1, raf = 0, visible = true, running = false;
  const pointer = { x: 0.78, y: 0.45, tx: 0.78, ty: 0.45, active: false, px: -999, py: -999 };

  /* ---------- Shader layer ---------- */
  const gc = document.createElement('canvas');
  gc.setAttribute('aria-hidden', 'true');
  host.appendChild(gc);
  let gl = null, prog = null, uR, uM, uT, uB;
  try {
    gl = gc.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (gl) {
      const vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
      const fs = `precision mediump float;uniform vec2 r;uniform vec2 m;uniform float t;uniform float b;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
void main(){
  vec2 uv=gl_FragCoord.xy/r;vec2 a=vec2(r.x/r.y,1.);vec2 p=uv*a;vec2 mm=m*a;
  float f=n(p*2.2+vec2(t*.05,-t*.04))*.6+n(p*4.5-vec2(t*.03,0.))*.4;
  float glow=smoothstep(.8+b*.5,0.,distance(p,mm));
  float field=smoothstep(.3,.95,f+glow*(.6+b*.9))*smoothstep(0.,.3,uv.y)*smoothstep(1.,.85,uv.y);
  vec3 bg=vec3(.969,.965,.953);vec3 c=vec3(1.,.31,.24);
  gl_FragColor=vec4(mix(bg,c,field*.24*(.3+glow)),1.);
}`;
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
      prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs));
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('shader');
      gl.useProgram(prog);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      uR = gl.getUniformLocation(prog, 'r'); uM = gl.getUniformLocation(prog, 'm'); uT = gl.getUniformLocation(prog, 't'); uB = gl.getUniformLocation(prog, 'b');
    }
  } catch (e) { gl = null; gc.remove(); }

  /* ---------- Tangle layer ---------- */
  const cv = document.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  host.appendChild(cv);
  const ctx = cv.getContext('2d');
  let nodes = [], chaosEdges = [], gridEdges = [], adj = [], cols = 0, rows = 0;
  const lead = { cur: 0, prev: -1, next: 0, s: 0 };
  const rings = []; let boost = 0, lastPos = [];

  function build() {
    cols = W < 640 ? 5 : W < 1000 ? 8 : 11;
    rows = W < 640 ? 8 : W < 1000 ? 6 : 5;
    const rand = rng(11);
    nodes = []; chaosEdges = []; gridEdges = []; adj = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      nodes.push({ cx: rand(), cy: rand(), gx: c / (cols - 1), gy: r / (rows - 1), ph: rand() * 6.28, ox: 0, oy: 0, vx: 0, vy: 0 });
      adj.push([]);
    }
    nodes.forEach((n, i) => {
      for (let k = 0; k < 2; k++) chaosEdges.push([i, Math.floor(rand() * nodes.length)]);
      const c = i % cols, r = Math.floor(i / cols);
      if (c < cols - 1) { gridEdges.push([i, i + 1]); adj[i].push(i + 1); adj[i + 1].push(i); }
      if (r < rows - 1) { gridEdges.push([i, i + cols]); adj[i].push(i + cols); adj[i + cols].push(i); }
    });
    lead.cur = 0; lead.prev = -1; lead.next = adj[0][0]; lead.s = 0;
  }

  function resize() {
    W = host.clientWidth; H = host.clientHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (gl) { gc.width = Math.max(2, Math.round(W * 0.45)); gc.height = Math.max(2, Math.round(H * 0.45)); gl.viewport(0, 0, gc.width, gc.height); }
    build();
  }

  let t0 = Infinity;
  const arm = delay => { t0 = performance.now() + delay; };
  const onReady = () => arm(350);
  if (document.documentElement.classList.contains('is-loading')) {
    document.addEventListener('qorva:ready', onReady, { once: true });
    setTimeout(() => { if (t0 === Infinity) arm(0); }, 7500);
  } else arm(600);
  function frame(now) {
    const time = now / 1000;
    const p = reduce ? 1 : ease(clamp((now - t0) / 3400, 0, 1));
    const m = 36, gw = W - m * 2, gh = H - m * 2;
    const R = 170;

    // smooth pointer for the shader
    if (!pointer.active) { pointer.tx = 0.78 + Math.sin(time * 0.25) * 0.06; pointer.ty = 0.5 + Math.cos(time * 0.2) * 0.08; }
    pointer.x += (pointer.tx - pointer.x) * 0.08; pointer.y += (pointer.ty - pointer.y) * 0.08;
    if (gl) { gl.uniform2f(uR, gc.width, gc.height); gl.uniform2f(uM, pointer.x, 1 - pointer.y); gl.uniform1f(uT, reduce ? 3 : time); gl.uniform1f(uB, boost); gl.drawArrays(gl.TRIANGLES, 0, 3); }

    ctx.clearRect(0, 0, W, H);
    const pos = nodes.map(n => {
      const chaosX = n.cx * W + Math.sin(time * 0.5 + n.ph) * 14 * (1 - p);
      const chaosY = n.cy * H + Math.cos(time * 0.4 + n.ph) * 14 * (1 - p);
      let x = chaosX + (m + n.gx * gw - chaosX) * p;
      let y = chaosY + (m + n.gy * gh - chaosY) * p;
      // pointer pushes nodes away, then they spring back
      let tx = 0, ty = 0;
      if (pointer.active && !reduce) {
        const dx = x - pointer.px, dy = y - pointer.py, d = Math.hypot(dx, dy);
        if (d < R && d > 0.1) { const f = Math.pow(1 - d / R, 2) * 44; tx = (dx / d) * f; ty = (dy / d) * f; }
      }
      n.vx = (n.vx + (tx - n.ox) * 0.09) * 0.82; n.vy = (n.vy + (ty - n.oy) * 0.09) * 0.82; n.ox += n.vx; n.oy += n.vy;
      return [x + n.ox, y + n.oy];
    });
    lastPos = pos;

    const span = Math.max(W, H) * 0.55;
    const near = (x, y) => {
      const d = Math.hypot(x - pointer.px, y - pointer.py);
      let k = pointer.active && d < R ? 1 - d / R : 0;
      for (const g of rings) { const age = Math.max(0, (now - g.t) / 1100); if (age < 1) { const band = 1 - Math.abs(Math.hypot(x - g.x, y - g.y) - age * span) / 46; if (band > 0) k = Math.max(k, band * (1 - age)); } }
      return k;
    };
    const drawEdges = (edges, alpha) => {
      if (alpha < 0.01) return;
      ctx.lineWidth = 1;
      edges.forEach(([a, b]) => {
        const A = pos[a], B = pos[b];
        const k = near((A[0] + B[0]) / 2, (A[1] + B[1]) / 2);
        ctx.strokeStyle = k > 0 ? `rgba(255,79,61,${Math.min(0.9, alpha + k * 0.6)})` : `rgba(18,18,18,${alpha})`;
        ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
      });
    };
    drawEdges(chaosEdges, (1 - p) * 0.26);
    drawEdges(gridEdges, p * 0.14);
    pos.forEach(([x, y]) => {
      const k = near(x, y);
      ctx.fillStyle = k > 0 ? 'rgba(255,79,61,1)' : 'rgba(18,18,18,.55)';
      ctx.beginPath(); ctx.arc(x, y, 2.2 + k * 2.5, 0, 6.283); ctx.fill();
    });

    if (pointer.active && !reduce) {
      ctx.lineWidth = 1;
      pos.forEach(([x, y]) => { const d = Math.hypot(x - pointer.px, y - pointer.py); if (d < R) { ctx.strokeStyle = `rgba(255,79,61,${(1 - d / R) * 0.55})`; ctx.beginPath(); ctx.moveTo(pointer.px, pointer.py); ctx.lineTo(x, y); ctx.stroke(); } });
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const g = rings[i], age = Math.max(0, (now - g.t) / 1100);
      if (age >= 1) { rings.splice(i, 1); continue; }
      ctx.strokeStyle = `rgba(255,79,61,${(1 - age) * 0.8})`; ctx.lineWidth = 2 * (1 - age) + 0.5;
      ctx.beginPath(); ctx.arc(g.x, g.y, age * span, 0, 6.283); ctx.stroke();
    }
    boost *= 0.93;

    // a coral dot travels the finished grid: the thing that "works"
    if (p > 0.98) {
      if (!reduce) lead.s += 0.025;
      if (lead.s >= 1) {
        lead.s = 0; lead.prev = lead.cur; lead.cur = lead.next;
        const opts = adj[lead.cur].filter(i => i !== lead.prev); const pool = opts.length ? opts : adj[lead.cur];
        lead.next = pool[Math.floor(Math.random() * pool.length)];
      }
      const A = pos[lead.cur], B = pos[lead.next];
      const x = A[0] + (B[0] - A[0]) * lead.s, y = A[1] + (B[1] - A[1]) * lead.s;
      ctx.strokeStyle = 'rgba(255,79,61,.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(A[0] + (B[0] - A[0]) * Math.max(0, lead.s - 0.25), A[1] + (B[1] - A[1]) * Math.max(0, lead.s - 0.25)); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = '#FF4F3D'; ctx.beginPath(); ctx.arc(x, y, 5, 0, 6.283); ctx.fill();
    }
    if (running) raf = requestAnimationFrame(frame);
  }

  const start = () => { if (reduce || running || !visible || document.hidden) return; running = true; raf = requestAnimationFrame(frame); };
  const stop = () => { running = false; cancelAnimationFrame(raf); };

  const onMove = e => {
    const r = host.getBoundingClientRect();
    pointer.px = e.clientX - r.left; pointer.py = e.clientY - r.top;
    pointer.tx = pointer.px / r.width; pointer.ty = pointer.py / r.height; pointer.active = true;
  };
  const onDown = e => {
    if (reduce || e.target.closest('a,button,input,textarea,select,summary,label')) return;
    const r = host.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    pointer.px = x; pointer.py = y; pointer.tx = x / r.width; pointer.ty = y / r.height; pointer.active = true;
    rings.push({ x, y, t: performance.now() }); if (rings.length > 4) rings.shift();
    boost = 1;
    let best = 0, bd = Infinity;
    lastPos.forEach(([nx, ny], i) => {
      const dx = nx - x, dy = ny - y, d = Math.hypot(dx, dy);
      if (d < bd) { bd = d; best = i; }
      if (d < 300 && d > 0.1) { const f = 1 - d / 300, n = nodes[i]; n.vx += (dx / d) * f * 28 + (Math.random() - 0.5) * f * 14; n.vy += (dy / d) * f * 28 + (Math.random() - 0.5) * f * 14; }
    });
    // send the coral dot to the nearest node, so it carries on from where you clicked
    lead.cur = best; lead.prev = -1; lead.s = 0; lead.next = adj[best][Math.floor(Math.random() * adj[best].length)];
  };
  const onLeave = () => { pointer.active = false; pointer.px = pointer.py = -999; };
  const onVis = () => (document.hidden ? stop() : start());
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; visible ? start() : stop(); }, { threshold: 0 });
  const ro = new ResizeObserver(() => { resize(); if (reduce) frame(performance.now() + 4000); });

  hero.addEventListener('pointermove', onMove);
  hero.addEventListener('pointerdown', onDown);
  hero.addEventListener('pointerleave', onLeave);
  document.addEventListener('visibilitychange', onVis);
  io.observe(hero); ro.observe(host);
  resize();
  if (reduce) frame(performance.now() + 4000); else start();

  return () => {
    stop(); io.disconnect(); ro.disconnect();
    hero.removeEventListener('pointermove', onMove); hero.removeEventListener('pointerdown', onDown); document.removeEventListener('qorva:ready', onReady); hero.removeEventListener('pointerleave', onLeave);
    document.removeEventListener('visibilitychange', onVis);
    gc.remove(); cv.remove();
  };
}

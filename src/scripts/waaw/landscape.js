// WAAW Design: the footer landscape.
// Dubai seen from the desert to the south, in its real west-to-east order, with
// a camel caravan walking across the sand.
//
// The city is a render of a 3D model built in Blender (blender/dubai-skyline in
// the repository, skyline.py): five icons in front with a fine drawn edge (Ain
// Dubai, Burj Al Arab, Burj Khalifa, the Museum of the Future, the Dubai Frame;
// the four smaller ones drawn larger than life) and a quiet, hazy city behind,
// white clay by day and softly lit at night. The camels are
// rendered there too (camels.py): one walk cycle of the whole caravan, packed
// into a sprite sheet that plays in step with their walk; the canvas lays each
// frame's silhouette on the sand as its shadow. The hairline drawings further
// down are the fallback if a render can't load.
(function () {
  "use strict";

  // Must match skyline.py: the render spans x from LEFT to RIGHT metres around
  // Burj Khalifa and HEIGHT metres up from the horizon, its bottom edge on it.
  var SKY = { left: -7000, right: 4200, height: 11200 / 12, burj: 0.632, version: "8" };
  // Must match camels.py: FRAMES poses in COLS columns, each frame FW x FH pixels at
  // PPU pixels per unit (a camel's shoulder height), the lead camel's feet at OX, OY.
  var CAMELS = { frames: 24, cols: 4, fw: 464, fh: 118, ppu: 84, ox: 363.1, oy: 112.4, version: "2" };
  var MEDIA = (function () {
    var s = document.currentScript && document.currentScript.src;
    try { return s ? new URL("../media/", s).href : "assets/media/"; } catch (e) { return "assets/media/"; }
  })();
  var skyImages = {}, camelSheets = {};

  var canvas = document.querySelector("[data-landscape]");
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d");
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Colours come from the page's tokens, so the drawing follows light and dark mode.
  var INK = "#0b0b0b", INK3 = "#8b8885", INK4 = "#c4c1bd", PAPER = "#ffffff";
  var SAND = "#f5f4f1", SAND_DEEP = "#efeeeb";
  var FAR_SIDE = INK3; // camel legs on the far side, lighter so the walk reads
  function readColors() {
    var cs = getComputedStyle(document.documentElement);
    var get = function (name, fallback) { return cs.getPropertyValue(name).trim() || fallback; };
    INK = get("--ink", INK);
    INK3 = get("--ink-3", INK3);
    INK4 = get("--ink-4", INK4);
    PAPER = get("--bg", PAPER);
    SAND = get("--bg-soft", SAND);
    SAND_DEEP = get("--chip", SAND_DEEP);
    FAR_SIDE = INK3;
  }

  // Camels pace: both legs on one side move together, which gives the caravan its rocking walk.
  var CYCLE = 1.3;    // seconds per stride
  var STRIDE = 0.44;  // foot travel per stride, in shoulder heights
  var STANCE = 0.6;
  var LEGS = [
    { ax: -0.37, ay: 0.64, l1: 0.33, l2: 0.33, bend: -1, offset: 0.5, near: false, lift: 0.1, w1: 0.085, w2: 0.038 },
    { ax: 0.27, ay: 0.6, l1: 0.31, l2: 0.31, bend: 1, offset: 0.54, near: false, lift: 0.12, w1: 0.07, w2: 0.035 },
    { ax: -0.32, ay: 0.64, l1: 0.33, l2: 0.33, bend: -1, offset: 0, near: true, lift: 0.1, w1: 0.085, w2: 0.038 },
    { ax: 0.32, ay: 0.6, l1: 0.31, l2: 0.31, bend: 1, offset: 0.04, near: true, lift: 0.12, w1: 0.07, w2: 0.035 },
  ];
  // Three camels roped nose to tail; "back" is how far behind the lead each walks, in shoulder heights.
  var CARAVAN = [{ back: 0, phase: 0, blanket: true }, { back: 1.85, phase: 0.37, blanket: true }, { back: 3.7, phase: 0.71, blanket: false }];

  var W = 0, H = 0, DPR = 1;
  var horizon = 0, groundY = 0, unit = 1;
  var VW = 0, offsetX = 0, k = 1, LINE = 1; // panorama width, its left edge on the canvas, pixels per metre, outline weight
  var layers = null;
  var lead = { x: -1, phase: 0 };
  var visible = false, rafId = 0, lastT = 0;
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };

  function random(seed) {
    return function () {
      seed = (seed + 0x6d2b79f5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function newLayer() {
    var c = document.createElement("canvas");
    c.width = Math.round(W * DPR);
    c.height = Math.round(H * DPR);
    var g = c.getContext("2d");
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.lineJoin = "round";
    return { canvas: c, g: g };
  }

  // ---------- Drawing in metres ----------
  // Every building is described in metres from the centre of its base, y up.
  function at(cx, base) {
    return function (x, y) { return [cx + x * k, base - y * k]; };
  }
  function outline(pt, pts) {
    var p = new Path2D();
    for (var i = 0; i < pts.length; i++) {
      var c = pt(pts[i][0], pts[i][1]);
      if (i) p.lineTo(c[0], c[1]); else p.moveTo(c[0], c[1]);
    }
    p.closePath();
    return p;
  }
  function paint(g, p, stroke, width) {
    g.fillStyle = PAPER;
    g.fill(p);
    g.strokeStyle = stroke;
    g.lineWidth = width;
    g.stroke(p);
  }
  function hair(g, pt, segs, color, width) {
    g.strokeStyle = color || INK4;
    g.lineWidth = width || 0.5;
    g.beginPath();
    for (var i = 0; i < segs.length; i++) {
      var a = pt(segs[i][0], segs[i][1]), b = pt(segs[i][2], segs[i][3]);
      g.moveTo(a[0], a[1]);
      g.lineTo(b[0], b[1]);
    }
    g.stroke();
  }
  function mirror(halfPts, top) {
    // halfPts: [halfWidth, y] from the ground up; returns a symmetric outline
    var left = halfPts.map(function (p) { return [-p[0], p[1]]; });
    var right = halfPts.slice().reverse().map(function (p) { return [p[0], p[1]]; });
    return left.concat(top || []).concat(right);
  }
  // Fine horizontal lines clipped to an outline: floors, never closer than 3 px.
  function floors(g, p, pt, x0, x1, y0, y1, step, alpha, color) {
    var s = Math.max(step, 3.2 / k);
    g.save();
    g.clip(p);
    g.globalAlpha = alpha || 0.55;
    g.strokeStyle = color || INK4;
    g.lineWidth = 0.45;
    g.beginPath();
    for (var y = y0 + s; y < y1; y += s) {
      var a = pt(x0, y), b = pt(x1, y), yy = Math.round(a[1]) + 0.5;
      g.moveTo(a[0], yy);
      g.lineTo(b[0], yy);
    }
    g.stroke();
    g.restore();
  }
  // Lines at chosen heights, clipped to an outline (setbacks, mechanical floors).
  function bands(g, p, pt, ys, color) {
    g.save();
    g.clip(p);
    g.strokeStyle = color || INK3;
    g.lineWidth = 0.5;
    g.beginPath();
    ys.forEach(function (y) { var a = pt(-140, y), b = pt(140, y), yy = Math.round(a[1]) + 0.5; g.moveTo(a[0], yy); g.lineTo(b[0], yy); });
    g.stroke();
    g.restore();
  }
  // Paint a building, fill it with floors, then redraw its edge so it stays crisp.
  function building(g, p, pt, x0, x1, top, step) {
    paint(g, p, INK, LINE);
    floors(g, p, pt, x0, x1, 0, top, step);
    g.strokeStyle = INK;
    g.lineWidth = LINE;
    g.stroke(p);
  }
  // Points along a cubic curve, in metres.
  function bez(p0, c1, c2, p1, n) {
    var out = [];
    for (var i = 0; i <= n; i++) {
      var t = i / n, u = 1 - t;
      out.push([
        u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p1[0],
        u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p1[1],
      ]);
    }
    return out;
  }
  // Where a sampled curve crosses height y.
  function xAtY(pts, y) {
    for (var i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i];
      if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]);
    }
    return null;
  }
  function polyline(g, pt, pts) {
    g.beginPath();
    pts.forEach(function (q, i) { var c = pt(q[0], q[1]); if (i) g.lineTo(c[0], c[1]); else g.moveTo(c[0], c[1]); });
    g.stroke();
  }

  // ---------- The landmarks ----------
  var LANDMARK = {
    // Ain Dubai, 250 m, on Bluewaters off the Marina. See-through: rim, spokes, cabins, A-frame legs.
    wheel: function (g, pt) {
      var hub = pt(0, 134), r = 110 * k, i;
      g.strokeStyle = INK;
      g.lineWidth = LINE;
      g.beginPath();
      [-66, -54, 54, 66].forEach(function (x) { var f = pt(x, 0); g.moveTo(hub[0], hub[1]); g.lineTo(f[0], f[1]); });
      g.stroke();
      hair(g, pt, [[-60, 30, 60, 30], [-48, 60, 48, 60]], INK3, 0.5);
      g.beginPath(); g.arc(hub[0], hub[1], r, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = INK3; g.lineWidth = 0.6;
      g.beginPath(); g.arc(hub[0], hub[1], r * 0.93, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = INK4; g.lineWidth = 0.5;
      g.beginPath();
      for (i = 0; i < 32; i++) {
        var a = (i / 32) * Math.PI * 2;
        g.moveTo(hub[0], hub[1]);
        g.lineTo(hub[0] + Math.cos(a) * r * 0.93, hub[1] + Math.sin(a) * r * 0.93);
      }
      g.stroke();
      g.fillStyle = INK;
      var cab = Math.max(0.7, 2.6 * k);
      for (i = 0; i < 48; i++) {
        var b = (i / 48) * Math.PI * 2;
        g.beginPath(); g.arc(hub[0] + Math.cos(b) * r * 1.035, hub[1] + Math.sin(b) * r * 1.035, cab, 0, Math.PI * 2); g.fill();
      }
      g.beginPath(); g.arc(hub[0], hub[1], Math.max(1.2, 5 * k), 0, Math.PI * 2); g.fill();
    },

    // Cayan Tower, 306 m: a square plan turning 90 degrees on the way up.
    cayan: function (g, pt) {
      var n = 28, top = 306, left = [], right = [], i;
      for (i = 0; i <= n; i++) {
        var y = (top * i) / n, hw = 20 + 8 * Math.sin((Math.PI * i) / n);
        left.push([-hw, y]);
        right.unshift([hw, y]);
      }
      var p = outline(pt, left.concat(right));
      building(g, p, pt, -30, 30, top, 7);
      g.strokeStyle = INK3; g.lineWidth = 0.5;
      [0, Math.PI / 2].forEach(function (phase) {
        var line = [];
        for (var j = 0; j <= n; j++) {
          var yy = (top * j) / n, w = 20 + 8 * Math.sin((Math.PI * j) / n);
          line.push([w * Math.sin(Math.PI * (j / n) - Math.PI / 2 + phase) * 0.92, yy]);
        }
        polyline(g, pt, line);
      });
    },

    // Princess Tower, 414 m: tiered crown, small dome and spire.
    princess: function (g, pt) {
      var p = outline(pt, mirror([[24, 0], [24, 345], [19, 345], [19, 360], [14, 360], [14, 374], [9, 382], [5, 390]], [[-1, 414], [1, 414]]));
      building(g, p, pt, -25, 25, 345, 7);
      hair(g, pt, [[-10, 0, -10, 345], [10, 0, 10, 345], [-19, 345, -9, 382], [19, 345, 9, 382], [-14, 360, 0, 392], [14, 360, 0, 392]], INK3, 0.5);
    },

    // Elite Residence, 380 m: rounded crown with a spire.
    elite: function (g, pt) {
      var p = outline(pt, mirror([[21, 0], [21, 330], [17, 338], [14, 348], [9, 356], [4, 362]], [[-1, 380], [1, 380]]));
      building(g, p, pt, -22, 22, 330, 7);
      hair(g, pt, [[-7, 0, -7, 330], [7, 0, 7, 330], [-17, 338, -4, 362], [17, 338, 4, 362], [0, 330, 0, 362]], INK3, 0.5);
    },

    // 23 Marina, 392 m: tall shaft with a lattice crown tapering to a point.
    marina23: function (g, pt) {
      var p = outline(pt, mirror([[23, 0], [23, 342], [18, 350], [15, 362], [10, 370], [6, 378]], [[-1, 392], [1, 392]]));
      building(g, p, pt, -24, 24, 342, 7);
      hair(g, pt, [[-8, 0, -8, 342], [8, 0, 8, 342], [-18, 350, -6, 378], [18, 350, 6, 378], [-15, 362, 15, 362], [-10, 370, 10, 370], [-18, 350, 10, 370], [18, 350, -10, 370]], INK3, 0.5);
    },

    // Marina 101, 425 m: plain shaft with a stepped crown.
    marina101: function (g, pt) {
      var p = outline(pt, mirror([[25, 0], [25, 395], [21, 398], [21, 410], [14, 414], [14, 421], [6, 425]]));
      building(g, p, pt, -26, 26, 395, 7);
      hair(g, pt, [[0, 0, 0, 395], [-21, 404, 21, 404], [-14, 418, 14, 418]], INK3, 0.5);
    },

    // Jumeirah Beach Hotel, 104 m: the breaking wave beside Burj Al Arab.
    beachHotel: function (g, pt) {
      var top = bez([-118, 104], [-60, 98], [40, 42], [130, 20], 24);
      var p = outline(pt, [[-130, 0], [-130, 92]].concat(top).concat([[130, 0]]));
      building(g, p, pt, -132, 132, 104, 5);
      hair(g, pt, [[-70, 0, -70, 96], [0, 0, 0, 70], [70, 0, 70, 38]], INK3, 0.5);
    },

    // Burj Al Arab, 321 m, on its own island. The mast stands on the landward side,
    // the sail of fabric panels curves out to sea inside a braced steel edge, the
    // Al Muntaha sky bar is cantilevered off the mast, and the helipad sits near the top.
    burjAlArab: function (g, pt) {
      // The island and the causeway back to the shore.
      var isle = new Path2D(), i0 = pt(-74, 0), i1 = pt(94, 0), ic1 = pt(-46, 11), ic2 = pt(66, 11);
      isle.moveTo(i0[0], i0[1]);
      isle.bezierCurveTo(ic1[0], ic1[1], ic2[0], ic2[1], i1[0], i1[1]);
      isle.closePath();
      paint(g, isle, INK, LINE * 0.8);
      var causeway = [[92, 4.5, 214, 4.5], [92, 2, 214, 2]];
      for (var cx = 104; cx < 214; cx += 18) causeway.push([cx, 0, cx, 2]);
      hair(g, pt, causeway, INK3, 0.6);

      // The sail.
      var outer = bez([-24, 290], [22, 262], [66, 170], [62, 80], 24).concat(bez([62, 80], [59, 45], [52, 16], [44, 0], 12).slice(1));
      var sail = outline(pt, [[-30, 3], [-30, 302], [-27.5, 321], [-25, 302]].concat(outer));
      paint(g, sail, INK, LINE);

      g.save();
      g.clip(sail);
      // fabric panels, bowed between the mast and the leading edge
      g.strokeStyle = INK4;
      g.lineWidth = 0.5;
      g.beginPath();
      for (var y = 22; y < 286; y += 19) {
        var xr = xAtY(outer, y);
        if (xr === null) continue;
        var a = pt(-25, y), m = pt((xr - 25) / 2, y - 7), b = pt(xr, y + 4);
        g.moveTo(a[0], a[1]);
        g.quadraticCurveTo(m[0], m[1], b[0], b[1]);
      }
      g.stroke();
      g.restore();
      // rows of rooms in the wing beside the mast
      floors(g, sail, pt, -30, -14, 0, 282, 4.5, 0.7);

      // the braced steel edge along the curve of the sail
      var inner = outer.map(function (q) { return [q[0] - 7, q[1] - 1.5]; });
      g.strokeStyle = INK3; g.lineWidth = 0.6;
      polyline(g, pt, inner.slice(1, inner.length - 1));
      g.strokeStyle = INK4; g.lineWidth = 0.5;
      g.beginPath();
      for (var j = 2; j < outer.length - 2; j += 2) {
        var n0 = pt(inner[j - 1][0], inner[j - 1][1]), o = pt(outer[j][0], outer[j][1]), n1 = pt(inner[j + 1][0], inner[j + 1][1]);
        g.moveTo(n0[0], n0[1]); g.lineTo(o[0], o[1]); g.lineTo(n1[0], n1[1]);
      }
      g.stroke();

      // the mast: a double spine with cross-bracing
      var mast = [[-25, 3, -25, 300]];
      for (var y2 = 3; y2 < 290; y2 += 22) { mast.push([-30, y2, -25, y2 + 22]); mast.push([-25, y2, -30, y2 + 22]); }
      hair(g, pt, mast, INK3, 0.5);
      hair(g, pt, [[-28.6, 302, -28.6, 316], [-26.4, 302, -26.4, 316]], INK, 0.5);
      g.strokeStyle = INK; g.lineWidth = LINE; g.stroke(sail);

      // Al Muntaha, the sky bar, on its strut
      paint(g, outline(pt, [[-58, 196], [-58, 207], [-30, 211], [-30, 193]]), INK, LINE * 0.85);
      hair(g, pt, [[-30, 170, -52, 196], [-46, 196, -46, 207.5], [-38, 195, -38, 209]], INK, LINE * 0.6);

      // the helipad, a disc seen edge-on, on its own small truss
      hair(g, pt, [[38, 199, 50, 213], [43, 213, 46, 202], [36, 205, 44, 212]], INK, LINE * 0.6);
      var h = pt(52, 214);
      g.beginPath();
      g.ellipse(h[0], h[1], 14 * k, Math.max(1, 2.6 * k), 0, 0, Math.PI * 2);
      g.fillStyle = PAPER; g.fill();
      g.strokeStyle = INK; g.lineWidth = LINE * 0.85; g.stroke();
    },

    // JW Marriott Marquis, 355 m twins in Business Bay.
    marquis: function (g, pt) {
      [-30, 30].forEach(function (dx) {
        var p = outline(pt, [[dx - 26, 0], [dx - 26, 322], [dx - 21, 340], [dx - 11, 351], [dx, 355], [dx + 11, 351], [dx + 21, 340], [dx + 26, 322], [dx + 26, 0]]);
        building(g, p, pt, dx - 27, dx + 27, 355, 8);
        hair(g, pt, [[dx - 13, 0, dx - 13, 346], [dx, 0, dx, 355], [dx + 13, 0, dx + 13, 346]], INK3, 0.5);
      });
    },

    // Address Downtown, 302 m: sloping, stepped crown.
    address: function (g, pt) {
      var p = outline(pt, [[-25, 0], [-25, 262], [-14, 276], [-2, 288], [10, 302], [18, 295], [25, 280], [25, 0]]);
      building(g, p, pt, -26, 26, 302, 7);
      hair(g, pt, [[-8, 0, -8, 282], [8, 0, 8, 298]], INK3, 0.5);
    },

    // Address Boulevard, 370 m: slim shaft, crown and spire.
    boulevard: function (g, pt) {
      var p = outline(pt, mirror([[19, 0], [19, 318], [12, 338], [4, 350]], [[-1.2, 370], [1.2, 370]]));
      building(g, p, pt, -20, 20, 318, 7);
      hair(g, pt, [[0, 0, 0, 350], [-12, 338, 12, 338]], INK3, 0.5);
    },

    // Burj Khalifa, 828 m: the Y-plan's wings step back in a spiral, so each
    // side sets back at different heights, up to the core and the spire.
    khalifa: function (g, pt) {
      var L = [[50, 0], [50, 110], [44, 110], [44, 200], [37, 200], [37, 285], [31, 285], [31, 365], [25, 365], [25, 440], [19, 440], [19, 505], [14, 505], [14, 560], [9.5, 560], [9.5, 605], [6, 605], [6, 650], [4.5, 660]];
      var R = [[46, 0], [46, 150], [40, 150], [40, 245], [33, 245], [33, 325], [27, 325], [27, 400], [21, 400], [21, 470], [16, 470], [16, 530], [11, 530], [11, 585], [7.5, 585], [7.5, 630], [5, 630], [5, 650], [4, 660]];
      var pts = L.map(function (q) { return [-q[0], q[1]]; }).concat([[-0.7, 828], [0.7, 828]]).concat(R.slice().reverse());
      var p = outline(pt, pts);
      paint(g, p, INK, LINE);
      floors(g, p, pt, -52, 52, 0, 650, 7);
      bands(g, p, pt, [110, 150, 200, 245, 285, 325, 365, 400, 440, 470, 505, 530, 560, 585, 605, 630, 650]);
      hair(g, pt, [[0, 0, 0, 650], [-22, 0, -22, 365], [20, 0, 20, 400], [-10, 0, -10, 505], [9, 0, 9, 530]], INK3, 0.5);
      hair(g, pt, [[-3.6, 690, 3.6, 690], [-2.7, 730, 2.7, 730], [-1.9, 770, 1.9, 770], [-1.2, 800, 1.2, 800]], INK, 0.6);
      g.strokeStyle = INK; g.lineWidth = LINE; g.stroke(p);
    },

    // Emirates Towers: the 355 m office tower and the 309 m hotel, each with a sloping triangular crown.
    emirates: function (g, pt) {
      var office = outline(pt, [[-22, 0], [-22, 322], [-19.5, 330], [-18.8, 355], [-18, 330], [22, 270], [22, 0]]);
      building(g, office, pt, -23, 23, 330, 7);
      hair(g, pt, [[-6, 0, -6, 306], [-22, 270, 22, 270]], INK3, 0.5);
      var hotel = outline(pt, [[34, 0], [34, 280], [36.5, 288], [37.2, 309], [38, 288], [70, 238], [70, 0]]);
      building(g, hotel, pt, 33, 71, 288, 7);
      hair(g, pt, [[48, 0, 48, 267], [34, 238, 70, 238]], INK3, 0.5);
    },

    // Museum of the Future, 77 m: a torus on a grassed mound, its shell wrapped in calligraphy.
    museum: function (g, pt) {
      var mound = new Path2D(), a = pt(-84, 0), b = pt(84, 0), c1 = pt(-46, 17), c2 = pt(46, 17);
      mound.moveTo(a[0], a[1]);
      mound.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], b[0], b[1]);
      mound.closePath();
      paint(g, mound, INK, LINE);
      floors(g, mound, pt, -84, 84, 0, 14, 3.5, 0.45);
      var o = pt(0, 46), v = pt(5, 49);
      var ring = new Path2D();
      ring.ellipse(o[0], o[1], 50 * k, 35 * k, 0, 0, Math.PI * 2);
      g.fillStyle = PAPER; g.fill(ring);
      g.strokeStyle = INK; g.lineWidth = LINE; g.stroke(ring);
      var hole = new Path2D();
      hole.ellipse(v[0], v[1], 25 * k, 13 * k, 0, 0, Math.PI * 2);
      g.stroke(hole);
      g.strokeStyle = INK3; g.lineWidth = 0.5;
      [[44, 30, 0.85, 1.22], [44, 30, 1.32, 1.7], [44, 30, 1.8, 2.12], [44, 30, 0.1, 0.42], [37, 23, 0.95, 1.4], [37, 23, 1.55, 1.95], [37, 23, 0.2, 0.62], [31, 18, 1.1, 1.5]].forEach(function (s) {
        g.beginPath(); g.ellipse(o[0], o[1], s[0] * k, s[1] * k, 0, Math.PI * s[2], Math.PI * s[3]); g.stroke();
      });
    },

    // Dubai Frame, 150 m tall and 93 m wide, with the glass bridge across the top.
    frame: function (g, pt) {
      var p = outline(pt, [[-46.5, 0], [-46.5, 150], [46.5, 150], [46.5, 0], [29, 0], [29, 133], [-29, 133], [-29, 0]]);
      building(g, p, pt, -47, 47, 150, 6);
      hair(g, pt, [[-29, 141, 29, 141], [-38, 0, -38, 133], [38, 0, 38, 133]], INK3, 0.5);
    },
  };

  // Where each landmark stands across the panorama, west (left) to east (right).
  // Drawn in this order, so later ones sit in front.
  var LANDMARKS = [
    ["wheel", 0.055], ["cayan", 0.124], ["princess", 0.148], ["elite", 0.17], ["marina23", 0.19], ["marina101", 0.212],
    ["beachHotel", 0.47], ["burjAlArab", 0.4],
    ["marquis", 0.55], ["address", 0.603], ["boulevard", 0.66], ["khalifa", 0.632],
    ["emirates", 0.708], ["museum", 0.765], ["frame", 0.85],
  ];

  // Supporting towers in grey: [position, width m, height m, top].
  var TOWERS = [
    [0.098, 30, 245, "flat"], [0.108, 26, 210, "step"], [0.138, 30, 265, "crown"], [0.16, 28, 230, "flat"],
    [0.181, 26, 285, "slant"], [0.202, 28, 250, "step"], [0.226, 30, 270, "flat"], [0.24, 26, 205, "round"],
    [0.255, 32, 180, "flat"], [0.268, 28, 363, "crown"],
    [0.43, 34, 120, "flat"], [0.455, 30, 160, "step"], [0.48, 28, 140, "flat"], [0.5, 30, 185, "slant"],
    [0.53, 30, 230, "flat"], [0.578, 28, 250, "step"], [0.59, 26, 220, "round"], [0.645, 24, 210, "flat"],
    [0.672, 28, 260, "slant"], [0.687, 30, 328, "index"], [0.735, 26, 240, "flat"], [0.748, 28, 200, "step"],
    [0.795, 30, 149, "flat"], [0.905, 30, 120, "flat"], [0.93, 26, 90, "flat"], [0.96, 28, 140, "step"],
  ];

  // The low city behind it all: [from, to, lowest m, tallest m].
  var ZONES = [
    [0.0, 0.035, 10, 30], [0.035, 0.085, 15, 60], [0.085, 0.27, 60, 200], [0.27, 0.31, 30, 110],
    [0.31, 0.43, 8, 40], [0.43, 0.52, 25, 110], [0.52, 0.8, 40, 170], [0.8, 1.0, 10, 70],
  ];

  function tower(g, pt, w, h, top) {
    var hw = w / 2, pts, i;
    if (top === "slant") pts = [[-hw, 0], [-hw, h], [hw, h - w * 0.7], [hw, 0]];
    else if (top === "step") pts = [[-hw, 0], [-hw, h - 14], [-hw * 0.6, h - 14], [-hw * 0.6, h], [hw * 0.6, h], [hw * 0.6, h - 14], [hw, h - 14], [hw, 0]];
    else if (top === "crown") pts = [[-hw, 0], [-hw, h - 22], [-hw * 0.5, h - 9], [0, h], [hw * 0.5, h - 9], [hw, h - 22], [hw, 0]];
    else if (top === "index") pts = [[-hw, 0], [-hw, h - 30], [-hw * 0.2, h], [hw, h - 18], [hw, 0]];
    else if (top === "round") {
      pts = [[-hw, 0]];
      for (i = 0; i <= 8; i++) { var a = Math.PI - (i / 8) * Math.PI; pts.push([Math.cos(a) * hw, h - hw + Math.sin(a) * hw]); }
      pts.push([hw, 0]);
    } else pts = [[-hw, 0], [-hw, h], [hw, h], [hw, 0]];
    var p = outline(pt, pts);
    paint(g, p, INK3, 0.8);
    floors(g, p, pt, -hw - 1, hw + 1, 0, h, 9, 0.42);
    if (h > 120) hair(g, pt, [[0, 0, 0, h - 18]]);
    g.strokeStyle = INK3; g.lineWidth = 0.8; g.stroke(p);
  }

  // The render for the current theme: "loading", "failed", or the loaded image.
  function isDark() {
    var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(PAPER);
    if (!m) return document.documentElement.getAttribute("data-theme") === "dark";
    return parseInt(m[1], 16) * 0.3 + parseInt(m[2], 16) * 0.59 + parseInt(m[3], 16) * 0.11 < 128;
  }
  function skyline() {
    var key = isDark() ? "dark" : "light";
    var entry = skyImages[key];
    if (!entry) {
      var img = new Image();
      entry = skyImages[key] = { img: img, state: "loading" };
      img.decoding = "async";
      img.onload = function () { entry.state = "ready"; if (layers) { layers.city = cityLayer(); draw(); } };
      img.onerror = function () { entry.state = "failed"; if (layers) { layers.city = cityLayer(); draw(); } };
      img.src = MEDIA + "skyline-" + key + ".webp?v=" + SKY.version;
    }
    return entry.state === "ready" ? entry.img : entry.state;
  }

  function cityLayer() {
    var layer = newLayer(), g = layer.g, base = horizon, r = random(20261112);
    var X = function (f) { return offsetX + f * VW; };
    var onScreen = function (x, reach) { return x + reach > -10 && x - reach < W + 10; };

    // The 3D render, placed in metres so Burj Khalifa lands where the drawing had it.
    var sky = skyline();
    if (sky === "loading") return layer;
    if (sky !== "failed") {
      var dw = (SKY.right - SKY.left) * k, dh = SKY.height * k;
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = "high";
      g.drawImage(sky, X(SKY.burj) + SKY.left * k, base - dh, dw, dh);
      return layer;
    }

    // 1. The low city, tallest first so shorter blocks sit in front.
    var blocks = [];
    ZONES.forEach(function (z) {
      var f = z[0];
      while (f < z[1]) {
        var w = 16 + r() * 26, h = z[2] + Math.pow(r(), 1.6) * (z[3] - z[2]);
        blocks.push({ x: X(f), w: w, h: h, cap: r() < 0.18 });
        f += (w * k * (0.55 + r() * 0.65)) / VW;
      }
    });
    blocks.sort(function (a, b) { return b.h - a.h; });
    blocks.forEach(function (b) {
      if (!onScreen(b.x, b.w * k)) return;
      var pt = at(b.x, base), hw = b.w / 2;
      var p = outline(pt, [[-hw, 0], [-hw, b.h], [hw, b.h], [hw, 0]]);
      paint(g, p, INK4, 0.6);
      if (b.h > 45) floors(g, p, pt, -hw, hw, 0, b.h, 12, 0.32);
      if (b.cap) paint(g, outline(pt, [[-hw * 0.4, b.h], [-hw * 0.4, b.h + 7], [hw * 0.3, b.h + 7], [hw * 0.3, b.h]]), INK4, 0.6);
    });

    // 2. Supporting towers in grey.
    TOWERS.forEach(function (t) {
      var x = X(t[0]);
      if (onScreen(x, t[1] * k)) tower(g, at(x, base), t[1], t[2], t[3]);
    });

    // 3. The landmarks in ink.
    LANDMARKS.forEach(function (l) {
      var x = X(l[1]);
      if (onScreen(x, 140 * k)) LANDMARK[l[0]](g, at(x, base));
    });
    return layer;
  }

  // ---------- The desert ----------
  function tuft(g, x, y, s) {
    for (var i = -2; i <= 2; i++) {
      g.moveTo(x + i * s * 0.1, y);
      g.quadraticCurveTo(x + i * s * 0.22, y - s * 0.5, x + i * s * 0.4, y - s * (0.8 - Math.abs(i) * 0.14));
    }
  }

  function groundLayer() {
    var layer = newLayer(), g = layer.g, r = random(77), i;
    var depth = H - horizon;

    // The sand: a soft grey wash that deepens a little towards the viewer.
    // It is opaque, so it also hides the city while the city rises into place.
    var sand = g.createLinearGradient(0, horizon, 0, H);
    sand.addColorStop(0, SAND);
    sand.addColorStop(1, SAND_DEEP);
    g.fillStyle = sand;
    g.fillRect(-2, horizon, W + 4, depth + 2);

    g.strokeStyle = INK3;
    g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(0, horizon); g.lineTo(W, horizon); g.stroke();

    // Dune crests: a long windward slope up to the crest, then a short, steep slip face,
    // with a lighter shadow line under the slip face. Nearer dunes are wider and taller.
    var crests = [[0.1, 0.2], [0.36, 0.26], [0.62, 0.18], [0.88, 0.27], [0.22, 0.6], [0.53, 0.68], [0.83, 0.58], [0.04, 0.93], [0.4, 0.97], [0.7, 0.9]];
    g.lineCap = "round";
    g.save();
    g.globalAlpha = 0.6;
    g.strokeStyle = INK3;
    g.lineWidth = 0.7;
    g.beginPath();
    crests.forEach(function (d) {
      var cx = d[0] * W, y = horizon + depth * d[1];
      var w = W * (0.07 + 0.11 * d[1]), h = (3 + 9 * d[1]) * (H / 440);
      g.moveTo(cx - w, y);
      g.bezierCurveTo(cx - w * 0.45, y - h * 0.15, cx - w * 0.05, y - h, cx + w * 0.22, y - h);
      g.bezierCurveTo(cx + w * 0.3, y - h * 0.9, cx + w * 0.36, y - h * 0.2, cx + w * 0.5, y + h * 0.05);
    });
    g.stroke();
    g.globalAlpha = 0.35;
    g.beginPath();
    crests.forEach(function (d) {
      var cx = d[0] * W, y = horizon + depth * d[1];
      var w = W * (0.07 + 0.11 * d[1]), h = (3 + 9 * d[1]) * (H / 440);
      for (var s = 1; s <= 3; s++) {
        var x0 = cx + w * (0.22 + s * 0.045), y0 = y - h * (1 - s * 0.22);
        g.moveTo(x0, y0);
        g.lineTo(x0 + w * 0.08, y0 + h * 0.25);
      }
    });
    g.stroke();
    g.restore();

    // Sparse sand marks, closer together towards the horizon. The caravan's track stays clear.
    var track = unit * 0.16;
    g.save();
    g.globalAlpha = 0.55;
    g.strokeStyle = INK3;
    g.lineWidth = 0.6;
    g.beginPath();
    var marks = Math.round((W / 1440) * 260);
    for (i = 0; i < marks; i++) {
      var f = Math.pow(r(), 1.7), y = horizon + 4 + f * (depth - 6);
      if (Math.abs(y - groundY) < track) continue;
      var x0 = r() * W, len = 2 + r() * 6 * (0.4 + f);
      g.moveTo(x0, Math.round(y) + 0.5);
      g.lineTo(x0 + len, Math.round(y) + 0.5);
    }
    g.stroke();
    g.restore();

    // Desert scrub.
    g.strokeStyle = INK3;
    g.lineWidth = 0.7;
    g.beginPath();
    var tufts = Math.round((W / 1440) * 24);
    for (i = 0; i < tufts; i++) {
      var ft = 0.15 + 0.85 * r(), yt = horizon + ft * depth;
      if (Math.abs(yt - groundY) < track + 4) continue;
      tuft(g, r() * W, yt, (3 + 8 * ft) * (H / 440));
    }
    g.stroke();
    g.lineCap = "butt";
    return layer;
  }

  // ---------- Camels ----------
  // Drawn in shoulder heights: ground at y = 0, y up, facing right.
  function spline(g, pts, closed) {
    var n = pts.length;
    g.moveTo(pts[0][0], pts[0][1]);
    var segs = closed ? n : n - 1;
    for (var i = 0; i < segs; i++) {
      var p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      if (!closed) { if (i === 0) p0 = p1; if (i + 2 >= n) p3 = p2; }
      g.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
    }
    if (closed) g.closePath();
  }

  var BODY = [
    [0.34, 0.96], [0.22, 1.08], [0.06, 1.24], [-0.06, 1.28], [-0.2, 1.2], [-0.32, 1.04], [-0.42, 0.96], [-0.48, 0.86], [-0.47, 0.74],
    [-0.42, 0.64], [-0.3, 0.6], [-0.14, 0.58], [0.08, 0.57], [0.22, 0.58], [0.34, 0.6], [0.42, 0.68], [0.44, 0.8], [0.4, 0.92],
  ];
  var NECK = [
    [0.3, 0.9], [0.42, 0.93], [0.54, 0.9], [0.64, 0.9], [0.72, 0.97], [0.77, 1.07], [0.8, 1.15], [0.86, 1.18], [0.95, 1.15], [1.03, 1.1],
    [1.06, 1.05], [1.03, 1.01], [0.95, 1.02], [0.86, 1.04], [0.8, 1.0], [0.75, 0.88], [0.68, 0.78], [0.58, 0.72], [0.48, 0.72], [0.42, 0.76],
  ];
  var EAR = [[0.82, 1.17], [0.81, 1.22], [0.845, 1.18]];
  var TAIL = [[-0.47, 0.9], [-0.515, 0.8], [-0.525, 0.64], [-0.49, 0.6], [-0.5, 0.78], [-0.46, 0.86]];
  var BLANKET = [[-0.27, 1.08], [-0.15, 1.235], [0.0, 1.29], [0.14, 1.2], [0.23, 1.06], [0.21, 0.86], [-0.25, 0.86]];
  var NECK_PIVOT = [0.4, 0.84];

  function ik(ax, ay, tx, ty, l1, l2, bend) {
    var dx = tx - ax, dy = ty - ay, d = Math.sqrt(dx * dx + dy * dy);
    d = clamp(d, Math.abs(l1 - l2) + 1e-4, l1 + l2 - 1e-4);
    var a = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
    var base = Math.atan2(dy, dx) + bend * a;
    return [ax + Math.cos(base) * l1, ay + Math.sin(base) * l1];
  }

  // One tapered bone with a round joint, filled straight away so overlaps never cancel out.
  function limb(g, a, b, wa, wb) {
    var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.sqrt(dx * dx + dy * dy) || 1;
    var nx = -dy / len, ny = dx / len;
    g.beginPath();
    g.moveTo(a[0] + nx * wa / 2, a[1] + ny * wa / 2);
    g.lineTo(b[0] + nx * wb / 2, b[1] + ny * wb / 2);
    g.lineTo(b[0] - nx * wb / 2, b[1] - ny * wb / 2);
    g.lineTo(a[0] - nx * wa / 2, a[1] - ny * wa / 2);
    g.closePath();
    g.fill();
    g.beginPath();
    g.arc(b[0], b[1], wb / 2, 0, Math.PI * 2);
    g.fill();
  }

  function legPose(leg, phase, bob) {
    var p = (phase + leg.offset) % 1, hx, hy;
    if (p < STANCE) {
      hx = STRIDE / 2 - STRIDE * (p / STANCE);
      hy = 0;
    } else {
      var s = (p - STANCE) / (1 - STANCE);
      var e = s < 0.5 ? 2 * s * s : 1 - Math.pow(-2 * s + 2, 2) / 2;
      hx = -STRIDE / 2 + STRIDE * e;
      hy = leg.lift * Math.pow(Math.sin(Math.PI * s), 0.85);
    }
    var ax = leg.ax, ay = leg.ay + bob;
    var tx = ax + hx, ty = hy + 0.025; // the foot pad
    return { anchor: [ax, ay], knee: ik(ax, ay, tx, ty, leg.l1, leg.l2, leg.bend), foot: [tx, ty] };
  }

  function drawLeg(g, leg, pose) {
    limb(g, pose.anchor, pose.knee, leg.w1, leg.w2 * 1.35);
    limb(g, pose.knee, pose.foot, leg.w2 * 1.2, leg.w2 * 0.9);
    g.beginPath();
    g.ellipse(pose.foot[0] + 0.015, pose.foot[1] - 0.008, 0.05, 0.02, 0, 0, Math.PI * 2); // broad soft foot
    g.fill();
  }

  function neckAngle(phase) { return 0.045 * Math.sin(phase * Math.PI * 4 + 0.6); }
  function bobAt(phase) { return 0.014 * Math.cos(phase * Math.PI * 4); }
  function rotate(p, pivot, a) {
    var c = Math.cos(a), s = Math.sin(a), dx = p[0] - pivot[0], dy = p[1] - pivot[1];
    return [pivot[0] + dx * c - dy * s, pivot[1] + dx * s + dy * c];
  }

  function drawCamel(x, ground, s, phase, blanket) {
    var bob = bobAt(phase), nod = neckAngle(phase), swish = 0.08 * Math.sin(phase * Math.PI * 2 + 1.1);

    ctx.save();
    ctx.translate(x, ground);
    ctx.strokeStyle = INK;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = Math.max(0.5, s * 0.012);
    ctx.beginPath();
    for (var k = 0; k < 4; k++) {
      var half = s * (0.6 - k * 0.12);
      ctx.moveTo(-half - s * 0.03, 1 + k * 1.7);
      ctx.lineTo(half - s * 0.03, 1 + k * 1.7);
    }
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(x, ground);
    ctx.scale(s, -s);
    var poses = LEGS.map(function (leg) { return legPose(leg, phase, bob); });

    ctx.fillStyle = FAR_SIDE;
    LEGS.forEach(function (leg, i) { if (!leg.near) drawLeg(ctx, leg, poses[i]); });

    ctx.fillStyle = INK;
    ctx.save();
    ctx.translate(-0.47, 0.9 + bob);
    ctx.rotate(swish);
    ctx.translate(0.47, -0.9);
    ctx.beginPath(); spline(ctx, TAIL, true); ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(0, bob);
    ctx.beginPath(); spline(ctx, BODY, true); ctx.fill();

    ctx.save();
    ctx.translate(NECK_PIVOT[0], NECK_PIVOT[1]);
    ctx.rotate(nod);
    ctx.translate(-NECK_PIVOT[0], -NECK_PIVOT[1]);
    ctx.beginPath(); spline(ctx, NECK, true); ctx.fill();
    ctx.beginPath(); spline(ctx, EAR, true); ctx.fill();
    ctx.strokeStyle = PAPER;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 0.012;
    ctx.beginPath();
    ctx.moveTo(0.5, 0.86); ctx.quadraticCurveTo(0.64, 0.84, 0.72, 0.93);
    ctx.moveTo(0.88, 1.13); ctx.lineTo(1.0, 1.08);
    ctx.stroke();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = PAPER;
    ctx.beginPath(); ctx.arc(0.9, 1.115, 0.014, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // engraved highlights on the hump and thigh
    ctx.save();
    ctx.beginPath(); spline(ctx, BODY, true); ctx.clip();
    ctx.strokeStyle = PAPER;
    ctx.globalAlpha = 0.38;
    ctx.lineWidth = 0.011;
    ctx.beginPath();
    ctx.moveTo(-0.3, 1.0); ctx.quadraticCurveTo(-0.08, 1.2, 0.18, 1.02);
    ctx.moveTo(-0.29, 0.66); ctx.arc(-0.38, 0.8, 0.17, Math.PI * 1.25, Math.PI * 1.85);
    ctx.moveTo(0.18, 0.66); ctx.quadraticCurveTo(0.0, 0.62, -0.18, 0.66);
    ctx.stroke();
    ctx.restore();

    if (blanket) {
      ctx.fillStyle = PAPER;
      ctx.beginPath(); spline(ctx, BLANKET, true); ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.014;
      ctx.beginPath();
      ctx.moveTo(-0.24, 0.91); ctx.lineTo(0.215, 0.91);
      ctx.moveTo(-0.245, 0.95); ctx.lineTo(0.22, 0.95);
      ctx.moveTo(-0.2, 1.12); ctx.quadraticCurveTo(0.0, 1.22, 0.17, 1.1);
      for (var t = -0.22; t <= 0.2; t += 0.055) { ctx.moveTo(t, 0.86); ctx.lineTo(t, 0.825); }
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = INK;
    LEGS.forEach(function (leg, i) { if (leg.near) drawLeg(ctx, leg, poses[i]); });
    ctx.restore();
  }

  // Where a camel's nose and tail are on the canvas, for the rope between them.
  function noseAt(x, ground, s, phase) { var p = rotate([1.05, 1.03], NECK_PIVOT, neckAngle(phase)); return [x + p[0] * s, ground - (p[1] + bobAt(phase)) * s]; }
  function tailAt(x, ground, s, phase) { return [x - 0.47 * s, ground - (0.88 + bobAt(phase)) * s]; }

  // The rendered caravan for the current theme, with a black copy of every frame for
  // the shadows: "loading", "failed", or { img, shadow }.
  function camelSheet() {
    var key = isDark() ? "dark" : "light";
    var entry = camelSheets[key];
    if (!entry) {
      var img = new Image();
      entry = camelSheets[key] = { state: "loading" };
      img.decoding = "async";
      img.onload = function () {
        var c = document.createElement("canvas");
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        var g = c.getContext("2d");
        g.drawImage(img, 0, 0);
        g.globalCompositeOperation = "source-in";
        g.fillStyle = "#000";
        g.fillRect(0, 0, c.width, c.height);
        entry.img = img;
        entry.shadow = c;
        entry.state = "ready";
        if (layers) draw();
      };
      img.onerror = function () { entry.state = "failed"; if (layers) draw(); };
      img.src = MEDIA + "camels-" + key + ".webp?v=" + CAMELS.version;
    }
    return entry.state === "ready" ? entry : entry.state;
  }

  // The 3D caravan: the frame for this moment of the walk, and its shadow laid on the
  // sand, stretching back and to the right, away from the morning sun.
  function drawCaravanSprite(sheet) {
    var f = Math.floor(lead.phase * CAMELS.frames) % CAMELS.frames;
    var sx = (f % CAMELS.cols) * CAMELS.fw, sy = Math.floor(f / CAMELS.cols) * CAMELS.fh;
    var s = unit / CAMELS.ppu;
    var dx = lead.x - CAMELS.ox * s, dy = groundY - CAMELS.oy * s, dw = CAMELS.fw * s, dh = CAMELS.fh * s;
    var A = 0.75, B = 0.12; // a point h above the sand casts its shadow A*h to the right and B*h up
    ctx.save();
    ctx.setTransform(DPR, 0, -A * DPR, B * DPR, A * groundY * DPR, groundY * (1 - B) * DPR);
    ctx.globalAlpha = (isDark() ? 0.42 : 0.16) / 3;
    for (var i = -1; i <= 1; i++) ctx.drawImage(sheet.shadow, sx, sy, CAMELS.fw, CAMELS.fh, dx + i * unit * 0.02, dy, dw, dh);
    ctx.restore();
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(sheet.img, sx, sy, CAMELS.fw, CAMELS.fh, dx, dy, dw, dh);
    ctx.restore();
  }

  function drawCaravan() {
    var sheet = camelSheet();
    if (sheet === "loading") return;
    if (sheet !== "failed") { drawCaravanSprite(sheet); return; }
    var camels = CARAVAN.map(function (c) { return { x: lead.x - c.back * unit, phase: (lead.phase + c.phase) % 1, blanket: c.blanket }; });
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(0.6, unit * 0.012);
    ctx.beginPath();
    for (var i = 1; i < camels.length; i++) {
      var a = noseAt(camels[i].x, groundY, unit, camels[i].phase), b = tailAt(camels[i - 1].x, groundY, unit, camels[i - 1].phase);
      ctx.moveTo(a[0], a[1]);
      ctx.quadraticCurveTo((a[0] + b[0]) / 2, Math.max(a[1], b[1]) + unit * 0.18, b[0], b[1]);
    }
    ctx.stroke();
    ctx.restore();
    for (var j = camels.length - 1; j >= 0; j--) drawCamel(camels[j].x, groundY, unit, camels[j].phase, camels[j].blanket);
  }

  // ---------- Build and draw ----------
  function build() {
    readColors();
    var rect = canvas.getBoundingClientRect();
    W = Math.max(1, Math.round(rect.width));
    H = Math.max(1, Math.round(rect.height));
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);

    horizon = Math.round(H * 0.64) + 0.5;
    groundY = horizon + (H - horizon) * 0.56;
    unit = H * (H < 300 ? 0.13 : 0.11);
    // On narrow screens the panorama keeps its real proportions and is cropped
    // around Downtown, instead of squeezing every landmark into the width.
    VW = Math.max(W, H * 3.2);
    offsetX = clamp(W / 2 - 0.63 * VW, W - VW, 0);
    k = (horizon - H * 0.07) / 828;
    LINE = H < 300 ? 0.8 : 1;

    layers = { city: cityLayer(), ground: groundLayer() };
    if (lead.x < 0) lead.x = W * (reduceMotion ? 0.62 : 0.4);
  }

  function speed() { return (STRIDE / (STANCE * CYCLE)) * unit; }

  function draw() {
    if (!layers) return;
    var r = canvas.getBoundingClientRect(), vh = window.innerHeight || 1;
    var rise = reduceMotion ? 1 : clamp((vh - r.top) / (r.height * 1.05), 0, 1);
    var ease = 1 - Math.pow(1 - rise, 3);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(layers.city.canvas, 0, (1 - ease) * H * 0.2, W, H);
    ctx.drawImage(layers.ground.canvas, 0, 0, W, H);
    drawCaravan();
  }

  function tick(t) {
    rafId = 0;
    if (!visible) { lastT = 0; return; }
    var dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 0;
    lastT = t;
    lead.phase = (lead.phase + dt / CYCLE) % 1;
    lead.x += speed() * dt;
    var tail = CARAVAN[CARAVAN.length - 1].back;
    if (lead.x - (tail + 0.6) * unit > W) lead.x = -1.2 * unit;
    draw();
    rafId = requestAnimationFrame(tick);
  }
  function start() { if (!rafId && !reduceMotion) { lastT = 0; rafId = requestAnimationFrame(tick); } }

  // Drawn once, when the footer comes within reach, not on page load.
  var built = false;
  function ensureBuilt() {
    if (built) return;
    built = true;
    build();
    draw();
  }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting) ensureBuilt();
    }, { rootMargin: "900px 0px" }).observe(canvas);
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) { ensureBuilt(); start(); }
    }, { rootMargin: "120px 0px" }).observe(canvas);
  } else { ensureBuilt(); visible = true; start(); }

  window.addEventListener("scroll", function () { if (built && !rafId) draw(); }, { passive: true });

  var resizeTimer = 0;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (!built) return;
      var rect = canvas.getBoundingClientRect();
      if (Math.round(rect.width) === W && Math.abs(rect.height - H) < 2) return;
      var fraction = W ? lead.x / W : 0.5;
      build();
      lead.x = fraction * W;
      draw();
    }, 160);
  });

  // Redraw in the new colours when the theme is switched.
  if ("MutationObserver" in window) {
    new MutationObserver(function () {
      if (!built) return;
      var fraction = W ? lead.x / W : 0.5;
      build();
      lead.x = fraction * W;
      draw();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  }
})();

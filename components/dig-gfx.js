// Painting for the underground: continuous noise textures per layer (no tile grid in the picture), item sprites drawn as
// shaded vector shapes, the student and the owl as jointed figures, and the courtyard strip. Units are tiles everywhere;
// the caller sets the canvas transform. Colours come from tokens.css.
const DG_N = 256, DG_TPT = 64, DG_SP = 96;

if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    const q = Array.isArray(r) ? r : [r, r, r, r], [a, b, c, d] = q.length === 4 ? q : [q[0], q[0], q[0], q[0]];
    this.moveTo(x + a, y);
    this.lineTo(x + w - b, y); this.quadraticCurveTo(x + w, y, x + w, y + b);
    this.lineTo(x + w, y + h - c); this.quadraticCurveTo(x + w, y + h, x + w - c, y + h);
    this.lineTo(x + d, y + h); this.quadraticCurveTo(x, y + h, x, y + h - d);
    this.lineTo(x, y + a); this.quadraticCurveTo(x, y, x + a, y);
    this.closePath();
  };
}

const DG_hex = s => {
  const h = s.trim().replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};
const DG_css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const DG_mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const DG_BLACK = [0, 0, 0], DG_WHITE = [255, 255, 255];
const DG_rng = seed => { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); };
const DG_hash = (a, b) => (Math.imul(a + 1, 73856093) ^ Math.imul(b + 7, 19349663)) >>> 0;
function DG_canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

// ---- noise fields over a wrapping DG_N x DG_N square ----
function DG_field(seed, per) {
  const r = DG_rng(seed), g = new Float32Array(per * per), out = new Float32Array(DG_N * DG_N), f = per / DG_N;
  for (let i = 0; i < g.length; i++) g[i] = r();
  for (let y = 0; y < DG_N; y++) {
    const fy = y * f, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), ya = (y0 % per) * per, yb = ((y0 + 1) % per) * per;
    for (let x = 0; x < DG_N; x++) {
      const fx = x * f, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), xa = x0 % per, xb = (x0 + 1) % per;
      const top = g[ya + xa] + (g[ya + xb] - g[ya + xa]) * sx, bot = g[yb + xa] + (g[yb + xb] - g[yb + xa]) * sx;
      out[y * DG_N + x] = top + (bot - top) * sy;
    }
  }
  return out;
}
function DG_fbm(seed, parts) {
  const out = new Float32Array(DG_N * DG_N);
  parts.forEach(([per, w], k) => { const f = DG_field(seed + k * 101, per); for (let i = 0; i < out.length; i++) out[i] += f[i] * w; });
  return out;
}
// nearest and second nearest of n wrapping points: distances in pixels and the nearest point's index
function DG_cells(seed, n) {
  const r = DG_rng(seed), px = [], py = [], N = DG_N, f1 = new Float32Array(N * N), f2 = new Float32Array(N * N), id = new Uint8Array(N * N);
  for (let k = 0; k < n; k++) { px.push(r() * N); py.push(r() * N); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let a = 1e9, b = 1e9, w = 0;
    for (let k = 0; k < n; k++) {
      let dx = Math.abs(x - px[k]), dy = Math.abs(y - py[k]);
      if (dx > N / 2) dx = N - dx;
      if (dy > N / 2) dy = N - dy;
      const d = dx * dx + dy * dy;
      if (d < a) { b = a; a = d; w = k; } else if (d < b) b = d;
    }
    const i = y * N + x;
    f1[i] = Math.sqrt(a); f2[i] = Math.sqrt(b); id[i] = w;
  }
  return { f1, f2, id, r };
}
function DG_ramp(stops) {
  const out = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let k = 0;
    while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
    const [t0, c0] = stops[k], [t1, c1] = stops[k + 1], c = DG_mix(c0, c1, Math.max(0, Math.min(1, (t - t0) / (t1 - t0 || 1))));
    out[i * 3] = c[0]; out[i * 3 + 1] = c[1]; out[i * 3 + 2] = c[2];
  }
  return out;
}
// height field -> picture: colour by height, then lit from the upper left so bumps read as relief
function DG_bake(H, ramp, emboss, grain, seed) {
  const N = DG_N, c = DG_canvas(N, N), x2 = c.getContext('2d'), img = x2.createImageData(N, N), d = img.data, r = DG_rng(seed);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, h = Math.max(0, Math.min(1, H[i]));
    const e = (H[(((y - 1) & 255) << 8) | ((x - 1) & 255)] - H[(((y + 1) & 255) << 8) | ((x + 1) & 255)]) * emboss;
    const k = 1 + e + (r() - 0.5) * grain, q = Math.round(h * 255) * 3;
    d[i * 4] = ramp[q] * k; d[i * 4 + 1] = ramp[q + 1] * k; d[i * 4 + 2] = ramp[q + 2] * k; d[i * 4 + 3] = 255;
  }
  x2.putImageData(img, 0, 0);
  return c;
}

function DG_texSoft(P, seed) {
  const H = DG_fbm(seed, [[6, 0.45], [19, 0.3], [53, 0.25]]);
  return DG_bake(H, DG_ramp([[0, DG_mix(P.b, P.e, 0.35)], [0.35, P.b], [0.6, P.a], [0.85, P.a], [1, P.c]]), 1.7, 0.16, seed);
}
function DG_texHard(P, seed) {
  const H = DG_fbm(seed, [[8, 0.6], [31, 0.4]]), C = DG_cells(seed + 7, 44), rad = [];
  for (let k = 0; k < 44; k++) rad.push(5 + C.r() * 8);
  for (let i = 0; i < H.length; i++) {
    const q = C.f1[i] / rad[C.id[i]];
    H[i] = q < 1 ? 0.5 + 0.5 * Math.sqrt(1 - q * q) * (0.75 + 0.25 * H[i]) : H[i] * 0.42;
  }
  return DG_bake(H, DG_ramp([[0, DG_mix(P.b, P.e, 0.6)], [0.2, DG_mix(P.b, P.e, 0.25)], [0.45, P.b], [0.72, P.a], [1, P.c]]), 3.2, 0.08, seed);
}
function DG_texRock(lo, mid, hi, seed, n, accent) {
  const H = DG_fbm(seed, [[9, 0.6], [37, 0.4]]), C = DG_cells(seed + 3, n), tone = [];
  for (let k = 0; k < n; k++) tone.push(C.r());
  for (let i = 0; i < H.length; i++) {
    const crack = Math.min(1, (C.f2[i] - C.f1[i]) / 5);
    H[i] = crack * (0.5 + 0.3 * tone[C.id[i]] + 0.2 * H[i]);
  }
  const c = DG_bake(H, DG_ramp([[0, DG_mix(lo, DG_BLACK, 0.5)], [0.3, lo], [0.55, mid], [0.82, DG_mix(mid, hi, 0.55)], [1, hi]]), 4.2, 0.06, seed);
  if (accent) {
    const x2 = c.getContext('2d'), r = DG_rng(seed + 11);
    x2.fillStyle = DG_css(accent, 0.75);
    for (let k = 0; k < 26; k++) { const x = r() * DG_N, y = r() * DG_N; x2.beginPath(); x2.ellipse(x, y, 1 + r() * 2.2, 0.8 + r(), r() * 3, 0, 7); x2.fill(); }
  }
  return c;
}
function DG_texCave(P, seed) {
  const H = DG_fbm(seed, [[7, 0.5], [29, 0.5]]);
  return DG_bake(H, DG_ramp([[0, DG_mix(P.e, DG_BLACK, 0.55)], [0.5, DG_mix(P.e, DG_BLACK, 0.12)], [1, DG_mix(P.e, P.b, 0.3)]]), 1.8, 0.06, seed);
}
// courses of dressed stone, two per tile
function DG_texBrick(lo, mid, hi, seed) {
  const N = DG_N, H = DG_fbm(seed, [[11, 0.6], [43, 0.4]]), r = DG_rng(seed + 5), tone = [];
  for (let k = 0; k < 64; k++) tone.push(r());
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const row = y >> 5, xx = (x + (row & 1) * 32) & 255, col = xx >> 6, ex = Math.min(xx & 63, 63 - (xx & 63)), ey = Math.min(y & 31, 31 - (y & 31));
    const edge = Math.min(1, 0.35 + Math.min(ex, ey) / 2.2), i = y * N + x;
    H[i] = edge * (0.5 + 0.32 * tone[(row * 4 + col) & 63] + 0.18 * H[i]);
  }
  return DG_bake(H, DG_ramp([[0, DG_mix(lo, DG_BLACK, 0.4)], [0.3, lo], [0.6, mid], [1, hi]]), 1.6, 0.07, seed);
}

function DG_pattern(ctx, tex) {
  const p = ctx.createPattern(tex, 'repeat');
  p.setTransform(new DOMMatrix([1 / DG_TPT, 0, 0, 1 / DG_TPT, 0, 0]));
  return p;
}

// a picture of w x h tiles with a margin for glow; paint() works in tiles
function DG_sprite(w, h, m, paint) {
  const c = DG_canvas((w + 2 * m) * DG_SP, (h + 2 * m) * DG_SP), x = c.getContext('2d');
  x.setTransform(DG_SP, 0, 0, DG_SP, m * DG_SP, m * DG_SP);
  x.lineJoin = 'round';
  x.lineCap = 'round';
  paint(x);
  return { img: c, m, w: w + 2 * m, h: h + 2 * m };
}
const DG_put = (ctx, s, x, y) => ctx.drawImage(s.img, x - s.m, y - s.m, s.w, s.h);
function DG_glow(ctx, x, y, r, c, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, DG_css(c, a));
  g.addColorStop(1, DG_css(c, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function DG_poly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
}
const DG_lin = (ctx, x0, y0, x1, y1, stops) => {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [t, c, a] of stops) g.addColorStop(t, DG_css(c, a === undefined ? 1 : a));
  return g;
};

// ---- item sprites ----
function DG_shard(x, bx, by, len, wid, ang, o) {
  x.save();
  x.translate(bx, by);
  x.rotate(ang);
  const w = wid / 2, s = -len * 0.72;
  DG_poly(x, [-w, 0, -w, s, 0, -len, 0, 0]);
  x.fillStyle = DG_lin(x, -w, 0, 0, 0, [[0, o.l], [1, o.m]]);
  x.fill();
  DG_poly(x, [0, 0, 0, -len, w, s, w, 0]);
  x.fillStyle = DG_lin(x, 0, 0, w, 0, [[0, o.m], [1, o.d]]);
  x.fill();
  DG_poly(x, [-w, s, 0, -len, w, s, 0, s + len * 0.1]);
  x.fillStyle = DG_css(DG_mix(o.l, DG_WHITE, 0.5), 0.75);
  x.fill();
  x.strokeStyle = DG_css(DG_WHITE, 0.7);
  x.lineWidth = 0.012;
  x.beginPath(); x.moveTo(-w * 0.55, -len * 0.1); x.lineTo(-w * 0.55, s * 0.95); x.stroke();
  x.restore();
}
function DG_gem(x, cx, cy, rad, o, r) {
  const n = 7, pts = [];
  for (let k = 0; k < n; k++) { const a = (k / n) * 6.283 + r() * 0.3, q = rad * (0.82 + r() * 0.25); pts.push(cx + Math.cos(a) * q, cy + Math.sin(a) * q * 0.9); }
  for (let k = 0; k < n; k++) {
    const j = ((k + 1) % n) * 2, a = (k + 0.5) / n * 6.283, lit = Math.max(0, Math.cos(a + 2.3));
    DG_poly(x, [cx, cy, pts[k * 2], pts[k * 2 + 1], pts[j], pts[j + 1]]);
    x.fillStyle = DG_css(lit > 0.5 ? DG_mix(o.m, o.l, lit) : DG_mix(o.d, o.m, 0.3 + lit));
    x.fill();
  }
  DG_poly(x, pts);
  x.strokeStyle = DG_css(DG_mix(o.d, DG_BLACK, 0.3), 0.8);
  x.lineWidth = 0.014;
  x.stroke();
  x.fillStyle = DG_css(DG_WHITE, 0.8);
  x.beginPath(); x.ellipse(cx - rad * 0.3, cy - rad * 0.35, rad * 0.2, rad * 0.11, -0.6, 0, 7); x.fill();
}
function DG_ore(kind, o) {
  return DG_sprite(1, 1, 0.25, x => {
    const r = DG_rng(kind * 977 + 31);
    DG_glow(x, 0.5, 0.55, 0.62, o.m, 0.3);
    if (kind % 2) {
      const n = 3 + (kind % 3);
      for (let k = 0; k < n; k++) DG_gem(x, 0.26 + r() * 0.48, 0.3 + r() * 0.44, 0.1 + r() * 0.09, o, r);
    } else {
      const n = 4 + (kind % 3), wide = 0.1 + (kind % 4) * 0.02;
      x.fillStyle = DG_css(DG_mix(o.d, DG_BLACK, 0.55), 0.8);
      x.beginPath(); x.ellipse(0.5, 0.8, 0.3, 0.09, 0, 0, 7); x.fill();
      for (let k = 0; k < n; k++) {
        const u = n === 1 ? 0.5 : k / (n - 1), mid = 1 - Math.abs(u - 0.5) * 2;
        DG_shard(x, 0.28 + u * 0.44 + (r() - 0.5) * 0.05, 0.8 + (r() - 0.5) * 0.04, 0.26 + mid * 0.28 + r() * 0.08, wide + r() * 0.05, (u - 0.5) * 1.3 + (r() - 0.5) * 0.25, o);
      }
    }
  });
}
function DG_boulder(C) {
  return DG_sprite(1, 1, 0.1, x => {
    const r = DG_rng(4242), n = 11, pts = [];
    for (let k = 0; k < n; k++) { const a = (k / n) * 6.283, q = 0.43 + (r() - 0.5) * 0.07; pts.push(0.5 + Math.cos(a) * q, 0.52 + Math.sin(a) * q * 0.95); }
    x.beginPath();
    x.moveTo((pts[0] + pts[2 * n - 2]) / 2, (pts[1] + pts[2 * n - 1]) / 2);
    for (let k = 0; k < n; k++) { const j = ((k + 1) % n) * 2; x.quadraticCurveTo(pts[k * 2], pts[k * 2 + 1], (pts[k * 2] + pts[j]) / 2, (pts[k * 2 + 1] + pts[j + 1]) / 2); }
    x.closePath();
    const g = x.createRadialGradient(0.36, 0.34, 0.04, 0.5, 0.52, 0.5);
    g.addColorStop(0, DG_css(C['boulder-light']));
    g.addColorStop(0.5, DG_css(C.boulder));
    g.addColorStop(1, DG_css(DG_mix(C['boulder-dark'], DG_BLACK, 0.35)));
    x.fillStyle = g;
    x.fill();
    x.save();
    x.clip();
    for (let k = 0; k < 60; k++) {
      x.fillStyle = DG_css(r() < 0.5 ? C['boulder-light'] : C['boulder-dark'], 0.12 + r() * 0.18);
      x.beginPath(); x.ellipse(r(), r(), 0.01 + r() * 0.035, 0.008 + r() * 0.02, r() * 3, 0, 7); x.fill();
    }
    x.strokeStyle = DG_css(DG_mix(C['boulder-dark'], DG_BLACK, 0.4), 0.7);
    x.lineWidth = 0.014;
    for (const [ax, ay] of [[0.62, 0.3], [0.3, 0.62]]) {
      x.beginPath(); x.moveTo(ax, ay);
      let px = ax, py = ay;
      for (let k = 0; k < 4; k++) { px += (r() - 0.3) * 0.1; py += 0.05 + r() * 0.06; x.lineTo(px, py); }
      x.stroke();
    }
    x.restore();
    x.strokeStyle = DG_css(DG_mix(C['boulder-dark'], DG_BLACK, 0.5), 0.9);
    x.lineWidth = 0.02;
    x.stroke();
  });
}
function DG_chest(C) {
  return DG_sprite(1, 1, 0.1, x => {
    DG_glow(x, 0.5, 0.6, 0.6, C.gold, 0.18);
    x.fillStyle = DG_lin(x, 0, 0.5, 0, 0.92, [[0, C.wood], [1, C['wood-dark']]]);
    x.beginPath(); x.roundRect(0.14, 0.5, 0.72, 0.4, 0.03); x.fill();
    x.fillStyle = DG_lin(x, 0, 0.26, 0, 0.52, [[0, C['wood-light']], [1, C.wood]]);
    x.beginPath(); x.moveTo(0.12, 0.52); x.quadraticCurveTo(0.12, 0.26, 0.5, 0.26); x.quadraticCurveTo(0.88, 0.26, 0.88, 0.52); x.closePath(); x.fill();
    x.strokeStyle = DG_css(C['wood-dark'], 0.6);
    x.lineWidth = 0.012;
    for (const yy of [0.62, 0.74, 0.84]) { x.beginPath(); x.moveTo(0.15, yy); x.lineTo(0.85, yy); x.stroke(); }
    x.fillStyle = DG_lin(x, 0, 0.26, 0, 0.9, [[0, C['iron-light']], [1, C.iron]]);
    for (const xx of [0.24, 0.7]) x.fillRect(xx, 0.28, 0.06, 0.62);
    x.fillRect(0.12, 0.49, 0.76, 0.045);
    x.fillStyle = DG_css(C.gold);
    x.beginPath(); x.roundRect(0.45, 0.46, 0.1, 0.13, 0.02); x.fill();
    x.fillStyle = DG_css(C['gold-dark']);
    x.beginPath(); x.arc(0.5, 0.52, 0.018, 0, 7); x.fill();
  });
}
function DG_book(C) {
  return DG_sprite(1, 1, 0.15, x => {
    DG_glow(x, 0.5, 0.5, 0.62, C.lantern, 0.3);
    x.translate(0.5, 0.52);
    x.rotate(-0.16);
    x.fillStyle = DG_css(C.page);
    x.beginPath(); x.roundRect(-0.25, -0.31, 0.56, 0.66, 0.02); x.fill();
    x.fillStyle = DG_lin(x, -0.3, 0, 0.26, 0, [[0, DG_mix(C['book-1'], DG_BLACK, 0.35)], [0.12, C['book-1']], [1, DG_mix(C['book-1'], DG_WHITE, 0.15)]]);
    x.beginPath(); x.roundRect(-0.3, -0.34, 0.56, 0.66, 0.03); x.fill();
    x.strokeStyle = DG_css(C.gold);
    x.lineWidth = 0.02;
    x.strokeRect(-0.2, -0.26, 0.38, 0.5);
    x.fillStyle = DG_css(C.gold);
    DG_poly(x, [-0.01, -0.13, 0.09, -0.01, -0.01, 0.11, -0.11, -0.01]);
    x.fill();
  });
}
function DG_starPath(x, cx, cy, R, r) {
  x.beginPath();
  for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, q = k % 2 ? r : R; x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); }
  x.closePath();
}
function DG_star(C) {
  return DG_sprite(1, 1, 0.3, x => {
    DG_glow(x, 0.5, 0.5, 0.75, C.gold, 0.45);
    DG_starPath(x, 0.5, 0.52, 0.44, 0.2);
    const g = x.createRadialGradient(0.42, 0.4, 0.02, 0.5, 0.52, 0.46);
    g.addColorStop(0, DG_css(C.white));
    g.addColorStop(0.45, DG_css(C.gold));
    g.addColorStop(1, DG_css(C['gold-dark']));
    x.fillStyle = g;
    x.fill();
    x.strokeStyle = DG_css(DG_mix(C['gold-dark'], DG_BLACK, 0.3));
    x.lineWidth = 0.022;
    x.stroke();
    x.strokeStyle = DG_css(C.white, 0.6);
    x.lineWidth = 0.012;
    for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k * 2 * Math.PI) / 5; x.beginPath(); x.moveTo(0.5, 0.52); x.lineTo(0.5 + Math.cos(a) * 0.4, 0.52 + Math.sin(a) * 0.4); x.stroke(); }
  });
}
function DG_ladder(C) {
  return DG_sprite(1, 1, 0, x => {
    for (const yy of [0.09, 0.34, 0.59, 0.84]) {
      x.fillStyle = DG_lin(x, 0, yy, 0, yy + 0.07, [[0, C['wood-light']], [1, C['ladder-dark']]]);
      x.fillRect(0.22, yy, 0.56, 0.07);
    }
    for (const xx of [0.2, 0.73]) {
      x.fillStyle = DG_lin(x, xx, 0, xx + 0.075, 0, [[0, C['wood-light']], [0.5, C.ladder], [1, C['ladder-dark']]]);
      x.fillRect(xx, 0, 0.075, 1);
    }
  });
}
function DG_cracks(stage) {
  return DG_sprite(1, 1, 0, x => {
    const r = DG_rng(900 + stage);
    for (let pass = 0; pass < 2; pass++) {
      const rr = DG_rng(77);
      x.strokeStyle = pass ? 'rgba(0,0,0,0.75)' : 'rgba(255,240,210,0.3)';
      x.lineWidth = pass ? 0.03 : 0.05;
      for (let k = 0; k < 2 + stage * 2; k++) {
        const a = rr() * 6.283, len = 0.16 + stage * 0.1 + rr() * 0.12;
        let px = 0.5, py = 0.5;
        x.beginPath(); x.moveTo(px, py);
        for (let j = 0; j < 4; j++) { const b = a + (rr() - 0.5) * 1.1; px += (Math.cos(b) * len) / 4; py += (Math.sin(b) * len) / 4; x.lineTo(px, py); }
        x.stroke();
      }
    }
    r();
  });
}
function DG_dot(c) {
  const s = DG_canvas(48, 48), x = s.getContext('2d'), g = x.createRadialGradient(24, 24, 0, 24, 24, 24);
  g.addColorStop(0, DG_css(c, 1));
  g.addColorStop(0.4, DG_css(c, 0.5));
  g.addColorStop(1, DG_css(c, 0));
  x.fillStyle = g;
  x.fillRect(0, 0, 48, 48);
  return s;
}
function DG_twinkle() {
  const s = DG_canvas(64, 64), x = s.getContext('2d');
  x.translate(32, 32);
  for (let k = 0; k < 2; k++) {
    x.rotate(Math.PI / 2 * k);
    const g = x.createLinearGradient(-30, 0, 30, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    DG_poly(x, [-30, 0, 0, -3, 30, 0, 0, 3]);
    x.fill();
  }
  const g = x.createRadialGradient(0, 0, 0, 0, 0, 12);
  g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(-12, -12, 24, 24);
  return s;
}

// ---- the student (and the classmates who keep the buildings): feet at the origin, about one tile tall ----
// o: dir -1 | 1 (side), 0 (front), 2 (back) · walk: phase in radians or null · dig: { u, dir } or null · float · stun
function DG_person(ctx, C, o) {
  const t = o.t || 0, side = o.dir === 1 || o.dir === -1, d = side ? o.dir : 1, back = o.dir === 2;
  const ph = o.walk === undefined || o.walk === null ? null : o.walk, sw = ph === null ? 0 : Math.sin(ph);
  const bob = ph === null ? Math.sin(t * 2.2) * 0.006 : -Math.abs(Math.cos(ph)) * 0.022;
  const robe = o.robe || C.robe, robeL = o.robeLight || C['robe-light'], trim = o.trim || C['trim-4'];
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (!o.float && !o.noShadow) { ctx.fillStyle = 'rgba(0,0,0,0.32)'; ctx.beginPath(); ctx.ellipse(0, 0, 0.2, 0.045, 0, 0, 7); ctx.fill(); }
  if (o.stun) ctx.scale(1.06, 0.9);
  if (o.float) ctx.translate(0, Math.sin(t * 5) * 0.02 - 0.03);
  // cloak behind when floating
  if (o.float) {
    ctx.fillStyle = DG_css(C.cloak, 0.95);
    const w = 0.3 + Math.sin(t * 7) * 0.03;
    ctx.beginPath(); ctx.moveTo(-0.12, -0.56); ctx.quadraticCurveTo(-w - 0.05, -0.36, -w, -0.14 + Math.sin(t * 9) * 0.02);
    ctx.lineTo(w, -0.14 + Math.cos(t * 9) * 0.02); ctx.quadraticCurveTo(w + 0.05, -0.36, 0.12, -0.56); ctx.closePath(); ctx.fill();
  }
  // legs and boots
  const stride = side ? 0.1 : 0.03, climb = back && ph !== null;
  for (const k of [-1, 1]) {
    const hx = side ? k * 0.025 : k * 0.07, s = k * sw;
    const fx = hx + (o.float ? 0 : s * stride), fy = o.float ? -0.02 : climb ? -Math.max(0, s) * 0.07 : -Math.max(0, -s) * 0.045;
    ctx.strokeStyle = DG_css(DG_mix(robe, DG_BLACK, 0.25));
    ctx.lineWidth = 0.075;
    ctx.beginPath(); ctx.moveTo(hx, -0.24 + bob); ctx.lineTo(fx, fy - 0.045); ctx.stroke();
    ctx.fillStyle = DG_css(C.shoe);
    ctx.beginPath(); ctx.ellipse(fx + (side ? d * 0.025 : 0), fy - 0.028, 0.06, 0.036, 0, 0, 7); ctx.fill();
  }
  ctx.translate(0, bob);
  // arm behind the body (side view): the lantern arm is in front, the pick arm behind
  const arm = (sx, sy, hx, hy, col) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = 0.062;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo((sx + hx) / 2 + (hy - sy) * 0.15, (sy + hy) / 2 + 0.03, hx, hy); ctx.stroke();
    ctx.fillStyle = DG_css(C.skin);
    ctx.beginPath(); ctx.arc(hx, hy, 0.034, 0, 7); ctx.fill();
  };
  const pick = (hx, hy, ang) => {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(ang);
    ctx.strokeStyle = DG_css(C.wood);
    ctx.lineWidth = 0.035;
    ctx.beginPath(); ctx.moveTo(0, 0.06); ctx.lineTo(0, -0.36); ctx.stroke();
    ctx.strokeStyle = DG_css(C['iron-light']);
    ctx.lineWidth = 0.045;
    ctx.beginPath(); ctx.moveTo(-0.17, -0.27); ctx.quadraticCurveTo(0, -0.42, 0.17, -0.27); ctx.stroke();
    ctx.strokeStyle = DG_css(C.white, 0.6);
    ctx.lineWidth = 0.012;
    ctx.beginPath(); ctx.moveTo(-0.13, -0.3); ctx.quadraticCurveTo(0, -0.41, 0.1, -0.33); ctx.stroke();
    ctx.restore();
  };
  let pickPose = null;
  if (o.dig) {
    // a swing: wind up, strike, twice per second or so
    const u = (o.dig.u * 2.6) % 1, a = u < 0.6 ? -1.25 + (u / 0.6) * 0.3 : -0.95 + ((u - 0.6) / 0.4) * 2.2;
    if (o.dig.dir === 'down') pickPose = { hx: 0.13, hy: -0.4 + Math.max(0, a) * 0.05, ang: Math.PI + (a < 0 ? -0.9 - a * 0.5 : 0.25 - a * 0.25), sx: 0.13 };
    else pickPose = { hx: d * (0.16 + Math.max(0, a) * 0.05), hy: -0.47 + Math.max(0, a) * 0.07, ang: d * (a + 0.35), sx: d * 0.02 };
    if (side) { arm(pickPose.sx, -0.5, pickPose.hx, pickPose.hy, DG_css(DG_mix(robeL, DG_BLACK, 0.2))); pick(pickPose.hx, pickPose.hy, pickPose.ang); pickPose = null; }
  }
  // robe
  ctx.beginPath();
  ctx.moveTo(-0.125, -0.57); ctx.quadraticCurveTo(-0.215, -0.36, -0.2, -0.17); ctx.quadraticCurveTo(0, -0.13, 0.2, -0.17); ctx.quadraticCurveTo(0.215, -0.36, 0.125, -0.57);
  ctx.closePath();
  ctx.fillStyle = DG_lin(ctx, -0.2, 0, 0.2, 0, side ? [[0, d > 0 ? DG_mix(robe, DG_BLACK, 0.2) : robeL], [0.5, robe], [1, d > 0 ? robeL : DG_mix(robe, DG_BLACK, 0.2)]] : [[0, DG_mix(robe, DG_BLACK, 0.15)], [0.5, robeL], [1, DG_mix(robe, DG_BLACK, 0.15)]]);
  ctx.fill();
  ctx.strokeStyle = DG_css(trim);
  ctx.lineWidth = 0.028;
  ctx.beginPath(); ctx.moveTo(-0.19, -0.19); ctx.quadraticCurveTo(0, -0.15, 0.19, -0.19); ctx.stroke();
  // scarf
  ctx.strokeStyle = DG_css(trim);
  ctx.lineWidth = 0.06;
  ctx.beginPath(); ctx.moveTo(-0.1, -0.555); ctx.quadraticCurveTo(0, -0.52, 0.1, -0.555); ctx.stroke();
  if (!back) { ctx.lineWidth = 0.05; ctx.beginPath(); ctx.moveTo(side ? -d * 0.06 : 0.07, -0.54); ctx.lineTo(side ? -d * 0.1 : 0.09, -0.42); ctx.stroke(); }
  // head
  const hx = side ? d * 0.015 : 0, hy = -0.69;
  const hg = ctx.createRadialGradient(hx - 0.04, hy - 0.05, 0.01, hx, hy, 0.15);
  hg.addColorStop(0, DG_css(DG_mix(C.skin, DG_WHITE, 0.25)));
  hg.addColorStop(1, DG_css(DG_mix(C.skin, C.blush, 0.3)));
  ctx.fillStyle = back ? DG_css(o.hair || C.hair) : hg;
  ctx.beginPath(); ctx.arc(hx, hy, 0.135, 0, 7); ctx.fill();
  if (!back) {
    // hair
    ctx.fillStyle = DG_css(o.hair || C.hair);
    ctx.beginPath();
    if (side) { ctx.arc(hx, hy, 0.138, d > 0 ? Math.PI * 0.62 : -Math.PI * 0.42, d > 0 ? Math.PI * 1.58 : Math.PI * 0.38, false); }
    else ctx.arc(hx, hy, 0.138, Math.PI * 1.02, Math.PI * 1.98, false);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = DG_css(C.outline);
    if (side) { ctx.beginPath(); ctx.ellipse(hx + d * 0.075, hy + 0.005, 0.016, 0.022, 0, 0, 7); ctx.fill(); }
    else for (const k of [-1, 1]) { ctx.beginPath(); ctx.ellipse(k * 0.052, hy + 0.01, 0.016, 0.022, 0, 0, 7); ctx.fill(); }
    ctx.fillStyle = DG_css(C.blush, 0.55);
    if (side) { ctx.beginPath(); ctx.arc(hx + d * 0.045, hy + 0.055, 0.025, 0, 7); ctx.fill(); }
    else for (const k of [-1, 1]) { ctx.beginPath(); ctx.arc(k * 0.085, hy + 0.055, 0.024, 0, 7); ctx.fill(); }
  }
  // hat or hood
  if (o.hat === 'hood') {
    ctx.fillStyle = DG_css(robe);
    ctx.beginPath(); ctx.arc(hx, hy - 0.01, 0.155, Math.PI * 0.98, Math.PI * 2.02); ctx.quadraticCurveTo(hx, hy - 0.05, hx - 0.155, hy); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = DG_css(trim); ctx.lineWidth = 0.02;
    ctx.beginPath(); ctx.arc(hx, hy - 0.01, 0.15, Math.PI * 1.02, Math.PI * 1.98); ctx.stroke();
  } else if (o.hat !== 'none') {
    const lean = side ? -d * 0.07 : 0.05;
    ctx.fillStyle = DG_lin(ctx, hx - 0.14, 0, hx + 0.14, 0, [[0, DG_mix(C.cloak, DG_BLACK, 0.25)], [0.6, C.cloak], [1, DG_mix(C.cloak, DG_WHITE, 0.15)]]);
    ctx.beginPath(); ctx.moveTo(hx - 0.13, hy - 0.1); ctx.quadraticCurveTo(hx - 0.05, hy - 0.26, hx + lean, hy - 0.37); ctx.quadraticCurveTo(hx + 0.06, hy - 0.24, hx + 0.13, hy - 0.1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = DG_css(DG_mix(C.cloak, DG_BLACK, 0.2));
    ctx.beginPath(); ctx.ellipse(hx, hy - 0.095, 0.21, 0.045, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = DG_css(trim); ctx.lineWidth = 0.03;
    ctx.beginPath(); ctx.moveTo(hx - 0.125, hy - 0.115); ctx.quadraticCurveTo(hx, hy - 0.085, hx + 0.125, hy - 0.115); ctx.stroke();
  }
  // arms in front
  const robeArm = DG_css(robeL);
  if (pickPose) { arm(pickPose.sx, -0.5, pickPose.hx, pickPose.hy, robeArm); pick(pickPose.hx, pickPose.hy, pickPose.ang); }
  if (climb) {
    for (const k of [-1, 1]) arm(k * 0.12, -0.5, k * 0.17, -0.72 - k * sw * 0.07, robeArm);
  } else if (o.lantern) {
    const lx = side ? d * 0.23 : -0.21, ly = -0.37 + (ph === null ? 0 : Math.cos(ph) * 0.012);
    arm(side ? d * 0.06 : -0.12, -0.5, lx, ly, robeArm);
    ctx.strokeStyle = DG_css(C.iron); ctx.lineWidth = 0.014;
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly + 0.05); ctx.stroke();
    ctx.fillStyle = DG_css(C.iron);
    ctx.beginPath(); ctx.roundRect(lx - 0.045, ly + 0.045, 0.09, 0.125, 0.015); ctx.fill();
    const lg = ctx.createRadialGradient(lx, ly + 0.108, 0, lx, ly + 0.108, 0.05);
    lg.addColorStop(0, DG_css(C.white)); lg.addColorStop(1, DG_css(C.lantern));
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.roundRect(lx - 0.03, ly + 0.065, 0.06, 0.085, 0.012); ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    DG_glow(ctx, lx, ly + 0.1, 0.34 + Math.sin(t * 11) * 0.012, C.lantern, 0.42);
    ctx.globalCompositeOperation = 'source-over';
    if (!side && !o.dig) arm(0.12, -0.5, 0.17, -0.3, robeArm);
  } else if (!side) for (const k of [-1, 1]) arm(k * 0.12, -0.5, k * 0.17, -0.3, robeArm);
  else arm(d * 0.03, -0.5, d * 0.07 - sw * 0.06, -0.3, robeArm);
  if (o.stun) {
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 3; k++) { const a = t * 6 + k * 2.09; DG_glow(ctx, Math.cos(a) * 0.2, -1.02 + Math.sin(a) * 0.04, 0.06, C.sparkle, 0.9); }
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
}

// ---- the hero: a small green dinosaur with a jet pack, drawn as SVG pictures (one per pose, eyewear and gear), feet at the origin ----
// o: dir -1 | 1 · walk: phase in radians or null · dig: { u, dir } or null · float · stun · wear 'none' | 'work' | 'sun' ·
//    gear: { pick, lamp, bag, suit, pack } each 0..2 · lantern: the headlamp beam is on
const DN_OUT = '#1f3a26', DN_G = '#7ccf5a', DN_GD = '#4fa544', DN_GL = '#a9e878', DN_BEL = '#fff4d6', DN_HORN = '#fff1cf', DN_SP = '#3f9a52';
const DN_S = `stroke="${DN_OUT}" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"`;
const DN_HEAD = 'M196,318 C176,250 214,178 300,168 C352,162 392,186 408,214 C452,214 486,246 488,286 C490,326 462,350 418,352 C390,372 340,382 290,378 C236,374 206,352 196,318Z';
const DN_BODY = 'M214,392 C190,440 196,520 250,546 C300,566 356,548 368,500 C378,456 360,402 330,380 C296,368 240,366 214,392Z';
const DN_K = 0.00205, DN_FX = 290, DN_FY = 582;
const DN_NO_GEAR = { pick: 0, lamp: 0, bag: 0, suit: 0, pack: 0 };
// f: { pose 'idle' | 'walk' | 'dig' | 'fly', k frame, down, wear, gear }
function DN_svg(f) {
  const S = DN_S, OUT = DN_OUT, g = f.gear, fly = f.pose === 'fly', dig = f.pose === 'dig';
  const spike = (x, y, r, sc = 1) => `<path transform="translate(${x},${y}) rotate(${r}) scale(${sc})" d="M-22,8 Q0,-44 22,8Z" fill="${DN_SP}" ${S}/>`;
  const toe = (x, y) => `<path d="M${x},${y} q6,-12 12,0 q6,-12 12,0 q6,-12 12,0" fill="${DN_HORN}" ${S}/>`;
  const ph = f.pose === 'walk' ? (f.k / 6) * Math.PI * 2 : 0, sw = f.pose === 'walk' ? Math.sin(ph) : 0;
  const bob = f.pose === 'walk' ? -Math.abs(Math.cos(ph)) * 8 : 0;
  const leg = (d, fill, tx, dx, dy) => `<g transform="translate(${dx.toFixed(1)},${dy.toFixed(1)})"><path d="${d}" fill="${fill}" ${S}/>${toe(tx, 576)}</g>`;
  const legs = fly
    ? `<path d="M236,520 q-18,44 6,62 q30,6 40,-18 q4,-30 -8,-44z" fill="${DN_GD}" ${S}/><path d="M308,524 q-10,44 16,58 q30,2 38,-22 q0,-30 -14,-42z" fill="${DN_G}" ${S}/>`
    : leg('M226,516 q-22,40 -6,58 h66 q10,-34 -8,-58z', DN_GD, 226, -sw * 26, -Math.max(0, sw) * 14) + leg('M300,520 q-14,40 2,56 h70 q8,-36 -14,-58z', DN_G, 312, sw * 26, -Math.max(0, -sw) * 14);
  const nozzle = [[176], [153, 187], [147, 185]][g.pack], fl = f.k % 2 ? 76 : 100;
  const flames = fly ? nozzle.map(x => `<polygon points="${x - 20},536 ${x + 20},536 ${x},${536 + fl}" fill="url(#flame)"/><circle cx="${x}" cy="552" r="44" fill="url(#glowY)"/>`).join('') : '';
  const pk = [['#b9793f', '#aab3bf'], ['#b9793f', '#eef3fb'], ['#f6c343', '#7ef0ff']][g.pick];
  // the swing turns the arm and the pick about the shoulder
  const ang = dig ? [-46, -30, 6, 26][f.k % 4] + (f.down ? 58 : 0) : 0;
  const pick = dig ? `<g transform="rotate(52 410 410)">${g.pick === 2 ? '<circle cx="412" cy="236" r="70" fill="url(#glowC)"/>' : ''}<path d="M410,420 L410,250" stroke="${OUT}" stroke-width="24" stroke-linecap="round"/><path d="M410,420 L410,250" stroke="${pk[0]}" stroke-width="10" stroke-linecap="round"/>${g.pick === 1 ? '<path d="M410,392 L410,352" stroke="#3b82f6" stroke-width="12" stroke-linecap="round"/>' : ''}<path d="M340,262 Q410,196 484,262 Q410,232 340,262Z" fill="${pk[1]}" ${S}/></g>` : '';
  const armD = dig ? 'M330,430 q44,-20 76,-36 q18,6 12,24 q-34,26 -78,44z' : fly ? 'M334,428 q46,-30 82,-34 q16,8 8,24 q-38,20 -80,44z' : 'M330,430 q34,8 50,38 q-2,18 -20,16 q-26,-14 -44,-26z';
  const arm = `<g transform="rotate(${dig ? ang : (sw * -14).toFixed(1)} 335 440)">${pick}<path d="${armD}" fill="${g.suit === 2 ? '#eef3fb' : g.suit === 1 ? '#ff9a3d' : DN_G}" ${S}/></g>`;
  const eye = `<ellipse cx="356" cy="264" rx="30" ry="36" fill="#fff" ${S}/><ellipse cx="364" cy="270" rx="17" ry="22" fill="#1b1b22"/><circle cx="357" cy="259" r="7" fill="#fff"/><circle cx="371" cy="279" r="3.5" fill="#fff"/><path d="M322,226 q30,-18 62,-4" fill="none" ${S}/>`;
  const eyewear = f.wear === 'work'
    ? `<path d="M196,262 Q250,236 300,246" fill="none" stroke="${OUT}" stroke-width="26" stroke-linecap="round"/><path d="M196,262 Q250,236 300,246" fill="none" stroke="#4b5563" stroke-width="12" stroke-linecap="round"/>
       <rect x="296" y="216" width="124" height="96" rx="40" fill="#ff9a3d" ${S}/><rect x="312" y="232" width="92" height="64" rx="26" fill="#d9f6ff" stroke="${OUT}" stroke-width="5"/>
       <ellipse cx="364" cy="268" rx="15" ry="19" fill="#1b1b22"/><circle cx="358" cy="259" r="6" fill="#fff"/><path d="M324,250 q10,-10 26,-8" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>`
    : f.wear === 'sun'
      ? `<path d="M200,256 L300,240" stroke="${OUT}" stroke-width="13" stroke-linecap="round"/>
         <path d="M292,226 h130 q10,2 8,16 q-8,58 -62,60 q-62,2 -78,-58 q-4,-16 2,-18z" fill="#16181f" ${S}/><path d="M316,242 h28 l-22,34z M370,240 h18 l-20,36z" fill="#fff" opacity=".3"/>`
      : eye;
  const pack = [
    `<rect x="146" y="384" width="60" height="132" rx="26" fill="#cfd8e3" ${S}/><rect x="146" y="384" width="60" height="34" rx="16" fill="#ef5b52" ${S}/><path d="M156,516 h40 l-8,22 h-24z" fill="#4b5563" ${S}/>`,
    `<path d="M140,470 l-44,46 h44z" fill="#3b82f6" ${S}/><rect x="130" y="368" width="78" height="154" rx="32" fill="#dfe7f1" ${S}/><rect x="130" y="368" width="78" height="38" rx="19" fill="#3b82f6" ${S}/><rect x="130" y="446" width="78" height="16" fill="#3b82f6" ${S}/><path d="M140,522 h26 l-6,22 h-14z M174,522 h26 l-6,22 h-14z" fill="#4b5563" ${S}/>`,
    `<path d="M140,424 Q60,410 30,346 Q96,356 142,384Z" fill="#f6c343" ${S}/><path d="M138,486 Q78,500 52,548 Q104,540 140,520Z" fill="#f6c343" ${S}/><rect x="122" y="356" width="88" height="170" rx="36" fill="#fff7e0" ${S}/><rect x="122" y="356" width="88" height="40" rx="20" fill="#f6c343" ${S}/><circle cx="166" cy="448" r="40" fill="url(#glowC)"/><circle cx="166" cy="448" r="17" fill="#7ef0ff" ${S}/><path d="M132,526 h30 l-6,24 h-18z M170,526 h30 l-6,24 h-18z" fill="#4b5563" ${S}/>`,
  ][g.pack];
  const suit = [
    '',
    `<g clip-path="url(#cb)"><path d="M180,370 h210 v66 q-100,44 -210,6z" fill="#ff9a3d"/><path d="M180,430 q110,40 210,0 v14 q-100,40 -210,0z" fill="#ffe08a"/></g><path d="${DN_BODY}" fill="none" ${S}/>`,
    `<g clip-path="url(#cb)"><rect x="180" y="360" width="220" height="220" fill="#eef3fb"/><path d="M180,476 q100,50 220,6 v110 h-220z" fill="#4f7bd9"/><path d="M180,468 q100,50 220,6" fill="none" stroke="#f6c343" stroke-width="8"/></g><circle cx="318" cy="430" r="34" fill="url(#glowC)"/><circle cx="318" cy="430" r="13" fill="#7ef0ff" stroke="${OUT}" stroke-width="5"/><path d="${DN_BODY}" fill="none" ${S}/>`,
  ][g.suit];
  // a headlamp: a housing strapped to the forehead with a lens facing forward (the beam is painted by DG_dino)
  const lamp = (y, cas, lens) => `<rect x="384" y="${y + 14}" width="26" height="14" rx="4" fill="#4b5563" ${S}/>
    <g transform="rotate(4 400 ${y})"><rect x="372" y="${y - 22}" width="50" height="44" rx="10" fill="${cas}" ${S}/><rect x="380" y="${y - 22}" width="10" height="44" fill="#000" opacity=".18"/>
    <ellipse cx="424" cy="${y}" rx="11" ry="23" fill="${lens}" ${S}/><ellipse cx="426" cy="${y - 6}" rx="4" ry="9" fill="#fff"/></g>`;
  const horns = `<path d="M250,196 Q236,150 262,122 Q292,150 292,184Z" fill="${DN_HORN}" ${S}/><path d="M318,180 Q318,134 350,116 Q368,152 360,184Z" fill="${DN_HORN}" ${S}/>`;
  const dome = (c, brim, lens, cas) => `<g clip-path="url(#ch)"><path d="M170,268 Q300,214 430,232 V140 H170Z" fill="${c}"/></g><path d="${DN_HEAD}" fill="none" ${S}/><path d="M192,270 Q300,214 428,234" fill="none" stroke="${OUT}" stroke-width="26" stroke-linecap="round"/><path d="M192,270 Q300,214 428,234" fill="none" stroke="${brim}" stroke-width="11" stroke-linecap="round"/>${horns}${lamp(206, cas, lens)}`;
  const hat = [
    `<path d="M204,250 Q300,204 410,220" fill="none" stroke="${OUT}" stroke-width="22" stroke-linecap="round"/><path d="M204,250 Q300,204 410,220" fill="none" stroke="#8a5a34" stroke-width="9" stroke-linecap="round"/>${lamp(212, '#6b7280', '#fff3b0')}`,
    dome('#ffd23f', '#f2a900', '#fff3b0', '#374151'),
    dome('#f4f8ff', '#4f7bd9', '#c9fbff', '#f6c343'),
  ][g.lamp];
  const bag = [
    `<rect x="238" y="452" width="46" height="42" rx="13" fill="#a86b3c" ${S}/><path d="M238,466 h46" ${S}/>`,
    `<rect x="226" y="446" width="66" height="58" rx="15" fill="#a86b3c" ${S}/><path d="M226,466 q33,18 66,0" fill="#8a5330" ${S}/><rect x="252" y="470" width="14" height="14" rx="3" fill="#f6c343" stroke="${OUT}" stroke-width="4"/>`,
    `<polygon points="236,444 250,414 266,444" fill="#7ef0ff" ${S}/><polygon points="262,444 278,420 292,444" fill="#ffe37a" ${S}/><rect x="214" y="440" width="88" height="70" rx="18" fill="#7a4fb5" ${S}/><path d="M214,464 q44,22 88,0" fill="#5d3a92" ${S}/><rect x="250" y="470" width="16" height="16" rx="4" fill="#f6c343" stroke="${OUT}" stroke-width="4"/>`,
  ][g.bag];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="432" viewBox="0 0 600 720"><defs>
  <clipPath id="ch"><path d="${DN_HEAD}"/></clipPath><clipPath id="cb"><path d="${DN_BODY}"/></clipPath>
  <radialGradient id="glowY" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6c8" stop-opacity=".95"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></radialGradient>
  <radialGradient id="glowC" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#e6ffff" stop-opacity=".95"/><stop offset="1" stop-color="#5fe3ff" stop-opacity="0"/></radialGradient>
  <linearGradient id="flame" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3b0"/><stop offset=".5" stop-color="#ffb347"/><stop offset="1" stop-color="#ff5a36" stop-opacity="0"/></linearGradient>
  </defs><g transform="${fly ? 'rotate(-9 290 520)' : ''}">
  ${flames}
  <g transform="translate(0,${bob.toFixed(1)})">
  <g transform="rotate(${(sw * 5).toFixed(1)} 232 440)"><path d="M232,470 C150,500 96,470 74,420 C66,400 84,392 96,406 C130,444 180,440 236,420Z" fill="${DN_GD}" ${S}/>${spike(112, 418, -50, 0.8)}${spike(164, 436, -20, 0.9)}</g>
  ${pack}</g>
  ${legs}
  <g transform="translate(0,${bob.toFixed(1)})">
  <path d="${DN_BODY}" fill="${DN_G}"/><g clip-path="url(#cb)"><path d="M300,400 C356,410 372,480 344,548 L260,560 C250,500 250,430 300,400Z" fill="${DN_BEL}"/><path d="M196,470 q60,90 180,60 v60 h-200z" fill="#000" opacity=".1"/></g><path d="${DN_BODY}" fill="none" ${S}/>
  ${suit}
  <path d="M206,424 q70,30 150,6" fill="none" stroke="${OUT}" stroke-width="18" stroke-linecap="round"/><path d="M206,424 q70,30 150,6" fill="none" stroke="#8a5a34" stroke-width="7" stroke-linecap="round"/>
  ${bag}${arm}
  ${spike(232, 214, -34, 1.1)}${spike(198, 268, -62, 1)}${spike(192, 330, -84, 0.85)}
  ${horns}
  <path d="${DN_HEAD}" fill="${DN_G}"/><g clip-path="url(#ch)"><path d="M300,330 q100,10 200,-30 v100 h-320 z" fill="${DN_GL}"/><path d="M180,300 q60,90 200,80 v40 h-220z" fill="#000" opacity=".1"/><ellipse cx="290" cy="200" rx="60" ry="22" fill="#fff" opacity=".28" transform="rotate(-10 290 200)"/></g><path d="${DN_HEAD}" fill="none" ${S}/>
  <path d="M440,236 Q452,204 470,196 Q478,222 468,244Z" fill="${DN_HORN}" ${S}/>
  <ellipse cx="462" cy="270" rx="6" ry="8" fill="${OUT}"/>
  <path d="M470,320 Q420,340 350,334" fill="none" ${S}/><path d="M350,334 q-8,-8 -4,-16" fill="none" ${S}/>
  ${fly ? `<path d="M392,336 q30,2 56,-10 q-14,34 -56,10z" fill="#a8323a" ${S}/>` : ''}
  <ellipse cx="318" cy="322" rx="22" ry="13" fill="#ff8f8a" opacity=".65"/>
  ${hat}${eyewear}
  </g></g></svg>`;
}
const DN_cache = new Map();
let DN_last = null;
function DN_sprite(f) {
  const g = f.gear, key = `${f.pose}${f.k}${f.down ? 'd' : ''}${f.wear}${g.pick}${g.lamp}${g.bag}${g.suit}${g.pack}`;
  let e = DN_cache.get(key);
  if (!e) {
    e = { img: new Image(), ok: false };
    // a picture that arrives late repaints the still views (the main screen and the how-to)
    e.img.onload = () => { e.ok = true; window.dispatchEvent(new Event('dn-sprite')); };
    e.img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(DN_svg(f));
    DN_cache.set(key, e);
  }
  return e;
}
function DG_dino(ctx, C, o) {
  const t = o.t || 0, d = o.dir === -1 ? -1 : 1, gear = o.gear || DN_NO_GEAR, wear = o.wear || 'none';
  const two = Math.PI * 2;
  const f = o.dig ? { pose: 'dig', k: Math.floor(((o.dig.u * 2.6) % 1) * 4), down: o.dig.dir === 'down' }
    : o.float ? { pose: 'fly', k: Math.floor(t * 14) % 2 }
      : o.walk !== undefined && o.walk !== null ? { pose: 'walk', k: Math.floor((((o.walk % two) + two) % two) / two * 6) % 6 }
        : { pose: 'idle', k: 0 };
  f.wear = wear;
  f.gear = gear;
  const e = DN_sprite(f), use = e.ok ? e : DN_last;
  if (e.ok) DN_last = e;
  ctx.save();
  if (!o.float && !o.noShadow) { ctx.fillStyle = 'rgba(0,0,0,0.32)'; ctx.beginPath(); ctx.ellipse(0, 0, 0.26, 0.045, 0, 0, 7); ctx.fill(); }
  ctx.scale(d, 1);
  if (o.stun) ctx.scale(1.06, 0.9);
  ctx.translate(0, o.float ? Math.sin(t * 5) * 0.015 - 0.02 : f.pose === 'idle' ? Math.sin(t * 2.2) * 0.006 : 0);
  if (use) ctx.drawImage(use.img, -DN_FX * DN_K, -DN_FY * DN_K, 600 * DN_K, 720 * DN_K);
  if (o.lantern) {
    // the headlamp's beam, forward from the lens
    const lx = (428 - DN_FX) * DN_K, ly = (208 - DN_FY) * DN_K + (o.float ? -0.03 : 0), len = 1.5;
    const g = ctx.createLinearGradient(lx, 0, lx + len, 0), c = gear.lamp === 2 ? [184, 251, 255] : C.lantern;
    g.addColorStop(0, DG_css(c, 0.5)); g.addColorStop(1, DG_css(c, 0));
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(lx, ly - 0.035); ctx.lineTo(lx + len, ly - 0.42); ctx.lineTo(lx + len, ly + 0.5); ctx.lineTo(lx, ly + 0.04); ctx.closePath(); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }
  if (o.stun) {
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 3; k++) { const an = t * 6 + k * 2.09; DG_glow(ctx, Math.cos(an) * 0.22, -1.02 + Math.sin(an) * 0.04, 0.06, C.sparkle, 0.9); }
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
}

function DG_owl(ctx, C, t) {
  ctx.save();
  const flap = Math.sin(t * 14);
  for (const k of [-1, 1]) {
    ctx.save();
    ctx.translate(k * 0.15, -0.06);
    ctx.rotate(k * (-0.5 - flap * 0.75));
    ctx.fillStyle = DG_lin(ctx, 0, 0, k * 0.4, 0, [[0, C.owl], [1, DG_mix(C.owl, DG_BLACK, 0.4)]]);
    ctx.beginPath(); ctx.ellipse(k * 0.2, 0, 0.24, 0.1, 0, 0, 7); ctx.fill();
    ctx.restore();
  }
  const g = ctx.createRadialGradient(-0.06, -0.1, 0.02, 0, 0, 0.3);
  g.addColorStop(0, DG_css(DG_mix(C.owl, DG_WHITE, 0.2)));
  g.addColorStop(1, DG_css(DG_mix(C.owl, DG_BLACK, 0.3)));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(0, 0, 0.2, 0.26, 0, 0, 7); ctx.fill();
  // the friend who carries the dinosaur home is a little pterosaur: a head crest and a long beak
  DG_poly(ctx, [-0.06, -0.22, 0.06, -0.22, 0.2, -0.44, 0.02, -0.3]); ctx.fill();
  ctx.fillStyle = DG_css(C['owl-light']);
  ctx.beginPath(); ctx.ellipse(0, 0.08, 0.13, 0.15, 0, 0, 7); ctx.fill();
  for (const k of [-1, 1]) {
    ctx.fillStyle = DG_css(C.white);
    ctx.beginPath(); ctx.arc(k * 0.075, -0.1, 0.07, 0, 7); ctx.fill();
    ctx.fillStyle = DG_css(C.outline);
    ctx.beginPath(); ctx.arc(k * 0.07, -0.095, 0.032, 0, 7); ctx.fill();
  }
  ctx.fillStyle = DG_css(C.gold);
  DG_poly(ctx, [-0.045, -0.05, 0.045, -0.05, 0, 0.2]); ctx.fill();
  ctx.restore();
}

// ---- the courtyard above ground, painted once: x from -8 to 32 tiles, y from -6 down to the ground line at 1 ----
const DT_STRIP = { x: -8, y: -6, w: 40, h: 7 };
const DT_BUILDINGS = [
  { key: 'shop', door: 3, roof: 'roof', sign: 'crystal', keeper: 2, hat: 'hood' },
  { key: 'workshop', door: 9, roof: 'stone-deep', sign: 'pick', keeper: 3, hat: 'none' },
  { key: 'shelter', door: 20, roof: 'banner', sign: 'candle', keeper: 6, hat: 'hood' },
];
function DG_building(x, G, b, gy) {
  const C = G.C, bx = b.door - 2, w = 5, top = gy - 3.05;
  x.fillStyle = 'rgba(0,0,0,0.35)';
  x.beginPath(); x.ellipse(bx + w / 2, gy, w / 2 + 0.3, 0.14, 0, 0, 7); x.fill();
  x.fillStyle = G.brick;
  x.fillRect(bx, top, w, gy - top);
  x.fillStyle = DG_lin(x, bx, 0, bx + w, 0, [[0, DG_BLACK, 0.4], [0.2, DG_BLACK, 0.05], [0.8, DG_BLACK, 0.1], [1, DG_BLACK, 0.5]]);
  x.fillRect(bx, top, w, gy - top);
  x.fillStyle = DG_lin(x, 0, top, 0, top + 0.5, [[0, DG_BLACK, 0.55], [1, DG_BLACK, 0]]);
  x.fillRect(bx, top, w, 0.5);
  // roof
  const roof = C[b.roof];
  DG_poly(x, [bx - 0.35, top + 0.06, bx + w / 2, top - 1.15, bx + w + 0.35, top + 0.06]);
  x.fillStyle = DG_lin(x, bx, 0, bx + w, 0, [[0, DG_mix(roof, DG_WHITE, 0.14)], [0.5, roof], [1, DG_mix(roof, DG_BLACK, 0.45)]]);
  x.fill();
  x.save();
  x.clip();
  x.strokeStyle = 'rgba(0,0,0,0.28)';
  x.lineWidth = 0.02;
  for (let yy = top - 1.05; yy < top; yy += 0.17) { x.beginPath(); x.moveTo(bx - 0.4, yy); x.lineTo(bx + w + 0.4, yy); x.stroke(); }
  x.restore();
  x.strokeStyle = DG_css(DG_mix(roof, DG_BLACK, 0.55));
  x.lineWidth = 0.06;
  x.beginPath(); x.moveTo(bx - 0.35, top + 0.06); x.lineTo(bx + w / 2, top - 1.15); x.lineTo(bx + w + 0.35, top + 0.06); x.stroke();
  x.fillStyle = DG_css(C.gold);
  x.beginPath(); x.arc(bx + w / 2, top - 1.22, 0.07, 0, 7); x.fill();
  // lit windows
  for (const wx of [bx + 0.45, bx + w - 1.35]) {
    const wy = top + 0.6;
    x.fillStyle = DG_css(C['stone-deep']);
    x.beginPath(); x.roundRect(wx - 0.06, wy - 0.06, 1.02, 0.97, 0.05); x.fill();
    const g = x.createRadialGradient(wx + 0.45, wy + 0.5, 0.05, wx + 0.45, wy + 0.45, 0.7);
    g.addColorStop(0, DG_css(C.white)); g.addColorStop(0.45, DG_css(C.lantern)); g.addColorStop(1, DG_css(DG_mix(C.lantern, C['gold-dark'], 0.7)));
    x.fillStyle = g;
    x.beginPath(); x.roundRect(wx, wy, 0.9, 0.85, 0.03); x.fill();
    x.fillStyle = DG_css(C['stone-deep']);
    x.fillRect(wx + 0.425, wy, 0.05, 0.85);
    x.fillRect(wx, wy + 0.4, 0.9, 0.05);
    x.globalCompositeOperation = 'lighter';
    DG_glow(x, wx + 0.45, wy + 0.42, 1.25, C.lantern, 0.3);
    x.globalCompositeOperation = 'source-over';
  }
  // door with its light on the ground
  const dx = b.door + 0.06, dw = 0.88, dh = 1.85;
  x.fillStyle = DG_css(C['stone-deep']);
  x.beginPath(); x.roundRect(dx - 0.07, gy - dh - 0.07, dw + 0.14, dh + 0.07, [0.4, 0.4, 0, 0]); x.fill();
  x.fillStyle = DG_lin(x, dx, 0, dx + dw, 0, [[0, C['wood-dark']], [0.5, C.wood], [1, C['wood-dark']]]);
  x.beginPath(); x.roundRect(dx, gy - dh, dw, dh, [0.36, 0.36, 0, 0]); x.fill();
  x.strokeStyle = 'rgba(0,0,0,0.3)';
  x.lineWidth = 0.02;
  for (let k = 1; k < 4; k++) { x.beginPath(); x.moveTo(dx + (dw * k) / 4, gy - dh + 0.1); x.lineTo(dx + (dw * k) / 4, gy); x.stroke(); }
  x.fillStyle = DG_css(C.gold);
  x.beginPath(); x.arc(dx + dw - 0.14, gy - 0.85, 0.05, 0, 7); x.fill();
  // hanging sign
  const sx = b.door + 1.2, sy = top + 1.45;
  x.strokeStyle = DG_css(C.iron);
  x.lineWidth = 0.035;
  x.beginPath(); x.moveTo(sx - 0.1, sy - 0.12); x.lineTo(sx + 0.7, sy - 0.12); x.stroke();
  x.fillStyle = DG_css(C['wood-dark']);
  x.beginPath(); x.roundRect(sx, sy, 0.66, 0.6, 0.05); x.fill();
  x.fillStyle = DG_css(C.page);
  x.beginPath(); x.roundRect(sx + 0.04, sy + 0.04, 0.58, 0.52, 0.04); x.fill();
  x.save();
  x.translate(sx + 0.33, sy + 0.3);
  if (b.sign === 'crystal') { x.translate(0, 0.21); DG_shard(x, -0.09, 0, 0.3, 0.11, -0.3, G.ores[5]); DG_shard(x, 0.03, 0, 0.42, 0.13, 0.05, G.ores[5]); DG_shard(x, 0.13, 0, 0.26, 0.1, 0.45, G.ores[5]); }
  else if (b.sign === 'pick') {
    x.rotate(0.7);
    x.strokeStyle = DG_css(C.wood); x.lineWidth = 0.05; x.lineCap = 'round';
    x.beginPath(); x.moveTo(0, 0.2); x.lineTo(0, -0.18); x.stroke();
    x.strokeStyle = DG_css(C.iron); x.lineWidth = 0.06;
    x.beginPath(); x.moveTo(-0.17, -0.1); x.quadraticCurveTo(0, -0.26, 0.17, -0.1); x.stroke();
  } else {
    x.fillStyle = DG_css(C.white); x.fillRect(-0.045, -0.04, 0.09, 0.24);
    x.fillStyle = DG_css(C.gold); x.beginPath(); x.ellipse(0, -0.12, 0.05, 0.09, 0, 0, 7); x.fill();
    x.fillStyle = DG_css(C['wood-dark']); x.fillRect(-0.12, 0.18, 0.24, 0.04);
  }
  x.restore();
  // the classmate who keeps the place
  x.save();
  x.translate(b.door - 0.5, gy + 0.02);
  DG_person(x, C, { dir: 0, trim: C['trim-' + b.keeper], hat: b.hat, hair: b.keeper === 3 ? C['hair-light'] : C.hair, t: b.keeper });
  x.restore();
  x.globalCompositeOperation = 'lighter';
  const sp = x.createRadialGradient(dx + dw / 2, gy, 0, dx + dw / 2, gy, 1.3);
  sp.addColorStop(0, DG_css(C.lantern, 0.22)); sp.addColorStop(1, DG_css(C.lantern, 0));
  x.fillStyle = sp;
  x.fillRect(dx - 1, gy - 0.5, dw + 2, 0.6);
  x.globalCompositeOperation = 'source-over';
}
function DG_strip(G) {
  const C = G.C, px = 48, c = DG_canvas(DT_STRIP.w * px, DT_STRIP.h * px), x = c.getContext('2d'), r = DG_rng(2026);
  x.setTransform(px, 0, 0, px, -DT_STRIP.x * px, -DT_STRIP.y * px);
  const X0 = DT_STRIP.x, W = DT_STRIP.w, gy = 1, far = 0.12;
  x.fillStyle = DG_lin(x, 0, -6, 0, far, [[0, C.sky], [0.6, C['sky-mid']], [1, C['sky-low']]]);
  x.fillRect(X0, -6, W, 6 + far);
  for (let k = 0; k < 130; k++) {
    const sx = X0 + r() * W, sy = -6 + r() * 3.6, s = 0.012 + r() * 0.022;
    x.fillStyle = DG_css(C.star, 0.35 + r() * 0.6);
    x.beginPath(); x.arc(sx, sy, s, 0, 7); x.fill();
  }
  x.globalCompositeOperation = 'lighter';
  DG_glow(x, 26.5, -4.9, 1.6, C.moon, 0.25);
  x.globalCompositeOperation = 'source-over';
  x.fillStyle = DG_css(C.moon);
  x.beginPath(); x.arc(26.5, -4.9, 0.42, 0, 7); x.fill();
  x.fillStyle = DG_css(C['sky-mid'], 0.25);
  x.beginPath(); x.arc(26.62, -4.98, 0.1, 0, 7); x.arc(26.36, -4.8, 0.07, 0, 7); x.fill();
  // the school behind: a long wall with towers and a few lit windows
  const wall = DG_mix(C['stone-deep'], C.sky, 0.45), wallTop = -2.6;
  x.fillStyle = DG_lin(x, 0, wallTop - 1.6, 0, far, [[0, DG_mix(wall, C.sky, 0.3)], [1, DG_mix(wall, C['sky-low'], 0.35)]]);
  x.fillRect(X0, wallTop, W, far - wallTop);
  for (let k = 0; k < 40; k++) x.fillRect(X0 + k, wallTop - 0.16, 0.5, 0.17);
  for (const [tx, tw, th] of [[-5.5, 1.5, 1.5], [1.2, 1.1, 0.9], [7, 1.7, 2.1], [13.6, 2.2, 1.4], [18.5, 1.2, 1.0], [24.2, 1.6, 1.8], [29.5, 1.3, 1.2]]) {
    x.fillRect(tx, wallTop - th, tw, th + 0.2);
    DG_poly(x, [tx - 0.15, wallTop - th, tx + tw / 2, wallTop - th - tw * 0.85, tx + tw + 0.15, wallTop - th]);
    x.fill();
  }
  for (let k = 0; k < 34; k++) {
    const wx = X0 + 0.6 + r() * (W - 1.2), wy = wallTop + 0.3 + r() * 1.5;
    if (r() < 0.55) { x.fillStyle = DG_css(C.lantern, 0.55 + r() * 0.4); x.beginPath(); x.roundRect(wx, wy, 0.13, 0.24, [0.06, 0.06, 0, 0]); x.fill(); }
    else { x.fillStyle = 'rgba(0,0,0,0.3)'; x.beginPath(); x.roundRect(wx, wy, 0.13, 0.24, [0.06, 0.06, 0, 0]); x.fill(); }
  }
  // hedge
  x.fillStyle = DG_lin(x, 0, far - 0.55, 0, far + 0.1, [[0, C['hedge-light']], [0.4, C.hedge], [1, C['hedge-dark']]]);
  x.beginPath(); x.moveTo(X0, far + 0.1);
  for (let k = 0; k <= W * 2; k++) x.quadraticCurveTo(X0 + k / 2 + 0.25, far - 0.62 - r() * 0.16, X0 + k / 2 + 0.5, far - 0.38);
  x.lineTo(X0 + W, far + 0.1); x.closePath(); x.fill();
  // the yard: cobbles seen at a slant, darker toward the back
  x.fillStyle = DG_css(DG_mix(C['cobble-dark'], C['stone-deep'], 0.5));
  x.fillRect(X0, far, W, gy - far);
  x.save();
  x.translate(0, far);
  x.scale(1.1, 0.3);
  x.globalAlpha = 0.28;
  x.fillStyle = G.cobble;
  x.fillRect(X0 / 1.1, 0, W / 1.1, (gy - far) / 0.3);
  x.restore();
  x.fillStyle = DG_lin(x, 0, far, 0, gy, [[0, DG_BLACK, 0.5], [1, DG_BLACK, 0.08]]);
  x.fillRect(X0, far, W, gy - far);
  for (const b of DT_BUILDINGS) DG_building(x, G, b, gy - 0.08);
  for (const lx of [6.55, 17.35, 26.4, -3.3]) {
    x.fillStyle = 'rgba(0,0,0,0.3)';
    x.beginPath(); x.ellipse(lx, gy - 0.05, 0.22, 0.05, 0, 0, 7); x.fill();
    x.strokeStyle = DG_css(C.iron); x.lineWidth = 0.07; x.lineCap = 'round';
    x.beginPath(); x.moveTo(lx, gy - 0.06); x.lineTo(lx, gy - 1.75); x.stroke();
    x.fillStyle = DG_css(C.iron);
    DG_poly(x, [lx - 0.2, gy - 2.08, lx, gy - 2.28, lx + 0.2, gy - 2.08]); x.fill();
    x.fillStyle = DG_css(C.lantern);
    x.beginPath(); x.roundRect(lx - 0.13, gy - 2.08, 0.26, 0.33, 0.03); x.fill();
    x.fillStyle = DG_css(C.white, 0.85);
    x.beginPath(); x.ellipse(lx, gy - 1.9, 0.05, 0.09, 0, 0, 7); x.fill();
    x.globalCompositeOperation = 'lighter';
    DG_glow(x, lx, gy - 1.9, 1.7, C.lantern, 0.36);
    const pool = x.createRadialGradient(lx, gy - 0.1, 0, lx, gy - 0.1, 1.6);
    pool.addColorStop(0, DG_css(C.lantern, 0.2)); pool.addColorStop(1, DG_css(C.lantern, 0));
    x.fillStyle = pool;
    x.fillRect(lx - 1.6, gy - 0.6, 3.2, 0.6);
    x.globalCompositeOperation = 'source-over';
  }
  return c;
}
// blades of grass along the top of the first row; three variants, each one tile wide
function DG_grass(C, v) {
  return DG_sprite(1, 0.5, 0, x => {
    const r = DG_rng(v * 53 + 9);
    x.fillStyle = DG_lin(x, 0, 0.2, 0, 0.5, [[0, C.lawn], [1, C['lawn-dark']]]);
    x.beginPath(); x.moveTo(0, 0.5); x.lineTo(0, 0.27);
    for (let k = 0; k < 8; k++) x.quadraticCurveTo(k / 8 + 0.06, 0.2 + r() * 0.05, (k + 1) / 8, 0.27);
    x.lineTo(1, 0.5); x.closePath(); x.fill();
    x.lineCap = 'round';
    for (let k = 0; k < 34; k++) {
      const bx = r(), h = 0.08 + r() * 0.16, lean = (r() - 0.5) * 0.12;
      x.strokeStyle = DG_css(r() < 0.3 ? C['lawn-light'] : r() < 0.5 ? C.moss : C.lawn, 0.95);
      x.lineWidth = 0.018 + r() * 0.014;
      x.beginPath(); x.moveTo(bx, 0.3); x.quadraticCurveTo(bx + lean * 0.3, 0.3 - h * 0.6, Math.max(0.02, Math.min(0.98, bx + lean)), 0.3 - h); x.stroke();
    }
  });
}

// the crumbly edge where earth meets a tunnel: bumps rising from the bottom of a 1 x 0.2 strip, turned to fit each side
function DG_rim(P, v) {
  return DG_sprite(1, 0.2, 0, x => {
    const r = DG_rng(v * 71 + 13), n = 7;
    x.beginPath();
    x.moveTo(0, 0.2); x.lineTo(0, 0.12);
    for (let k = 0; k < n; k++) x.quadraticCurveTo((k + 0.5) / n, 0.02 + r() * 0.1, (k + 1) / n, k === n - 1 ? 0.12 : 0.09 + r() * 0.06);
    x.lineTo(1, 0.2); x.closePath();
    x.fillStyle = DG_lin(x, 0, 0, 0, 0.2, [[0, DG_mix(P.a, P.c, 0.35)], [0.5, P.a], [1, P.a, 0]]);
    x.fill();
    for (let k = 0; k < 9; k++) { x.fillStyle = DG_css(r() < 0.5 ? P.b : P.c, 0.5); x.beginPath(); x.ellipse(r(), 0.09 + r() * 0.08, 0.012 + r() * 0.02, 0.01 + r() * 0.012, 0, 0, 7); x.fill(); }
  });
}

// ---- everything painted once ----
// one cell of a cloud bank: puffs that spill over the cell so neighbours run together
function DG_cloud(light, dark, bolt) {
  return DG_sprite(1, 1, 0.3, x => {
    x.fillStyle = DG_lin(x, 0, -0.2, 0, 1.1, [[0, light], [0.55, DG_mix(light, dark, 0.35)], [1, dark]]);
    for (const [cx, cy, r] of [[0.5, 0.56, 0.56], [0.12, 0.6, 0.4], [0.88, 0.6, 0.4], [0.3, 0.26, 0.34], [0.68, 0.2, 0.38]]) { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); }
    x.fillStyle = DG_css(DG_WHITE, 0.35);
    for (const [cx, cy, r] of [[0.26, 0.16, 0.16], [0.64, 0.06, 0.18]]) { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); }
    if (bolt) { x.fillStyle = 'rgba(255,227,122,0.95)'; DG_poly(x, [0.56, 0.22, 0.36, 0.56, 0.5, 0.56, 0.4, 0.86, 0.68, 0.46, 0.53, 0.46]); x.fill(); }
  });
}
function DG_build() {
  const css = getComputedStyle(document.documentElement), C = {};
  const names = ['outline', 'white', 'sparkle', 'sky', 'sky-mid', 'sky-low', 'star', 'moon', 'stone', 'stone-dark', 'stone-light', 'stone-deep', 'roof', 'banner',
    'gold', 'gold-dark', 'lantern', 'cobble', 'cobble-dark', 'cobble-light', 'moss', 'lawn', 'lawn-dark', 'lawn-light', 'hedge', 'hedge-dark', 'hedge-light',
    'wood', 'wood-dark', 'wood-light', 'iron', 'iron-light', 'book-1', 'page', 'puff', 'puff-dark', 'skin', 'blush', 'hair', 'hair-light', 'robe', 'robe-light',
    'shoe', 'owl', 'owl-light', 'cloak', 'trim-1', 'trim-2', 'trim-3', 'trim-4', 'trim-5', 'trim-6', 'night', 'unseen', 'bedrock', 'bedrock-dark', 'bedrock-light',
    'vault-wall', 'vault-trim', 'ladder', 'ladder-dark', 'water', 'water-light', 'gas', 'gas-light', 'boulder', 'boulder-dark', 'boulder-light', 'pop', 'pop-edge'];
  for (const n of names) C[n] = DG_hex(css.getPropertyValue('--' + n));
  const x = DG_canvas(1, 1).getContext('2d');
  const ores = [];
  for (let k = 0; k < DigWorld.ORE_KINDS; k++) {
    const o = { m: DG_hex(css.getPropertyValue(`--ore-${k}`)), d: DG_hex(css.getPropertyValue(`--ore-${k}d`)), l: DG_hex(css.getPropertyValue(`--ore-${k}l`)) };
    o.spr = DG_ore(k, o);
    ores.push(o);
  }
  const palettes = [];
  for (let L = 0; L < 8; L++) { const P = {}; for (const k of 'abcde') P[k] = DG_hex(css.getPropertyValue(`--l${L}-${k}`)); palettes.push(P); }
  const G = {
    C, ores, palettes, layers: [], ctx: x,
    bedrock: DG_pattern(x, DG_texRock(C['bedrock-dark'], C.bedrock, C['bedrock-light'], 501, 24)),
    wall: DG_pattern(x, DG_texBrick(DG_mix(C['vault-wall'], DG_BLACK, 0.4), C['vault-wall'], DG_mix(C['vault-wall'], C['vault-trim'], 0.35), 502)),
    brick: DG_pattern(x, DG_texBrick(C['stone-deep'], C['stone-dark'], C.stone, 503)),
    cobble: DG_pattern(x, DG_texRock(C['cobble-dark'], C.cobble, C['cobble-light'], 504, 60)),
    boulder: DG_boulder(C), chest: DG_chest(C), book: DG_book(C), star: DG_star(C), ladder: DG_ladder(C),
    cracks: [0, 1, 2].map(DG_cracks), grass: [0, 1, 2].map(v => DG_grass(C, v)),
    dust: DG_dot(C.puff), spark: DG_dot(C.sparkle), twinkle: DG_twinkle(),
    cloud: DG_cloud([232, 226, 255], [150, 140, 214], false), storm: DG_cloud([110, 104, 150], [52, 48, 84], true),
    font: 'sans-serif', hurt: '#f00',
  };
  G.strip = DG_strip(G);
  return G;
}
// a layer's four grounds, made the first time the layer is seen
function DG_layer(G, L) {
  if (G.layers[L]) return G.layers[L];
  const P = G.palettes[L], x = G.ctx, base = L === 2 ? P.c : L === 7 ? P.a : P.b;
  return (G.layers[L] = {
    P,
    soft: DG_pattern(x, DG_texSoft(P, L * 97 + 1)),
    hard: DG_pattern(x, DG_texHard(P, L * 131 + 5)),
    rock: DG_pattern(x, DG_texRock(P.e, base, DG_mix(base, P.c, 0.7), L * 211 + 9, 12, L === 2 ? null : P.d)),
    cave: DG_pattern(x, DG_texCave(P, L * 59 + 2)),
    rim: [0, 1, 2].map(v => DG_rim(P, v + L * 3)),
  });
}
let DG_cache = null;
const DG_assets = () => DG_cache || (DG_cache = DG_build());

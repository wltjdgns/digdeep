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
  const nozzle = [[176], [139, 175], [131, 173]][g.pack], fl = f.k % 2 ? 76 : 100;
  const flames = fly ? nozzle.map(x => `<polygon points="${x - 20},536 ${x + 20},536 ${x},${536 + fl}" fill="url(#flame)"/><circle cx="${x}" cy="552" r="44" fill="url(#glowY)"/>`).join('') : '';
  const N = '#262b52', CY = '#7ef0ff', MG = '#ff8ad0', BL = '#3b82f6';
  const pk = [['#6b7280', '#aab3bf'], ['#394066', '#6fb7ff'], [N, CY]][g.pick];
  // the swing turns the arm and the pick about the shoulder
  const ang = dig ? [-46, -30, 6, 26][f.k % 4] + (f.down ? 58 : 0) : 0;
  const pick = dig ? `<g transform="rotate(52 410 410)">${g.pick === 2 ? '<circle cx="412" cy="236" r="70" fill="url(#glowC)"/>' : ''}<path d="M410,420 L410,250" stroke="${OUT}" stroke-width="24" stroke-linecap="round"/><path d="M410,420 L410,250" stroke="${pk[0]}" stroke-width="10" stroke-linecap="round"/>${g.pick ? `<path d="M410,400 L410,356" stroke="${g.pick === 2 ? MG : '#ffd23f'}" stroke-width="12" stroke-linecap="round"/>` : ''}<polygon points="334,266 410,210 486,266 474,278 410,238 346,278" fill="${pk[1]}" ${S}/><circle cx="410" cy="236" r="8" fill="#fff" stroke="${OUT}" stroke-width="5"/></g>` : '';
  const armD = dig ? 'M330,430 q44,-20 76,-36 q18,6 12,24 q-34,26 -78,44z' : fly ? 'M334,428 q46,-30 82,-34 q16,8 8,24 q-38,20 -80,44z' : 'M330,430 q34,8 50,38 q-2,18 -20,16 q-26,-14 -44,-26z';
  const arm = `<g transform="rotate(${dig ? ang : (sw * -14).toFixed(1)} 335 440)">${pick}<path d="${armD}" fill="${g.suit === 2 ? N : g.suit === 1 ? '#eef3fb' : DN_G}" ${S}/></g>`;
  const eye = `<ellipse cx="356" cy="264" rx="30" ry="36" fill="#fff" ${S}/><ellipse cx="364" cy="270" rx="17" ry="22" fill="#1b1b22"/><circle cx="357" cy="259" r="7" fill="#fff"/><circle cx="371" cy="279" r="3.5" fill="#fff"/><path d="M322,226 q30,-18 62,-4" fill="none" ${S}/>`;
  const eyewear = f.wear === 'work'
    ? `<path d="M196,262 Q250,236 300,246" fill="none" stroke="${OUT}" stroke-width="26" stroke-linecap="round"/><path d="M196,262 Q250,236 300,246" fill="none" stroke="#4b5563" stroke-width="12" stroke-linecap="round"/>
       <rect x="296" y="216" width="124" height="96" rx="40" fill="#ff9a3d" ${S}/><rect x="312" y="232" width="92" height="64" rx="26" fill="#d9f6ff" stroke="${OUT}" stroke-width="5"/>
       <ellipse cx="364" cy="268" rx="15" ry="19" fill="#1b1b22"/><circle cx="358" cy="259" r="6" fill="#fff"/><path d="M324,250 q10,-10 26,-8" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>`
    : f.wear === 'sun'
      // a visor band that starts beside the eye and runs forward round the front of the snout, with one line of light along it
      ? `<g clip-path="url(#ch)"><circle cx="400" cy="264" r="90" fill="url(#glowC)" opacity=".6"/><path d="M308,260 C370,250 440,258 520,284" fill="none" stroke="${OUT}" stroke-width="66" stroke-linecap="round"/><path d="M308,260 C370,250 440,258 520,284" fill="none" stroke="#16181f" stroke-width="50" stroke-linecap="round"/>
         <path d="M318,260 C376,251 440,258 520,284" fill="none" stroke="${CY}" stroke-width="12" stroke-linecap="round"/><path d="M318,260 C376,251 440,258 520,284" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/></g><path d="${DN_HEAD}" fill="none" ${S}/>`
      : eye;
  const noz = x => `<path d="M${x},522 h30 l-6,24 h-18z" fill="#4b5563" ${S}/>`;
  const pack = [
    `<rect x="146" y="384" width="60" height="134" rx="14" fill="#9aa3b5" ${S}/><rect x="146" y="384" width="60" height="30" rx="10" fill="${BL}" ${S}/><rect x="160" y="440" width="32" height="18" rx="5" fill="${N}" ${S}/><path d="M156,518 h40 l-8,22 h-24z" fill="#4b5563" ${S}/>`,
    `<path d="M132,470 l-46,50 h46z" fill="${BL}" ${S}/><rect x="112" y="378" width="56" height="144" rx="24" fill="#c5cfdd" ${S}/><rect x="112" y="378" width="56" height="30" rx="15" fill="${BL}" ${S}/>${noz(124)}
     <rect x="142" y="366" width="68" height="158" rx="28" fill="#e6ecf5" ${S}/><rect x="142" y="366" width="68" height="36" rx="18" fill="${BL}" ${S}/><rect x="142" y="440" width="68" height="22" fill="${N}" ${S}/><circle cx="176" cy="451" r="6" fill="${CY}"/>${noz(160)}`,
    `<path d="M140,424 Q52,410 16,330 Q96,350 142,384Z" fill="${CY}" fill-opacity=".8" ${S}/><path d="M138,486 Q70,504 40,560 Q104,546 140,520Z" fill="${MG}" fill-opacity=".8" ${S}/>
     <rect x="104" y="372" width="56" height="150" rx="24" fill="#394066" ${S}/>${noz(116)}
     <rect x="134" y="356" width="78" height="170" rx="30" fill="${N}" ${S}/><path d="M146,392 h54 M146,500 h54" stroke="${CY}" stroke-width="6" stroke-linecap="round"/><circle cx="173" cy="446" r="44" fill="url(#glowC)"/><circle cx="173" cy="446" r="17" fill="${CY}" ${S}/>${noz(158)}`,
  ][g.pack];
  const suit = [
    '',
    `<g clip-path="url(#cb)"><rect x="180" y="360" width="220" height="220" fill="#eef3fb"/><path d="M180,476 q100,50 220,6 v110 h-220z" fill="${BL}"/><path d="M180,468 q100,50 220,6" fill="none" stroke="${N}" stroke-width="10"/></g><circle cx="318" cy="430" r="12" fill="${CY}" stroke="${OUT}" stroke-width="5"/><path d="${DN_BODY}" fill="none" ${S}/>`,
    `<g clip-path="url(#cb)"><rect x="180" y="360" width="220" height="220" fill="${N}"/><path d="M180,468 q100,50 220,6" fill="none" stroke="${CY}" stroke-width="7"/><path d="M180,500 q100,50 220,6" fill="none" stroke="${MG}" stroke-width="5"/><path d="M262,372 q-14,40 -8,84" fill="none" stroke="${CY}" stroke-width="5"/></g><circle cx="318" cy="424" r="38" fill="url(#glowC)"/><circle cx="318" cy="424" r="14" fill="${CY}" stroke="${OUT}" stroke-width="5"/><path d="${DN_BODY}" fill="none" ${S}/>`,
  ][g.suit];
  // a headlamp: a housing strapped to the forehead with a lens facing forward (the beam is painted by DG_dino)
  const lamp = (y, cas, lens) => `<rect x="384" y="${y + 14}" width="26" height="14" rx="4" fill="#4b5563" ${S}/>
    <g transform="rotate(4 400 ${y})"><rect x="372" y="${y - 22}" width="50" height="44" rx="10" fill="${cas}" ${S}/><rect x="380" y="${y - 22}" width="10" height="44" fill="#000" opacity=".18"/>
    <ellipse cx="424" cy="${y}" rx="11" ry="23" fill="${lens}" ${S}/><ellipse cx="426" cy="${y - 6}" rx="4" ry="9" fill="#fff"/></g>`;
  const horns = `<path d="M250,196 Q236,150 262,122 Q292,150 292,184Z" fill="${DN_HORN}" ${S}/><path d="M318,180 Q318,134 350,116 Q368,152 360,184Z" fill="${DN_HORN}" ${S}/>`;
  const dome = (c, brim, lens, cas, extra = '') => `<g clip-path="url(#ch)"><path d="M170,268 Q300,214 430,232 V140 H170Z" fill="${c}"/>${extra}</g><path d="${DN_HEAD}" fill="none" ${S}/><path d="M192,270 Q300,214 428,234" fill="none" stroke="${OUT}" stroke-width="26" stroke-linecap="round"/><path d="M192,270 Q300,214 428,234" fill="none" stroke="${brim}" stroke-width="11" stroke-linecap="round"/>${horns}${lamp(206, cas, lens)}`;
  const hat = [
    `<path d="M204,250 Q300,204 410,220" fill="none" stroke="${OUT}" stroke-width="22" stroke-linecap="round"/><path d="M204,250 Q300,204 410,220" fill="none" stroke="#394066" stroke-width="9" stroke-linecap="round"/>${lamp(212, '#ffd23f', '#fff3b0')}`,
    dome(BL, N, '#fff3b0', '#ffd23f', '<path d="M170,236 Q300,186 430,204" fill="none" stroke="#fff" stroke-width="9" opacity=".7"/>'),
    `<path d="M222,206 L204,120" ${S}/><circle cx="202" cy="110" r="11" fill="${MG}" ${S}/>` + dome(N, CY, '#c9fbff', '#f4f8ff', `<path d="M170,238 Q300,188 430,206" fill="none" stroke="${MG}" stroke-width="7"/>`),
  ][g.lamp];
  const bag = [
    `<rect x="236" y="450" width="50" height="44" rx="8" fill="#9aa3b5" ${S}/><path d="M236,468 h50" stroke="${BL}" stroke-width="9"/>`,
    `<rect x="224" y="444" width="70" height="60" rx="10" fill="#cfd8e3" ${S}/><rect x="224" y="462" width="70" height="14" fill="${BL}" stroke="${OUT}" stroke-width="4"/><rect x="234" y="484" width="16" height="11" rx="3" fill="#4b5563"/><rect x="268" y="484" width="16" height="11" rx="3" fill="#4b5563"/>`,
    `<polygon points="236,444 250,414 266,444" fill="${CY}" ${S}/><polygon points="262,444 278,420 292,444" fill="#ffe37a" ${S}/><rect x="214" y="440" width="88" height="70" rx="12" fill="${N}" ${S}/><rect x="224" y="450" width="68" height="50" rx="7" fill="none" stroke="${CY}" stroke-width="4"/><rect x="250" y="466" width="16" height="16" rx="4" fill="${MG}" stroke="${OUT}" stroke-width="4"/>`,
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
  <path d="M206,424 q70,30 150,6" fill="none" stroke="${OUT}" stroke-width="18" stroke-linecap="round"/><path d="M206,424 q70,30 150,6" fill="none" stroke="#394066" stroke-width="7" stroke-linecap="round"/>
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
const DT_DOORS = { shop: 3, workshop: 9, shelter: 20 };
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
  // far behind: the hull of the survey ship that came down here, with a fin, dishes and a few lit ports
  const hull = DG_mix(C['stone-deep'], C.sky, 0.45), hy = -1.5;
  x.fillStyle = DG_lin(x, 0, hy - 2.4, 0, far, [[0, DG_mix(hull, C.sky, 0.3)], [1, DG_mix(hull, C['sky-low'], 0.35)]]);
  x.beginPath(); x.moveTo(X0, far); x.lineTo(X0, hy + 0.5); x.quadraticCurveTo(4, hy - 1.5, 16, hy - 1.1); x.quadraticCurveTo(26, hy - 0.7, X0 + W, hy + 0.9); x.lineTo(X0 + W, far); x.closePath(); x.fill();
  DG_poly(x, [12.5, hy - 1.1, 14.2, hy - 3.3, 16.4, hy - 3.1, 17.2, hy - 1]); x.fill();
  for (const [dx, dh] of [[-4.5, 1.5], [6.2, 1.9], [23.5, 1.4], [28.6, 1.1]]) {
    const top = hy - dh - (dx < 10 ? 0.4 : 0);
    x.fillRect(dx - 0.04, top, 0.08, dh + 1);
    x.beginPath(); x.ellipse(dx, top, 0.5, 0.22, -0.5, 0, 7); x.fill();
  }
  for (let k = 0; k < 30; k++) {
    const wx = X0 + 0.6 + r() * (W - 1.2), wy = hy + 0.45 + r() * 0.9;
    x.fillStyle = r() < 0.55 ? DG_css(r() < 0.5 ? C.lantern : [126, 240, 255], 0.5 + r() * 0.4) : 'rgba(0,0,0,0.3)';
    x.beginPath(); x.arc(wx, wy, 0.07, 0, 7); x.fill();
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
  // the buildings and their keepers are pictures that arrive a moment later
  const B = DTW_BOX;
  DTW_load(Object.keys(DT_DOORS), (img, key) => {
    x.setTransform(px, 0, 0, px, -DT_STRIP.x * px, -DT_STRIP.y * px);
    x.drawImage(img, DT_DOORS[key] - 2 + B.x * B.k, gy - 0.06 - (520 - B.y) * B.k, B.w * B.k, B.h * B.k);
  });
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

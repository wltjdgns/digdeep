// Renderer: a camera on the student, only the visible tiles drawn each frame, banded lantern light (lit, dim, silhouette,
// never-seen black), and the small effects (dig debris, crystal pops, boulder wobble, the owl's rescue flight).
// the hero: the pointed hat (gear 1) with the blue trim; 1..6 are the sibling game's students
const DC_HERO = 7;
const DC_DARK = [0, 0.28, 0.52, 0.8];
const DC_RESCUE_MS = 1700;
const DC_CHEER_MS = 2400;
const DC_MAX_PARTS = 240;

function DC_model() {
  return { camX: null, camY: null, parts: [], pops: [], shakeAt: -1e9, hurtAt: -1e9, rescue: null, cheer: null, drawMs: 0, frames: 0, last: null };
}

// Integer scale so that about 11 columns and 9 rows always fit; vw/vh are the view size in art pixels.
function DC_layout(Wd, Hd) {
  const k = Math.max(1, Math.floor(Math.min(Wd / 176, Hd / 144)));
  return { k, vw: Math.ceil(Wd / k), vh: Math.ceil(Hd / k) };
}

// The student's position in tiles, between cells while moving.
function DC_studentPos(s) {
  const a = s.act;
  if (!a || a.k === 'dig' || a.k === 'stun' || a.k === 'hover') return [s.x, s.y];
  const u = Math.min(1, (a.t + s.acc / 20000) / a.d);
  return [a.x0 + (a.tx - a.x0) * u, a.y0 + (a.ty - a.y0) * u];
}

function DC_lightRadius(s) {
  const st = DigRules.stats(s);
  return st.radius * (0.55 + 0.45 * Math.max(0, Math.min(1, s.light / st.lightMax))) + 0.5;
}

function DC_tileColors(T, t, y) {
  const L = Math.max(0, DigWorld.layerOf(y)), P = T.layers[L].P, TT = DigWorld.T;
  if (DigWorld.isOre(t)) { const o = T.ores[t - TT.ORE]; return [o.main, o.light, P.b]; }
  if (t === TT.BOULDER) return [T.C.boulder, T.C['boulder-dark'], T.C['boulder-light']];
  if (t === TT.WATER) return [T.C.water, T.C['water-light'], P.b];
  if (t === TT.GAS) return [T.C.gas, T.C['gas-light'], P.b];
  return [P.a, P.b, P.c];
}

function DC_burst(m, x, y, cols, n, speed, now) {
  for (let i = 0; i < n && m.parts.length < DC_MAX_PARTS; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random() * 0.6);
    m.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.6, t0: now, life: 380 + Math.random() * 300, col: cols[i % cols.length] });
  }
}

function DC_events(m, events, now, T, reduced) {
  const C = T.C;
  for (const e of events) {
    const cx = e.x * 16 + 8, cy = e.y * 16 + 8;
    if (e.type === 'dig') DC_burst(m, cx, cy, DC_tileColors(T, e.t, e.y), reduced ? 0 : 7, 70, now);
    else if (e.type === 'pickup') {
      m.pops.push({ x: cx, y: cy - 4, text: '+' + e.value, col: T.ores[e.kind].light, t0: now, spark: true });
      DC_burst(m, cx, cy, [T.ores[e.kind].main, T.ores[e.kind].light, C.sparkle], reduced ? 0 : 8, 60, now);
    } else if (e.type === 'chest' || e.type === 'book') m.pops.push({ x: cx, y: cy - 4, text: '+' + e.value, col: C.gold, t0: now, spark: true, big: true });
    else if (e.type === 'gas') { m.pops.push({ x: cx, y: cy, smoke: true, t0: now }); DC_burst(m, cx, cy, [C.gas, C['gas-light']], reduced ? 0 : 10, 40, now); }
    else if (e.type === 'water') DC_burst(m, cx, cy, [C.water, C['water-light']], reduced ? 0 : 16, 90, now);
    else if (e.type === 'crush') { m.shakeAt = now; m.hurtAt = now; DC_burst(m, cx, cy - 8, [C.boulder, C['boulder-dark']], reduced ? 0 : 12, 80, now); }
    else if (e.type === 'thud') DC_burst(m, cx, cy + 8, [C.puff, C['puff-dark']], reduced ? 0 : 6, 30, now);
    else if (e.type === 'hurt') m.hurtAt = now;
    else if (e.type === 'fire') { m.shakeAt = now; DC_burst(m, cx, cy, [C.lantern, C.sparkle, C.gold], reduced ? 0 : 30, 140, now); }
    else if (e.type === 'rescue' && !reduced) m.rescue = { t0: now, fx: e.x, fy: e.y, keep: e.keep };
    else if (e.type === 'star') m.cheer = { t0: now, x: cx, y: cy };
  }
}

const DC_busy = (m, now) => !!m.rescue && now - m.rescue.t0 < DC_RESCUE_MS;
const DC_ease = u => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

function DC_heroSprite(s, P, now) {
  const a = s.act, tick = Math.floor(now / 160);
  if (a && a.k === 'walk') {
    const u = Math.min(1, a.t / a.d), fr = Math.floor(u * 4) & 3;
    return { img: (a.tx < a.x0 ? P.walk.left : P.walk.right)[fr], bob: fr & 1 };
  }
  if (a && a.k === 'climb') return { img: P.walk.back[Math.floor(a.t / 3) & 3], bob: 0 };
  if (a && a.k === 'dig') return { img: a.ty > a.y0 ? P.idle[0] : a.tx < a.x0 ? P.walk.left[1] : P.walk.right[1], bob: 0 };
  if (s.face === 'left' || s.face === 'right') return { img: P.walk[s.face][1], bob: 0 };
  return { img: P.idle[tick & 1], bob: 0 };
}

function DC_drawHero(ctx, T, s, X, Y, now, float) {
  const S = T.S, P = S.students[DC_HERO], a = s.act;
  const { img, bob } = DC_heroSprite(s, P, now);
  const x = Math.round(X * 16 + 8), y = Math.round(Y * 16 + 16) - bob;
  if (float) {
    const f = Math.floor(now / 120) & 1;
    ctx.drawImage(S.marker[f], x - 6, y - 1);
    ctx.drawImage(S.marker[1 - f], x + 3, y);
  }
  // the lantern in hand
  const left = s.face === 'left';
  ctx.drawImage(S.furniture.wallLantern, left ? x - 10 : x + 5, y - 10);
  ctx.drawImage(img, x - 7, y - 18);
  if (a && a.k === 'dig') {
    const f = Math.floor(a.t / 5) & 1, dir = a.ty > a.y0 ? 'down' : a.tx < a.x0 ? 'left' : 'right', pk = T.pick[dir][f];
    if (dir === 'right') ctx.drawImage(pk, x + 3, y - 14 + f * 4);
    else if (dir === 'left') ctx.drawImage(pk, x - 3 - pk.width, y - 14 + f * 4);
    else ctx.drawImage(pk, x - 4, y - 6 + f * 3);
  }
}

function DC_drawOwl(ctx, T, X, Y, now, carry) {
  const S = T.S;
  if (carry) ctx.drawImage(S.students[DC_HERO].idle[0], Math.round(X) - 7, Math.round(Y) + 6);
  ctx.drawImage(S.owl[Math.floor(now / 90) & 1], Math.round(X) - 8, Math.round(Y) - 6);
}

function DC_draw(ctx, m, s, T, L, strip, now, reduced) {
  const S = T.S, C = T.C, DW = DigWorld, TT = DW.T, k = L.k;
  const dt = m.last === null ? 0 : Math.min(0.1, (now - m.last) / 1000);
  m.last = now;
  let [sx, sy] = DC_studentPos(s);
  const rescue = m.rescue && now - m.rescue.t0 < DC_RESCUE_MS ? m.rescue : null;
  const ru = rescue ? (now - rescue.t0) / DC_RESCUE_MS : 0;
  let focusX = sx, focusY = sy;
  if (rescue && ru < 0.62) { focusX = rescue.fx; focusY = rescue.fy; }
  // camera: the student a little above the middle, clamped to the world and the sky strip
  let tx = focusX * 16 + 8 - L.vw / 2, ty = focusY * 16 + 8 - L.vh * 0.4;
  const worldW = DW.W * 16;
  tx = L.vw >= worldW + 32 ? (worldW - L.vw) / 2 : Math.max(-16, Math.min(worldW + 16 - L.vw, tx));
  const snap = m.camX === null || reduced || (rescue && Math.abs(ru - 0.62) < 0.03) || Math.abs(ty - m.camY) > L.vh * 2;
  if (snap) { m.camX = tx; m.camY = ty; }
  else {
    const f = Math.min(1, dt * 9);
    m.camX += (tx - m.camX) * f;
    m.camY += (ty - m.camY) * f;
  }
  let cx = Math.round(m.camX), cy = Math.round(m.camY);
  if (!reduced && now - m.shakeAt < 300) { cx += Math.round(Math.sin(now * 0.09) * 2); cy += Math.round(Math.cos(now * 0.11)); }
  ctx.setTransform(k, 0, 0, k, -cx * k, -cy * k);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = C.unseen;
  ctx.fillRect(cx, cy, L.vw, L.vh);
  if (cy < 16) {
    if (cy < DT_STRIP.y + 16) { ctx.fillStyle = C.sky; ctx.fillRect(cx, cy, L.vw, DT_STRIP.y + 16 - cy); }
    ctx.drawImage(strip.img, DT_STRIP.x, DT_STRIP.y + 16);
    const tw = Math.floor(now / 400);
    for (let i = 0; i < strip.stars.length; i += 2) if (((i >> 1) + tw) % 6 === 0) ctx.drawImage(S.marker[1], DT_STRIP.x + strip.stars[i] - 1, DT_STRIP.y + 15 + strip.stars[i + 1]);
  }

  // tiles in view
  const R = DC_lightRadius(s), lx = focusX + 0.5, ly = focusY + 0.5;
  const x0 = Math.floor(cx / 16), x1 = Math.floor((cx + L.vw - 1) / 16), y0 = Math.max(1, Math.floor(cy / 16)), y1 = Math.min(DW.H - 1, Math.floor((cy + L.vh - 1) / 16));
  const active = s.boulders;
  const glintT = now / 1000;
  for (let y = y0; y <= y1; y++) {
    const Ly = Math.max(0, DW.layerOf(y)), LT = T.layers[Ly];
    for (let x = x0; x <= x1; x++) {
      const px = x * 16, py = y * 16;
      if (x < 0 || x >= DW.W) {
        ctx.drawImage(T.bedrock[PX_hash(x + 40, y) % 3], px, py);
        ctx.globalAlpha = DC_DARK[3];
        ctx.fillStyle = C.night;
        ctx.fillRect(px, py, 16, 16);
        ctx.globalAlpha = 1;
        continue;
      }
      if (y > 2 && !s.seen[y * DW.W + x]) continue;
      const t = DW.tile(s.world, x, y), v = PX_hash(x, y) % 3;
      if (t === TT.AIR || t === TT.LADDER || t === TT.STAR) {
        ctx.drawImage(LT.cave[v], px, py);
        if (t === TT.LADDER) ctx.drawImage(T.ladder, px, py);
        else if (t === TT.STAR) { PX_glow(ctx, C, px + 8, py + 8, 7); ctx.drawImage(T.star, px, py); }
      } else if (t === TT.SOFT) ctx.drawImage(LT.soft[v], px, py);
      else if (t === TT.HARD) ctx.drawImage(LT.hard[v], px, py);
      else if (t === TT.ROCK) ctx.drawImage(LT.rock[v], px, py);
      else if (t === TT.BEDROCK) ctx.drawImage(T.bedrock[v], px, py);
      else if (t === TT.WALL) ctx.drawImage(T.wall, px, py);
      else if (t === TT.WATER) ctx.drawImage(LT.water, px, py);
      else if (t === TT.GAS) ctx.drawImage(LT.gas, px, py);
      else if (t === TT.CHEST) ctx.drawImage(LT.trunk, px, py);
      else if (t === TT.BOOK) { ctx.drawImage(LT.hard[v], px, py); ctx.drawImage(T.book, px, py); }
      else if (t === TT.BOULDER) {
        ctx.drawImage(LT.cave[v], px, py);
        let moving = false;
        for (let b = 0; b < active.length; b++) if (active[b].x === x && active[b].y === y) moving = true;
        if (!moving) ctx.drawImage(T.boulder, px, py);
      } else if (DW.isOre(t)) { ctx.drawImage(LT.hard[v], px, py); ctx.drawImage(T.ores[t - TT.ORE].img, px, py); }
      // ground edges: lit lip on top of solid ground under a tunnel, shade under an overhang, grass on the first row
      const open = t === TT.AIR || t === TT.LADDER || t === TT.STAR;
      if (!open) {
        const above = y > 1 ? DW.tile(s.world, x, y - 1) : -1;
        if (y === 1) { PX_rect(ctx, C.lawn, px, py, 16, 3); PX_rect(ctx, C['lawn-light'], px + (v * 5) % 13, py, 3, 1); PX_rect(ctx, C['lawn-dark'], px, py + 3, 16, 1); }
        else if (above === TT.AIR || above === TT.LADDER) PX_rect(ctx, LT.P.c, px, py, 16, 1);
      } else if (y < DW.H - 1) {
        const below = DW.tile(s.world, x, y + 1);
        if (below !== TT.AIR && below !== TT.LADDER) PX_rect(ctx, C.night, px, py + 15, 16, 1);
        if (y > 1 && DW.tile(s.world, x, y - 1) !== TT.AIR && DW.tile(s.world, x, y - 1) !== TT.LADDER) { ctx.globalAlpha = 0.35; PX_rect(ctx, C.night, px, py, 16, 3); ctx.globalAlpha = 1; }
      }
      // light bands
      const dx = x + 0.5 - lx, dy = y + 0.5 - ly, d = Math.sqrt(dx * dx + dy * dy);
      let lv = d <= R * 0.5 ? 0 : d <= R * 0.75 ? 1 : d <= R ? 2 : 3;
      if (y === 1) lv = Math.min(lv, 1);
      else if (y === 2) lv = Math.min(lv, 2);
      if (lv) {
        ctx.globalAlpha = DC_DARK[lv];
        ctx.fillStyle = C.night;
        ctx.fillRect(px, py, 16, 16);
        ctx.globalAlpha = 1;
      }
      // crystals glint now and then, even in the dark
      if (DW.isOre(t) || t === TT.STAR) {
        const h = PX_hash(x * 3, y), cyc = 2.2 + (h % 7) * 0.2, ph = (glintT + (h % 100) / 37) % cyc;
        const gx = px + 3 + (h % 8), gy = py + 2 + ((h >> 4) % 7);
        if (reduced) { if (lv >= 2) ctx.drawImage(S.marker[1], gx - 1, gy - 1); }
        else if (ph < 0.42) ctx.drawImage(S.sparkle[Math.min(2, Math.floor(ph / 0.14))], gx - 4, gy - 4);
      }
    }
  }

  // falling and wobbling boulders
  for (let b = 0; b < active.length; b++) {
    const B = active[b];
    const off = B.fall ? Math.min(1, B.t / DigRules.BOULDER_FALL) * 16 : 0;
    const wob = !B.fall && !reduced ? ((Math.floor(now / 70) & 1) ? 1 : -1) : 0;
    ctx.drawImage(T.boulder, B.x * 16 + wob, Math.round(B.y * 16 + off));
    if (!B.fall && (Math.floor(now / 140) & 1)) PX_rect(ctx, C['boulder-light'], B.x * 16 + 7, B.y * 16 + 15, 2, 1);
  }

  // the student (or the owl carrying them)
  if (rescue) {
    if (ru < 0.35) {
      const u = DC_ease(ru / 0.35), ox = rescue.fx * 16 + 8, oy0 = cy - 20, oy1 = rescue.fy * 16 - 2;
      ctx.drawImage(S.students[DC_HERO].idle[0], ox - 7, rescue.fy * 16 - 2);
      DC_drawOwl(ctx, T, ox, oy0 + (oy1 - oy0) * u - 4, now, false);
    } else if (ru < 0.62) {
      const u = (ru - 0.35) / 0.27, ox = rescue.fx * 16 + 8, oy = rescue.fy * 16 - 6 - u * u * (L.vh + 40);
      DC_drawOwl(ctx, T, ox, oy, now, true);
    } else {
      const u = DC_ease((ru - 0.62) / 0.38), hx = s.x * 16 + 8, hy = s.y * 16 - 6, top = cy - 30;
      if (u < 1) DC_drawOwl(ctx, T, hx, top + (hy - top) * u, now, true);
    }
  } else DC_drawHero(ctx, T, s, sx, sy, now, !!s.act && (s.act.k === 'lev' || s.act.k === 'hover' || s.act.k === 'glide'));

  // particles and pops
  const g = 260;
  let w = 0;
  for (let i = 0; i < m.parts.length; i++) {
    const p = m.parts[i], u = (now - p.t0) / 1000;
    if (u * 1000 > p.life) continue;
    m.parts[w++] = p;
    PX_rect(ctx, p.col, Math.round(p.x + p.vx * u), Math.round(p.y + p.vy * u + 0.5 * g * u * u), 2, 2);
  }
  m.parts.length = w;
  w = 0;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < m.pops.length; i++) {
    const p = m.pops[i], u = (now - p.t0) / 900;
    if (u >= 1) continue;
    m.pops[w++] = p;
    if (p.smoke) { ctx.drawImage(S.smoke[Math.min(2, Math.floor(u * 3))], p.x - 4, p.y - 4 - Math.round(u * 6)); continue; }
    if (p.spark && u < 0.4) ctx.drawImage(S.sparkle[Math.min(2, Math.floor(u / 0.14))], p.x - 4, p.y);
    const yy = Math.round(p.y - 6 - (reduced ? 4 : u * 14));
    ctx.font = `700 ${p.big ? 9 : 8}px ${T.font}`;
    ctx.lineWidth = 2;
    ctx.strokeStyle = C['pop-edge'];
    ctx.strokeText(p.text, p.x, yy);
    ctx.fillStyle = p.col;
    ctx.fillText(p.text, p.x, yy);
  }
  m.pops.length = w;

  // the star found: stars burst and lanterns rise
  if (m.cheer && now - m.cheer.t0 < DC_CHEER_MS && !reduced) {
    const ct = (now - m.cheer.t0) / 1000;
    for (let i = 0; i < PX_BURST.length; i += 4) {
      const px = m.cheer.x + PX_BURST[i] * ct, py = m.cheer.y + PX_BURST[i + 1] * ct + 40 * ct * ct;
      if (PX_BURST[i + 3]) ctx.drawImage((i & 4 ? S.bigStars : S.stars)[PX_BURST[i + 2]], Math.round(px) - 2, Math.round(py) - 2);
      else PX_rect(ctx, C.sparkle, Math.round(px), Math.round(py), 1, 1);
    }
    for (let i = 0; i < 6; i++) {
      const lxp = m.cheer.x - 50 + i * 20 + Math.round(Math.sin(ct * 3 + i) * 3), lyp = m.cheer.y + 10 - Math.round(ct * (40 + (i % 3) * 12));
      PX_glow(ctx, C, lxp + 2, lyp + 4, 6);
      ctx.drawImage(S.lanternFly, lxp, lyp);
    }
  }
  // a short red edge when hurt
  if (now - m.hurtAt < 260) {
    ctx.globalAlpha = 0.35 * (1 - (now - m.hurtAt) / 260);
    ctx.fillStyle = T.C.hurt;
    ctx.fillRect(cx, cy, L.vw, 3);
    ctx.fillRect(cx, cy + L.vh - 3, L.vw, 3);
    ctx.fillRect(cx, cy, 3, L.vh);
    ctx.fillRect(cx + L.vw - 3, cy, 3, L.vh);
    ctx.globalAlpha = 1;
  }
  return { cx, cy };
}

function DigCanvas({ apiRef, width, height }) {
  const ref = React.useRef(null);
  React.useEffect(() => {
    const canvas = ref.current, ctx = canvas.getContext('2d');
    const T = DT_sprites(), strip = DT_strip();
    const readCss = () => {
      const css = getComputedStyle(document.documentElement);
      T.font = css.getPropertyValue('--font-body').trim() || 'sans-serif';
      T.C.hurt = css.getPropertyValue('--danger').trim();
    };
    readCss();
    window.addEventListener('jikeho-theme', readCss);
    const m = DC_model();
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let L = null, key = '', cam = { cx: 0, cy: 0 }, sum = 0, n = 0;
    const size = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const Wd = Math.round(canvas.clientWidth * dpr), Hd = Math.round(canvas.clientHeight * dpr), kk = Wd + 'x' + Hd;
      if (kk !== key) { key = kk; canvas.width = Wd; canvas.height = Hd; L = DC_layout(Wd, Hd); }
    };
    // client coordinates -> art pixels in the world
    const toWorld = (clientX, clientY) => {
      const r = canvas.getBoundingClientRect(), f = canvas.width / r.width / L.k;
      return [(clientX - r.left) * f + cam.cx, (clientY - r.top) * f + cam.cy];
    };
    const toClient = (wx, wy) => {
      const r = canvas.getBoundingClientRect(), f = canvas.width / r.width / L.k;
      return [r.left + (wx - cam.cx) / f, r.top + (wy - cam.cy) / f];
    };
    apiRef.current = {
      model: m,
      reduced,
      events: (evts, now) => DC_events(m, evts, now, T, reduced),
      busy: now => DC_busy(m, now),
      frame(s, now) {
        size();
        const t0 = performance.now();
        cam = DC_draw(ctx, m, s, T, L, strip, now, reduced);
        const ms = performance.now() - t0;
        sum += ms; n++;
        if (n >= 60) { m.drawMs = sum / n; sum = 0; n = 0; }
        m.frames++;
      },
      tileAt(clientX, clientY) {
        if (!L) return null;
        const [wx, wy] = toWorld(clientX, clientY);
        return [Math.floor(wx / 16), Math.floor(wy / 16)];
      },
      screenOf: (x, y) => (L ? toClient(x * 16 + 8, y * 16 + 8) : null),
      studentBox(s) {
        if (!L) return null;
        const [sx, sy] = DC_studentPos(s), [l, t] = toClient(sx * 16, sy * 16 - 4), [r, b] = toClient(sx * 16 + 16, sy * 16 + 16);
        return { left: l, top: t, right: r, bottom: b };
      },
      scale: () => (L ? { k: L.k, vw: L.vw, vh: L.vh } : null),
    };
    return () => { apiRef.current = null; window.removeEventListener('jikeho-theme', readCss); };
  }, []);
  return <canvas ref={ref} data-dig-canvas aria-label="지하 굴" style={{ display: 'block', width, height, imageRendering: 'pixelated', touchAction: 'none' }} />;
}

// A still picture of the courtyard for the main screen.
function DigPreview({ height = 120 }) {
  const ref = React.useRef(null);
  React.useEffect(() => {
    const canvas = ref.current, T = DT_sprites(), strip = DT_strip();
    const dpr = window.devicePixelRatio || 1, aw = 24 * 16, ah = DT_STRIP.h + 40;
    const k = Math.max(1, Math.floor((height * dpr) / ah));
    canvas.width = aw * k;
    canvas.height = ah * k;
    canvas.style.width = (aw * k) / dpr + 'px';
    canvas.style.height = (ah * k) / dpr + 'px';
    const x = canvas.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.setTransform(k, 0, 0, k, 0, 0);
    x.drawImage(strip.img, DT_STRIP.x, 0);
    const L0 = T.layers[0];
    for (let col = 0; col < 24; col++) for (let r = 0; r < 3; r++) {
      const v = PX_hash(col, r + 1) % 3, img = r === 1 && col % 7 === 3 ? L0.hard[v] : L0.soft[v];
      x.drawImage(img, col * 16, DT_STRIP.h + r * 16);
      if (col === 6 && r === 2) x.drawImage(T.ores[0].img, col * 16, DT_STRIP.h + r * 16);
      if (col === 17 && r === 1) x.drawImage(T.ores[1].img, col * 16, DT_STRIP.h + r * 16);
    }
    PX_rect(x, T.C.lawn, 0, DT_STRIP.h, aw, 3);
    PX_rect(x, T.C['lawn-dark'], 0, DT_STRIP.h + 3, aw, 1);
    x.globalAlpha = 0.45;
    PX_rect(x, T.C.night, 0, DT_STRIP.h + 16, aw, 24);
    x.globalAlpha = 1;
    x.drawImage(T.S.students[DC_HERO].walk.right[1], DigRules.HOME_X * 16 + 1, DT_STRIP.h - 18);
    x.drawImage(T.S.furniture.wallLantern, DigRules.HOME_X * 16 + 13, DT_STRIP.h - 10);
  }, [height]);
  return <canvas ref={ref} data-preview aria-label="학교 안뜰" style={{ display: 'block', maxWidth: '100%', borderRadius: 8, imageRendering: 'pixelated' }} />;
}

// the how-to picture: standing on dug ground, digging sideways toward a crystal, a ladder behind
function DigHowTo({ height = 96 }) {
  const ref = React.useRef(null);
  React.useEffect(() => {
    const canvas = ref.current, T = DT_sprites(), L0 = T.layers[0], P = T.S.students[DC_HERO];
    const dpr = window.devicePixelRatio || 1, aw = 4 * 16, ah = 3 * 16;
    const k = Math.max(1, Math.floor((height * dpr) / ah));
    canvas.width = aw * k;
    canvas.height = ah * k;
    canvas.style.width = (aw * k) / dpr + 'px';
    canvas.style.height = (ah * k) / dpr + 'px';
    const x = canvas.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.setTransform(k, 0, 0, k, 0, 0);
    const open = (c, r) => (c === 0 && r < 2) || (c === 1 && r === 1);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) {
      const v = PX_hash(c, r) % 3;
      x.drawImage(open(c, r) ? L0.cave[v] : L0.soft[v], c * 16, r * 16);
      if (c === 0 && r < 2) x.drawImage(T.ladder, 0, r * 16);
    }
    x.drawImage(T.ores[1].img, 32, 16);
    x.drawImage(T.S.furniture.wallLantern, 29, 22);
    x.drawImage(P.walk.right[1], 17, 14);
    x.drawImage(T.pick.right[0], 27, 18);
  }, [height]);
  return <canvas ref={ref} data-howto-picture aria-hidden="true" style={{ display: 'block', flexShrink: 0, borderRadius: 8, imageRendering: 'pixelated' }} />;
}

Object.assign(window, { DigCanvas, DigPreview, DigHowTo, DC_layout, DC_studentPos, DC_HERO, DC_RESCUE_MS });

// Renderer: a smooth camera on the student, the ground painted from continuous textures with rounded tunnel walls and
// contact shadows, a soft lantern light over darkness, and the effects (debris, dust, sparks, the owl's rescue flight).
// All positions are in tiles; the painting itself is in dig-gfx.js.
const DC_HERO = 7;
const DC_RESCUE_MS = 1700;
const DC_CHEER_MS = 2400;
const DC_MAX_PARTS = 260;
const DC_AMBIENT = 0.9;
const DC_R = 0.24;

function DC_model() {
  return { camX: null, camY: null, parts: [], pops: [], shakeAt: -1e9, hurtAt: -1e9, flashAt: -1e9, rescue: null, cheer: null, drawMs: 0, frames: 0, last: null, grid: null, fog: null };
}

// About 9.5 columns and 8 rows always fit; ts is the tile size in canvas pixels.
function DC_layout(Wd, Hd) {
  const ts = Math.max(8, Math.min(Wd / 9.5, Hd / 8));
  return { ts, k: ts / 16, W: Wd, H: Hd, vw: Wd / ts, vh: Hd / ts };
}

// The student's position in tiles, between cells while moving.
function DC_studentPos(s) {
  // the top-left of the student's cell-sized box, carried a little past the last tick so 60 Hz frames stay smooth
  const f = s.acc / 20000;
  return [s.px - 0.5 + (s.vx || 0) * DigRules.WALK_V * f, s.py - 1 + (s.air ? s.vy * f : 0)];
}

function DC_lightRadius(s) {
  const st = DigRules.stats(s);
  return st.radius * (0.55 + 0.45 * Math.max(0, Math.min(1, s.light / st.lightMax))) + 0.5;
}

function DC_tileColors(G, t, y) {
  const P = G.palettes[Math.max(0, DigWorld.layerOf(y))], TT = DigWorld.T, C = G.C;
  if (DigWorld.isOre(t)) { const o = G.ores[t - TT.ORE]; return [o.m, o.l, P.b]; }
  if (t === TT.CLOUD || t === TT.STORM) return [[232, 226, 255], [190, 182, 235], [255, 255, 255]];
  if (t === TT.BOULDER) return [C.boulder, C['boulder-dark'], C['boulder-light']];
  if (t === TT.WATER) return [C.water, C['water-light'], P.b];
  if (t === TT.GAS) return [C.gas, C['gas-light'], P.b];
  if (t === TT.ROCK) return [P.b, P.e, P.c];
  return [P.a, P.b, P.c];
}

function DC_burst(m, x, y, cols, n, speed, now, kind = 'chunk') {
  for (let i = 0; i < n && m.parts.length < DC_MAX_PARTS; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random() * 0.65), dust = kind === 'dust';
    m.parts.push({
      kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (dust ? 0.3 : speed * 0.55), t0: now, life: (dust ? 600 : 420) + Math.random() * 380,
      col: DG_css(cols[i % cols.length]), size: dust ? 0.25 + Math.random() * 0.3 : 0.05 + Math.random() * 0.08, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 16,
    });
  }
}

function DC_events(m, events, now, G, reduced) {
  const C = G.C, n = k => (reduced ? 0 : k);
  for (const e of events) {
    const cx = e.x + 0.5, cy = e.y + 0.5;
    if (e.type === 'dig') { DC_burst(m, cx, cy, DC_tileColors(G, e.t, e.y), n(10), 4.4, now); DC_burst(m, cx, cy, [C.puff], n(4), 0.9, now, 'dust'); }
    else if (e.type === 'pickup') {
      m.pops.push({ x: cx, y: cy - 0.25, text: '+' + e.value, col: DG_css(G.ores[e.kind].l), t0: now });
      DC_burst(m, cx, cy, [G.ores[e.kind].m, G.ores[e.kind].l, C.sparkle], n(10), 3.6, now, 'spark');
    } else if (e.type === 'chest' || e.type === 'book') {
      m.pops.push({ x: cx, y: cy - 0.25, text: '+' + e.value, col: DG_css(C.gold), t0: now, big: true });
      DC_burst(m, cx, cy, [C.gold, C.sparkle], n(14), 3.6, now, 'spark');
    } else if (e.type === 'gas') DC_burst(m, cx, cy, [C.gas, C['gas-light']], n(12), 1.6, now, 'dust');
    else if (e.type === 'water') DC_burst(m, cx, cy, [C.water, C['water-light']], n(18), 5.6, now);
    else if (e.type === 'storm') { m.shakeAt = now; m.flashAt = now; DC_burst(m, cx, cy, [[255, 240, 170], C.sparkle], n(16), 5, now, 'spark'); }
    else if (e.type === 'crush') { m.shakeAt = now; m.hurtAt = now; DC_burst(m, cx, cy - 0.5, [C.boulder, C['boulder-dark']], n(12), 5, now); DC_burst(m, cx, cy, [C.puff], n(5), 1.2, now, 'dust'); }
    else if (e.type === 'thud') { m.shakeAt = now - 180; DC_burst(m, cx, cy + 0.5, [C.puff, C['puff-dark']], n(7), 1.4, now, 'dust'); }
    else if (e.type === 'hurt') m.hurtAt = now;
    else if (e.type === 'vein') { m.pops.push({ x: cx, y: cy - 0.25, text: '+' + e.value, col: DG_css(C.gold), t0: now, big: true }); DC_burst(m, cx, cy, [C.gold, C.sparkle, C.white], n(20), 5, now, 'spark'); }
    else if (e.type === 'bosshit') { m.pops.push({ x: e.x, y: e.y - 0.3, text: '-' + e.n, col: DG_css(e.weak ? C.gold : C.white), t0: now }); DC_burst(m, e.x, e.y, [C.sparkle, C.white], n(6), 4, now, 'spark'); }
    else if (e.type === 'bossdown') { m.shakeAt = now; m.flashAt = now; DC_burst(m, e.x, e.y, [C.lantern, C.sparkle, C.gold], n(40), 9, now, 'spark'); DC_burst(m, e.x, e.y, [C.puff, C['puff-dark']], n(16), 2.4, now, 'dust'); }
    else if (e.type === 'slam') { m.shakeAt = now; DC_burst(m, cx, cy + 0.5, [C.puff, C['puff-dark']], n(14), 3, now, 'dust'); }
    else if (e.type === 'pop') DC_burst(m, e.x, e.y - 0.1, [C.sparkle, C.lantern], n(5), 3, now, 'spark');
    else if (e.type === 'fire') { m.shakeAt = now; m.flashAt = now; DC_burst(m, cx, cy, [C.lantern, C.sparkle, C.gold], n(36), 9, now, 'spark'); DC_burst(m, cx, cy, [C.puff], n(8), 2.4, now, 'dust'); }
    else if (e.type === 'rescue' && !reduced) m.rescue = { t0: now, fx: e.x, fy: e.y, keep: e.keep };
    else if (e.type === 'star') m.cheer = { t0: now, x: cx, y: cy };
  }
}

const DC_busy = (m, now) => !!m.rescue && now - m.rescue.t0 < DC_RESCUE_MS;
const DC_ease = u => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

// gear looks change three times over the six levels; eyewear goes by where the dinosaur is
const DC_tier = l => (l <= 1 ? 0 : l <= 4 ? 1 : 2);
let DC_lastDir = 1;
// the boss of the room the student is in, the marks of what it is about to do, and what it has thrown
function DC_drawBoss(ctx, C, s, now) {
  const b = s.boss;
  if (!b) return;
  const B = DigRules.BOSSES[b.n], A = DigWorld.ARENAS[b.n], floor = A.bottom, size = Math.max(B.w, B.h) * 1.25, e = DTW_boss(b.n), t = now / 1000;
  const RED = [255, 90, 90], pulse = 0.5 + 0.5 * Math.sin(t * 16);
  ctx.save();
  if (b.mode === 'burrow' && b.t >= 40 && b.hide) {
    // where it will come up
    ctx.fillStyle = DG_css(RED, 0.25 + 0.3 * pulse);
    ctx.beginPath(); ctx.ellipse(b.x, floor - 0.04, B.w / 2 + 0.1, 0.12, 0, 0, 7); ctx.fill();
    for (let k = 0; k < 3; k++) { ctx.fillStyle = DG_css(C['puff-dark'], 0.8); ctx.beginPath(); ctx.arc(b.x + Math.sin(t * 30 + k * 2) * 0.4, floor - 0.1 - ((t * 3 + k / 3) % 1) * 0.5, 0.07, 0, 7); ctx.fill(); }
  }
  if (!b.hide && e.ok) {
    ctx.save();
    ctx.translate(b.x + (b.hurt ? Math.sin(now * 0.09) * 0.05 : 0), b.y + (B.fly ? Math.sin(t * 4) * 0.04 : 0));
    if (b.mode === 'burrow') ctx.translate(0, Math.max(0, 1 - (b.t - 70) / 8) * B.h * 0.6);
    ctx.scale(b.dir, 1);
    if (b.weak) ctx.rotate(Math.sin(t * 9) * 0.07);
    if (b.mode === 'charge' && b.t < 35) ctx.translate(-0.12 * pulse, 0);
    if (b.hurt && b.hurt % 4 >= 2) ctx.globalAlpha = 0.5;
    ctx.drawImage(e.img, -size / 2, -size, size, size);
    ctx.restore();
    const top = b.y - B.h - 0.25;
    if (b.weak) { ctx.globalCompositeOperation = 'lighter'; for (let k = 0; k < 3; k++) DG_glow(ctx, b.x + Math.cos(t * 6 + k * 2.09) * 0.4, top + Math.sin(t * 6 + k * 2.09) * 0.08, 0.09, C.sparkle, 0.95); ctx.globalCompositeOperation = 'source-over'; }
    else if ((b.mode === 'charge' && b.t < 35) || (b.mode === 'wave' && b.t < 40)) {
      ctx.fillStyle = DG_css(RED, 0.6 + 0.4 * pulse);
      ctx.beginPath(); ctx.roundRect(b.x - 0.05, top - 0.4, 0.1, 0.26, 0.04); ctx.arc(b.x, top - 0.04, 0.06, 0, 7); ctx.fill();
    }
  }
  for (const o of s.shots) {
    if (o.delay > 0) {
      // a mark where something is about to fall
      ctx.fillStyle = DG_css(RED, 0.1 + 0.12 * pulse);
      ctx.fillRect(o.x - 0.3, A.top + 1, 0.6, floor - A.top - 1);
      ctx.fillStyle = DG_css(RED, 0.5 + 0.4 * pulse);
      ctx.beginPath(); ctx.ellipse(o.x, floor - 0.04, 0.36, 0.08, 0, 0, 7); ctx.fill();
      continue;
    }
    const col = o.k === 'drop' ? (b.n === 1 ? [255, 240, 150] : C.boulder) : b.n === 3 ? [126, 240, 255] : [255, 150, 70];
    ctx.globalCompositeOperation = 'lighter';
    DG_glow(ctx, o.x, o.y, 0.42, col, 0.8);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = DG_css(col);
    ctx.beginPath(); ctx.arc(o.x, o.y, 0.16, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(o.x - 0.04, o.y - 0.05, 0.06, 0, 7); ctx.fill();
  }
  ctx.restore();
}

function DC_heroPose(s, now) {
  const a = s.act, t = now / 1000, up = s.up, o = { t, lantern: s.y !== 0 };
  if (s.face === 'left') DC_lastDir = -1;
  else if (s.face === 'right') DC_lastDir = 1;
  o.dir = DC_lastDir;
  o.wear = s.y < 0 ? 'sun' : s.y >= 1 ? 'work' : 'none';
  o.gear = { pick: DC_tier(up.pick), lamp: DC_tier(up.lantern), bag: DC_tier(up.bag), suit: DC_tier(up.cloak), pack: DC_tier(up.charm) };
  // in the sky the pack's blower clears clouds: the dinosaur keeps flying and a gust goes out toward the cloud
  if (a && a.k === 'dig' && s.y < 0) { o.float = true; o.blow = [a.tx + 0.5, a.ty + 0.5]; }
  else if (a && a.k === 'dig') o.dig = { u: a.t * 0.02, dir: a.ty > a.y0 ? 'down' : 'side' };
  else if (a && a.k === 'stun') o.stun = true;
  else if (s.air) o.float = true;
  else if (DigRules.tileAt(s, s.x, s.y) === DigWorld.T.LADDER) o.walk = s.py * Math.PI * 2;
  else if (s.vx) o.walk = s.px * Math.PI * 1.6;
  return o;
}

function DC_drawOwl(ctx, G, X, Y, now, carry) {
  if (carry) {
    ctx.save();
    ctx.translate(X, Y + 1.12);
    DG_dino(ctx, G.C, { dir: 1, float: true, t: now / 1000, noShadow: true, wear: 'work' });
    ctx.restore();
  }
  ctx.save();
  ctx.translate(X, Y);
  DG_owl(ctx, G.C, now / 1000);
  ctx.restore();
}

// one cell of a blob: corners are rounded where the blob ends on both sides
function DC_cell(ctx, x, y, r, tl, tr, br, bl, lift) {
  const y0 = y - lift;
  ctx.moveTo(x + (tl ? r : 0), y0);
  if (tr) { ctx.lineTo(x + 1 - r, y0); ctx.quadraticCurveTo(x + 1, y0, x + 1, y0 + r); } else ctx.lineTo(x + 1, y0);
  if (br) { ctx.lineTo(x + 1, y + 1 - r); ctx.quadraticCurveTo(x + 1, y + 1, x + 1 - r, y + 1); } else ctx.lineTo(x + 1, y + 1);
  if (bl) { ctx.lineTo(x + r, y + 1); ctx.quadraticCurveTo(x, y + 1, x, y + 1 - r); } else ctx.lineTo(x, y + 1);
  if (tl) { ctx.lineTo(x, y0 + r); ctx.quadraticCurveTo(x, y0, x + r, y0); }
  ctx.closePath();
}

// Adds every cell of the grid whose kind is in mask (rows ya..yb) to the current path; with fillets, the inner corners
// of open cells are filled in too, so tunnels are rounded on the inside as well.
function DC_blob(ctx, V, ya, yb, mask, fillets) {
  const { g, gw, ox, oy, x0, x1 } = V, r = DC_R, has = k => (mask >> k) & 1;
  let any = false;
  for (let y = ya; y <= yb; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = (y - oy) * gw + (x - ox);
      const u = has(g[i - gw]), d = has(g[i + gw]), l = has(g[i - 1]), rt = has(g[i + 1]);
      if (has(g[i])) {
        any = true;
        DC_cell(ctx, x, y, r, !u && !l, !u && !rt, !d && !rt, !d && !l, u && y === ya && y > 1 ? 0.04 : 0);
      } else if (fillets) {
        if (u && l) { ctx.moveTo(x, y); ctx.lineTo(x + r, y); ctx.quadraticCurveTo(x, y, x, y + r); ctx.closePath(); }
        if (u && rt) { ctx.moveTo(x + 1, y); ctx.lineTo(x + 1, y + r); ctx.quadraticCurveTo(x + 1, y, x + 1 - r, y); ctx.closePath(); }
        if (d && rt) { ctx.moveTo(x + 1, y + 1); ctx.lineTo(x + 1 - r, y + 1); ctx.quadraticCurveTo(x + 1, y + 1, x + 1, y + 1 - r); ctx.closePath(); }
        if (d && l) { ctx.moveTo(x, y + 1); ctx.lineTo(x, y + 1 - r); ctx.quadraticCurveTo(x, y + 1, x + r, y + 1); ctx.closePath(); }
      }
    }
  }
  return any;
}

// Contact shadows where a tunnel meets the ground around it, and a lit lip on the faces turned toward the lantern.
function DC_edges(ctx, V, lx, ly) {
  const { g, gw, ox, oy, x0, x1, y0, y1 } = V, open = (x, y) => g[(y - oy) * gw + (x - ox)] === 0, lit = 'rgba(255,232,196,';
  const pass = (fixed, a0, a1, cell, rect, grad) => {
    ctx.beginPath();
    let any = false;
    for (let a = a0; a <= a1; a++) if (cell(a)) { any = true; rect(a); }
    if (any) { ctx.fillStyle = grad(); ctx.fill(); }
  };
  for (let y = Math.max(1, y0); y <= y1; y++) {
    // floors: shadow at the foot of the tunnel, light on the ground's top edge
    pass(y, x0, x1, x => open(x, y) && !open(x, y + 1), x => ctx.rect(x, y + 0.6, 1, 0.4), () => DG_lin(ctx, 0, y + 0.6, 0, y + 1, [[0, DG_BLACK, 0], [1, DG_BLACK, 0.55]]));
    // ceilings: the overhang's shadow
    pass(y, x0, x1, x => open(x, y) && !open(x, y - 1) && y > 1, x => ctx.rect(x, y, 1, 0.5), () => DG_lin(ctx, 0, y, 0, y + 0.5, [[0, DG_BLACK, 0.7], [1, DG_BLACK, 0]]));
  }
  for (let x = x0; x <= x1; x++) {
    pass(x, Math.max(1, y0), y1, y => open(x, y) && !open(x - 1, y), y => ctx.rect(x, y, 0.32, 1), () => DG_lin(ctx, x, 0, x + 0.32, 0, [[0, DG_BLACK, 0.5], [1, DG_BLACK, 0]]));
    pass(x, Math.max(1, y0), y1, y => open(x, y) && !open(x + 1, y), y => ctx.rect(x + 0.68, y, 0.32, 1), () => DG_lin(ctx, x + 0.68, 0, x + 1, 0, [[0, DG_BLACK, 0], [1, DG_BLACK, 0.5]]));
  }
  // lit lips, drawn after the shadows; one gradient per row or column
  const lip = (x0g, y0g, x1g, y1g) => { const gr = ctx.createLinearGradient(x0g, y0g, x1g, y1g); gr.addColorStop(0, lit + '0.34)'); gr.addColorStop(1, lit + '0)'); return gr; };
  for (let y = Math.max(1, y0); y <= y1; y++) {
    if (ly <= y + 1) pass(y, x0, x1, x => open(x, y) && !open(x, y + 1), x => ctx.rect(x, y + 1, 1, 0.13), () => lip(0, y + 1, 0, y + 1.13));
    if (ly >= y && y > 1) pass(y, x0, x1, x => open(x, y) && !open(x, y - 1), x => ctx.rect(x, y - 0.1, 1, 0.1), () => lip(0, y, 0, y - 0.1));
  }
  for (let x = x0; x <= x1; x++) {
    if (lx >= x) pass(x, Math.max(1, y0), y1, y => open(x, y) && !open(x - 1, y), y => ctx.rect(x - 0.1, y, 0.1, 1), () => lip(x, 0, x - 0.1, 0));
    if (lx <= x + 1) pass(x, Math.max(1, y0), y1, y => open(x, y) && !open(x + 1, y), y => ctx.rect(x + 1, y, 0.1, 1), () => lip(x + 1, 0, x + 1.1, 0));
  }
}

// Earth (not rock) crumbles a little into the tunnel next to it.
function DC_rims(ctx, V, G) {
  const { g, gw, ox, oy, x0, x1, y0, y1 } = V, DW = DigWorld;
  const turn = [[0, 1, 0], [1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2]];
  for (let y = Math.max(1, y0); y <= Math.min(DW.H - 1, y1); y++) {
    const rim = DG_layer(G, Math.max(0, DW.layerOf(y))).rim;
    for (let x = x0; x <= x1; x++) {
      const i = (y - oy) * gw + (x - ox);
      if (g[i]) continue;
      for (let k = 0; k < 4; k++) {
        const [dx, dy, an] = turn[k], n = g[i + dy * gw + dx];
        if (n !== 1 && n !== 2) continue;
        if (y === 1 && dy === -1) continue;
        ctx.save();
        ctx.translate(x + 0.5, y + 0.5);
        ctx.rotate(an);
        DG_put(ctx, rim[DG_hash(x * 4 + k, y) % 3], -0.5, 0.31);
        ctx.restore();
      }
    }
  }
}

// o: { reduced, cam: [x, y] fixed camera, still: no effects }
function DC_draw(ctx, m, s, G, L, now, o) {
  const C = G.C, DW = DigWorld, TT = DW.T, ts = L.ts, t = now / 1000, reduced = o.reduced;
  const dt = m.last === null ? 0 : Math.min(0.1, (now - m.last) / 1000);
  m.last = now;
  let [sx, sy] = DC_studentPos(s);
  const rescue = m.rescue && now - m.rescue.t0 < DC_RESCUE_MS ? m.rescue : null;
  const ru = rescue ? (now - rescue.t0) / DC_RESCUE_MS : 0;
  let focusX = sx, focusY = sy;
  if (rescue && ru < 0.62) { focusX = rescue.fx; focusY = rescue.fy; }
  // camera: the student a little above the middle, clamped to the world and the sky strip
  let tx = focusX + 0.5 - L.vw / 2, ty = focusY + 0.5 - L.vh * 0.4;
  tx = L.vw >= DW.W + 2 ? (DW.W - L.vw) / 2 : Math.max(-1, Math.min(DW.W + 1 - L.vw, tx));
  if (o.cam) { m.camX = o.cam[0]; m.camY = o.cam[1]; }
  else if (m.camX === null || reduced || (rescue && Math.abs(ru - 0.62) < 0.03) || Math.abs(ty - m.camY) > L.vh * 2) { m.camX = tx; m.camY = ty; }
  else {
    const f = Math.min(1, dt * 9);
    m.camX += (tx - m.camX) * f;
    m.camY += (ty - m.camY) * f;
  }
  let cx = m.camX, cy = m.camY;
  if (!reduced && now - m.shakeAt < 300 && now >= m.shakeAt) { const k = 1 - (now - m.shakeAt) / 300; cx += Math.sin(now * 0.09) * 0.12 * k; cy += Math.cos(now * 0.11) * 0.08 * k; }
  const world = () => ctx.setTransform(ts, 0, 0, ts, -cx * ts, -cy * ts);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = DG_css(C.unseen);
  ctx.fillRect(0, 0, L.W, L.H);
  world();
  ctx.imageSmoothingEnabled = true;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // the courtyard and its sky
  if (cy < 1) {
    ctx.fillStyle = DG_css(C.sky);
    ctx.fillRect(cx, Math.max(cy, DT_STRIP.y - 0.02), L.vw, 1 - cy);
    if (cy < DT_STRIP.y) {
      // the open sky above: darker the higher it goes, with stars
      ctx.fillStyle = DG_lin(ctx, 0, -DW.SKY, 0, DT_STRIP.y, [[0, [6, 8, 30]], [0.6, DG_mix([6, 8, 30], C.sky, 0.6)], [1, C.sky]]);
      ctx.fillRect(cx, cy, L.vw, DT_STRIP.y - cy);
      ctx.fillStyle = '#fff';
      for (let y = Math.floor(cy); y < DT_STRIP.y; y++) for (let x = Math.floor(cx); x <= cx + L.vw; x++) {
        const h = DG_hash(x * 7 + 3, y * 5 + 1);
        if (h % 7) continue;
        ctx.globalAlpha = 0.35 + ((h >>> 4) % 5) * 0.12 + (reduced ? 0 : Math.sin(t * 2 + h) * 0.12);
        ctx.beginPath(); ctx.arc(x + ((h >>> 8) % 100) / 100, y + ((h >>> 16) % 100) / 100, 0.02 + ((h >>> 12) % 3) * 0.012, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(G.strip, DT_STRIP.x, DT_STRIP.y, DT_STRIP.w, DT_STRIP.h);
    // cloud banks and what they hold
    for (let y = Math.max(-DW.SKY, Math.floor(cy) - 1); y <= Math.min(-1, Math.floor(cy + L.vh) + 1); y++) for (let x = 0; x < DW.W; x++) {
      const tl = DW.tile(s.world, x, y);
      if (!tl) continue;
      DG_put(ctx, tl === TT.ICE ? G.ice : tl === TT.STORM ? G.storm : G.cloud, x, y);
      if (DW.isOre(tl)) {
        DG_put(ctx, G.ores[tl - TT.ORE].spr, x, y - 0.08);
        if (!reduced) { ctx.globalCompositeOperation = 'lighter'; DG_glow(ctx, x + 0.5, y + 0.45, 0.5, G.ores[tl - TT.ORE].m, 0.18 + Math.sin(t * 2 + x + y) * 0.08); ctx.globalCompositeOperation = 'source-over'; }
      } else if (tl === TT.STORM && !reduced && Math.sin(t * 3 + x * 1.7 + y) > 0.92) { ctx.globalCompositeOperation = 'lighter'; DG_glow(ctx, x + 0.5, y + 0.5, 0.8, [255, 240, 170], 0.5); ctx.globalCompositeOperation = 'source-over'; }
    }
  }

  // what is in view: kind 0 open, 1 earth, 2 packed earth, 3 rock, 4 bedrock, 5 vault wall; unseen cells count as earth
  const x0 = Math.floor(cx), x1 = Math.floor(cx + L.vw), y0 = Math.floor(cy), y1 = Math.min(DW.H, Math.floor(cy + L.vh));
  const gw = x1 - x0 + 3, gh = y1 - y0 + 3, ox = x0 - 1, oy = y0 - 1;
  if (!m.grid || m.grid.length < gw * gh) { m.grid = new Uint8Array(gw * gh); m.tiles = new Uint8Array(gw * gh); }
  const g = m.grid, tiles = m.tiles;
  if (!m.fog || m.fog.width !== gw || m.fog.height !== gh) { m.fog = DG_canvas(gw, gh); m.fogData = m.fog.getContext('2d').createImageData(gw, gh); }
  const fd = m.fogData.data, un = C.unseen;
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    const x = ox + gx, y = oy + gy, i = gy * gw + gx;
    let k = 0, tl = 0, hidden = false;
    if (y < 1) k = 0;
    else if (x < 0 || x >= DW.W || y >= DW.H) k = 4;
    else if (y > 2 && !s.seen[y * DW.W + x]) { k = 1; tl = TT.SOFT; hidden = true; }
    else {
      tl = DW.tile(s.world, x, y);
      k = tl === TT.AIR || tl === TT.LADDER || tl === TT.STAR || (tl === TT.BOULDER && s.boulders.some(b => b.x === x && b.y === y)) ? 0 : tl === TT.ROCK ? 3 : tl === TT.BEDROCK ? 4 : tl === TT.WALL ? 5
        : tl === TT.HARD || tl === TT.BOOK || DW.isOre(tl) ? 2 : 1;
    }
    g[i] = k; tiles[i] = tl;
    fd[i * 4] = un[0]; fd[i * 4 + 1] = un[1]; fd[i * 4 + 2] = un[2]; fd[i * 4 + 3] = hidden ? 255 : 0;
  }
  const V = { g, gw, ox, oy, x0, x1, y0, y1 };

  // the ground, one band per layer in view
  const ya0 = Math.max(1, y0);
  if (y1 >= 1) {
    for (let Ly = DW.layerOf(ya0); Ly <= DW.layerOf(Math.min(DW.H - 1, y1)); Ly++) {
      const LT = DG_layer(G, Ly), ya = Math.max(ya0, DW.layerTop(Ly)), yb = Math.min(y1, Ly === DW.LAYERS - 1 ? DW.H : DW.layerTop(Ly) + DW.LAYER_ROWS - 1);
      if (ya > yb) continue;
      ctx.fillStyle = LT.cave;
      ctx.fillRect(x0, ya - (ya > 1 ? 0.04 : 0), x1 - x0 + 1, yb - ya + 1 + (ya > 1 ? 0.04 : 0));
      for (const [mask, fill, fillets] of [[0b111110, LT.soft, true], [0b000100, LT.hard, false], [0b001000, LT.rock, false], [0b010000, G.bedrock, false], [0b100000, G.wall, false]]) {
        ctx.beginPath();
        if (DC_blob(ctx, V, ya, yb, mask, fillets)) { ctx.fillStyle = fill; ctx.fill(); }
      }
    }
    const lx0 = focusX + 0.5, ly0 = focusY + 0.5;
    DC_edges(ctx, V, lx0, ly0);
    DC_rims(ctx, V, G);
    // grass along the first row
    if (y0 <= 1) for (let x = Math.max(0, x0); x <= Math.min(DW.W - 1, x1); x++) if (g[(1 - oy) * gw + (x - ox)]) DG_put(ctx, G.grass[DG_hash(x, 1) % 3], x, 0.7);
  }

  // things in the ground
  const active = s.boulders, a = s.act;
  const glints = [];
  for (let y = ya0; y <= Math.min(DW.H - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(DW.W - 1, x1); x++) {
    const i = (y - oy) * gw + (x - ox), tl = tiles[i];
    if (!tl || tl === TT.SOFT || tl === TT.HARD || tl === TT.ROCK || tl === TT.BEDROCK || tl === TT.WALL) continue;
    if (tl === TT.LADDER) DG_put(ctx, G.ladder, x, y);
    else if (tl === TT.STAR) {
      ctx.save();
      ctx.translate(x + 0.5, y + 0.5 + (reduced ? 0 : Math.sin(t * 2) * 0.04));
      ctx.rotate(reduced ? 0 : Math.sin(t * 1.3) * 0.12);
      DG_put(ctx, G.star, -0.5, -0.5);
      ctx.restore();
      glints.push(x, y, 0);
    } else if (DW.isOre(tl)) { DG_put(ctx, G.ores[tl - TT.ORE].spr, x, y); glints.push(x, y, tl - TT.ORE + 1); }
    else if (tl === TT.CHEST) DG_put(ctx, G.chest, x, y);
    else if (tl === TT.VEIN) { DG_put(ctx, G.vein, x, y); glints.push(x, y, 0); }
    else if (tl === TT.BOOK) DG_put(ctx, G.book, x, y);
    else if (tl === TT.BOULDER) {
      let moving = false;
      for (let b = 0; b < active.length; b++) if (active[b].x === x && active[b].y === y) moving = true;
      if (!moving) DG_put(ctx, G.boulder, x, y);
    } else if (tl === TT.WATER) {
      const gr = ctx.createRadialGradient(x + 0.42, y + 0.4, 0.05, x + 0.5, y + 0.5, 0.42);
      gr.addColorStop(0, DG_css(C['water-light'], 0.95)); gr.addColorStop(0.6, DG_css(C.water, 0.95)); gr.addColorStop(1, DG_css(DG_mix(C.water, DG_BLACK, 0.45), 0.9));
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.ellipse(x + 0.5, y + 0.52, 0.38, 0.3, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = DG_css(C.white, 0.55);
      ctx.lineWidth = 0.03;
      const w = reduced ? 0 : Math.sin(t * 2.4 + x) * 0.05;
      ctx.beginPath(); ctx.moveTo(x + 0.27 + w, y + 0.44); ctx.quadraticCurveTo(x + 0.4 + w, y + 0.38, x + 0.52 + w, y + 0.44); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 0.48 - w, y + 0.6); ctx.quadraticCurveTo(x + 0.58 - w, y + 0.55, x + 0.7 - w, y + 0.6); ctx.stroke();
    } else if (tl === TT.GAS) {
      for (let k = 0; k < 4; k++) {
        const ph = t * (0.8 + k * 0.23) + k * 1.7 + x, bx = x + 0.5 + Math.cos(ph) * 0.14 * (reduced ? 0 : 1) + (k - 1.5) * 0.1, by = y + 0.5 + Math.sin(ph * 1.3) * 0.12 * (reduced ? 0 : 1);
        DG_glow(ctx, bx, by, 0.2 + (k % 2) * 0.07, k % 2 ? C['gas-light'] : C.gas, 0.55);
      }
    }
  }
  // the tile being dug cracks as the work goes on
  if (a && a.k === 'dig' && !rescue) {
    const u = Math.min(0.999, a.t / a.d);
    ctx.globalAlpha = 0.5 + u * 0.5;
    DG_put(ctx, G.cracks[Math.floor(u * 3)], a.tx, a.ty);
    ctx.globalAlpha = 1;
  }

  // falling and wobbling boulders
  for (let b = 0; b < active.length; b++) {
    const B = active[b];
    const off = B.fall ? Math.min(1, B.t / DigRules.BOULDER_FALL) : 0;
    const wob = !B.fall && !reduced ? Math.sin(now * 0.045) * 0.045 : 0;
    ctx.save();
    ctx.translate(B.x + 0.5 + wob, B.y + off + 0.5);
    ctx.rotate(wob * 1.6);
    DG_put(ctx, G.boulder, -0.5, -0.5);
    ctx.restore();
    if (!B.fall && !reduced && Math.random() < 0.25 && m.parts.length < DC_MAX_PARTS) DC_burst(m, B.x + 0.2 + Math.random() * 0.6, B.y + 1, [C.puff], 1, 0.4, now, 'dust');
  }

  // the student (or the owl carrying them)
  if (rescue) {
    if (ru < 0.35) {
      const u = DC_ease(ru / 0.35), oxp = rescue.fx + 0.5, top = cy - 1.2, oy1 = rescue.fy - 0.1;
      ctx.save(); ctx.translate(oxp, rescue.fy + 1); DG_dino(ctx, C, { dir: 1, stun: true, t, wear: 'work' }); ctx.restore();
      DC_drawOwl(ctx, G, oxp, top + (oy1 - top) * u, now, false);
    } else if (ru < 0.62) {
      const u = (ru - 0.35) / 0.27;
      DC_drawOwl(ctx, G, rescue.fx + 0.5, rescue.fy - 0.25 - u * u * (L.vh + 2.5), now, true);
    } else {
      const u = DC_ease((ru - 0.62) / 0.38), hy = s.y - 0.25, top = cy - 1.9;
      if (u < 1) DC_drawOwl(ctx, G, s.x + 0.5, top + (hy - top) * u, now, true);
    }
  } else if (!o.noHero) {
    DC_drawBoss(ctx, C, s, now);
    const pose = DC_heroPose(s, now);
    ctx.save();
    ctx.translate(sx + 0.5, sy + 1);
    // blinking for the moment of safety after a hit
    if (s.inv > 0 && Math.floor(now / 70) % 2) ctx.globalAlpha = 0.45;
    DG_dino(ctx, C, pose);
    ctx.restore();
    if (pose.blow) {
      // the gust: a pale cone with streaks running along it
      const hx = sx + 0.5, hy = sy + 0.45, dx = pose.blow[0] - hx, dy = pose.blow[1] - hy, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(Math.atan2(uy, ux));
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath(); ctx.moveTo(0.2, -0.08); ctx.lineTo(len + 0.3, -0.42); ctx.lineTo(len + 0.3, 0.42); ctx.lineTo(0.2, 0.08); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 0.035; ctx.lineCap = 'round';
      for (let k = 0; k < 4; k++) { const u = (t * 5 + k / 4) % 1, w = (k - 1.5) * 0.14 * (0.3 + u); ctx.beginPath(); ctx.moveTo(0.25 + u * len, w); ctx.lineTo(0.5 + u * len, w * 1.15); ctx.stroke(); }
      ctx.restore();
    }
    if (pose.float && !reduced && Math.random() < 0.4 && m.parts.length < DC_MAX_PARTS) DC_burst(m, sx + 0.3 + Math.random() * 0.4, sy + 0.95, [C.sparkle, C['trim-4']], 1, 0.8, now, 'spark');
  }

  // particles: chunks tumble and fall, dust swells and thins, sparks glow
  let w = 0;
  for (let i = 0; i < m.parts.length; i++) {
    const p = m.parts[i], age = now - p.t0, u = age / 1000;
    if (age > p.life) continue;
    m.parts[w++] = p;
    const k = age / p.life;
    if (p.kind === 'dust') {
      const sz = p.size * (0.5 + k * 1.3);
      ctx.globalAlpha = 0.5 * (1 - k);
      ctx.drawImage(G.dust, p.x + p.vx * u - sz / 2, p.y + p.vy * u - 0.3 * u - sz / 2, sz, sz);
      ctx.globalAlpha = 1;
      continue;
    }
    const px = p.x + p.vx * u, py = p.y + p.vy * u + 0.5 * (p.kind === 'spark' ? 5 : 15) * u * u;
    if (p.kind === 'spark') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1 - k;
      ctx.drawImage(G.spark, px - 0.14, py - 0.14, 0.28, 0.28);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = p.col;
      ctx.beginPath(); ctx.arc(px, py, 0.028, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
      continue;
    }
    ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(p.rot + p.vr * u);
    ctx.fillStyle = p.col;
    ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.8);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(-p.size / 2, p.size * 0.1, p.size, p.size * 0.2);
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  m.parts.length = w;

  // the star found: lanterns rise
  const cheering = m.cheer && now - m.cheer.t0 < DC_CHEER_MS && !reduced;
  if (cheering) {
    const ct = (now - m.cheer.t0) / 1000;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 26; i++) {
      const an = i * 2.399, v = 2 + (i % 5) * 0.9, px = m.cheer.x + Math.cos(an) * v * ct, py = m.cheer.y + Math.sin(an) * v * ct + 2.2 * ct * ct, sz = 0.5 - ct * 0.15;
      if (sz > 0) ctx.drawImage(G.twinkle, px - sz / 2, py - sz / 2, sz, sz);
    }
    for (let i = 0; i < 6; i++) DG_glow(ctx, m.cheer.x - 3 + i * 1.2 + Math.sin(ct * 3 + i) * 0.2, m.cheer.y + 0.6 - ct * (2.4 + (i % 3) * 0.7), 0.5, C.lantern, 0.8);
    ctx.globalCompositeOperation = 'source-over';
  }

  // darkness, cut open by the lantern; crystals keep a faint glimmer of their own
  let R = DC_lightRadius(s);
  // a boss fight lights the whole room
  if (s.boss) R = Math.max(R, 9);
  if (!reduced) R *= 1 + Math.sin(t * 13) * 0.012 + Math.sin(t * 7.3) * 0.01;
  const lx = focusX + 0.5, ly = focusY + 0.45;
  if (y1 >= 1) {
    const q = 3, lw = Math.ceil(L.W / q), lh = Math.ceil(L.H / q);
    if (!m.dark || m.dark.width !== lw || m.dark.height !== lh) m.dark = DG_canvas(lw, lh);
    const d = m.dark.getContext('2d');
    d.setTransform(1, 0, 0, 1, 0, 0);
    d.globalCompositeOperation = 'source-over';
    d.clearRect(0, 0, lw, lh);
    d.setTransform(ts / q, 0, 0, ts / q, (-cx * ts) / q, (-cy * ts) / q);
    d.fillStyle = DG_lin(d, 0, 0.9, 0, 3.4, [[0, C.night, 0], [0.3, C.night, 0.35], [1, C.night, DC_AMBIENT]]);
    d.fillRect(cx - 1, 0.9, L.vw + 2, cy + L.vh + 1 - 0.9);
    d.globalCompositeOperation = 'destination-out';
    const rg = d.createRadialGradient(lx, ly, 0, lx, ly, R);
    rg.addColorStop(0, 'rgba(0,0,0,1)'); rg.addColorStop(0.42, 'rgba(0,0,0,0.96)'); rg.addColorStop(0.72, 'rgba(0,0,0,0.55)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    d.fillStyle = rg;
    d.fillRect(lx - R, ly - R, 2 * R, 2 * R);
    for (let i = 0; i < glints.length; i += 3) {
      const gx = glints[i] + 0.5, gy = glints[i + 1] + 0.5, h = DG_hash(glints[i] * 3, glints[i + 1]);
      const pulse = reduced ? 0.4 : 0.32 + 0.14 * Math.sin(t * (1.1 + (h % 7) * 0.13) + (h % 100));
      const gg = d.createRadialGradient(gx, gy, 0, gx, gy, glints[i + 2] ? 0.62 : 1.5);
      gg.addColorStop(0, `rgba(0,0,0,${glints[i + 2] ? pulse : 0.85})`); gg.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = gg;
      d.fillRect(gx - 1.5, gy - 1.5, 3, 3);
    }
    if (cheering) { const cr = d.createRadialGradient(m.cheer.x, m.cheer.y, 0, m.cheer.x, m.cheer.y, 7); cr.addColorStop(0, 'rgba(0,0,0,0.9)'); cr.addColorStop(1, 'rgba(0,0,0,0)'); d.fillStyle = cr; d.fillRect(m.cheer.x - 7, m.cheer.y - 7, 14, 14); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(m.dark, 0, 0, lw * q, lh * q);
    world();
    // the lantern's warm cast
    if (!rescue || ru >= 0.62) {
      ctx.globalCompositeOperation = 'soft-light';
      const wg = ctx.createRadialGradient(lx, ly, 0, lx, ly, R * 0.9);
      wg.addColorStop(0, 'rgba(255,186,92,0.55)'); wg.addColorStop(1, 'rgba(255,186,92,0)');
      ctx.fillStyle = wg;
      ctx.fillRect(lx - R, ly - R, 2 * R, 2 * R);
      ctx.globalCompositeOperation = 'source-over';
    }
    // never-seen ground stays black, with a soft edge
    m.fog.getContext('2d').putImageData(m.fogData, 0, 0);
    ctx.drawImage(m.fog, ox, oy, gw, gh);
    // glints
    if (!reduced) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < glints.length; i += 3) {
        const h = DG_hash(glints[i] * 3, glints[i + 1]), cyc = 2.2 + (h % 7) * 0.2, ph = (t + (h % 100) / 37) % cyc;
        if (ph >= 0.5) continue;
        const sz = Math.sin((ph / 0.5) * Math.PI) * 0.55;
        ctx.drawImage(G.twinkle, glints[i] + 0.2 + (h % 8) / 14 - sz / 2, glints[i + 1] + 0.18 + ((h >> 4) % 7) / 14 - sz / 2, sz, sz);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  // screen space: the picture's dark corners, a flash, numbers, a red edge when hurt
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (!o.still) {
    const vr = Math.hypot(L.W, L.H) / 2, vg = ctx.createRadialGradient(L.W / 2, L.H / 2, vr * 0.55, L.W / 2, L.H / 2, vr);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, L.W, L.H);
  }
  if (now - m.flashAt < 220 && !reduced) { ctx.fillStyle = `rgba(255,236,190,${0.5 * (1 - (now - m.flashAt) / 220)})`; ctx.fillRect(0, 0, L.W, L.H); }
  w = 0;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < m.pops.length; i++) {
    const p = m.pops[i], u = (now - p.t0) / 900;
    if (u >= 1) continue;
    m.pops[w++] = p;
    const px = (p.x - cx) * ts, py = (p.y - 0.3 - (reduced ? 0.25 : DC_ease(u) * 0.9) - cy) * ts;
    ctx.globalAlpha = u > 0.75 ? (1 - u) / 0.25 : 1;
    ctx.font = `700 ${Math.round(ts * (p.big ? 0.56 : 0.48))}px ${G.font}`;
    ctx.lineWidth = Math.max(2, ts * 0.09);
    ctx.strokeStyle = DG_css(C['pop-edge']);
    ctx.strokeText(p.text, px, py);
    ctx.fillStyle = p.col;
    ctx.fillText(p.text, px, py);
    ctx.globalAlpha = 1;
  }
  m.pops.length = w;
  if (now - m.hurtAt < 320 && now >= m.hurtAt) {
    const vr = Math.hypot(L.W, L.H) / 2, hg = ctx.createRadialGradient(L.W / 2, L.H / 2, vr * 0.45, L.W / 2, L.H / 2, vr);
    hg.addColorStop(0, 'rgba(0,0,0,0)'); hg.addColorStop(1, G.hurt);
    ctx.globalAlpha = 0.55 * (1 - (now - m.hurtAt) / 320);
    ctx.fillStyle = hg;
    ctx.fillRect(0, 0, L.W, L.H);
    ctx.globalAlpha = 1;
  }
  return { cx, cy };
}

function DC_readCss(G) {
  const css = getComputedStyle(document.documentElement);
  G.font = css.getPropertyValue('--font-body').trim() || 'sans-serif';
  G.hurt = css.getPropertyValue('--danger').trim() || '#f00';
}

function DigCanvas({ apiRef, width, height }) {
  const ref = React.useRef(null);
  React.useEffect(() => {
    const canvas = ref.current, ctx = canvas.getContext('2d');
    const G = DG_assets();
    const readCss = () => DC_readCss(G);
    readCss();
    window.addEventListener('jikeho-theme', readCss);
    const m = DC_model();
    const reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    // the other layers' grounds are painted in idle moments, so going deeper never stalls a frame
    let warm = 0;
    const warmer = setInterval(() => { if (warm < DigWorld.LAYERS) DG_layer(G, warm++); else clearInterval(warmer); }, 400);
    let L = null, key = '', cam = { cx: 0, cy: 0 }, sum = 0, n = 0, shrink = 1;
    const size = () => {
      // device pixels, capped so a large or dense screen does not cost more than about two million pixels a frame
      const cw = canvas.clientWidth, ch = canvas.clientHeight;
      let dpr = Math.min(window.devicePixelRatio || 1, 2) * shrink;
      dpr = Math.min(dpr, Math.sqrt(2.2e6 / Math.max(1, cw * ch)));
      const Wd = Math.max(1, Math.round(cw * dpr)), Hd = Math.max(1, Math.round(ch * dpr)), kk = Wd + 'x' + Hd;
      if (kk !== key) { key = kk; canvas.width = Wd; canvas.height = Hd; L = DC_layout(Wd, Hd); }
    };
    // client coordinates -> tiles
    const toWorld = (clientX, clientY) => {
      const r = canvas.getBoundingClientRect(), f = canvas.width / r.width / L.ts;
      return [(clientX - r.left) * f + cam.cx, (clientY - r.top) * f + cam.cy];
    };
    const toClient = (wx, wy) => {
      const r = canvas.getBoundingClientRect(), f = canvas.width / r.width / L.ts;
      return [r.left + (wx - cam.cx) / f, r.top + (wy - cam.cy) / f];
    };
    apiRef.current = {
      model: m,
      reduced,
      events: (evts, now) => DC_events(m, evts, now, G, reduced),
      busy: now => DC_busy(m, now),
      frame(s, now) {
        size();
        const t0 = performance.now();
        cam = DC_draw(ctx, m, s, G, L, now, { reduced });
        const ms = performance.now() - t0;
        sum += ms; n++;
        if (n >= 60) {
          m.drawMs = sum / n; sum = 0; n = 0;
          // a slow device draws fewer pixels rather than fewer frames
          if (m.drawMs > 13 && shrink > 0.5) shrink *= 0.8;
        }
        m.frames++;
      },
      tileAt(clientX, clientY) {
        if (!L) return null;
        const [wx, wy] = toWorld(clientX, clientY);
        return [Math.floor(wx), Math.floor(wy)];
      },
      screenOf: (x, y) => (L ? toClient(x + 0.5, y + 0.5) : null),
      studentBox(s) {
        if (!L) return null;
        const [sx, sy] = DC_studentPos(s), [l, t] = toClient(sx, sy - 0.25), [r, b] = toClient(sx + 1, sy + 1);
        return { left: l, top: t, right: r, bottom: b };
      },
      scale: () => (L ? { k: L.k, ts: L.ts, vw: L.vw, vh: L.vh } : null),
    };
    return () => { apiRef.current = null; clearInterval(warmer); window.removeEventListener('jikeho-theme', readCss); };
  }, []);
  return <canvas ref={ref} data-dig-canvas aria-label="지하 굴" style={{ display: 'block', width, height, touchAction: 'none' }} />;
}

// A still picture drawn with the game's own renderer: cols x rows tiles from (x, y), the state prepared by setup.
function DC_Still({ height, cols, rows, at, setup, label, attrs }) {
  const ref = React.useRef(null);
  React.useEffect(() => {
    const canvas = ref.current, G = DG_assets(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    DC_readCss(G);
    const ts = (height * dpr) / rows;
    canvas.width = Math.round(cols * ts);
    canvas.height = Math.round(rows * ts);
    canvas.style.width = (cols * height) / rows + 'px';
    canvas.style.height = height + 'px';
    const s = DigRules.create(7);
    setup(s);
    const L = { ts, k: ts / 16, W: canvas.width, H: canvas.height, vw: cols, vh: rows };
    const paint = () => DC_draw(canvas.getContext('2d'), DC_model(), s, G, L, 0, { reduced: true, cam: at, still: true });
    paint();
    window.addEventListener('dn-sprite', paint);
    return () => window.removeEventListener('dn-sprite', paint);
  }, [height]);
  return <canvas ref={ref} {...attrs} aria-label={label} aria-hidden={label ? undefined : 'true'} style={{ display: 'block', flexShrink: 0, maxWidth: '100%', borderRadius: 8 }} />;
}

// The courtyard for the main screen.
function DigPreview({ height = 120 }) {
  return <DC_Still height={height} cols={24} rows={8.6} at={[0, -5.2]} label="별빛 마당" attrs={{ 'data-preview': '' }} setup={s => { s.face = 'right'; }} />;
}

// the how-to picture: standing on dug ground, digging sideways toward a crystal, a ladder behind
function DigHowTo({ height = 96 }) {
  const setup = s => {
    const DW = DigWorld, T = DW.T;
    for (let y = 9; y <= 13; y++) for (let x = 8; x <= 14; x++) { DW.setTile(s.world, x, y, T.SOFT); s.seen[y * DW.W + x] = 1; }
    DW.setTile(s.world, 10, 10, T.LADDER);
    DW.setTile(s.world, 10, 11, T.LADDER);
    DW.setTile(s.world, 11, 11, T.AIR);
    DW.setTile(s.world, 12, 11, T.ORE + 1);
    Object.assign(s, { x: 11, y: 11, face: 'right', act: { k: 'dig', t: 9, d: 22, x0: 11, y0: 11, tx: 12, ty: 11 } });
  };
  return <DC_Still height={height} cols={4} rows={3} at={[9.6, 9.9]} attrs={{ 'data-howto-picture': '' }} setup={setup} />;
}

Object.assign(window, { DigCanvas, DigPreview, DigHowTo, DC_layout, DC_studentPos, DC_HERO, DC_RESCUE_MS });

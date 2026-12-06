// The student underground: fixed 20 ms ticks, so step(state, input, dt) gives the same result however dt is chunked.
// step mutates the state it is given (it is one long-lived game object) and appends what happened to state.events.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const DW = node ? require('./dig-world.js') : root.DigWorld;
  const DS = node ? require('./dig-shop.js') : root.DigShop;
  const { T, W, H } = DW;

  // time is counted in whole microseconds so float frame times never change where the ticks fall
  const TICK_MS = 20, TICK_US = 20000, MAX_ACC_US = 200000;
  const WALK = 9, FALL = 4, GLIDE = 7, STUN = 25;
  const DIG_BASE = { [T.SOFT]: 12, [T.HARD]: 22, [T.ROCK]: 34, [T.BOULDER]: 30, [T.CHEST]: 20, [T.BOOK]: 20, [T.STAR]: 40, [T.WATER]: 14, [T.GAS]: 14 };
  const ORE_DIG = 22;
  const DRAIN = { base: 1, dig: 0.5, glide: 0.5 };
  const WOBBLE = 35, BOULDER_FALL = 5, BOULDER_DMG = 35, FALL_DMG = 12, GAS_SHARE = 0.25, LADDER_LEN = 6;
  const HOME_X = 14;
  const DOORS = { shop: 3, workshop: 9, shelter: 20 };
  const MAX_EVENTS = 200;

  const stats = s => DS.stats(s.up);
  const tileAt = (s, x, y) => DW.tile(s.world, x, y);
  const boulderAt = (s, x, y) => s.boulders.some(b => b.x === x && b.y === y);
  const passable = (s, x, y) => {
    if (!DW.inside(x, y)) return false;
    const t = tileAt(s, x, y);
    return (t === T.AIR || t === T.LADDER) && !boulderAt(s, x, y);
  };
  const loadCount = s => DS.loadCount(s.load);
  const ev = (s, e) => s.events.push(e);

  function create(seed) {
    const up = DS.freshUpgrades(), st = DS.stats(up);
    const s = {
      seed: seed >>> 0, world: DW.create(seed), x: HOME_X, y: 0, face: 'right', act: null, fall: 0,
      light: st.lightMax, health: st.healthMax, load: Array(DW.ORE_KINDS).fill(0), silver: 0, earned: 0,
      up, items: DS.freshItems(), layers: 0, deepest: 0, ticks: 0, ended: false,
      boulders: [], seen: new Uint8Array(W * H), events: [], acc: 0, tap: null, lastBlock: -99,
    };
    reveal(s);
    return s;
  }

  function reveal(s) {
    const r = stats(s).radius, r2 = r * r + r;
    for (let dy = -r; dy <= r; dy++) {
      const y = s.y + dy;
      if (y < 0 || y >= H) continue;
      for (let dx = -r; dx <= r; dx++) {
        const x = s.x + dx;
        if (x >= 0 && x < W && dx * dx + dy * dy <= r2) s.seen[y * W + x] = 1;
      }
    }
  }

  function moved(s, from) {
    reveal(s);
    if (s.y > s.deepest) s.deepest = s.y;
    const L = DW.layerOf(s.y);
    if (L >= 0 && !(s.layers & (1 << L))) { s.layers |= 1 << L; ev(s, { type: 'layer', n: L }); }
    if (s.y === 0 && from >= 1) ev(s, { type: 'surface' });
  }

  const start = (s, k, d, tx = s.x, ty = s.y) => { s.act = { k, t: 0, d, x0: s.x, y0: s.y, tx, ty }; };

  function digTicks(s, t, y) {
    const base = DW.isOre(t) ? ORE_DIG : DIG_BASE[t];
    return Math.max(3, Math.round(base * (1 + 0.12 * Math.max(0, DW.layerOf(y))) * stats(s).dig));
  }

  // Why a tile cannot be dug now: 'hard' (never), 'pick' (needs a better pick), 'full' (bag), or null.
  function digBlock(s, x, y) {
    const t = tileAt(s, x, y);
    if (t === T.BEDROCK || t === T.WALL || !DW.inside(x, y)) return 'hard';
    if (t === T.AIR || t === T.LADDER) return 'hard';
    if (boulderAt(s, x, y)) return 'hard';
    if (t === T.ROCK && s.up.pick < DW.REQ[Math.max(0, DW.layerOf(y))]) return 'pick';
    if (DW.isOre(t) && loadCount(s) >= stats(s).bagCap) return 'full';
    return null;
  }

  function tryDig(s, x, y) {
    const why = digBlock(s, x, y);
    if (why) {
      if (s.ticks - s.lastBlock >= 25) { s.lastBlock = s.ticks; ev(s, { type: why, x, y }); }
      return false;
    }
    start(s, 'dig', digTicks(s, tileAt(s, x, y), y), x, y);
    return true;
  }

  function damage(s, n, cause) {
    if (n <= 0) return;
    s.health = Math.max(0, s.health - n);
    ev(s, { type: 'hurt', n, cause });
  }

  // A resting boulder over a cell that just became free starts to wobble, then falls.
  function wakeAbove(s, x, y) {
    if (y - 1 < 1 || tileAt(s, x, y - 1) !== T.BOULDER || !passable(s, x, y) || boulderAt(s, x, y - 1)) return;
    s.boulders.push({ x, y: y - 1, t: 0, fall: false, done: false });
  }

  const studentIn = (s, x, y) => (s.x === x && s.y === y) || (s.act && s.act.k !== 'dig' && s.act.tx === x && s.act.ty === y);

  function updateBoulders(s) {
    if (!s.boulders.length) return;
    for (const b of s.boulders) {
      b.t++;
      if (!b.fall) {
        if (b.t < WOBBLE) continue;
        if (!passable(s, b.x, b.y + 1)) { b.done = true; continue; }
        b.fall = true;
        b.t = 0;
        DW.setTile(s.world, b.x, b.y, T.AIR);
        continue;
      }
      if (b.t < BOULDER_FALL) continue;
      b.t = 0;
      const ny = b.y + 1;
      if (studentIn(s, b.x, ny)) {
        b.done = true;
        damage(s, BOULDER_DMG, 'boulder');
        ev(s, { type: 'crush', x: b.x, y: ny });
        wakeAbove(s, b.x, b.y);
      } else if (passable(s, b.x, ny)) {
        if (tileAt(s, b.x, ny) === T.LADDER) DW.setTile(s.world, b.x, ny, T.AIR);
        b.y = ny;
        wakeAbove(s, b.x, ny - 1);
      } else {
        b.done = true;
        DW.setTile(s.world, b.x, b.y, T.BOULDER);
        ev(s, { type: 'thud', x: b.x, y: b.y });
      }
    }
    s.boulders = s.boulders.filter(b => !b.done);
  }

  // Takes whatever is in the cell (ore into the bag, bonuses as silver, hazards go off) and leaves air.
  function breakTile(s, x, y, blast) {
    const t = tileAt(s, x, y), L = Math.max(0, DW.layerOf(y));
    DW.setTile(s.world, x, y, T.AIR);
    ev(s, { type: 'dig', x, y, t });
    if (DW.isOre(t)) {
      const kind = t - T.ORE;
      if (loadCount(s) < stats(s).bagCap) { s.load[kind]++; ev(s, { type: 'pickup', x, y, kind, value: DS.ORES[kind].value }); }
      else ev(s, { type: 'lost', x, y, kind });
    } else if (t === T.CHEST || t === T.BOOK) {
      const value = t === T.CHEST ? DS.chestBonus(L) : DS.bookBonus(L);
      s.silver += value;
      s.earned += value;
      ev(s, { type: t === T.CHEST ? 'chest' : 'book', x, y, value });
    } else if (t === T.STAR) {
      const first = !s.ended;
      s.ended = true;
      ev(s, { type: 'star', x, y, first });
    } else if (t === T.GAS && !blast) {
      s.light = Math.max(0, s.light - stats(s).lightMax * GAS_SHARE);
      ev(s, { type: 'gas', x, y });
    } else if (t === T.WATER && !blast) {
      ev(s, { type: 'water', x, y });
    }
    wakeAbove(s, x, y);
    return t;
  }

  // Water bursts out of the pocket and pushes the student up to two cells away from it.
  function push(s, dx, dy) {
    let n = 0;
    while (n < 2 && passable(s, s.x + dx, s.y + dy)) { s.x += dx; s.y += dy; n++; }
    start(s, 'stun', STUN);
    s.fall = 0;
  }

  function finish(s, a) {
    const from = a.y0;
    if (a.k === 'dig') {
      if (digBlock(s, a.tx, a.ty)) return;
      const t = breakTile(s, a.tx, a.ty, false);
      if (t === T.WATER) {
        push(s, a.ty > s.y ? 0 : s.x - a.tx, a.ty > s.y ? -1 : 0);
        moved(s, from);
      } else if (a.ty === s.y && passable(s, a.tx, a.ty)) start(s, 'walk', WALK, a.tx, a.ty);
      return;
    }
    if (a.k === 'stun') return;
    if (!passable(s, a.tx, a.ty) && !(a.tx === s.x && a.ty === s.y)) return;
    s.x = a.tx;
    s.y = a.ty;
    if (a.k === 'fall') s.fall++;
    else s.fall = 0;
    moved(s, from);
  }

  function land(s) {
    const n = s.fall, over = n - stats(s).safeFall;
    s.fall = 0;
    ev(s, { type: 'land', n });
    if (over > 0) damage(s, over * FALL_DMG, 'fall');
  }

  function decide(s, inp) {
    const tap = s.tap;
    s.tap = null;
    const left = tap ? tap === 'left' : !!inp.left && !inp.right;
    const right = tap ? tap === 'right' : !!inp.right && !inp.left;
    const down = tap ? tap === 'down' : !!inp.down;
    const up = !tap && !!inp.up;
    const st = stats(s);
    const onLadder = tileAt(s, s.x, s.y) === T.LADDER;
    // the courtyard is paved over old holes: from the surface the student only goes down on purpose
    const supported = onLadder || s.y === 0 || !passable(s, s.x, s.y + 1);
    if (supported && s.fall > 0) land(s);
    if (left || right) {
      const dx = left ? -1 : 1;
      s.face = left ? 'left' : 'right';
      if (supported || up) {
        if (passable(s, s.x + dx, s.y)) { start(s, 'walk', WALK, s.x + dx, s.y); return; }
        // digging sideways needs footing: in the air the student only moves or hovers
        if (!supported) { start(s, 'hover', 1); return; }
        tryDig(s, s.x + dx, s.y);
        return;
      }
    }
    if (up) {
      if (s.y > 0 && passable(s, s.x, s.y - 1)) {
        const ladder = onLadder || tileAt(s, s.x, s.y - 1) === T.LADDER;
        start(s, ladder ? 'climb' : 'lev', ladder ? WALK : st.levTicks, s.x, s.y - 1);
      } else if (!supported) start(s, 'hover', 1);
      return;
    }
    if (down) {
      s.face = 'down';
      if (passable(s, s.x, s.y + 1)) {
        const ladder = onLadder || tileAt(s, s.x, s.y + 1) === T.LADDER;
        start(s, ladder ? 'climb' : 'glide', ladder ? WALK : GLIDE, s.x, s.y + 1);
      } else tryDig(s, s.x, s.y + 1);
      return;
    }
    if (!supported) start(s, 'fall', FALL, s.x, s.y + 1);
  }

  function drain(s) {
    if (s.y < 1) return;
    const k = s.act && s.act.k;
    let per = DRAIN.base;
    if (k === 'lev' || k === 'hover') per += stats(s).levDrain;
    else if (k === 'dig') per += DRAIN.dig;
    else if (k === 'glide') per += DRAIN.glide;
    s.light = Math.max(0, s.light - per * TICK_MS / 1000);
  }

  // Carried to the surface by the school owl. keep = false loses half the load (rounded down), cheapest ores first.
  function rescue(s, keep, cause) {
    const lost = Array(DW.ORE_KINDS).fill(0);
    if (!keep) {
      let n = Math.floor(loadCount(s) / 2);
      for (let k = 0; k < DW.ORE_KINDS && n > 0; k++) {
        const take = Math.min(n, s.load[k]);
        s.load[k] -= take;
        lost[k] = take;
        n -= take;
      }
    }
    ev(s, { type: 'rescue', x: s.x, y: s.y, keep, cause, lost });
    const from = s.y;
    s.x = HOME_X;
    s.y = 0;
    s.act = null;
    s.fall = 0;
    s.tap = null;
    moved(s, Math.max(1, from));
  }

  function tick(s, inp) {
    s.ticks++;
    updateBoulders(s);
    if (s.act) {
      const a = s.act;
      a.t++;
      if (a.t >= a.d) { s.act = null; finish(s, a); }
    }
    if (!s.act) decide(s, inp);
    drain(s);
    if (s.y >= 1 && s.health <= 0) rescue(s, false, 'health');
    else if (s.y >= 1 && s.light <= 0) rescue(s, false, 'light');
  }

  const NO_INPUT = {};
  function step(s, input, dt) {
    s.acc = Math.min(MAX_ACC_US, s.acc + Math.max(0, Math.round(dt * 1e6)));
    while (s.acc >= TICK_US) { s.acc -= TICK_US; tick(s, input || NO_INPUT); }
    if (s.events.length > MAX_EVENTS) s.events.splice(0, s.events.length - MAX_EVENTS);
    return s;
  }

  // ---- commands from buttons (applied between ticks) ----
  const underground = s => s.y >= 1;
  function tap(s, dir) { if (dir === 'left' || dir === 'right' || dir === 'down') s.tap = dir; }

  function useScroll(s) {
    if (!underground(s) || s.items.scroll < 1) return false;
    s.items = { ...s.items, scroll: s.items.scroll - 1 };
    rescue(s, true, 'scroll');
    return true;
  }
  const callOwl = s => (underground(s) ? (rescue(s, true, 'owl'), true) : false);
  function refillLight(s) {
    const max = stats(s).lightMax;
    if (!underground(s) || s.light >= max) return false;
    s.light = max;
    return true;
  }
  // Clears the 3 x 3 around the student (not bedrock or vault walls), taking what was there.
  function useFire(s) {
    if (!underground(s) || s.items.fire < 1) return false;
    s.items = { ...s.items, fire: s.items.fire - 1 };
    ev(s, { type: 'fire', x: s.x, y: s.y });
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = s.x + dx, y = s.y + dy, t = tileAt(s, x, y);
        if (y < 1 || !DW.inside(x, y) || t === T.AIR || t === T.LADDER || t === T.BEDROCK || t === T.WALL) continue;
        s.boulders = s.boulders.filter(b => !(b.x === x && b.y === y));
        breakTile(s, x, y, true);
      }
    }
    return true;
  }
  // Fills the student's cell and the free cells straight above it (up to 6) with a ladder.
  function placeLadder(s) {
    if (!underground(s) || s.items.ladder < 1 || tileAt(s, s.x, s.y) !== T.AIR) return false;
    s.items = { ...s.items, ladder: s.items.ladder - 1 };
    for (let y = s.y, n = 0; y >= 1 && n < LADDER_LEN && passable(s, s.x, y) && tileAt(s, s.x, y) === T.AIR; y--, n++) DW.setTile(s.world, s.x, y, T.LADDER);
    ev(s, { type: 'ladder', x: s.x, y: s.y });
    return true;
  }
  const doorAt = s => {
    if (s.y !== 0 || s.act) return null;
    for (const k in DOORS) if (DOORS[k] === s.x) return k;
    return null;
  };

  const api = {
    TICK_MS, WALK, FALL, GLIDE, WOBBLE, BOULDER_FALL, BOULDER_DMG, FALL_DMG, GAS_SHARE, LADDER_LEN, HOME_X, DOORS, DRAIN,
    create, step, tick, reveal, stats, passable, tileAt, digTicks, digBlock, rescue, tap, useScroll, callOwl, refillLight, useFire, placeLadder, doorAt, wakeAbove,
  };
  if (node) module.exports = api;
  else root.DigRules = api;
})(typeof window !== 'undefined' ? window : globalThis);

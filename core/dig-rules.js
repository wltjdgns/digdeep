// The student underground: free movement with gravity and an upward push, on a grid of cells; fixed 20 ms ticks, so step(state, input, dt) gives the same result however dt is chunked.
// step mutates the state it is given (it is one long-lived game object) and appends what happened to state.events.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const DW = node ? require('./dig-world.js') : root.DigWorld;
  const DS = node ? require('./dig-shop.js') : root.DigShop;
  const { T, W, H } = DW;

  // time is counted in whole microseconds so float frame times never change where the ticks fall
  const TICK_MS = 20, TICK_US = 20000, MAX_ACC_US = 200000;
  // The student moves freely, not cell by cell: px is the middle of the body and py the feet, both in tiles; vy is tiles per tick.
  // The body is narrower and shorter than a cell (HW half-width, HH height), so it fits a one-cell tunnel with room to spare.
  const HW = 0.357, HH = 0.69, EPS = 1e-6;
  const WALK_V = 0.1, GRAV = 0.00857, VMAX = 0.3, JUMP0 = -0.043, TAP_TICKS = 10;
  // rough ticks per tile, for planning (tests/dig-bot.cjs)
  const WALK = 10, FALL = 4, GLIDE = 4, STUN = 25;
  const DIG_BASE = { [T.SOFT]: 12, [T.HARD]: 22, [T.ROCK]: 34, [T.BOULDER]: 30, [T.CHEST]: 20, [T.BOOK]: 20, [T.STAR]: 40, [T.WATER]: 14, [T.GAS]: 14, [T.CLOUD]: 5, [T.STORM]: 5 };
  const ORE_DIG = 22;
  const DRAIN = { base: 1, dig: 0.5, glide: 0.5 };
  const WOBBLE = 35, BOULDER_FALL = 5, BOULDER_DMG = 35, STORM_DMG = 15, THIN = 8, SKY_DRAIN = 20, GAS_SHARE = 0.25, LADDER_LEN = 6;
  const HOME_X = 14;
  const DOORS = { shop: 3, workshop: 9, shelter: 20 };
  const MAX_EVENTS = 200;
  // Sixteen quests in four scenarios, one at a time and in order; the last quest of each scenario is its boss.
  // depth: reach n metres · ore: dig n of a kind (counted from the start of the save) · up: a tool at level n · boss: beat boss n
  const QUESTS = [
    { k: 'depth', n: 20, pay: 30 }, { k: 'ore', kind: 0, n: 12, pay: 60 }, { k: 'up', key: 'pick', n: 2, pay: 80 }, { k: 'ore', kind: 10, n: 5, pay: 120 }, { k: 'boss', n: 0, pay: 300 },
    { k: 'depth', n: 200, pay: 200 }, { k: 'ore', kind: 5, n: 10, pay: 350 }, { k: 'up', key: 'lantern', n: 4, pay: 400 }, { k: 'ore', kind: 11, n: 6, pay: 500 }, { k: 'boss', n: 1, pay: 1200 },
    { k: 'depth', n: 340, pay: 800 }, { k: 'ore', kind: 8, n: 10, pay: 1200 }, { k: 'up', key: 'cloak', n: 5, pay: 1400 }, { k: 'ore', kind: 13, n: 4, pay: 1800 }, { k: 'boss', n: 2, pay: 3000 },
    { k: 'boss', n: 3, pay: 0 },
  ];
  // Bosses live in the boss rooms. hit: damage on touch · shot: damage of what it throws · w, h: body in tiles · v: speed per tick ·
  // moves: what it does, over and over (see updateBoss)
  const BOSSES = [
    { hp: 1200, hit: 15, shot: 12, w: 1.6, h: 1.3, v: 0.045, moves: ['chase', 'charge', 'rest'] },
    { hp: 2200, hit: 20, shot: 16, w: 1.6, h: 1.1, v: 0.06, fly: true, moves: ['drop', 'chase', 'land', 'spit', 'chase', 'land'] },
    { hp: 3600, hit: 25, shot: 20, w: 1.3, h: 2, v: 0, moves: ['burrow', 'spit', 'rest', 'burrow', 'wave', 'rest'] },
    { hp: 5000, hit: 30, shot: 24, w: 2, h: 2, v: 0.05, moves: ['spit', 'charge', 'chase', 'drop', 'wave', 'rest'] },
  ];
  const ARENA_X = [DW.VAULT.left + 1, DW.VAULT.right], INV = 45, FIRE_DMG = 150;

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
      seed: seed >>> 0, world: DW.create(seed), x: HOME_X, y: 0, px: HOME_X + 0.5, py: 1, vy: 0, air: false, dig: null, stun: 0,
      thrust: false, vx: 0, face: 'right', act: null,
      light: st.lightMax, health: st.healthMax, load: Array(DW.ORE_KINDS).fill(0), silver: 0, earned: 0,
      up, items: DS.freshItems(), layers: 0, deepest: 0, ticks: 0, ended: false,
      quest: 0, mined: Array(DW.ORE_KINDS).fill(0), beaten: 0, boss: null, shots: [], inv: 0, swing: 0, swingD: 1, lastSeal: -999,
      boulders: [], seen: new Uint8Array(W * H), sky: 0, high: 0, lastThin: -99, events: [], acc: 0, tap: null, tapT: 0, lastBlock: -99,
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
    if (s.y === 0 && from !== 0) ev(s, { type: 'surface' });
    if (s.y < 0) {
      if (-s.y > s.high) s.high = -s.y;
      const b = DW.skyBand(s.y);
      if (b >= 0 && !(s.sky & (1 << b))) { s.sky |= 1 << b; ev(s, { type: 'sky', n: b }); }
    }
  }

  function digTicks(s, t, y) {
    const base = DW.isOre(t) ? ORE_DIG : DIG_BASE[t];
    // in the sky the pack's blower does the work, so its level sets the speed there
    const speed = y < 0 ? DS.UPGRADES.pick.dig[s.up.charm] : stats(s).dig;
    return Math.max(3, Math.round(base * (1 + 0.12 * Math.max(0, DW.layerOf(y))) * speed));
  }

  // Why a tile cannot be dug now: 'hard' (never), 'pick' (needs a better pick), 'full' (bag), or null.
  function digBlock(s, x, y) {
    const t = tileAt(s, x, y);
    if (t === T.BEDROCK || t === T.WALL || !DW.inside(x, y)) return 'hard';
    if (t === T.AIR || t === T.LADDER) return 'hard';
    if (t === T.STAR && !(s.beaten & 8)) return 'guard';
    if (t === T.VEIN || t === T.ICE) return 'blast';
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
    s.dig = { x, y, t: 0, d: digTicks(s, tileAt(s, x, y), y), x0: s.x, y0: s.y };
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

  const studentIn = (s, x, y) => s.x === x && s.y === y;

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
      if (loadCount(s) < stats(s).bagCap) { s.load[kind]++; s.mined[kind]++; ev(s, { type: 'pickup', x, y, kind, value: DS.ORES[kind].value }); }
      else ev(s, { type: 'lost', x, y, kind });
    } else if (t === T.CHEST || t === T.BOOK) {
      const value = t === T.CHEST ? DS.chestBonus(L) : DS.bookBonus(L);
      s.silver += value;
      s.earned += value;
      ev(s, { type: t === T.CHEST ? 'chest' : 'book', x, y, value });
    } else if (t === T.VEIN || t === T.ICE) {
      // the row of ice that closes the top of the sky is only a way through
      const value = t === T.VEIN ? DS.VEIN_VALUE[L] : -y === DW.ICE_ROW ? 0 : DS.ICE_VALUE[Math.max(0, DW.skyBand(y))];
      if (value) { s.silver += value; s.earned += value; ev(s, { type: 'vein', x, y, value, sky: t === T.ICE }); }
    } else if (t === T.STAR) {
      const first = !s.ended;
      s.ended = true;
      ev(s, { type: 'star', x, y, first });
    } else if (t === T.GAS && !blast) {
      s.light = Math.max(0, s.light - stats(s).lightMax * GAS_SHARE);
      ev(s, { type: 'gas', x, y });
    } else if (t === T.WATER && !blast) {
      ev(s, { type: 'water', x, y });
    } else if (t === T.STORM && !blast) {
      damage(s, STORM_DMG, 'storm');
      s.stun = STUN;
      ev(s, { type: 'storm', x, y });
    }
    wakeAbove(s, x, y);
    return t;
  }

  const cellX = s => Math.min(W - 1, Math.max(0, Math.floor(s.px)));
  const cellY = s => Math.floor(s.py - 0.35);
  // Stands the student in a cell. s.x and s.y are the cell the body is in; setting them from outside moves the student there.
  function place(s, x, y) {
    s.x = x; s.y = y; s.px = x + 0.5; s.py = y + 1; s.vy = 0; s.air = false; s.dig = null; s.act = null;
  }

  // Water bursts out of the pocket and pushes the student up to two cells away from it.
  function push(s, dx, dy) {
    let x = s.x, y = s.y, n = 0;
    while (n < 2 && passable(s, x + dx, y + dy)) { x += dx; y += dy; n++; }
    place(s, x, y);
    s.stun = STUN;
  }

  function finishDig(s) {
    const d = s.dig;
    s.dig = null;
    if (digBlock(s, d.x, d.y)) return;
    const t = breakTile(s, d.x, d.y, false);
    s.px = cellX(s) + 0.5;
    if (t === T.WATER) push(s, d.y > s.y ? 0 : s.x - d.x, d.y > s.y ? -1 : 0);
  }
  // one tick of digging at (x, y): starts, goes on, or finishes
  function digStep(s, x, y) {
    if (s.dig && s.dig.x === x && s.dig.y === y) { if (++s.dig.t >= s.dig.d) finishDig(s); return; }
    s.dig = null;
    tryDig(s, x, y);
  }

  const bodyTop = s => Math.floor(s.py - HH), bodyBottom = s => Math.ceil(s.py) - 1;
  // Walks one step; false when a wall stopped it (the student then stands against the wall).
  function moveX(s, dx) {
    const nx = s.px + dx * WALK_V;
    const col = Math.floor(nx + dx * HW - (dx > 0 ? EPS : 0));
    if (passable(s, col, bodyTop(s)) && passable(s, col, bodyBottom(s))) { s.px = nx; return true; }
    s.px = dx > 0 ? col - HW : col + 1 + HW;
    return false;
  }

  function land(s, v) {
    s.air = false;
    s.vy = 0;
    const hard = v >= VMAX - EPS;
    ev(s, { type: 'land', n: hard ? 6 : v > 0.15 ? 2 : 0 });
    if (hard) damage(s, stats(s).fallDmg, 'fall');
  }
  // the courtyard is paved over old holes: from the surface the student only goes down on purpose
  const paved = (s, row, down) => row === 1 && !down && s.py <= 1 + EPS;
  const openBelow = (s, row, down) => !paved(s, row, down) && passable(s, Math.floor(s.px - HW), row) && passable(s, Math.floor(s.px + HW - EPS), row);

  function moveY(s, down) {
    const l = Math.floor(s.px - HW), r = Math.floor(s.px + HW - EPS);
    if (s.vy < 0) {
      const top = Math.floor(s.py + s.vy - HH), fl = passable(s, l, top), fr = passable(s, r, top);
      if (fl && fr) { s.py += s.vy; return; }
      s.vy = 0;
      // a shoulder caught on the edge of an opening: slip into it
      if (fl !== fr && (fl ? l : r) === cellX(s)) s.px = cellX(s) + 0.5;
    } else if (s.vy > 0) {
      const row = Math.ceil(s.py + s.vy) - 1;
      if (row === bodyBottom(s) || openBelow(s, row, down)) { s.py += s.vy; return; }
      const v = s.vy;
      s.py = row;
      land(s, v);
    }
  }

  function control(s, inp) {
    let left = !!inp.left, right = !!inp.right, up = !!inp.up, down = !!inp.down;
    // a tapped cell: the direction stays held until the dig is done and the student has stepped in
    if (s.tapT > 0) { if (!s.dig) s.tapT--; if (s.tap === 'left') left = true; else if (s.tap === 'right') right = true; else if (s.tap === 'down') down = true; }
    if (s.stun > 0) { s.stun--; left = right = up = down = false; }
    if (left && right) left = right = false;
    const st = stats(s), ladder = tileAt(s, s.x, s.y) === T.LADDER;
    let digging = false;
    s.thrust = false;
    s.vx = 0;
    if (up && !ladder) {
      // holding up pushes against gravity; from the ground it starts with a small hop
      // the pack fades out over the last few tiles under its ceiling: higher needs a better pack
      const k = Math.max(0, Math.min(1, (st.ceiling - (1 - s.py)) / THIN));
      if (k < 1 && s.ticks - s.lastThin >= 150) { s.lastThin = s.ticks; ev(s, { type: 'thin' }); }
      if (s.air) { s.vy = Math.max(-st.riseMax, s.vy - (GRAV + st.thrust) * k); s.thrust = k > 0; }
      else { s.air = true; s.vy = JUMP0; s.thrust = true; }
    }
    const strike = s.boss && !ladder ? (down && !up && reach(s, 'down') ? 'down' : left && reach(s, 'left') ? 'left' : right && reach(s, 'right') ? 'right' : null) : null;
    if (strike) {
      // the boss is within reach that way: swing the pick at it instead of moving
      s.face = strike;
      s.swingD = Math.max(6, Math.round(24 * st.dig));
      if (++s.swing >= s.swingD) { s.swing = 0; hurtBoss(s, 6 + 3 * s.up.pick); }
    } else if (down && !up && !s.air && !ladder) {
      s.face = 'down';
      const tx = cellX(s), ty = Math.round(s.py);
      // clouds are not dug from on top: the blower opens them from below and from the side
      if (ty < 0 && !passable(s, tx, ty)) { if (s.ticks - s.lastBlock >= 150) { s.lastBlock = s.ticks; ev(s, { type: 'skydown' }); } }
      else if (!passable(s, tx, ty)) { digStep(s, tx, ty); digging = true; }
      // standing half over a hole: shuffle to its middle and drop in
      else s.px += Math.max(-WALK_V, Math.min(WALK_V, tx + 0.5 - s.px));
    } else if (left || right) {
      const dx = left ? -1 : 1, d = s.dig;
      s.face = left ? 'left' : 'right';
      const sky = s.py <= 0;
      if (d && (sky || (!s.air && !up)) && d.y === s.y && d.x === s.x + dx) { digStep(s, d.x, d.y); digging = true; }
      else if (moveX(s, dx)) s.vx = dx;
      // digging sideways needs footing: in the air the student only moves. In the sky the blower works in flight too.
      else if (sky || (!s.air && !up)) { digStep(s, cellX(s) + dx, bodyBottom(s)); digging = true; }
    }
    if (up && !ladder && !digging && s.py <= 0) {
      // in the sky, flying up against a cloud blows it away
      const tx = cellX(s), ty = Math.floor(s.py - HH - 0.12);
      if (DW.inside(tx, ty) && !passable(s, tx, ty)) { s.face = 'up'; digStep(s, tx, ty); digging = true; }
    }
    if (!digging) s.dig = null;
    if (!strike) s.swing = 0;
    if (ladder && !s.thrust) {
      s.air = false;
      s.vy = up ? -WALK_V : down ? WALK_V : 0;
      if (s.vy) moveY(s, down);
      s.vy = 0;
    } else {
      if (!s.air && openBelow(s, Math.ceil(s.py + 0.01) - 1, down)) { s.air = true; s.vy = 0; }
      if (s.air) { s.vy = Math.min(VMAX, s.vy + GRAV); moveY(s, down); }
    }
    const x = cellX(s), y = cellY(s);
    if (x !== s.x || y !== s.y) { const from = s.y; s.x = x; s.y = y; moved(s, from); }
    return digging;
  }

  // ---- quests ----
  function questProgress(s) {
    const q = QUESTS[s.quest];
    if (!q) return null;
    const have = q.k === 'depth' ? s.deepest : q.k === 'ore' ? s.mined[q.kind] : q.k === 'up' ? s.up[q.key] : (s.beaten >> q.n) & 1, need = q.k === 'boss' ? 1 : q.n;
    return { have: Math.min(have, need), need };
  }
  function checkQuests(s) {
    for (let p; (p = questProgress(s)) && p.have >= p.need;) {
      const pay = QUESTS[s.quest].pay;
      s.silver += pay;
      s.earned += pay;
      ev(s, { type: 'quest', n: s.quest, pay });
      s.quest++;
    }
  }

  // ---- bosses ----
  // which boss room the student is inside, or -1
  function arenaIn(s) {
    const a = DW.arenaOf(s.y);
    return a >= 0 && s.y > DW.ARENAS[a].top && s.y < DW.ARENAS[a].bottom && s.x > DW.VAULT.left && s.x < DW.VAULT.right ? a : -1;
  }
  const openGate = (s, n) => { if (n < 3) for (const x of DW.VAULT.door) DW.setTile(s.world, x, DW.ARENAS[n].bottom, T.AIR); };
  // can the pick reach the boss that way?
  function reach(s, dir) {
    const b = s.boss, B = BOSSES[b.n];
    if (b.hide) return false;
    if (dir === 'down') return Math.abs(s.px - b.x) < B.w / 2 + HW && b.y - B.h - s.py > -0.3 && b.y - B.h - s.py < 0.8;
    const gap = dir === 'right' ? b.x - B.w / 2 - (s.px + HW) : s.px - HW - (b.x + B.w / 2);
    return gap < 0.75 && gap > -B.w / 2 && s.py > b.y - B.h - 0.2 && s.py - HH < b.y + 0.2;
  }
  function hurtBoss(s, n) {
    const b = s.boss, B = BOSSES[b.n];
    if (b.weak) n *= 2;
    b.hp -= n;
    b.hurt = 10;
    ev(s, { type: 'bosshit', n, x: b.x, y: b.y - B.h / 2, weak: b.weak });
    if (b.hp > 0) return;
    s.beaten |= 1 << b.n;
    s.boss = null;
    s.shots = [];
    openGate(s, b.n);
    ev(s, { type: 'bossdown', n: b.n, x: b.x, y: b.y - B.h / 2 });
  }
  // the boss or its shot got the student: damage, a moment of safety, and a shove away
  function struck(s, n, from) {
    damage(s, n, 'boss');
    s.inv = INV;
    s.vy = -0.1;
    s.air = true;
    s.dig = null;
    s.swing = 0;
    const dx = s.px >= from ? 1 : -1;
    for (let k = 0; k < 5; k++) moveX(s, dx);
  }
  function updateBoss(s) {
    if (s.inv > 0) s.inv--;
    const a = arenaIn(s);
    if (a < 0 || (s.beaten >> a) & 1) { s.boss = null; if (s.shots.length) s.shots = []; return; }
    const q = QUESTS[s.quest];
    if (!q || q.k !== 'boss' || q.n !== a) {
      // the boss sleeps until the quests before it are done
      if (s.ticks - s.lastSeal >= 250) { s.lastSeal = s.ticks; ev(s, { type: 'sealed', n: a }); }
      return;
    }
    const B = BOSSES[a], A = DW.ARENAS[a], floor = A.bottom, hover = A.top + 3.2, x0 = ARENA_X[0] + B.w / 2, x1 = ARENA_X[1] - B.w / 2;
    const clampX = v => Math.max(x0, Math.min(x1, v));
    if (!s.boss || s.boss.n !== a) {
      s.shots = [];
      s.boss = { n: a, hp: B.hp, max: B.hp, x: s.px < 12 ? x1 : x0, y: B.fly ? hover : floor, dir: s.px < 12 ? -1 : 1, i: 0, mode: B.moves[0], t: 0, hurt: 0, weak: false, hide: false };
      // the fight lights the whole room
      for (let y = A.top; y <= A.bottom; y++) for (let x = DW.VAULT.left; x <= DW.VAULT.right; x++) s.seen[y * W + x] = 1;
      ev(s, { type: 'boss', n: a });
    }
    const b = s.boss, toward = s.px >= b.x ? 1 : -1, rage = b.hp < b.max / 2 ? 1.3 : 1;
    const next = () => { b.i = (b.i + 1) % B.moves.length; b.mode = B.moves[b.i]; b.t = 0; b.weak = false; b.hide = false; };
    const shoot = o => s.shots.push({ vx: 0, vy: 0, g: 0, delay: 0, done: false, ...o });
    b.t++;
    if (b.hurt > 0) b.hurt--;
    if (b.mode === 'chase') {
      b.dir = toward;
      if (Math.abs(s.px - b.x) > 0.3) b.x += toward * B.v * rage;
      if (b.t >= 150) next();
    } else if (b.mode === 'rest') {
      if (b.t >= 60) next();
    } else if (b.mode === 'charge') {
      // takes aim, runs until it hits the wall, then sits dazed and takes double damage
      if (b.t === 1) { b.dir = toward; ev(s, { type: 'aim', n: a }); }
      if (b.t >= 35 && !b.weak) {
        b.x += b.dir * 0.2 * rage;
        if (b.x <= x0 || b.x >= x1) { b.weak = true; b.t = 35; ev(s, { type: 'thud', x: Math.floor(b.x), y: floor - 1 }); }
      } else if (b.weak && b.t >= 110) next();
    } else if (b.mode === 'drop') {
      // things fall where the student stands, a moment after a mark shows the spot
      if (b.t % 30 === 1 && b.t < 120) shoot({ x: s.px, y: A.top + 1.3, vy: 0.13, delay: 25, k: 'drop' });
      if (B.v && Math.abs(s.px - b.x) > 2) b.x += toward * B.v * 0.5;
      if (b.t >= 150) next();
    } else if (b.mode === 'spit') {
      b.dir = toward;
      if (b.t % 22 === 1 && b.t < 66) {
        const n = 45, y = b.y - B.h * 0.7;
        shoot({ x: b.x, y, vx: (s.px - b.x) / n, vy: (s.py - 0.4 - y) / n - 0.003 * n, g: 0.006, k: 'spit' });
      }
      if (b.t >= 100) next();
    } else if (b.mode === 'land') {
      // comes down to the floor and sits there for a while: the time to hit it
      b.y += Math.max(-0.06, Math.min(0.06, floor - b.y));
      if (b.t >= 170) next();
    } else if (b.mode === 'burrow') {
      // goes under, shows where it will come up, then bursts out
      b.hide = b.t < 70;
      if (b.t === 40) { b.x = clampX(s.px); ev(s, { type: 'aim', n: a }); }
      if (b.t >= 85) next();
    } else if (b.mode === 'wave') {
      // rises and slams down: the shock hurts whoever stands on the floor
      if (b.t < 40) b.y = floor - Math.min(1.2, b.t * 0.04);
      else if (b.t === 40) {
        b.y = floor;
        ev(s, { type: 'slam', x: Math.floor(b.x), y: floor - 1 });
        if (!s.air && s.inv <= 0) struck(s, Math.round(B.shot * 1.5), b.x);
      } else if (b.t >= 80) next();
    }
    b.x = clampX(b.x);
    if (B.fly && b.mode !== 'land') b.y += Math.max(-0.06, Math.min(0.06, hover - b.y));
    if (!b.hide && s.inv <= 0 && Math.abs(s.px - b.x) < B.w / 2 + HW - 0.1 && s.py > b.y - B.h + 0.1 && s.py - HH < b.y - 0.05) struck(s, B.hit, b.x);
    for (const o of s.shots) {
      if (o.delay > 0) { o.delay--; continue; }
      o.vy += o.g; o.x += o.vx; o.y += o.vy;
      if (Math.abs(o.x - s.px) < 0.45 && o.y > s.py - HH - 0.2 && o.y < s.py + 0.2) { o.done = true; if (s.inv <= 0) struck(s, B.shot, o.x - o.vx); }
      else if (o.y >= floor || o.x < ARENA_X[0] || o.x > ARENA_X[1]) { o.done = true; ev(s, { type: 'pop', x: o.x, y: Math.min(o.y, floor) }); }
    }
    s.shots = s.shots.filter(o => !o.done);
  }

  function drain(s) {
    if (s.y === 0) return;
    let per = DRAIN.base;
    // flying costs more the higher it is
    if (s.thrust) per += stats(s).levDrain * (s.y < 0 ? 1 - s.y / SKY_DRAIN : 1);
    else if (s.dig) per += DRAIN.dig;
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
    place(s, HOME_X, 0);
    s.boss = null;
    s.shots = [];
    s.stun = 0;
    s.tapT = 0;
    moved(s, from || 1);
  }

  function tick(s, inp) {
    s.ticks++;
    updateBoulders(s);
    if (s.x !== cellX(s) || s.y !== cellY(s)) place(s, s.x, s.y);
    control(s, inp);
    updateBoss(s);
    checkQuests(s);
    // what the picture shows the student doing
    const d = s.dig, f = s.face;
    s.act = d ? { k: 'dig', t: d.t, d: d.d, tx: d.x, ty: d.y, x0: d.x0, y0: d.y0 }
      : s.swing > 0 ? { k: 'dig', t: s.swing, d: s.swingD, tx: s.x + (f === 'left' ? -1 : f === 'right' ? 1 : 0), ty: s.y + (f === 'down' ? 1 : 0), x0: s.x, y0: s.y }
      : s.stun > 0 ? { k: 'stun', t: 0, d: 1 } : null;
    drain(s);
    if (s.y !== 0 && s.health <= 0) rescue(s, false, 'health');
    else if (s.y !== 0 && s.light <= 0) rescue(s, false, 'light');
  }

  const NO_INPUT = {};
  function step(s, input, dt) {
    s.acc = Math.min(MAX_ACC_US, s.acc + Math.max(0, Math.round(dt * 1e6)));
    while (s.acc >= TICK_US) { s.acc -= TICK_US; tick(s, input || NO_INPUT); }
    if (s.events.length > MAX_EVENTS) s.events.splice(0, s.events.length - MAX_EVENTS);
    return s;
  }

  // ---- commands from buttons (applied between ticks) ----
  const underground = s => s.y >= 1, away = s => s.y !== 0;
  function tap(s, dir) { if (dir === 'left' || dir === 'right' || dir === 'down') { s.tap = dir; s.tapT = TAP_TICKS; } }

  function useScroll(s) {
    if (!away(s) || s.items.scroll < 1) return false;
    s.items = { ...s.items, scroll: s.items.scroll - 1 };
    rescue(s, true, 'scroll');
    return true;
  }
  const callOwl = s => (away(s) ? (rescue(s, true, 'owl'), true) : false);
  function refillLight(s) {
    const max = stats(s).lightMax;
    if (!away(s) || s.light >= max) return false;
    s.light = max;
    return true;
  }
  // Clears the 3 x 3 around the student (not bedrock or vault walls), taking what was there. Works in the sky too.
  function useFire(s) {
    if (!away(s) || s.items.fire < 1) return false;
    s.items = { ...s.items, fire: s.items.fire - 1 };
    ev(s, { type: 'fire', x: s.x, y: s.y });
    if (s.boss && !s.boss.hide && Math.hypot(s.boss.x - s.px, s.boss.y - s.py) < 2.6) hurtBoss(s, FIRE_DMG);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = s.x + dx, y = s.y + dy, t = tileAt(s, x, y);
        if (y === 0 || !DW.inside(x, y) || t === T.AIR || t === T.LADDER || t === T.BEDROCK || t === T.WALL) continue;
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
    if (s.y !== 0 || s.air || s.dig) return null;
    for (const k in DOORS) if (DOORS[k] === s.x) return k;
    return null;
  };

  const api = {
    TICK_MS, WALK, FALL, GLIDE, WALK_V, GRAV, VMAX, JUMP0, HW, HH, WOBBLE, BOULDER_FALL, BOULDER_DMG, STORM_DMG, GAS_SHARE, LADDER_LEN, HOME_X, DOORS, DRAIN,
    QUESTS, BOSSES, ARENA_X, questProgress, checkQuests, arenaIn, openGate, create, step, tick, place, reveal, stats, passable, tileAt, digTicks, digBlock, rescue, tap, useScroll, callOwl, refillLight, useFire, placeLadder, doorAt, wakeAbove,
  };
  if (node) module.exports = api;
  else root.DigRules = api;
})(typeof window !== 'undefined' ? window : globalThis);

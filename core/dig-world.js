// The ground: a 24 x 400 tile grid generated row by row from a seed, plus the player's changes (diff).
// Above it the sky: rows -1 (just over the yard) up to -SKY, with cloud banks that hold sky finds.
(function (root) {
  'use strict';
  const W = 24, H = 400, LAYER_ROWS = 50, LAYERS = 8, SKY = 150, SKY_FLOOR = 9, SKY_BAND = 35, SKY_BANDS = 4;
  const T = { AIR: 0, SOFT: 1, HARD: 2, ROCK: 3, BEDROCK: 4, WATER: 5, GAS: 6, BOULDER: 7, CHEST: 8, BOOK: 9, STAR: 10, LADDER: 11, WALL: 12, CLOUD: 13, STORM: 14, VEIN: 15, ORE: 16, ICE: 30 };
  // Sealed finds: the pick cannot break them, only explosives. VEIN is a sealed lode underground; ICE is comet ice in the
  // upper clouds, and one row of it closes the way to the top band of the sky.
  const VEIN_P = 0.0014, ICE_ROW = SKY_FLOOR + 3 * SKY_BAND;
  const ORE_KINDS = 14, SKY_ORE = 10;
  const SKY_NAMES = ['낮은 구름', '무지개 구름', '별똥 구름', '혜성 길'];
  // per sky band: how often a block holds a cloud bank, and the finds in it
  const SKY_GEN = [{ p: 0.22, kinds: [[10, 1]] }, { p: 0.19, kinds: [[10, 2], [11, 3]] }, { p: 0.17, kinds: [[11, 2], [12, 3]] }, { p: 0.15, kinds: [[12, 2], [13, 3]] }];
  const isOre = t => t >= T.ORE && t < T.ORE + ORE_KINDS;
  const VAULT = { top: 389, bottom: 398, left: 6, right: 17, door: [11, 12], star: [11, 397] };
  // Boss rooms, shaped like the vault (which is the last of them). Under each of the first three a wall runs the whole
  // width of the world; its two gate cells under the room open when the boss falls.
  const ARENAS = [{ top: 141, bottom: 150 }, { top: 291, bottom: 300 }, { top: 370, bottom: 379 }, { top: VAULT.top, bottom: VAULT.bottom }];
  const arenaOf = y => ARENAS.findIndex(A => y >= A.top && y <= A.bottom);
  const nearArena = y => ARENAS.some(A => y >= A.top - 9 && y <= A.bottom);
  // pick level needed to break rock in each layer (layer 1+ starts with a two-row band of that rock)
  const REQ = [0, 1, 2, 3, 4, 5, 6, 6];
  const LAYER_NAMES = ['부드러운 겉흙', '뿌리와 흙', '돌 지대', '수정 동굴', '옛 기지 폐허', '빛나는 깊은 동굴', '불씨 바위', '별의 심장'];
  // per layer: ore chance, ore kinds [kind, weight], bedrock pocket chance per 3x3 block, boulder, water, gas, rock share top..bottom, hard share
  const GEN = [
    { ore: 0.045, kinds: [[0, 6], [1, 2]], bed: 0.03, boulder: 0.008, water: 0.006, gas: 0, rock: [0.04, 0.12], hard: 0.25 },
    { ore: 0.08, kinds: [[0, 3], [1, 5], [2, 2]], bed: 0.04, boulder: 0.012, water: 0.01, gas: 0.004, rock: [0.08, 0.16], hard: 0.3 },
    { ore: 0.08, kinds: [[1, 3], [2, 5], [3, 2]], bed: 0.05, boulder: 0.018, water: 0.01, gas: 0.01, rock: [0.12, 0.22], hard: 0.32 },
    { ore: 0.085, kinds: [[2, 3], [3, 5], [4, 2]], bed: 0.06, boulder: 0.02, water: 0.012, gas: 0.008, rock: [0.14, 0.24], hard: 0.32 },
    { ore: 0.085, kinds: [[3, 2], [4, 5], [5, 3]], bed: 0.065, boulder: 0.022, water: 0.008, gas: 0.012, rock: [0.16, 0.26], hard: 0.34 },
    { ore: 0.085, kinds: [[4, 2], [5, 4], [6, 3], [7, 1]], bed: 0.07, boulder: 0.025, water: 0.012, gas: 0.012, rock: [0.18, 0.28], hard: 0.34 },
    { ore: 0.09, kinds: [[6, 3], [7, 5], [8, 2]], bed: 0.075, boulder: 0.028, water: 0.006, gas: 0.016, rock: [0.2, 0.3], hard: 0.36 },
    { ore: 0.09, kinds: [[7, 2], [8, 5], [9, 3]], bed: 0.07, boulder: 0.025, water: 0.008, gas: 0.014, rock: [0.2, 0.3], hard: 0.36 },
  ];
  const CHEST_P = 0.0016, BOOK_P = 0.0004;

  function hash(seed, x, y, salt) {
    let h = (seed ^ Math.imul(x + 0x9e37, 0x85ebca6b) ^ Math.imul(y + 0x7f4a, 0xc2b2ae35) ^ Math.imul(salt + 1, 0x27d4eb2f)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
    h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
    return (h ^ (h >>> 16)) >>> 0;
  }
  const rnd = (seed, x, y, salt) => hash(seed, x, y, salt) / 4294967296;

  const layerOf = y => (y < 1 ? -1 : Math.min(LAYERS - 1, Math.floor((y - 1) / LAYER_ROWS)));
  const layerTop = L => L * LAYER_ROWS + 1;
  // one column per layer never holds bedrock, so a way down always exists
  const safeCol = (seed, L) => (ARENAS.some(A => layerOf(A.top) === L) ? VAULT.door[0] : 2 + (hash(seed, L, 0, 99) % (W - 4)));

  function vaultTile(x, y) {
    const a = arenaOf(y);
    if (a < 0) return -1;
    const A = ARENAS[a], last = a === ARENAS.length - 1;
    if (y === A.bottom && !last) return T.WALL;
    if (x < VAULT.left || x > VAULT.right) return -1;
    if (last && x === VAULT.star[0] && y === VAULT.star[1]) return T.STAR;
    if (y === A.top) return VAULT.door.includes(x) ? T.AIR : T.WALL;
    if (y === A.bottom || x === VAULT.left || x === VAULT.right) return T.WALL;
    return T.AIR;
  }

  function pickKind(kinds, r) {
    let total = 0;
    for (const [, w] of kinds) total += w;
    let v = r * total;
    for (const [k, w] of kinds) { if (v < w) return k; v -= w; }
    return kinds[kinds.length - 1][0];
  }

  // Bedrock pockets: blobs inside 3 x 3 blocks; a block is a pocket only if no neighbouring block outbids it, so pockets
  // never touch and cannot close off a cell together. None in a layer's first or last rows, its safe column or above the vault.
  function blockBid(seed, bx, by) {
    if (by < 0) return 0;
    const L = layerOf(by * 3 + 1);
    const r = rnd(seed, bx, by, 11);
    return L >= 0 && r < GEN[L].bed ? 1 + r : 0;
  }
  function pocket(seed, bx, by) {
    const bid = blockBid(seed, bx, by);
    if (!bid) return false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && blockBid(seed, bx + dx, by + dy) >= bid) return false;
    return true;
  }
  function bedAt(seed, x, y) {
    if (x < 0 || x >= W || y < 1 || y >= H - 1) return x < 0 || x >= W || y >= H - 1;
    const L = layerOf(y), d = y - layerTop(L);
    if (d < 3 || d > LAYER_ROWS - 3 || x === 0 || x === W - 1 || x === safeCol(seed, L) || nearArena(y)) return false;
    return pocket(seed, Math.floor(x / 3), Math.floor(y / 3)) && rnd(seed, x, y, 12) < 0.72;
  }
  // nothing valuable right next to bedrock, so no find is ever sealed in a pocket
  function nearBed(seed, x, y) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && bedAt(seed, x + dx, y + dy) && x + dx >= 0 && x + dx < W) return true;
    return false;
  }

  // which cloud band a sky row is in (0 lowest), or -1 below the clouds
  const skyBand = y => (-y < SKY_FLOOR ? -1 : Math.min(SKY_BANDS - 1, Math.floor((-y - SKY_FLOOR) / SKY_BAND)));
  // Cloud banks sit in 4 x 3 blocks, staggered from one block row to the next: a full row of cloud with a bump on top.
  function genSky(seed, y, row) {
    const a = -y, band = skyBand(y);
    if (band < 0 || a > SKY - 2) return row;
    if (a === ICE_ROW) return row.fill(T.ICE);
    const by = Math.floor(a / 3), part = a % 3, shift = (by % 2) * 2, G = SKY_GEN[band];
    if (part === 0) return row;
    for (let x = 0; x < W; x++) {
      const bx = Math.floor((x + shift) / 4), ix = (x + shift) % 4;
      if (rnd(seed, bx, by, 21) >= G.p || (part === 2 && (ix === 0 || ix === 3))) continue;
      const q = rnd(seed, x, a, 22);
      row[x] = q < 0.24 ? T.ORE + pickKind(G.kinds, rnd(seed, x, a, 23)) : band >= 1 && q < 0.31 ? T.STORM : band >= 2 && q < 0.36 ? T.ICE : T.CLOUD;
    }
    return row;
  }

  function genRow(seed, y) {
    const row = new Uint8Array(W);
    if (y < 0) return genSky(seed, y, row);
    if (y === 0) return row;
    if (y >= H - 1) return row.fill(T.BEDROCK);
    const L = layerOf(y), d = y - layerTop(L), G = GEN[L];
    const deep = ARENAS.some(A => y >= A.top - 3 && y <= A.bottom);
    for (let x = 0; x < W; x++) {
      const v = vaultTile(x, y);
      if (v >= 0) { row[x] = v; continue; }
      if (L >= 1 && d < 2) { row[x] = T.ROCK; continue; }
      if (bedAt(seed, x, y)) { row[x] = T.BEDROCK; continue; }
      const r = rnd(seed, x, y, 1);
      let a = 0;
      if (r < CHEST_P + BOOK_P + G.ore && nearBed(seed, x, y)) row[x] = T.HARD;
      else if (y >= 2 && r < (a += CHEST_P)) row[x] = T.CHEST;
      else if (L >= 2 && r < (a += BOOK_P)) row[x] = T.BOOK;
      else if (r < (a += G.ore)) row[x] = T.ORE + pickKind(G.kinds, rnd(seed, x, y, 2));
      else if (y >= 3 && !deep && r < (a += G.boulder)) row[x] = T.BOULDER;
      else if (y >= 3 && r < (a += G.water)) row[x] = T.WATER;
      else if (y >= 3 && r < (a += G.gas)) row[x] = T.GAS;
      else {
        const q = rnd(seed, x, y, 3), rockShare = G.rock[0] + (G.rock[1] - G.rock[0]) * (d / LAYER_ROWS);
        // (a sealed lode takes the place of plain ground, drawn on its own so nothing else moves)
        row[x] = y <= 2 ? T.SOFT : y >= 12 && !deep && rnd(seed, x, y, 5) < VEIN_P ? T.VEIN : q < rockShare ? T.ROCK : q < rockShare + G.hard ? T.HARD : T.SOFT;
      }
    }
    return row;
  }

  // world = { seed, rows: [] cache, diff: Map(index -> tile) }
  const create = (seed, diff) => ({ seed: seed >>> 0, rows: [], diff: diff || new Map() });
  const row = (w, y) => w.rows[y] || (w.rows[y] = genRow(w.seed, y));
  const inside = (x, y) => x >= 0 && x < W && y >= -SKY && y < H;
  const original = (w, x, y) => (inside(x, y) ? row(w, y)[x] : T.BEDROCK);
  function tile(w, x, y) {
    if (!inside(x, y)) return T.BEDROCK;
    const v = w.diff.get(y * W + x);
    return v === undefined ? row(w, y)[x] : v;
  }
  function setTile(w, x, y, v) {
    if (!inside(x, y)) return;
    const i = y * W + x;
    if (row(w, y)[x] === v) w.diff.delete(i);
    else w.diff.set(i, v);
  }

  const api = {
    W, H, LAYER_ROWS, LAYERS, SKY, SKY_FLOOR, SKY_BAND, SKY_BANDS, SKY_NAMES, SKY_ORE, skyBand, T, ORE_KINDS, VAULT, ARENAS, arenaOf, REQ, LAYER_NAMES, GEN, CHEST_P, BOOK_P, VEIN_P, ICE_ROW,
    isOre, hash, layerOf, layerTop, safeCol, bedAt, genRow, create, row, inside, original, tile, setTile,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DigWorld = api;
})(typeof window !== 'undefined' ? window : globalThis);

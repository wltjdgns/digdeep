// Underground tiles, ores, hazards and the surface buildings, painted once per layer into 16 x 16 canvases.
// Colours come from tokens.css (--lN-* per layer, --ore-N* per crystal); each layer has its own rock and wall motif.

const DT_ORE_SHAPES = [
  ['................', '................', '.....ooo........', '....ollmo.......', '....ommmo..ooo..', '.....odo..ollmo.', '..........ommmo.', '...ooo.....odo..',
    '..ollmo.........', '..ommmo...ooo...', '...odo...ollmo..', '.........ommdo..', '..........ooo...', '................', '................', '................'],
  ['................', '......oo........', '.....olmo.......', '.....olmo..oo...', '.....olmo.olmo..', '.....olmo.olmo..', '....oolmo.olmo..', '...olmomo.olmdo.',
    '...olmdmo.olmdo.', '...olmdmoolmddo.', '...olmddoolmddo.', '....oooooooooo..', '................', '................', '................', '................'],
  ['................', '................', '.......oo.......', '......olmo......', '.....olllmo.....', '....olllmmmo....', '....ollmmmmo....', '...olmmmmmmdo...',
    '...ommmmmmmdo...', '...ommmmmmddo...', '....ommmmddo....', '.....oddddo.....', '......oooo......', '................', '................', '................'],
  ['................', '................', '...ooo..........', '..ollmo...oo....', '..olmmmo.olmo...', '..ommmmo.ommmo..', '...ommdo.ommmo..', '....ooo..ommdo..',
    '..........ooo...', '....ooooo.......', '...ollmmmo......', '...olmmmmdo.....', '....ommmddo.....', '.....ooooo......', '................', '................'],
  ['................', '................', '.....oooooo.....', '....olllmmmo....', '...ollddddmmo...', '...olmmmmmmmo...', '...omddddddmo...', '...ommmmmmmmo...',
    '...omdddddddo...', '....ommmmmmo....', '.....oooooo.....', '................', '................', '................', '................', '................'],
  ['................', '.........o......', '........olo.....', '....o...olmo....', '...olo..olmo....', '...olmo.olmmo...', '...olmo.olmmo...', '..olmmo.olmmdo..',
    '..olmmdoolmmdo..', '..olmmdoolmddo..', '...ommdoommddo..', '....oooooooooo..', '................', '................', '................', '................'],
  ['................', '................', '.......oo.......', '......ollo......', '.....ollmmo.....', '....ollmmmmo....', '...olllmmmmdo...', '...ommmmmmddo...',
    '....ommmmddo....', '.....ommddo.....', '......oddo......', '.......oo.......', '................', '................', '................', '................'],
  ['................', '.......oo.......', '.......olo......', '......olmo......', '.ooo..olmo..ooo.', '.olmmoolmmoommo.', '..olmmlmmmmmdo..', '...ommlllmmdo...',
    '....ommmmmmo....', '...ommdoommdo...', '..ommdo..ommdo..', '..oddo....oddo..', '...oo......oo...', '................', '................', '................'],
  ['................', '................', '....oooooooo....', '...ollllmmmmo...', '..olllmmmmmmdo..', '..oddddddddddo..', '..olmmmmmmmmdo..', '...olmmmmmmdo...',
    '....olmmmmdo....', '.....olmmdo.....', '......omdo......', '.......oo.......', '................', '................', '................', '................'],
  ['................', '...ooo....ooo...', '..ommmo..ommmo..', '.omllmmoommmmdo.', '.omlllmmmmmmmdo.', '.ommllmmmmmmmdo.', '.ommmmmmmmmmddo.', '..ommmmmmmmddo..',
    '...ommmmmmddo...', '....ommmmddo....', '.....ommddo.....', '......oddo......', '.......oo.......', '................', '................', '................'],
];
const DT_BOULDER = ['................', '.....oooooo.....', '...oollllmmoo...', '..olllmmmmmmmo..', '.ollmmmmmmmmmdo.', '.olmmmmmmmmmmdo.', 'olmmmmmmdmmmmddo',
  'olmmmmmmmmmmmddo', 'ommmmmdmmmmmmddo', 'ommmmmmmmmmmdddo', 'ommmmmmmmmmdddo.', '.ommmmmmmmddddo.', '.oddmmmmmdddddo.', '..oddddddddddo..', '...oooooooooo...', '................'];
const DT_BOOK = ['................', '..........y.....', '.........yWy....', '..oooooooooy....', '.oCCCCCCCCCo....', '.oCggggggCCo....', '.oCgCCCCgCCPo...', '.oCgCyyCgCCPo...',
  '.oCgCyyCgCCPo...', '.oCgCCCCgCCPo...', '.oCggggggCCPo...', '.oCCCCCCCCCPo...', '..oooooooooPPo..', '...oPPPPPPPPPo..', '....oooooooooo..', '................'];
const DT_STAR = ['.......oo.......', '......oWWo......', '......oWYo......', '.....oWYYYo.....', 'oooooWYYYYYooooo', 'oWWWYYYYYYYYYYdo', '.oWYYYYYYYYYYdo.', '..oYYYYYYYYYdo..',
  '...oYYYYYYYdo...', '...oYYYdYYYdo...', '..oYYYdoodYYdo..', '..oYYdo..odYdo..', '.oYYdo....odddo.', '.oddo......oddo.', '.ooo........ooo.', '................'];
const DT_LADDER = ['..oo........oo..', '..oLo......oLo..', '..oLooooooooLo..', '..oLLLLLLLLLLo..', '..oLooooooooLo..', '..oLo......oLo..', '..oLo......oLo..', '..oLooooooooLo..',
  '..oLLLLLLLLLLo..', '..oLooooooooLo..', '..oLo......oLo..', '..oLo......oLo..', '..oLooooooooLo..', '..oLLLLLLLLLLo..', '..oLooooooooLo..', '..oLo......oLo..'];
// the pick: raised over the shoulder, and striking forward (facing right; mirrored for left, turned for down)
const DT_PICK = [
  ['.oooooo.', 'oIIIIIIo', '.oooWoo.', '...oWo..', '...oWo..', '...oWo..', '...oWo..', '....o...'],
  ['......oo.', '.....oIIo', '......oIo', 'oooooooIo', 'oWWWWWWIo', 'oooooooIo', '......oIo', '......oo.'],
];
const DT_CANDLE = ['..y..', '.yWy.', '..y..', '.oPo.', '.oPo.', '.oPo.', 'ooooo'];

const DT_rng = seed => { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); };
function DT_tile(fn) {
  const c = PX_canvas(16, 16);
  fn(c.getContext('2d'));
  return c;
}
const DT_px = (x, col, px, py) => { x.fillStyle = col; x.fillRect(px, py, 1, 1); };

function DT_specks(x, r, col, n) {
  for (let k = 0; k < n; k++) DT_px(x, col, Math.floor(r() * 16), Math.floor(r() * 16));
}
function DT_pebbles(x, r, P, n) {
  for (let k = 0; k < n; k++) {
    const px = Math.floor(r() * 13), py = Math.floor(r() * 13), w = 2 + Math.floor(r() * 2);
    PX_rect(x, P.a, px, py, w, 2);
    DT_px(x, P.c, px, py);
    PX_rect(x, P.e, px, py + 2, w, 1);
  }
}

function DT_soft(L, P, v) {
  return DT_tile(x => {
    const r = DT_rng(L * 97 + v * 13 + 1);
    PX_rect(x, P.a, 0, 0, 16, 16);
    DT_specks(x, r, P.b, 16);
    DT_specks(x, r, P.c, 7);
    if (L === 1) { const px = Math.floor(r() * 10) + 2; for (let k = 0; k < 6; k++) DT_px(x, P.d, px + (k >> 1), 3 + k * 2); }
    if (L === 3 && v === 1) { DT_px(x, P.d, 5, 9); DT_px(x, P.d, 5, 8); DT_px(x, P.c, 11, 4); }
    if (L === 5) DT_px(x, P.d, 3 + v * 4, 6 + v * 2);
    if (L === 6) { DT_px(x, P.d, 4 + v * 3, 11 - v * 2); }
  });
}

function DT_hard(L, P, v) {
  return DT_tile(x => {
    const r = DT_rng(L * 131 + v * 7 + 5);
    PX_rect(x, P.b, 0, 0, 16, 16);
    DT_specks(x, r, P.e, 10);
    DT_pebbles(x, r, P, 4);
    if (L === 0) { PX_rect(x, P.d, 2 + v * 3, 6, 4, 2); PX_rect(x, P.e, 2 + v * 3, 8, 4, 1); }
  });
}

// Rock: the hard stuff of each layer, drawn so it reads as stone even at small sizes.
function DT_rock(L, P, v, C) {
  return DT_tile(x => {
    const r = DT_rng(L * 211 + v * 19 + 9);
    if (L === 0) {
      PX_rect(x, P.e, 0, 0, 16, 16);
      for (let row = 0; row < 4; row++) {
        const off = (row + v) & 1 ? 4 : 0;
        for (let bx = -off; bx < 16; bx += 8) {
          PX_rect(x, P.d, bx + 1, row * 4 + 1, 7, 3);
          PX_rect(x, P.c, bx + 1, row * 4 + 1, 6, 1);
        }
      }
      return;
    }
    if (L === 4) {
      PX_rect(x, C['wood-dark'], 0, 0, 16, 16);
      for (const sy of [1, 9]) {
        PX_rect(x, C.wood, 0, sy + 6, 16, 1);
        for (let bx = 1; bx < 15;) {
          const w = 2 + Math.floor(r() * 2), h = 4 + Math.floor(r() * 2), col = [C['book-1'], C['book-2'], C['book-3'], P.d][Math.floor(r() * 4)];
          PX_rect(x, col, bx, sy + 6 - h, w, h);
          DT_px(x, C.page, bx, sy + 6 - h);
          bx += w + (r() < 0.25 ? 1 : 0);
        }
      }
      return;
    }
    const base = L === 2 ? P.c : L === 7 ? P.a : P.b;
    PX_rect(x, P.e, 0, 0, 16, 16);
    PX_rect(x, base, 1, 1, 14, 14);
    PX_rect(x, L === 2 ? C['stone-light'] : P.c, 1, 1, 14, 1);
    PX_rect(x, L === 2 ? C['stone-light'] : P.c, 1, 1, 1, 14);
    PX_rect(x, P.e, 1, 14, 14, 1);
    if (L === 1) {
      for (let k = 0; k < 3; k++) { const yy = 4 + k * 4; PX_rect(x, P.d, 2, yy, 12, 1); DT_px(x, P.c, 3 + k * 3, yy - 1); }
    } else if (L === 2) {
      const cx = 4 + Math.floor(r() * 7);
      for (let k = 0; k < 6; k++) DT_px(x, P.d, cx + (k % 2), 3 + k * 2);
      PX_rect(x, P.d, 2, 8, 5, 1);
    } else if (L === 3) {
      for (const [cx, cy, h] of [[4, 12, 6], [9, 12, 8], [12, 12, 4]]) {
        PX_rect(x, P.d, cx, cy - h, 2, h);
        DT_px(x, C.white, cx, cy - h);
        PX_rect(x, P.c, cx + 1, cy - h + 1, 1, h - 1);
      }
    } else if (L === 5) {
      for (const [cx, cy] of [[3, 10], [9, 6], [11, 12]]) {
        PX_rect(x, P.d, cx, cy, 3, 1);
        DT_px(x, C.white, cx + 1, cy);
        DT_px(x, P.c, cx + 1, cy + 1);
      }
    } else if (L === 6) {
      let cx = 3 + Math.floor(r() * 4);
      for (let yy = 2; yy < 14; yy++) { DT_px(x, P.d, cx, yy); if (r() < 0.4) cx += r() < 0.5 ? -1 : 1; }
      DT_px(x, C.lantern, 11, 5);
    } else if (L === 7) {
      PX_rect(x, P.d, 3, 3, 10, 1);
      PX_rect(x, P.d, 3, 12, 10, 1);
      PX_rect(x, P.d, 3, 3, 1, 10);
      PX_rect(x, P.d, 12, 3, 1, 10);
      DT_px(x, C.white, 7 + v, 7);
    }
  });
}

// What is left after digging: the darker tunnel wall behind.
function DT_cave(L, P, v, C) {
  return DT_tile(x => {
    const r = DT_rng(L * 59 + v * 3 + 2);
    PX_rect(x, P.e, 0, 0, 16, 16);
    const faint = PX_mix(PX_sprites().tmp, P.e, P.b, 0.35);
    if (L === 0) {
      for (let row = 0; row < 4; row++) for (let bx = (row & 1) * 4 - 4; bx < 16; bx += 8) PX_rect(x, faint, bx + 1, row * 4 + 3, 7, 1);
    } else if (L === 4) {
      PX_rect(x, faint, 0, 7, 16, 1);
      PX_rect(x, faint, 0, 15, 16, 1);
    } else DT_specks(x, r, faint, 9);
    if (L === 5 && v === 0) DT_px(x, P.d, 6, 13);
    if (L === 3 && v === 2) DT_px(x, P.d, 12, 3);
    if (L === 6 && v === 1) DT_px(x, C.lantern, 4, 12);
  });
}

function DT_pocket(P, a, b, kind) {
  return DT_tile(x => {
    PX_rect(x, P.b, 0, 0, 16, 16);
    if (kind === 'water') {
      PX_rect(x, a, 3, 4, 10, 8);
      PX_rect(x, a, 2, 6, 12, 4);
      PX_rect(x, b, 4, 5, 4, 1);
      PX_rect(x, b, 8, 8, 3, 1);
      DT_px(x, b, 5, 10);
    } else {
      for (const [cx, cy, rr] of [[5, 6, 2], [10, 9, 3], [6, 11, 1]]) {
        PX_rect(x, a, cx - rr, cy - rr + 1, rr * 2 + 1, rr * 2 - 1);
        PX_rect(x, a, cx - rr + 1, cy - rr, rr * 2 - 1, rr * 2 + 1);
        DT_px(x, b, cx - rr + 1, cy - rr + 1);
      }
    }
  });
}

function DT_bedrock(C, v) {
  return DT_tile(x => {
    const r = DT_rng(v * 31 + 77);
    PX_rect(x, C.bedrock, 0, 0, 16, 16);
    for (let k = 0; k < 5; k++) PX_rect(x, C['bedrock-dark'], Math.floor(r() * 13), Math.floor(r() * 13), 3, 2);
    DT_specks(x, r, C['bedrock-light'], 5);
  });
}

function DT_layerColors(css, L) {
  const g = k => css.getPropertyValue(`--l${L}-${k}`).trim();
  return { a: g('a'), b: g('b'), c: g('c'), d: g('d'), e: g('e') };
}

function DT_build() {
  const S = PX_sprites(), C = S.C, css = getComputedStyle(document.documentElement);
  const get = n => css.getPropertyValue('--' + n).trim();
  const K = {};
  for (const n of ['night', 'unseen', 'bedrock', 'bedrock-dark', 'bedrock-light', 'vault-wall', 'vault-trim', 'ladder', 'ladder-dark', 'water', 'water-light',
    'gas', 'gas-light', 'boulder', 'boulder-dark', 'boulder-light', 'pop', 'pop-edge']) K[n] = get(n);
  Object.assign(C, K);
  const ores = [];
  for (let k = 0; k < 10; k++) {
    const m = get(`ore-${k}`), d = get(`ore-${k}d`), l = get(`ore-${k}l`);
    ores.push({ img: PX_sprite(DT_ORE_SHAPES[k], { o: C.outline, m, d, l }), main: m, light: l });
  }
  const layers = [];
  for (let L = 0; L < 8; L++) {
    const P = DT_layerColors(css, L);
    layers.push({
      P,
      soft: [0, 1, 2].map(v => DT_soft(L, P, v)),
      hard: [0, 1, 2].map(v => DT_hard(L, P, v)),
      rock: [0, 1, 2].map(v => DT_rock(L, P, v, C)),
      cave: [0, 1, 2].map(v => DT_cave(L, P, v, C)),
      water: DT_pocket(P, K.water, K['water-light'], 'water'),
      gas: DT_pocket(P, K.gas, K['gas-light'], 'gas'),
      trunk: DT_tile(x => { PX_rect(x, P.b, 0, 0, 16, 16); x.drawImage(S.furniture.trunk, 0, -1); }),
    });
  }
  const wall = DT_tile(x => {
    PX_rect(x, K['vault-wall'], 0, 0, 16, 16);
    PX_rect(x, C.outline, 0, 15, 16, 1);
    PX_rect(x, C.outline, 15, 0, 1, 16);
    PX_rect(x, K['vault-trim'], 2, 2, 12, 1);
    PX_rect(x, K['vault-trim'], 2, 13, 12, 1);
    DT_px(x, C.white, 7, 7);
  });
  const pick = DT_PICK.map(r => PX_sprite(r, { o: C.outline, I: C['iron-light'], W: C.wood }));
  const turn = img => {
    const c = PX_canvas(img.height, img.width), x = c.getContext('2d');
    x.translate(img.height, 0);
    x.rotate(Math.PI / 2);
    x.drawImage(img, 0, 0);
    return c;
  };
  return {
    S, C, layers, ores, wall,
    bedrock: [0, 1, 2].map(v => DT_bedrock(K, v)),
    boulder: PX_sprite(DT_BOULDER, { o: C.outline, m: K.boulder, d: K['boulder-dark'], l: K['boulder-light'] }),
    book: PX_sprite(DT_BOOK, { o: C.outline, C: C['book-1'], g: C.gold, y: C.lantern, W: C.white, P: C.page }),
    star: PX_sprite(DT_STAR, { o: C.outline, W: C.white, Y: C.gold, d: C['gold-dark'] }),
    ladder: PX_sprite(DT_LADDER, { o: K['ladder-dark'], L: K.ladder }),
    pick: { right: pick, left: pick.map(PX_flip), down: [turn(pick[0]), turn(pick[1])] },
    candle: PX_sprite(DT_CANDLE, { o: C.outline, y: C.lantern, W: C.white, P: C.page }),
  };
}
let DT_cache = null;
const DT_sprites = () => DT_cache || (DT_cache = DT_build());

// ---- the courtyard strip above ground: sky, the school wall, three buildings with lit windows and signs ----
const DT_STRIP = { x: -128, y: -112, w: 640, h: 112 };
const DT_BUILDINGS = [
  { key: 'shop', door: 3, roof: 'roof', sign: 'crystal', keeper: 2 },
  { key: 'workshop', door: 9, roof: 'stone-deep', sign: 'pick', keeper: 3 },
  { key: 'shelter', door: 20, roof: 'banner', sign: 'candle', keeper: 6 },
];

function DT_building(x, T, b, ox, gy) {
  const C = T.C, S = T.S, bx = ox + (b.door - 2) * 16, w = 80, h = 50, top = gy - h;
  // body with stone courses
  PX_rect(x, C.outline, bx - 1, top - 1, w + 2, h + 1);
  PX_rect(x, C.stone, bx, top, w, h);
  for (let yy = top + 6, r = 0; yy < gy; yy += 6, r++) {
    PX_rect(x, C['stone-dark'], bx, yy, w, 1);
    for (let xx = bx + (r & 1) * 5; xx < bx + w; xx += 10) PX_rect(x, C['stone-dark'], xx, yy - 5, 1, 5);
  }
  // gable roof
  const roof = C[b.roof];
  for (let r = 0; r < 16; r++) {
    const inset = 16 - r;
    PX_rect(x, C.outline, bx - 4 + inset - 1, top - 16 + r, w + 8 - 2 * inset + 2, 1);
    PX_rect(x, roof, bx - 4 + inset, top - 16 + r, w + 8 - 2 * inset, 1);
  }
  PX_rect(x, C.outline, bx - 4, top - 1, w + 8, 1);
  PX_rect(x, C.gold, bx + w / 2 - 1, top - 19, 2, 3);
  // lit windows
  for (const wx of [bx + 8, bx + w - 22]) {
    PX_glow(x, C, wx + 7, top + 16, 9);
    PX_rect(x, C.outline, wx - 1, top + 9, 16, 15);
    PX_rect(x, C.lantern, wx, top + 10, 14, 13);
    PX_rect(x, C.sparkle, wx + 2, top + 12, 4, 4);
    PX_rect(x, C.outline, wx + 6, top + 10, 1, 13);
    PX_rect(x, C.outline, wx, top + 16, 14, 1);
  }
  // door
  const dx = ox + b.door * 16 + 1;
  PX_rect(x, C.outline, dx - 1, gy - 30, 16, 30);
  PX_rect(x, C['wood-dark'], dx, gy - 29, 14, 29);
  for (let k = 0; k < 3; k++) PX_rect(x, C.wood, dx + 1 + k * 5, gy - 27, 3, 27);
  PX_rect(x, C.gold, dx + 11, gy - 15, 2, 2);
  // hanging sign with the building's mark
  const sx = dx + 15, sy = top + 26;
  PX_rect(x, C.outline, sx, sy - 2, 12, 1);
  PX_rect(x, C.outline, sx + 2, sy - 1, 1, 2);
  PX_rect(x, C.outline, sx + 9, sy - 1, 1, 2);
  PX_rect(x, C.outline, sx - 1, sy + 1, 14, 12);
  PX_rect(x, C.page, sx, sy + 2, 12, 10);
  if (b.sign === 'crystal') x.drawImage(T.ores[5].img, 2, 1, 12, 11, sx, sy + 1, 12, 11);
  else if (b.sign === 'pick') x.drawImage(T.pick.right[1], sx + 1, sy + 3);
  else x.drawImage(T.candle, sx + 3, sy + 3);
  // the classmate who keeps the place
  const P = S.students[b.keeper];
  x.drawImage(P.idle[0], ox + (b.door - 1) * 16 + 1, gy - 18);
}

function DT_strip() {
  const T = DT_sprites(), S = T.S, C = T.C, c = PX_canvas(DT_STRIP.w, DT_STRIP.h), x = c.getContext('2d');
  const ox = -DT_STRIP.x, gy = DT_STRIP.h, stars = [];
  PX_facade(x, S, DT_STRIP.w, gy - 30, ox + 14.5 * 16, stars);
  PX_cobbles(x, C, 0, gy - 30, DT_STRIP.w, 30);
  PX_rect(x, C['stone-deep'], 0, gy - 30, DT_STRIP.w, 1);
  PX_rect(x, C['stone-light'], 0, gy - 2, DT_STRIP.w, 2);
  for (const b of DT_BUILDINGS) DT_building(x, T, b, ox, gy - 2);
  PX_lampAt(x, S, ox + 6 * 16 + 4, gy - 25);
  PX_lampAt(x, S, ox + 17 * 16 + 2, gy - 25);
  x.drawImage(S.furniture.cauldron, ox + 12 * 16, gy - 17);
  x.drawImage(S.furniture.books, ox + 16 * 16, gy - 17);
  x.drawImage(S.furniture.orb, ox + 23 * 16 + 2, gy - 17);
  return { img: c, stars };
}

Object.assign(window, { DT_sprites, DT_strip, DT_STRIP, DT_BUILDINGS });

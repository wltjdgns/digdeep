// Pixel art shared by the magic-school games: sprites are small character matrices painted once into offscreen
// canvases (colours from CSS variables) and blitted at an integer scale. Students, courtyard furniture, the school's
// dusk skyline and wall, lamps and sparkles come from the sibling game; mining tiles live in dig-tiles.jsx.

// ---- students, 14 x 18: front, back and side (facing left; right is the mirror) ----
const PX_FRONT = [
  '..............',
  '..............',
  '..............',
  '..............',
  '....oooooo....',
  '...ohhhhhho...',
  '..ohhhhhhhho..',
  '..ohhsssshho..',
  '..ohsessesho..',
  '..ohsessesho..',
  '..osbsmmsbso..',
  '...osssssso...',
  '..occcccccco..',
  '.orRRRccCCRRo.',
  '.orRRRccCCRRo.',
  '.osRRRccRRRso.',
  '.occcccccccco.',
  '..offo..offo..',
];
const PX_BACK = [
  '..............',
  '..............',
  '..............',
  '..............',
  '....oooooo....',
  '...ohhhhhho...',
  '..ohhhhhhhho..',
  '..ohhhhhhhho..',
  '..ohhhhhhhho..',
  '..ohhhhhhhho..',
  '..ohHhhhhHho..',
  '...ohhhhhho...',
  '..occcccccco..',
  '.orRCCRRRRRRo.',
  '.orRCCRRRRRRo.',
  '.osRRRRRRRRso.',
  '.occcccccccco.',
  '..offo..offo..',
];
const PX_SIDE = [
  '..............',
  '..............',
  '..............',
  '..............',
  '....oooooo....',
  '...ohhhhhho...',
  '..ohhhhhhhho..',
  '..ossshhhhho..',
  '..osesshhhho..',
  '..osesshhhho..',
  '..osbsshhhho..',
  '...ossshhho...',
  '...occcccco...',
  '...ocRRRRCo...',
  '...ocRRRRCo...',
  '...ocRsRRRo...',
  '...occcccco...',
  '...offoffo....',
];
const PX_FEET = { front: ['..offo...oo...', '...oo...offo..'], side: ['..offo.offo...', '....offffo....'] };
const PX_HOOD_TOP = ['......y.......', '.....yYy......', '......y.......', '......oo......', '....ooRRoo....', '...orRRRRRo...', '..orRRRRRRRo..'];
const PX_GEAR = [
  null,
  { y: 0, icon: [0, 6], rows: ['.........oo...', '........oRRo..', '.......oRRo...', '.....orRRo....', '....orRRRo....', '...occcccco...', '.oRRRRRRRRRRo.', '..oooooooooo..'] },
  { y: 2, icon: [0, 6], rows: ['....oooooo....', '...orRRRRRo...', '...occcccco...', '.oorRRRRRRRoo.', 'orRRRRRRRRRRRo', 'oRooooooooooRo', 'oo..........oo'] },
  {
    y: 0, icon: [0, 6],
    rows: PX_HOOD_TOP.concat(['.oRRccccccRRo.', '.oRc......cRo.', '.oRc......cRo.', '.oRc......cRo.', 'oRRo......oRRo']),
    back: PX_HOOD_TOP.concat(['.oRRRRRRRRRRo.', '.oRRRRRRRRRRo.', '.oRRRRRRRRRRo.', '.oRRRRRRRRRRo.', 'oRRccccccccRRo']),
    side: PX_HOOD_TOP.concat(['..occRRRRRRo..', '..oc...RRRRRo.', '..oc...RRRRRo.', '..oc...RRRRRo.', '...o..oRRRRRRo']),
  },
  { y: 0, icon: [0, 6], rows: ['.oo...........', 'oLco..........', 'oLco..........', '.oLcooooooo...', '..ocrRRRRRRo..', '.orRRRRRRRRRo.', '..occcccccco..'] },
  {
    y: 0, icon: [0, 5],
    rows: ['...oo....oo...', '...oOooooOo...', '...oWWOOWWo...', '...oWkOOkWo...', '...oOOyyOOo...', '...ooOOOOoo...', '..occcccccco..'],
    back: ['...oo....oo...', '...oOooooOo...', '...oOOOOOOo...', '...oOOOOOOo...', '...oOOOOOOo...', '...ooOOOOoo...', '..occcccccco..'],
  },
  {
    y: 5, icon: [0, 6],
    rows: ['...yy......oo.', '...y......occo', '...yy.....ohho', '...........oho', '...........oho', '...........oho', '............oo'],
    side: ['...........oo.', '..........occo', '..........ohho', '...........oho', '...........oho', '...........oho', '............oo'],
  },
];

// ---- effects ----
const PX_SPARKLE = [
  ['.........', '.........', '.........', '....y....', '...yWy...', '....y....', '.........', '.........', '.........'],
  ['....y....', '....y....', '....W....', '...yWy...', 'yyWWWWWyy', '...yWy...', '....W....', '....y....', '....y....'],
  ['W.......W', '.........', '..y...y..', '.........', '.........', '.........', '..y...y..', '.........', 'W.......W'],
];
const PX_SMOKE = [
  ['.........', '.........', '...ww....', '..wwww...', '..wwwww..', '...www...', '.........', '.........', '.........'],
  ['..ww.ww..', '.wwx.xww.', '.wx...xw.', '.........', '.........', '.wx...xw.', '.wwx.xww.', '..ww.ww..', '.........'],
  ['w.......w', '.........', '..w...w..', '.........', '.........', '.........', '..w...w..', '.........', 'w.......w'],
];
const PX_STAR = ['.y.', 'yWy', '.y.'];
const PX_DOT = ['...', '.W.', '...'];
const PX_LANTERN_FLY = ['..o..', '.ooo.', 'oyyyo', 'oyYyo', 'oYWYo', 'oyYyo', 'oyyyo', '.ooo.', '..y..'];
const PX_STAR_BIG = ['..y..', '.yWy.', 'yWWWy', '.yWy.', '..y..'];
const PX_BUSH = ['....oooooo....', '..ooGGgGGgoo..', '.oGgGGGGGggGo.', 'oGGGyGGGGgGGGo', 'oGgGGGGgGGGGgo', 'oGGGGgGGGGyGGo', '.oggGGGGGGggo.', '..oooooooooo..'];
const PX_SHADOW = ['..zzzzzz..', '.zzzzzzzz.', '..zzzzzz..'];

// ---- courtyard furniture (16 x 16) and decorations ----
const PX_CAULDRON = [
  '................', '......b....b....', '...b.....b......', '..oooooooooooo..', '.oiBBbBBBBBbBIo.', '.oiiIIIIIIIIIIo.',
  '..oiIIIIIIIIIo..', '.oiIIIIIIIIIIIo.', '.oiIIIIIIIIIIIo.', '.oiIIIIIIIIIIIo.', '.oiIIIIIIIIIIIo.', '..oiIIIIIIIIIo..',
  '...oIIIIIIIIo...', '...oIo....oIo...', '...oo......oo...', '................',
];
const PX_BOOKS = [
  '................', '........y.......', '.......yWy......', '.......oWo......', '.......oWo......', '..ooooooooooooo.',
  '..o111111111PPo.', '.oooooooooooooo.', '.oPP2222222222o.', '.ooooooooooooooo', '..o3333333333PPo', '..o3y333333y3PPo',
  '..o3333333333PPo', '..oooooooooooooo', '................', '................',
];
const PX_TRUNK = [
  '................', '................', '................', '................', '................', '................',
  '..oooooooooooo..', '.oLLbLLLLLLbLLo.', '.owwbwwwwwwbwwo.', '.ooooooYYoooooo.', '.owwbwwYYwwbwwo.', '.owwbwwwwwwbwwo.',
  '.owwbwwwwwwbwwo.', '.oddbddddddbddo.', '.oooooooooooooo.', '................',
];
const PX_ORB = [
  '................', '................', '......oooo......', '.....oWCCCo.....', '....oCWCCCCo....', '....oCCCCCCo....',
  '....oCCCCCdo....', '.....oCCCdo.....', '....oooooooo....', '....ogGGGGgo....', '.....oSSSSo.....', '..oooooooooooo..',
  '..oLLLLLLLLLLo..', '..oSSSSSSSSSSo..', '..oDDDDDDDDDDo..', '..oooooooooooo..',
];
const PX_LAMP = ['....o....', '...oIo...', '..ooooo..', '.oIIIIIo.', '.oyYYYyo.', '.oyYWYyo.', '.oyYYYyo.', '.ooooooo.']
  .concat(Array(15).fill('...oIo...'), ['..oIIIo..', '..ooooo..']);
const PX_SIGN = ['.ooooooooo.', 'oWWWWWWWWWo', 'oWWWWyWWWWo', 'oWWWyyyWWWo', 'oWWWWyWWWWo', 'oDDDDDDDDDo', '.ooooooooo.', '....oWo....',
  '....oWoooo.', '....oWo.ooo', '....oWo.oyo', '....oWo.oyo', '....oWo.ooo'].concat(Array(5).fill('....oWo....'), ['...oWWWo...', '...ooooo...']);
const PX_BANNERS = [
  ['ooooooo', 'oGGGGGo', 'oBBBBBo', 'oBBGBBo', 'oBGGGBo', 'oBBGBBo', 'oBBBBBo', 'oBBBBBo', 'oBBBBBo', 'oBBoBBo', 'oBo.oBo', 'oo...oo'],
  ['ooooooo', 'oGGGGGo', 'oBBBBBo', 'oBBGGBo', 'oBGBBBo', 'oBGBBBo', 'oBBGGBo', 'oBBBBBo', 'oBBBBBo', 'oBBoBBo', 'oBo.oBo', 'oo...oo'],
];
const PX_WALL_LANTERN = ['..o..', '.ooo.', 'oyYyo', 'oYWYo', 'oyYyo', '.ooo.', '..o..'];
const PX_WINDOW = ['.ooo.', 'oyyyo', 'oyYyo', 'oyyyo', 'oyyyo', 'ooooo'];

// ---- colours and painting ----
let PX_cache = null;

function PX_canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function PX_rgb(ctx, str) {
  ctx.fillStyle = str;
  const v = ctx.fillStyle;
  if (v[0] === '#') return [1, 3, 5].map(k => parseInt(v.slice(k, k + 2), 16));
  return v.match(/[\d.]+/g).slice(0, 3).map(Number);
}
function PX_mix(ctx, a, b, t) {
  const x = PX_rgb(ctx, a), y = PX_rgb(ctx, b);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`;
}

const PX_COLOR_NAMES = ['outline', 'white', 'sparkle', 'shadow', 'sky', 'sky-mid', 'sky-low', 'star', 'moon', 'stone', 'stone-dark',
  'stone-light', 'stone-deep', 'roof', 'banner', 'gold', 'gold-dark', 'lantern', 'glow', 'cobble', 'cobble-dark', 'cobble-light', 'walk',
  'walk-line', 'moss', 'lawn', 'lawn-dark', 'lawn-light', 'flower', 'hedge', 'hedge-dark', 'hedge-light', 'wood', 'wood-dark', 'wood-light',
  'iron', 'iron-light', 'brew', 'brew-dark', 'book-1', 'book-2', 'book-3', 'page', 'orb', 'orb-dark', 'puff', 'puff-dark', 'skin', 'blush',
  'mouth', 'hair', 'hair-light', 'robe', 'robe-light', 'shoe', 'owl', 'owl-light', 'cloak'];

function PX_readColors() {
  const css = getComputedStyle(document.documentElement);
  const get = n => css.getPropertyValue('--' + n).trim();
  const c = {};
  for (const n of PX_COLOR_NAMES) c[n] = get(n);
  c.trims = [c.cloak];
  for (let i = 1; i <= 6; i++) c.trims.push(get('trim-' + i));
  return c;
}

function PX_paint(ctx, rows, pal, x0 = 0, y0 = 0) {
  for (let y = 0; y < rows.length; y++) {
    const r = rows[y];
    for (let x = 0; x < r.length; x++) {
      const col = pal[r[x]];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x0 + x, y0 + y, 1, 1);
    }
  }
}
function PX_sprite(rows, pal) {
  const c = PX_canvas(rows[0].length, rows.length);
  PX_paint(c.getContext('2d'), rows, pal);
  return c;
}
function PX_flip(img) {
  const c = PX_canvas(img.width, img.height), x = c.getContext('2d');
  x.scale(-1, 1);
  x.drawImage(img, -img.width, 0);
  return c;
}
const PX_rect = (ctx, col, x, y, w, h) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };

// ---- students ----
function PX_overlay(base, rows, y0, flip) {
  const g = base.map(r => r.split(''));
  rows.forEach((r, y) => {
    const s = flip ? r.split('').reverse().join('') : r;
    for (let x = 0; x < s.length; x++) if (s[x] !== '.') g[y0 + y][x] = s[x];
  });
  return g.map(r => r.join(''));
}

function PX_walkSet(rows, feet, pal) {
  const stand = PX_sprite(rows, pal);
  return [PX_sprite(rows.slice(0, 17).concat([feet[0]]), pal), stand, PX_sprite(rows.slice(0, 17).concat([feet[1]]), pal), stand];
}

// Students 1..6 wear gear n in trim colour n; 7 is the digging game's hero (pointed hat, blue trim).
function PX_students(C, ctx) {
  const out = [null];
  for (let n = 1; n <= 7; n++) {
    const trim = C.trims[n === 7 ? 4 : n], gear = PX_GEAR[n === 7 ? 1 : n];
    const dark = PX_mix(ctx, trim, C.outline, 0.3), light = PX_mix(ctx, trim, C.white, 0.45);
    const pal = {
      o: C.outline, e: C.outline, h: C.hair, H: C['hair-light'], s: C.skin, b: C.blush, m: C.mouth, R: C.robe, r: C['robe-light'], f: C.shoe,
      c: trim, C: dark, L: light, y: C.gold, Y: C.sparkle, O: C.owl, W: C['owl-light'], k: C.outline,
    };
    const front = PX_overlay(PX_FRONT, gear.rows, gear.y, false);
    const back = PX_overlay(PX_BACK, gear.back || gear.rows, gear.y, !gear.back);
    const side = PX_overlay(PX_SIDE, gear.side || gear.rows, gear.y, false);
    const stand = PX_sprite(front, pal);
    const left = PX_walkSet(side, PX_FEET.side, pal);
    out.push({
      idle: [stand, PX_sprite(['.'.repeat(14)].concat(front.slice(0, 15), front.slice(16)), pal)],
      walk: {
        front: PX_walkSet(front, PX_FEET.front, pal), back: PX_walkSet(back, PX_FEET.front, pal),
        left, right: left.map(PX_flip), side: PX_sprite(side, pal),
      },
      dark, light,
    });
  }
  return out;
}

function PX_ellipse(w, h, ring, fill) {
  const rows = [];
  for (let y = 0; y < h; y++) {
    let r = '';
    for (let x = 0; x < w; x++) {
      const dx = (x + 0.5 - w / 2) / (w / 2), dy = (y + 0.5 - h / 2) / (h / 2), d = dx * dx + dy * dy;
      r += d > 1 ? '.' : d > 0.55 ? ring : fill;
    }
    rows.push(r);
  }
  return rows;
}


// The school owl, front view: body with big eyes, wings drawn beside it (up or down) for a two-frame flap.
const PX_OWL_BODY = ['oo....oo', 'oOooooOo', 'oOOOOOOo', 'oWWOOWWo', 'oWkOOkWo', 'oOOyyOOo', 'oOWOOWOo', 'oOOWWOOo', '.oOOOOo.', '..y..y..'];
const PX_OWL_WING = [['o...', 'oo..', 'oOo.', 'oOOo', '.oOO', '..oo'], ['..oo', '.oOO', 'oOOo', 'oOo.', 'oo..', 'o...']];

function PX_owl(C) {
  const pal = { o: C.outline, O: C.owl, W: C['owl-light'], k: C.outline, y: C.gold };
  const body = PX_sprite(PX_OWL_BODY, pal);
  return PX_OWL_WING.map((rows, k) => {
    const c = PX_canvas(16, 12), x = c.getContext('2d'), wing = PX_sprite(rows, pal);
    x.drawImage(body, 4, 1);
    x.drawImage(wing, 0, k ? 4 : 0);
    x.drawImage(PX_flip(wing), 12, k ? 4 : 0);
    return c;
  });
}

function PX_build() {
  const C = PX_readColors();
  const tmp = PX_canvas(1, 1).getContext('2d');
  const lit = { o: C.outline, y: C.lantern, Y: C.sparkle, W: C.white, I: C.iron };
  const star = c => PX_sprite(PX_STAR, { y: c, W: C.white });
  return {
    C, tmp, students: PX_students(C, tmp), owl: PX_owl(C),
    sparkle: PX_SPARKLE.map(r => PX_sprite(r, { y: C.gold, W: C.sparkle })),
    smoke: PX_SMOKE.map(r => PX_sprite(r, { w: C.puff, x: C['puff-dark'] })),
    marker: [star(C.gold), PX_sprite(PX_DOT, { W: C.sparkle })],
    stars: [C.gold, C.sparkle].concat(C.trims.slice(1)).map(star),
    bigStars: [C.gold, C.sparkle].concat(C.trims.slice(1)).map(c => PX_sprite(PX_STAR_BIG, { y: c, W: C.white })),
    bush: PX_sprite(PX_BUSH, { o: C.outline, G: C.hedge, g: C['hedge-dark'], y: C.lantern }),
    lanternFly: PX_sprite(PX_LANTERN_FLY, lit),
    shadow: PX_sprite(PX_SHADOW, { z: C.shadow }),
    furniture: {
      cauldron: PX_sprite(PX_CAULDRON, { o: C.outline, i: C['iron-light'], I: C.iron, B: C['brew-dark'], b: C.brew }),
      books: PX_sprite(PX_BOOKS, { o: C.outline, 1: C['book-1'], 2: C['book-2'], 3: C['book-3'], P: C.page, y: C.lantern, W: C.white }),
      trunk: PX_sprite(PX_TRUNK, { o: C.outline, L: C['wood-light'], w: C.wood, d: C['wood-dark'], b: C['gold-dark'], Y: C.gold }),
      orb: PX_sprite(PX_ORB, { o: C.outline, C: C.orb, d: C['orb-dark'], W: C.white, G: C.gold, g: C['gold-dark'], S: C.stone, L: C['stone-light'], D: C['stone-dark'] }),
      lamp: PX_sprite(PX_LAMP, lit),
      sign: PX_sprite(PX_SIGN, { o: C.outline, W: C.wood, D: C['wood-dark'], y: C.lantern }),
      banners: PX_BANNERS.map(r => PX_sprite(r, { o: C.outline, B: C.banner, G: C.moon })),
      wallLantern: PX_sprite(PX_WALL_LANTERN, lit),
      window: PX_sprite(PX_WINDOW, lit),
    },
  };
}
const PX_sprites = () => PX_cache || (PX_cache = PX_build());

// ---- static ground ----
const PX_hash = (a, b) => (Math.imul(a + 1, 73856093) ^ Math.imul(b + 7, 19349663)) >>> 0;

function PX_lawn(ctx, C, x0, y0, w, h) {
  PX_rect(ctx, C.lawn, x0, y0, w, h);
  for (let y = y0; y < y0 + h - 2; y += 5) {
    for (let x = x0; x < x0 + w - 4; x += 6) {
      const v = PX_hash(x, y) % 9;
      if (v > 2) continue;
      const tx = x + (PX_hash(y, x) % 3);
      if (v === 2) { if (PX_hash(x + 3, y) % 3 === 0) PX_rect(ctx, C.flower, tx + 1, y + 1, 1, 1); continue; }
      PX_rect(ctx, C['lawn-dark'], tx, y + 1, 1, 2);
      PX_rect(ctx, C['lawn-dark'], tx + 2, y, 1, 3);
      PX_rect(ctx, v ? C['lawn-dark'] : C['lawn-light'], tx + 4, y + 1, 1, 2);
    }
  }
}

// Paved walkway with joints (platform and the side column).
function PX_walk(ctx, C, x0, y0, w, h) {
  PX_rect(ctx, C.walk, x0, y0, w, h);
  for (let y = y0; y < y0 + h; y += 8) {
    PX_rect(ctx, C['walk-line'], x0, y, w, 1);
    for (let x = x0 + ((y / 8) & 1) * 6; x < x0 + w; x += 12) PX_rect(ctx, C['walk-line'], x, y, 1, Math.min(8, y0 + h - y));
  }
}

function PX_cobbles(ctx, C, x0, y0, w, h) {
  PX_rect(ctx, C.cobble, x0, y0, w, h);
  for (let y = y0, r = 0; y < y0 + h; y += 4, r++) {
    for (let x = x0 - (r & 1) * 3; x < x0 + w; x += 6) {
      const L = Math.max(x, x0), R = Math.min(x + 6, x0 + w);
      if (R <= L) continue;
      PX_rect(ctx, C['cobble-dark'], L, y + 3, R - L, 1);
      if (x + 5 < x0 + w && x + 5 >= x0) PX_rect(ctx, C['cobble-dark'], x + 5, y, 1, 3);
      if (x + 1 >= x0 && x + 3 <= x0 + w) PX_rect(ctx, C['cobble-light'], x + 1, y, 2, 1);
    }
  }
}

function PX_glow(ctx, C, cx, cy, r) {
  ctx.fillStyle = C.glow;
  ctx.fillRect(cx - r, cy - r + 2, 2 * r + 1, 2 * r - 3);
  ctx.fillRect(cx - r + 2, cy - r, 2 * r - 3, 2 * r + 1);
}

// Dusk sky and the school wall (crenellations, lit windows, banners, wall lanterns, a gate) in the band 0..top.
function PX_facade(ctx, S, W, top, gateX, stars) {
  const C = S.C, F = S.furniture, wallH = Math.min(top, 30), wy = top - wallH;
  PX_rect(ctx, C.sky, 0, 0, W, wy);
  if (wy > 0) {
    PX_rect(ctx, C['sky-mid'], 0, Math.max(0, wy - 14), W, Math.min(14, wy));
    PX_rect(ctx, C['sky-low'], 0, Math.max(0, wy - 6), W, Math.min(6, wy));
    for (let x = 0; x < W; x += 2) {
      if (wy >= 15) PX_rect(ctx, C.sky, x + ((wy >> 1) & 1), wy - 15, 1, 1);
      if (wy >= 7) PX_rect(ctx, C['sky-mid'], x + 1, wy - 7, 1, 1);
    }
  }
  // stars (twinkled per frame) and a crescent moon
  for (let y = 1; y < wy - 9; y += 3) {
    for (let x = 2; x < W - 2; x += 7) {
      const v = PX_hash(x, y) % 23;
      if (v > 1) continue;
      const sx = x + (PX_hash(y, x) % 5);
      PX_rect(ctx, v ? C['sky-low'] : C.star, sx, y, 1, 1);
      if (!v) stars.push(sx, y);
    }
  }
  if (wy >= 16) {
    const mx = W - 26, my = 3;
    PX_rect(ctx, C.moon, mx + 1, my, 4, 7);
    PX_rect(ctx, C.moon, mx, my + 1, 6, 5);
    PX_rect(ctx, C.sky, mx + 3, my, 4, 5);
    PX_rect(ctx, C.sky, mx + 4, my + 5, 2, 1);
  }
  // the school's skyline behind the wall: a hall with lit windows between two towers
  if (wy >= 18) {
    const hw = Math.min(Math.round(W * 0.36), 84), hh = Math.min(wy - 12, 34), hx = Math.round(gateX - hw / 2);
    PX_rect(ctx, C['stone-deep'], hx, wy - hh, hw, hh);
    for (let r = 0; r < 8; r++) PX_rect(ctx, C.roof, hx - 2 + 8 - r, wy - hh - 8 + r, hw + 4 - 2 * (8 - r), 1);
    for (let y = wy - hh + 4; y < wy - 5; y += 10) for (let x = hx + 5; x < hx + hw - 5; x += 9) PX_rect(ctx, C.lantern, x, y, 2, 3);
    for (const tx of [hx - 13, hx + hw + 1]) {
      const th = Math.min(wy - 6, hh + 14), top = wy - th;
      PX_rect(ctx, C['stone-deep'], tx, top, 12, th);
      for (let r = 0; r < 12; r++) { const half = Math.round(r * 0.55); PX_rect(ctx, C.roof, tx + 5 - half, top - 12 + r, 2 + 2 * half, 1); }
      PX_rect(ctx, C.gold, tx + 5, top - 14, 2, 2);
      PX_rect(ctx, C.lantern, tx + 5, top + 5, 2, 3);
    }
  }
  // the wall
  PX_rect(ctx, C.stone, 0, wy, W, wallH);
  for (let y = wy + 4, r = 0; y < top; y += 5, r++) {
    PX_rect(ctx, C['stone-dark'], 0, y, W, 1);
    for (let x = (r & 1) * 5; x < W; x += 10) {
      PX_rect(ctx, C['stone-dark'], x, y - 4, 1, 4);
      PX_rect(ctx, C['stone-light'], x + 1, y - 4, 3, 1);
    }
  }
  for (let x = -2; x < W; x += 10) {
    PX_rect(ctx, C.outline, x, wy - 5, 7, 1);
    PX_rect(ctx, C.stone, x, wy - 4, 7, 4);
    PX_rect(ctx, C['stone-light'], x, wy - 4, 7, 1);
    PX_rect(ctx, C['stone-dark'], x + 6, wy - 4, 1, 4);
  }
  PX_rect(ctx, C['stone-light'], 0, wy, W, 1);
  PX_rect(ctx, C['stone-deep'], 0, top - 2, W, 2);
  if (wallH >= 20) {
    const gw = 22, gh = Math.min(wallH - 3, 22), gx = Math.round(gateX - gw / 2), gy = top - gh;
    PX_rect(ctx, C['stone-light'], gx - 2, gy - 2, gw + 4, gh + 2);
    PX_rect(ctx, C.outline, gx - 1, gy - 1, gw + 2, gh + 1);
    PX_rect(ctx, C['wood-dark'], gx, gy + 2, gw, gh - 2);
    PX_rect(ctx, C['wood-dark'], gx + 3, gy, gw - 6, 2);
    for (let x = gx + 2; x < gx + gw; x += 4) PX_rect(ctx, C.wood, x, gy + 3, 2, gh - 3);
    PX_rect(ctx, C.outline, gx + gw / 2, gy, 1, gh);
    for (const yy of [gy + 6, gy + gh - 5]) PX_rect(ctx, C.iron, gx, yy, gw, 1);
    PX_rect(ctx, C.gold, gx + gw / 2 - 2, gy + gh / 2, 1, 2);
    PX_rect(ctx, C.gold, gx + gw / 2 + 2, gy + gh / 2, 1, 2);
  }
  for (let x = 14, k = 0; x < W - 6; x += 26, k++) {
    if (wallH >= 20 && Math.abs(x + 3 - gateX) < 20) continue;
    if (k % 2 === 0 && wallH >= 16) ctx.drawImage(F.banners[(k >> 1) & 1], x, wy + 1);
    else if (k % 2 === 1 && wallH >= 12) {
      PX_glow(ctx, C, x + 2, wy + 6, 5);
      ctx.drawImage(F.wallLantern, x, wy + 3);
      if (wallH >= 24) ctx.drawImage(F.window, x, wy + 13);
    }
  }
}

function PX_lampAt(ctx, S, x, y) {
  PX_glow(ctx, S.C, x + 4, y + 5, 6);
  ctx.drawImage(S.furniture.lamp, x, y);
}

const PX_BURST = (() => {
  const n = 40, a = new Float32Array(n * 4);
  let s = 12345;
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
  for (let i = 0; i < n; i++) {
    const ang = rnd() * Math.PI * 2, sp = 50 + rnd() * 90;
    a[i * 4] = Math.cos(ang) * sp; a[i * 4 + 1] = Math.sin(ang) * sp - 30; a[i * 4 + 2] = Math.floor(rnd() * 8); a[i * 4 + 3] = rnd() < 0.5 ? 1 : 0;
  }
  return a;
})();

function PX_person(ctx, S, img, X, Y) {
  ctx.drawImage(S.shadow, X - 5, Y + 4);
  ctx.drawImage(img, X - 7, Y - 12);
}

Object.assign(window, {
  PX_sprites, PX_canvas, PX_sprite, PX_paint, PX_flip, PX_rect, PX_mix, PX_rgb, PX_hash, PX_lawn, PX_cobbles, PX_walk, PX_glow,
  PX_facade, PX_lampAt, PX_person, PX_BURST, PX_ellipse,
});

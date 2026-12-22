// One long-running save: the seed regenerates the map, only the changes are stored (bit sets of changed and seen cells).
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const DW = node ? require('./dig-world.js') : root.DigWorld;
  const DS = node ? require('./dig-shop.js') : root.DigShop;
  const DR = node ? require('./dig-rules.js') : root.DigRules;
  const { T, W, H } = DW;
  const VERSION = 1;
  const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

  function packBits(has) {
    let out = '';
    for (let i = 0; i < W * H; i += 6) {
      let v = 0;
      for (let b = 0; b < 6; b++) if (i + b < W * H && has(i + b)) v |= 1 << b;
      out += ABC[v];
    }
    return out.replace(/A+$/, '');
  }
  function unpackBits(str, fn) {
    for (let c = 0; c < str.length; c++) {
      const v = ABC.indexOf(str[c]);
      if (v < 0) return false;
      for (let b = 0; b < 6; b++) if (v & (1 << b) && c * 6 + b < W * H) fn(c * 6 + b);
    }
    return true;
  }
  const packList = idx => idx.map((v, k) => (v - (k ? idx[k - 1] : 0)).toString(36)).join('.');
  function unpackList(str) {
    if (!str) return [];
    let acc = 0;
    return str.split('.').map(p => (acc += parseInt(p, 36)));
  }

  function serialize(s) {
    const diff = new Map(s.world.diff);
    for (const b of s.boulders) if (b.fall) diff.set(b.y * W + b.x, T.BOULDER);
    // sky cells have negative indexes: they are stored apart, as a list counted from the top of the sky
    const sky = [...diff.keys()].filter(i => i < 0).map(i => i + DW.SKY * W).sort((a, b) => a - b);
    // (cells that were wall are not stored: the gates under the boss rooms come back from the beaten bosses)
    for (const i of [...diff.keys()]) {
      const t = i < 0 ? T.WALL : DW.original(s.world, i % W, Math.floor(i / W));
      if (t === T.WALL || diff.get(i) === t) diff.delete(i);
    }
    const keys = [...diff.keys()].sort((a, b) => a - b);
    return {
      v: VERSION, seed: s.seed, x: s.x, y: s.y,
      light: Math.round(s.light * 100) / 100, health: Math.round(s.health * 100) / 100,
      load: s.load.slice(), silver: s.silver, earned: s.earned, up: { ...s.up }, items: { ...s.items },
      layers: s.layers, deepest: s.deepest, ticks: s.ticks, ended: s.ended,
      dug: packBits(i => diff.has(i)),
      lad: packList(keys.filter(i => diff.get(i) === T.LADDER)),
      bld: packList(keys.filter(i => diff.get(i) === T.BOULDER)),
      seen: packBits(i => s.seen[i] === 1),
      sky: packList(sky), skb: s.sky, high: s.high,
      q: s.quest, mined: s.mined.slice(), beat: s.beaten,
    };
  }

  const int = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : d);
  const num = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

  // A plain object (from storage) back into a playing state, or null when it is not a save.
  function deserialize(o) {
    if (!o || typeof o !== 'object' || o.v !== VERSION || typeof o.seed !== 'number') return null;
    const s = DR.create(o.seed >>> 0);
    for (const k of DS.UPGRADE_KEYS) s.up[k] = int(o.up && o.up[k], 0, DS.MAX_LEVEL, 0);
    for (const k of DS.ITEM_KEYS) s.items[k] = int(o.items && o.items[k], 0, DS.MAX_ITEMS, 0);
    const st = DS.stats(s.up);
    s.light = num(o.light, 0, st.lightMax, st.lightMax);
    s.health = num(o.health, 0, st.healthMax, st.healthMax);
    s.load = s.load.map((_, k) => int(Array.isArray(o.load) ? o.load[k] : 0, 0, 999, 0));
    s.silver = int(o.silver, 0, Number.MAX_SAFE_INTEGER, 0);
    s.earned = int(o.earned, 0, Number.MAX_SAFE_INTEGER, 0);
    s.layers = int(o.layers, 0, 255, 0);
    s.deepest = int(o.deepest, 0, H - 1, 0);
    s.ticks = int(o.ticks, 0, Number.MAX_SAFE_INTEGER, 0);
    s.ended = o.ended === true;
    const lad = new Set(unpackList(o.lad)), bld = new Set(unpackList(o.bld)), dug = [];
    const ok = unpackBits(typeof o.dug === 'string' ? o.dug : '', i => {
      const x = i % W, y = Math.floor(i / W);
      if (y < 1) return;
      const t = DW.original(s.world, x, y);
      if (t === T.BEDROCK || t === T.WALL) return;
      DW.setTile(s.world, x, y, lad.has(i) ? T.LADDER : bld.has(i) ? T.BOULDER : T.AIR);
      dug.push(i);
    }) && unpackBits(typeof o.seen === 'string' ? o.seen : '', i => { s.seen[i] = 1; });
    if (!ok) return null;
    for (const n of unpackList(typeof o.sky === 'string' ? o.sky : '')) {
      if (!(n >= 0 && n < DW.SKY * W)) continue;
      const y = Math.floor(n / W) - DW.SKY, x = n % W, t = DW.original(s.world, x, y);
      if (t !== T.AIR) DW.setTile(s.world, x, y, T.AIR);
    }
    s.sky = int(o.skb, 0, 15, 0);
    s.high = int(o.high, 0, DW.SKY, 0);
    s.quest = int(o.q, 0, DR.QUESTS.length, 0);
    s.mined = s.mined.map((_, k) => int(Array.isArray(o.mined) ? o.mined[k] : 0, 0, Number.MAX_SAFE_INTEGER, 0));
    // a save from before the bosses: the rooms it has already gone below count as cleared
    s.beaten = typeof o.beat === 'number' ? int(o.beat, 0, 15, 0) : DW.ARENAS.reduce((m, A, n) => (n < 3 && s.deepest > A.bottom ? m | (1 << n) : m), 0);
    for (let n = 0; n < 3; n++) if (s.beaten & (1 << n)) DR.openGate(s, n);
    s.x = int(o.x, 0, W - 1, DR.HOME_X);
    // a save made up in the sky comes back standing in the yard
    s.y = int(o.y, 0, H - 1, 0);
    if (!DR.passable(s, s.x, s.y)) { s.x = DR.HOME_X; s.y = 0; }
    DR.reveal(s);
    // boulders left hanging over air start to wobble again
    for (const i of dug) DR.wakeAbove(s, i % W, Math.floor(i / W));
    return s;
  }

  const size = o => JSON.stringify(o).length;

  // Shared-coin grants for new events: one id per layer (and one for the ending) per save; the layer bits in the save make
  // the events fire only once, and the ids let the coin module refuse a repeat within a session.
  function grantsFor(seed, events, CR) {
    const out = [];
    for (const e of events) {
      if (e.type === 'layer') out.push({ id: `digdeep-${seed}-layer-${e.n}`, amount: CR.reward('digdeep', { kind: 'layer' }), label: DW.LAYER_NAMES[e.n] + ' 도착' });
      else if (e.type === 'star' && e.first) out.push({ id: `digdeep-${seed}-ending`, amount: CR.reward('digdeep', { kind: 'ending' }), label: '별 수정을 찾음' });
    }
    return out;
  }

  const api = { VERSION, serialize, deserialize, size, grantsFor, packBits, unpackBits, packList, unpackList };
  if (node) module.exports = api;
  else root.DigSave = api;
})(typeof window !== 'undefined' ? window : globalThis);

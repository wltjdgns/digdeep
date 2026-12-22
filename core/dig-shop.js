// Prices, upgrade effects and the three surface buildings (selling, workshop, shelter). Money is 은화 (silver), not shared coins.
(function (root) {
  'use strict';
  const DW = typeof module !== 'undefined' && module.exports ? require('./dig-world.js') : root.DigWorld;

  const ORES = [
    { name: '반딧돌', value: 4 },
    { name: '분필돌', value: 9 },
    { name: '촛농 호박', value: 16 },
    { name: '이끼 옥', value: 28 },
    { name: '먹빛 마노', value: 45 },
    { name: '달빛 석영', value: 75 },
    { name: '서리 청옥', value: 120 },
    { name: '별가루 결정', value: 190 },
    { name: '노을 홍옥', value: 300 },
    { name: '불씨 심장석', value: 480 },
    // found in the clouds
    { name: '구름 진주', value: 12 },
    { name: '무지개 조각', value: 40 },
    { name: '별똥 조각', value: 110 },
    { name: '혜성 얼음', value: 320 },
  ];

  // level 0 is what the student starts with; prices[n - 1] buys level n
  const UPGRADES = {
    pick: { name: '곡괭이', prices: [60, 210, 550, 1380, 3220, 6900], dig: [1, 0.8, 0.66, 0.55, 0.47, 0.41, 0.36] },
    lantern: { name: '램프', prices: [50, 170, 460, 1150, 2640, 5750], light: [190, 230, 280, 340, 410, 490, 580], radius: [3, 4, 4, 5, 5, 6, 6] },
    bag: { name: '가방', prices: [45, 150, 390, 1040, 2420, 5290], cap: [22, 26, 31, 37, 44, 52, 62] },
    cloak: { name: '보호복', prices: [50, 180, 460, 1210, 2760, 5980], health: [100, 125, 150, 180, 215, 255, 300], safe: [4, 5, 6, 7, 8, 10, 12] },
    charm: { name: '분사 배낭', prices: [50, 170, 440, 1150, 2640, 5750], drain: [2, 1.6, 1.3, 1, 0.8, 0.6, 0.45], ticks: [10, 9, 9, 8, 7, 7, 6], boost: [8, 10, 12, 15, 18, 21, 25], ceil: [44, 62, 80, 98, 116, 134, 150] },
  };
  const UPGRADE_KEYS = ['pick', 'lantern', 'bag', 'cloak', 'charm'];
  const MAX_LEVEL = 6;
  const ITEMS = {
    scroll: { name: '귀환 신호탄', price: 120 },
    fire: { name: '폭약', price: 90 },
    ladder: { name: '사다리', price: 30 },
  };
  const ITEM_KEYS = ['scroll', 'fire', 'ladder'];
  // silver from a sealed lode by layer, and from comet ice by sky band (none in the two lower bands)
  const VEIN_VALUE = [300, 450, 650, 900, 1200, 1600, 2100, 2700], ICE_VALUE = [0, 0, 800, 1500];
  const MAX_ITEMS = 5;
  // consumables cost their base price in the first scenario, twice that in the second, and so on
  const itemPrice = (s, key) => ITEMS[key].price * (1 + Math.min(3, Math.floor((s.quest || 0) / 5)));

  const freshUpgrades = () => ({ pick: 0, lantern: 0, bag: 0, cloak: 0, charm: 0 });
  const freshItems = () => ({ scroll: 0, fire: 0, ladder: 0 });

  const statCache = new Map();
  function stats(up) {
    const key = (((up.pick * 7 + up.lantern) * 7 + up.bag) * 7 + up.cloak) * 7 + up.charm;
    let v = statCache.get(key);
    if (!v) statCache.set(key, (v = Object.freeze(computeStats(up))));
    return v;
  }
  function computeStats(up) {
    const U = UPGRADES;
    return {
      pick: up.pick, dig: U.pick.dig[up.pick], lightMax: U.lantern.light[up.lantern], radius: U.lantern.radius[up.lantern],
      bagCap: U.bag.cap[up.bag], healthMax: U.cloak.health[up.cloak], safeFall: U.cloak.safe[up.cloak],
      levDrain: U.charm.drain[up.charm], levTicks: U.charm.ticks[up.charm],
      // upward push: gain per tick and top speed (tiles per tick); a hard landing costs fallDmg health
      thrust: U.charm.boost[up.charm] * 0.00043, riseMax: U.charm.boost[up.charm] * 0.0143, fallDmg: 28 - 2 * U.cloak.safe[up.cloak],
      // how high the pack still pushes (tiles above the yard)
      ceiling: U.charm.ceil[up.charm],
    };
  }

  const chestBonus = L => Math.round(25 * Math.pow(1.85, Math.max(0, L)));
  const bookBonus = L => 6 * chestBonus(L);
  const loadCount = load => load.reduce((a, b) => a + b, 0);
  const loadValue = load => load.reduce((a, n, k) => a + n * ORES[k].value, 0);
  const upgradePrice = (s, key) => (s.up[key] >= MAX_LEVEL ? null : UPGRADES[key].prices[s.up[key]]);

  // Each returns what happened and changes s only when it succeeds.
  function sell(s) {
    const value = loadValue(s.load), count = loadCount(s.load);
    if (!count) return { count: 0, value: 0 };
    s.silver += value;
    s.earned += value;
    s.load = s.load.map(() => 0);
    return { count, value };
  }

  function buyUpgrade(s, key) {
    const price = upgradePrice(s, key);
    if (price === null || s.silver < price) return false;
    const before = stats(s.up);
    s.silver -= price;
    s.up = { ...s.up, [key]: s.up[key] + 1 };
    const after = stats(s.up);
    // a bigger lantern or cloak comes filled by the extra amount
    s.light += after.lightMax - before.lightMax;
    s.health += after.healthMax - before.healthMax;
    return true;
  }

  function buyItem(s, key) {
    const it = ITEMS[key];
    if (!it || s.items[key] >= MAX_ITEMS || s.silver < itemPrice(s, key)) return false;
    s.silver -= itemPrice(s, key);
    s.items = { ...s.items, [key]: s.items[key] + 1 };
    return true;
  }

  function restFee(s) {
    const st = stats(s.up);
    return Math.ceil(Math.max(0, st.lightMax - s.light) * 0.1 + Math.max(0, st.healthMax - s.health) * 0.2);
  }
  const AID_SHARE = 0.3;
  // hub coins change into silver at the crystal shop, one way
  const COIN_SILVER = 10;
  function addCoinSilver(s, coins) { s.silver += coins * COIN_SILVER; }
  function restFull(s) {
    const st = stats(s.up);
    s.light = st.lightMax;
    s.health = st.healthMax;
  }
  // Light and health to full for silver. Without enough silver nothing happens (short: true): the shelter then takes
  // hub coins instead (restFull after the coins are spent), or gives first aid.
  function rest(s) {
    const fee = restFee(s);
    if (!fee) return { fee: 0, paid: 0 };
    if (s.silver < fee) return { fee, paid: 0, short: true };
    s.silver -= fee;
    restFull(s);
    return { fee, paid: fee };
  }
  // First aid, free: light and health up to 30% when they are below it, so a broke student can still go and dig.
  function aid(s) {
    const st = stats(s.up), light = Math.max(s.light, st.lightMax * AID_SHARE), health = Math.max(s.health, st.healthMax * AID_SHARE);
    if (light === s.light && health === s.health) return false;
    s.light = light;
    s.health = health;
    return true;
  }

  const api = {
    ORES, UPGRADES, UPGRADE_KEYS, MAX_LEVEL, ITEMS, ITEM_KEYS, MAX_ITEMS, freshUpgrades, freshItems, stats,
    chestBonus, bookBonus, loadCount, loadValue, VEIN_VALUE, ICE_VALUE, upgradePrice, itemPrice, sell, buyUpgrade, buyItem, restFee, rest, restFull, aid, AID_SHARE, COIN_SILVER, addCoinSilver, REQ: DW.REQ,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DigShop = api;
})(typeof window !== 'undefined' ? window : globalThis);

// The game screen: the rAF loop around DigRules, the HUD, the buildings' dialogs, saving, shared-coin grants and helps.
const GS_AUTOSAVE_MS = 20000;
const GS_TOAST_MS = 2400;
const GS_HUD_MS = 120;
// rest: a full rest at the shelter paid in hub coins when silver is short
const GS_PRICES = { owl: CoinRules.price('digdeep', 'owl'), light: CoinRules.price('digdeep', 'light'), rest: 12 };
const GS_DOORS = { shop: '수정 상점', workshop: '도구 공방', shelter: '쉼터' };
const GS_BLOCK = { hard: '너무 단단해서 부술 수 없어요', pick: '더 좋은 곡괭이가 있어야 부술 수 있어요', guard: '별 지킴이를 물리쳐야 가져갈 수 있어요', blast: '곡괭이로는 못 깹니다. 폭약을 터뜨려야 해요', full: '가방이 가득 찼어요. 올라가서 팔아요' };
const GS_RESCUE = { light: '램프가 꺼져 익룡 친구가 마당으로 데려왔어요', health: '많이 다쳐서 익룡 친구가 마당으로 데려왔어요', owl: '익룡 친구가 마당으로 데려다주었어요', scroll: '신호탄을 쏘고 마당으로 돌아왔어요' };

const GS_button = {
  minHeight: 44, minWidth: 44, padding: '0 14px', borderRadius: 12, border: '1px solid var(--hairline)', background: 'var(--paper-warm)',
  color: 'var(--ink)', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 15, cursor: 'pointer',
  touchAction: 'manipulation', userSelect: 'none', boxSizing: 'border-box', whiteSpace: 'nowrap',
};
const GS_hudText = { color: 'var(--hud-ink)', fontSize: 13, fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' };

function GS_Meter({ id, label, value, max, color, text }) {
  const u = Math.max(0, Math.min(1, value / max));
  return (
    <div data-meter={id} style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0, flex: '1 1 92px' }}>
      <span style={{ ...GS_hudText, fontWeight: 600 }}>{label}</span>
      <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(value)}
        style={{ position: 'relative', flex: 1, minWidth: 40, height: 10, borderRadius: 5, background: 'var(--bar-track)', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${u * 100}%`, background: color }} />
      </div>
      <span style={{ ...GS_hudText, minWidth: 30, textAlign: 'right' }}>{text}</span>
    </div>
  );
}

const GS_BOSS = ['굴착 두더지', '폭풍 드론', '용암 벌레', '별 지킴이'];
const GS_SCENARIO = ['시나리오 1', '시나리오 2', '시나리오 3', '최종 시나리오'];
// the current quest in words, or null when all sixteen are done
function GS_quest(s) {
  const q = DigRules.QUESTS[s.quest];
  if (!q) return null;
  const p = DigRules.questProgress(s);
  const text = q.k === 'depth' ? `지하 ${q.n} m까지 내려가기`
    : q.k === 'ore' ? `${DigShop.ORES[q.kind].name} ${q.n}개 캐기${q.kind >= DigWorld.SKY_ORE ? ' (하늘의 구름 속)' : ''}`
      : q.k === 'up' ? `${DigShop.UPGRADES[q.key].name} ${q.n}단계로 고치기`
        : `${GS_BOSS[q.n]} 물리치기 (지하 ${DigWorld.ARENAS[q.n].top} m의 방)`;
  return { title: `${GS_SCENARIO[Math.min(3, Math.floor(s.quest / 5))]} · 임무 ${s.quest + 1}/${DigRules.QUESTS.length}`, text, prog: q.k === 'boss' ? '' : `${p.have}/${p.need}` };
}

function GS_place(s) {
  if (s.y < 0) return `${DigWorld.skyBand(s.y) < 0 ? '하늘' : DigWorld.SKY_NAMES[DigWorld.skyBand(s.y)]} · 높이 ${-s.y} m`;
  if (s.y < 1) return '별빛 마당';
  return `${DigWorld.LAYER_NAMES[DigWorld.layerOf(s.y)]} · 지하 ${s.y} m`;
}

// Puts the student just below the top rock band of layer L (harness only).
function GS_jump(s, L) {
  const DW = DigWorld, x = DW.safeCol(s.seed, L), y = DW.layerTop(L) + 3;
  DW.setTile(s.world, x, y, DW.T.AIR);
  s.up = { ...s.up, pick: Math.max(s.up.pick, DW.REQ[L]) };
  Object.assign(s, { x, y, act: null, fall: 0, tap: null, boulders: [] });
  s.deepest = Math.max(s.deepest, y);
  DigRules.reveal(s);
}

function GameScreen({ initial, onQuit }) {
  const simRef = React.useRef(initial);
  const apiRef = React.useRef(null);
  const heldRef = React.useRef({ keys: {}, pad: {} });
  const [, setFrame] = React.useState(0);
  const [dialog, setDialog] = React.useState(null);
  const dialogRef = React.useRef(null);
  dialogRef.current = dialog;
  const [toasts, setToasts] = React.useState([]);
  const [sold, setSold] = React.useState(null);
  const [rested, setRested] = React.useState(null);
  const [endCoins, setEndCoins] = React.useState(null);
  const [spending, setSpending] = React.useState(false);
  const spendingRef = React.useRef(false);
  const mountedRef = React.useRef(true);
  const [coarse] = React.useState(() => !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || navigator.maxTouchPoints > 0 || !!window.__digPad);
  const coins = useCoins();
  const s = simRef.current;

  const toast = (text, tone) => {
    const id = Math.random();
    setToasts(t => [...t.slice(-2), { id, text, tone }]);
    setTimeout(() => mountedRef.current && setToasts(t => t.filter(x => x.id !== id)), GS_TOAST_MS);
  };
  const save = () => ProgressStore.put(DigSave.serialize(simRef.current));

  const grant = g => grantCoins(g.id, g.label, earnCoins(g.amount, g.id)).then(r => {
    if (!mountedRef.current) return r;
    const line = r.lines.find(l => l[0] === g.label);
    if (line) toast(`${g.label}: 코인 +${line[1]}`, 'coin');
    return r;
  });

  const handle = events => {
    const sim = simRef.current;
    for (const e of events) {
      if (e.type === 'layer') toast(`${DigWorld.LAYER_NAMES[e.n]}에 들어왔어요`);
      else if (e.type === 'surface') save();
      else if (e.type === 'rescue') {
        const lost = e.lost.reduce((a, b) => a + b, 0);
        toast(GS_RESCUE[e.cause] + (lost ? ` · 수정 ${lost}개를 잃었어요` : ''), e.keep ? null : 'bad');
        if (!e.keep) toast('쉼터에서 빛과 체력을 채우고 가요');
      } else if (GS_BLOCK[e.type]) toast(GS_BLOCK[e.type]);
      else if (e.type === 'vein') toast(`${e.sky ? '혜성 얼음' : '봉인된 원석'}을 깨뜨려 은화 ${DD_num(e.value)}`, 'coin');
      else if (e.type === 'chest') toast(`오래된 상자에서 은화 ${DD_num(e.value)}`);
      else if (e.type === 'book') toast(`오래된 설계도를 찾아 은화 ${DD_num(e.value)}`);
      else if (e.type === 'gas') toast('가스가 새어 나와 램프가 흐려졌어요', 'bad');
      else if (e.type === 'water') toast('물이 쏟아져 밀려났어요', 'bad');
      else if (e.type === 'skydown') toast('구름은 위에서 못 팝니다. 아래나 옆에서 날아가 부딪히면 바람으로 뚫려요');
      else if (e.type === 'sky') toast(`${DigWorld.SKY_NAMES[e.n]}에 올라왔어요`);
      else if (e.type === 'thin') toast('공기가 희박해 더 못 올라가요. 분사 배낭을 고치면 더 높이 갑니다');
      else if (e.type === 'storm') toast('번개 구름에 감전됐어요', 'bad');
      else if (e.type === 'crush') toast('바위에 맞았어요', 'bad');
      else if (e.type === 'lost') toast(GS_BLOCK.full);
      else if (e.type === 'star' && e.first) { setDialog('ending'); save(); }
      else if (e.type === 'quest') {
        const next = GS_quest(sim);
        toast(`임무 ${e.n + 1} 완료${e.pay ? ` · 은화 +${DD_num(e.pay)}` : ''}`, 'coin');
        if (next) toast(`다음 임무: ${next.text}`);
        save();
      } else if (e.type === 'sealed') toast(`${GS_BOSS[e.n]}: 앞의 임무를 끝내야 깨어납니다`);
      else if (e.type === 'boss') toast(`${GS_BOSS[e.n]} 등장! 곡괭이와 폭약으로 싸우세요`, 'bad');
      else if (e.type === 'bossdown') toast(`${GS_BOSS[e.n]} 격파! ${e.n < 3 ? '아래로 가는 문이 열렸어요' : '별 수정을 가져가세요'}`, 'coin');
    }
    for (const g of DigSave.grantsFor(sim.seed, events, CoinRules)) {
      const p = grant(g);
      if (g.id.endsWith('-ending')) p.then(r => mountedRef.current && setEndCoins(r.lines.length ? r.lines.map(l => `${l[0]}: 코인 +${l[1]}`).join(' · ') : r.error ? '코인을 받지 못했어요' : null));
    }
  };
  const handleRef = React.useRef(handle);
  handleRef.current = handle;

  const openDoor = () => {
    const door = DigRules.doorAt(simRef.current);
    if (door && !dialogRef.current) { setSold(null); setRested(null); setDialog(door); }
    return !!door;
  };
  const onPress = dir => {
    if (dialogRef.current) return;
    if (dir === 'up') openDoor();
  };
  DK_useKeys(heldRef, onPress, !dialog);

  // the loop: fixed-tick simulation, paused while hidden, in a dialog, or while the owl carries the student
  React.useEffect(() => {
    mountedRef.current = true;
    let raf = 0, last = null, lastHud = 0;
    const input = { left: false, right: false, up: false, down: false };
    const frame = now => {
      raf = requestAnimationFrame(frame);
      const api = apiRef.current, sim = simRef.current;
      if (!api) return;
      const dt = last === null ? 0 : Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!document.hidden && !dialogRef.current && !api.busy(now) && !window.__digFreeze) {
        const k = heldRef.current.keys, p = heldRef.current.pad;
        for (const d in input) input[d] = !!(k[d] || p[d]);
        DigRules.step(sim, window.__digInput || input, dt);
      }
      if (sim.events.length) {
        const evs = sim.events.splice(0);
        api.events(evs, now);
        handleRef.current(evs);
      }
      api.frame(sim, now);
      if (now - lastHud >= GS_HUD_MS) { lastHud = now; setFrame(f => f + 1); }
    };
    raf = requestAnimationFrame(frame);
    const autosave = setInterval(save, GS_AUTOSAVE_MS);
    const leave = () => { save(); ProgressStore.flush(); };
    const vis = () => { if (document.hidden) leave(); };
    window.addEventListener('pagehide', leave);
    document.addEventListener('visibilitychange', vis);
    if (window.__digHarness) {
      Object.assign(window, {
        __sim: () => simRef.current,
        __model: () => apiRef.current && apiRef.current.model,
        __view: () => apiRef.current,
        __jump: L => GS_jump(simRef.current, L),
        __vault: () => {
          const sim = simRef.current, V = DigWorld.VAULT;
          GS_jump(sim, 7);
          for (let y = V.star[1] - 1; y <= V.star[1]; y++) DigWorld.setTile(sim.world, V.star[0] + 1, y, DigWorld.T.AIR);
          Object.assign(sim, { x: V.star[0] + 1, y: V.star[1], face: 'left' });
          sim.deepest = Math.max(sim.deepest, sim.y);
          DigRules.reveal(sim);
        },
      });
    }
    return () => {
      mountedRef.current = false;
      cancelAnimationFrame(raf);
      clearInterval(autosave);
      window.removeEventListener('pagehide', leave);
      document.removeEventListener('visibilitychange', vis);
      leave();
    };
  }, []);

  // tapping a tile next to the student digs (or walks) that way; tapping a building at its door goes in
  const onAreaDown = e => {
    const api = apiRef.current, sim = simRef.current;
    if (!api || dialogRef.current || e.button > 0) return;
    const at = api.tileAt(e.clientX, e.clientY);
    if (!at) return;
    const [tx, ty] = at, dx = tx - sim.x, dy = ty - sim.y;
    if (sim.y === 0 && ty < 0) {
      const key = Object.keys(DT_DOORS).find(k => Math.abs(tx - DT_DOORS[k]) <= 2);
      if (key && !openDoor()) toast(`${GS_DOORS[key]} 문 앞까지 걸어가세요`);
      return;
    }
    if (Math.abs(dx) + Math.abs(dy) !== 1 || dy < 0) return;
    DigRules.tap(sim, dx < 0 ? 'left' : dx > 0 ? 'right' : 'down');
  };

  // Spend first, then apply; if the help no longer applies (or the screen is gone), the coins go back.
  const help = async item => {
    if (spendingRef.current) return;
    spendingRef.current = true;
    setSpending(true);
    const price = GS_PRICES[item];
    try {
      const { value: paid, ok } = await coinStatus(Coins.spend(price, 'digdeep-' + item));
      if (!paid) { if (mountedRef.current) toast(ok ? '코인이 모자라요' : '코인을 쓰지 못했습니다. 잠시 후 다시 시도해 주세요.', 'bad'); return; }
      const sim = simRef.current;
      const done = mountedRef.current && (item === 'owl' ? DigRules.callOwl(sim) : item === 'rest' ? (DigShop.restFee(sim) > 0 && (DigShop.restFull(sim), true)) : DigRules.refillLight(sim));
      if (!done) Coins.earn(price, 'digdeep-refund');
      else if (item === 'light') toast('램프를 가득 채웠어요');
      else if (item === 'rest') { setRested({ coins: price }); save(); }
    } finally {
      spendingRef.current = false;
      if (mountedRef.current) setSpending(false);
    }
  };
  const use = fn => () => { if (fn(simRef.current)) setFrame(f => f + 1); };

  const sell = () => {
    const sim = simRef.current, r = DigShop.sell(sim);
    if (!r.count) return;
    setSold({ ...r, daily: 0 });
    save();
    grantCoins('digdeep-sale-' + CoinRules.kstDay(Date.now()), '오늘의 첫 판매', claimDailyCoins).then(g => {
      const line = g.lines.find(l => l[0] === '오늘의 첫 판매');
      if (line && mountedRef.current) setSold(x => (x ? { ...x, daily: line[1] } : x));
    });
  };
  const buy = key => { if (DigShop.buyUpgrade(simRef.current, key)) { save(); setFrame(f => f + 1); } };
  const buyItem = key => { if (DigShop.buyItem(simRef.current, key)) { save(); setFrame(f => f + 1); } };
  // hub coins into silver: the coins are spent first, then the silver is added
  const exchange = async n => {
    if (spendingRef.current) return;
    spendingRef.current = true;
    setSpending(true);
    try {
      const { value: paid, ok } = await coinStatus(Coins.spend(n, 'digdeep-silver'));
      if (!paid) { if (mountedRef.current) toast(ok ? '코인이 모자라요' : '코인을 쓰지 못했습니다. 잠시 후 다시 시도해 주세요.', 'bad'); return; }
      if (!mountedRef.current) { Coins.earn(n, 'digdeep-refund'); return; }
      DigShop.addCoinSilver(simRef.current, n);
      toast(`코인 ${n}개를 은화 ${DD_num(n * DigShop.COIN_SILVER)}로 바꿨어요`, 'coin');
      save();
      setFrame(f => f + 1);
    } finally {
      spendingRef.current = false;
      if (mountedRef.current) setSpending(false);
    }
  };
  const rest = () => { const r = DigShop.rest(simRef.current); if (r.paid) { setRested(r); save(); } };
  const aid = () => { if (DigShop.aid(simRef.current)) { setRested({ aid: true }); save(); } };
  const close = () => setDialog(null);
  const quit = () => { save(); ProgressStore.flush(); onQuit && onQuit(); };

  const st = DigRules.stats(s), count = DigShop.loadCount(s.load), under = s.y >= 1, away = s.y !== 0, door = DigRules.doorAt(s);
  const lowLight = s.light < st.lightMax * 0.25, quest = GS_quest(s), boss = s.boss;

  return (
    <div data-game style={{ position: 'relative', height: '100%', overflow: 'hidden', background: 'var(--night)', fontFamily: 'var(--font-body)', touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}>
      <div data-game-area onPointerDown={onAreaDown} style={{ position: 'absolute', inset: 0 }}>
        <DigCanvas apiRef={apiRef} width="100%" height="100%" />
      </div>

      <div data-hud style={{
        position: 'absolute', left: 6, right: 6, top: 6, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 12px',
        padding: '6px 8px', borderRadius: 12, background: 'var(--hud-bg)', border: '1px solid var(--hud-line)', boxSizing: 'border-box', pointerEvents: 'none',
      }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', flex: '10 1 300px', minWidth: 0 }}>
          <GS_Meter id="light" label="빛" value={s.light} max={st.lightMax} color={lowLight ? 'var(--bar-low)' : 'var(--bar-light)'} text={Math.ceil(s.light)} />
          <GS_Meter id="health" label="체력" value={s.health} max={st.healthMax} color="var(--bar-health)" text={Math.ceil(s.health)} />
          <GS_Meter id="bag" label="가방" value={count} max={st.bagCap} color="var(--bar-bag)" text={`${count}/${st.bagCap}`} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: '1 1 auto', justifyContent: 'flex-end', minWidth: 0, pointerEvents: 'auto' }}>
          <span data-hud="place" style={{ ...GS_hudText, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{GS_place(s)}</span>
          <span data-hud="silver" style={GS_hudText}>은화 {DD_num(s.silver)}</span>
          <CoinPill />
          <button data-quit onClick={quit} style={{ ...GS_button, minHeight: 44, padding: '0 10px', fontSize: 14 }}>나가기</button>
        </div>
        {boss ? (
          <div data-hud="boss" style={{ flex: '1 1 100%', display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <span style={{ ...GS_hudText, color: 'var(--danger)' }}>{GS_BOSS[boss.n]}</span>
            <div style={{ flex: 1, height: 10, borderRadius: 5, background: 'var(--bar-track)', overflow: 'hidden' }}>
              <div style={{ width: `${Math.max(0, (boss.hp / boss.max) * 100)}%`, height: '100%', background: 'var(--danger)' }} />
            </div>
            <span style={GS_hudText}>{Math.max(0, Math.ceil(boss.hp))}</span>
          </div>
        ) : quest && (
          <div data-hud="quest" style={{ flex: '1 1 100%', display: 'flex', gap: 8, minWidth: 0, ...GS_hudText, fontWeight: 600 }}>
            <span style={{ color: 'var(--coin)', flexShrink: 0 }}>{quest.title}</span>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{quest.text}</span>
            <span style={{ flexShrink: 0 }}>{quest.prog}</span>
          </div>
        )}
      </div>

      {toasts.length > 0 && (
        <div data-toasts aria-live="polite" style={{ position: 'absolute', left: 0, right: 0, top: '22%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '0 12px', pointerEvents: 'none' }}>
          {toasts.map(t => (
            <p key={t.id} style={{
              margin: 0, padding: '6px 12px', borderRadius: 12, fontSize: 14, fontWeight: 700, textAlign: 'center',
              background: t.tone === 'bad' ? 'var(--danger)' : 'var(--hud-bg)', color: t.tone === 'bad' ? 'var(--accent-ink)' : 'var(--hud-ink)',
              border: `1px solid ${t.tone === 'coin' ? 'var(--coin)' : 'var(--hud-line)'}`,
            }}>{t.text}</p>
          ))}
        </div>
      )}

      {coarse && <DK_Pad heldRef={heldRef} onPress={onPress} />}

      <div data-actions style={{
        position: 'absolute', right: 10, bottom: 10, display: 'flex', flexDirection: 'column', flexWrap: 'wrap-reverse', alignContent: 'flex-end',
        justifyContent: 'flex-end', gap: 6, maxHeight: 'calc(100% - 110px)',
      }}>
        {door && <DK_Action id="enter" label={`${GS_DOORS[door]} 들어가기`} count="" onClick={openDoor} />}
        {away && <DK_Action id="scroll" label="신호탄" count={s.items.scroll} disabled={!s.items.scroll} onClick={use(DigRules.useScroll)} />}
        {away && <DK_Action id="fire" label="폭약" count={s.items.fire} disabled={!s.items.fire} onClick={use(DigRules.useFire)} />}
        {under && <DK_Action id="ladder" label="사다리" count={s.items.ladder} disabled={!s.items.ladder || DigRules.tileAt(s, s.x, s.y) !== DigWorld.T.AIR} onClick={use(DigRules.placeLadder)} />}
        {away && <DK_Action id="light" label="램프 채우기" coin={GS_PRICES.light} disabled={spending || coins < GS_PRICES.light || s.light >= st.lightMax} onClick={() => help('light')} />}
        {away && <DK_Action id="owl" label="익룡 부르기" coin={GS_PRICES.owl} disabled={spending || coins < GS_PRICES.owl} onClick={() => help('owl')} />}
      </div>

      {dialog === 'shop' && <DD_Shop s={s} onSell={sell} onExchange={exchange} coins={coins} busy={spending} onClose={close} last={sold} />}
      {dialog === 'workshop' && <DD_Workshop s={s} onBuy={buy} onBuyItem={buyItem} onClose={close} />}
      {dialog === 'shelter' && <DD_Shelter s={s} onRest={rest} onCoins={() => help('rest')} onAid={aid} coins={coins} coinPrice={GS_PRICES.rest} busy={spending} onClose={close} last={rested} />}
      {dialog === 'ending' && <DD_Ending s={s} coins={endCoins} onClose={close} />}
    </div>
  );
}

Object.assign(window, { GameScreen, GS_button });

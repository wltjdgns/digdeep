// The three buildings on the courtyard and the ending card. They read the live game state and call back to change it.
const DD_card = { background: 'var(--paper-warm)', border: '1px solid var(--hairline)', borderRadius: 16 };
const DD_row = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: 15, color: 'var(--ink)' };
const DD_mute = { fontSize: 13, color: 'var(--ink-mute)' };
const DD_num = v => Math.floor(v).toLocaleString('ko-KR');

function DD_Frame({ title, sub, onClose, children, name }) {
  return (
    <div data-dialog={name} role="dialog" aria-modal="true" aria-label={title} onPointerDown={e => e.stopPropagation()} style={{
      position: 'absolute', inset: 0, zIndex: 20, background: 'var(--hub-backdrop)', display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: 12, boxSizing: 'border-box', touchAction: 'auto',
    }}>
      <div style={{ ...DD_card, width: 'min(420px, 100%)', maxHeight: '100%', overflowY: 'auto', padding: '14px 16px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 10, fontFamily: 'var(--font-body)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 21, fontWeight: 700, color: 'var(--ink)' }}>{title}</h2>
            {sub && <p style={{ ...DD_mute, margin: '2px 0 0' }}>{sub}</p>}
          </div>
          <button data-close onClick={onClose} style={{ ...GS_button, flexShrink: 0 }}>닫기</button>
        </div>
        {children}
      </div>
    </div>
  );
}

const DD_Silver = ({ value }) => (
  <span data-silver style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'var(--ink)' }}>
    <span style={{ width: 11, height: 11, borderRadius: '50%', background: 'var(--stone-light)', border: '1px solid var(--stone-dark)' }} />
    은화 {DD_num(value)}
  </span>
);

function DD_Shop({ s, onSell, onExchange, coins, busy, onClose, last }) {
  const load = s.load, total = DigShop.loadValue(load), count = DigShop.loadCount(load);
  const deepest = Math.max(0, DigWorld.layerOf(s.deepest));
  const known = new Set();
  for (let L = 0; L <= deepest; L++) for (const [k] of DigWorld.GEN[L].kinds) known.add(k);
  return (
    <DD_Frame name="shop" title="수정 상점" sub="캐 온 수정을 모두 은화로 바꿔 줍니다" onClose={onClose}>
      <div style={{ ...DD_row }}><span>가진 은화</span><DD_Silver value={s.silver} /></div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {count === 0 && <p style={{ ...DD_mute, margin: 0 }}>가방이 비어 있어요.</p>}
        {load.map((n, k) => n > 0 && (
          <div key={k} data-ore-line style={DD_row}>
            <span>{DigShop.ORES[k].name} × {n}</span><span style={{ fontVariantNumeric: 'tabular-nums' }}>{DD_num(n * DigShop.ORES[k].value)}</span>
          </div>
        ))}
      </div>
      <PrimaryButton onClick={onSell} disabled={count === 0}>{count ? `모두 팔기 (+${DD_num(total)} 은화)` : '팔 수정이 없어요'}</PrimaryButton>
      {last && <p data-sold style={{ ...DD_mute, margin: 0, textAlign: 'center', color: 'var(--good)' }}>수정 {last.count}개를 은화 {DD_num(last.value)}에 팔았어요{last.daily ? ` · 오늘의 첫 판매 코인 +${last.daily}` : ''}</p>}
      <div data-exchange style={{ borderTop: '1px solid var(--hairline)', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={DD_row}><span>코인을 은화로 (코인 1개 = 은화 {DigShop.COIN_SILVER})</span><span style={{ fontVariantNumeric: 'tabular-nums' }}>가진 코인 {DD_num(coins)}</span></div>
        <div style={{ display: 'flex', gap: 8 }}>
          {[1, 10, 50].map(n => (
            <button key={n} data-exchange-n={n} onClick={() => onExchange(n)} disabled={busy || coins < n} style={{ ...GS_button, flex: '1 1 0', minWidth: 0, minHeight: 44, padding: '4px 6px', fontSize: 13, lineHeight: 1.3, opacity: busy || coins < n ? 0.5 : 1 }}>코인 {n}개<br />은화 {DD_num(n * DigShop.COIN_SILVER)}</button>
          ))}
        </div>
      </div>
      <div style={{ borderTop: '1px solid var(--hairline)', paddingTop: 8, display: 'grid', gridTemplateColumns: '1fr auto', gap: '2px 12px', fontSize: 13, color: 'var(--ink-soft)' }}>
        {[...known].sort((a, b) => a - b).map(k => (
          <React.Fragment key={k}><span>{DigShop.ORES[k].name}</span><span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{DD_num(DigShop.ORES[k].value)}</span></React.Fragment>
        ))}
      </div>
    </DD_Frame>
  );
}

const DD_EFFECT = {
  pick: (st, n) => `파는 속도 ${Math.round(100 / st.dig)}%, ${n >= 6 ? '모든' : `${DigWorld.LAYER_NAMES[DigWorld.REQ.indexOf(n) >= 0 ? DigWorld.REQ.indexOf(n) : 0]}까지의`} 바위`,
  lantern: st => `빛 ${st.lightMax}, 밝히는 거리 ${st.radius}칸`,
  bag: st => `수정 ${st.bagCap}개`,
  cloak: st => `체력 ${st.healthMax}, 세게 떨어질 때 피해 ${st.fallDmg}`,
  charm: st => `하늘 ${st.ceiling} m까지, 떠오를 때 빛 소모 ${Math.round(st.levDrain * 10) / 10}/초`,
};
const DD_ITEM_NOTE = {
  scroll: '땅속이나 하늘에서 쏘면 가방을 그대로 들고 마당으로 돌아옵니다',
  fire: '주위 3×3칸을 한 번에 부숩니다 (암반 제외). 곡괭이로 못 깨는 봉인된 원석과 혜성 얼음을 깨고, 가까운 보스에게 큰 피해를 줍니다',
  ladder: '선 자리부터 위로 빈칸 6칸까지 사다리를 놓습니다',
};

function DD_Workshop({ s, onBuy, onBuyItem, onClose }) {
  return (
    <DD_Frame name="workshop" title="도구 공방" sub="은화로 도구를 고치고 소모품을 삽니다" onClose={onClose}>
      <div style={DD_row}><span>가진 은화</span><DD_Silver value={s.silver} /></div>
      {DigShop.UPGRADE_KEYS.map(key => {
        const lv = s.up[key], price = DigShop.upgradePrice(s, key);
        const next = price === null ? null : DigShop.stats({ ...s.up, [key]: lv + 1 });
        return (
          <div key={key} data-upgrade={key} style={{ display: 'flex', alignItems: 'center', gap: 10, borderTop: '1px solid var(--hairline)', paddingTop: 8 }}>
            <img src={DTW_icon(key)} alt="" width="44" height="44" style={{ flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, color: 'var(--ink)' }}>{DigShop.UPGRADES[key].name} <span style={{ ...DD_mute, fontWeight: 600 }}>{lv}/{DigShop.MAX_LEVEL}단계</span></div>
              <div style={DD_mute}>{next ? `다음: ${DD_EFFECT[key](next, lv + 1)}` : `최고 단계: ${DD_EFFECT[key](DigShop.stats(s.up), lv)}`}</div>
            </div>
            <button data-buy={key} disabled={price === null || s.silver < price} onClick={() => onBuy(key)} style={{ ...GS_button, minWidth: 92, flexShrink: 0, opacity: price === null || s.silver < price ? 0.5 : 1 }}>
              {price === null ? '완료' : DD_num(price)}
            </button>
          </div>
        );
      })}
      {DigShop.ITEM_KEYS.map(key => {
        const it = DigShop.ITEMS[key], full = s.items[key] >= DigShop.MAX_ITEMS, price = DigShop.itemPrice(s, key);
        return (
          <div key={key} data-item={key} style={{ display: 'flex', alignItems: 'center', gap: 10, borderTop: '1px solid var(--hairline)', paddingTop: 8 }}>
            <img src={DTW_icon(key)} alt="" width="44" height="44" style={{ flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, color: 'var(--ink)' }}>{it.name} <span style={{ ...DD_mute, fontWeight: 600 }}>{s.items[key]}/{DigShop.MAX_ITEMS}개</span></div>
              <div style={DD_mute}>{DD_ITEM_NOTE[key]}</div>
            </div>
            <button data-buy-item={key} disabled={full || s.silver < price} onClick={() => onBuyItem(key)} style={{ ...GS_button, minWidth: 92, flexShrink: 0, opacity: full || s.silver < price ? 0.5 : 1 }}>
              {full ? '가득' : DD_num(price)}
            </button>
          </div>
        );
      })}
    </DD_Frame>
  );
}

function DD_Shelter({ s, onRest, onCoins, onAid, coins, coinPrice, busy, onClose, last }) {
  const st = DigRules.stats(s), fee = DigShop.restFee(s), short = fee > 0 && s.silver < fee;
  const low = s.light < st.lightMax * DigShop.AID_SHARE || s.health < st.healthMax * DigShop.AID_SHARE;
  return (
    <DD_Frame name="shelter" title="쉼터" sub="램프 연료를 채우고 다친 곳을 돌봅니다" onClose={onClose}>
      <div style={DD_row}><span>빛</span><span style={{ fontVariantNumeric: 'tabular-nums' }}>{Math.ceil(s.light)} / {st.lightMax}</span></div>
      <div style={DD_row}><span>체력</span><span style={{ fontVariantNumeric: 'tabular-nums' }}>{Math.ceil(s.health)} / {st.healthMax}</span></div>
      <div style={DD_row}><span>가진 은화</span><DD_Silver value={s.silver} /></div>
      <PrimaryButton onClick={onRest} disabled={fee === 0 || short}>{fee === 0 ? '쉴 필요가 없어요' : short ? `쉬기 (은화 ${DD_num(fee)}, 모자라요)` : `쉬기 (은화 ${DD_num(fee)})`}</PrimaryButton>
      {fee > 0 && <button data-rest-coins onClick={onCoins} disabled={busy || coins < coinPrice} style={{ ...GS_button, minHeight: 44, opacity: busy || coins < coinPrice ? 0.5 : 1 }}>코인으로 쉬기 (코인 {coinPrice})</button>}
      {short && low && <button data-rest-aid onClick={onAid} style={{ ...GS_button, minHeight: 44 }}>응급 처치 (무료, 빛과 체력을 30%까지만)</button>}
      {last && <p data-rested style={{ ...DD_mute, margin: 0, textAlign: 'center', color: 'var(--good)' }}>{last.aid ? '응급 처치를 받았어요' : `빛과 체력을 가득 채웠어요 (${last.coins ? `코인 ${last.coins}` : `은화 ${DD_num(last.paid)}`})`}</p>}
      <p style={{ ...DD_mute, margin: 0 }}>은화가 모자라면 코인으로 쉴 수 있습니다. 둘 다 없으면 응급 처치만 받습니다.</p>
    </DD_Frame>
  );
}

function DD_Ending({ s, coins, onClose }) {
  const min = Math.floor(s.ticks / 50 / 60);
  return (
    <div data-dialog="ending" role="dialog" aria-modal="true" aria-label="별의 심장에서 찾은 별 수정" style={{
      position: 'absolute', inset: 0, zIndex: 25, background: 'var(--hub-backdrop)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12, boxSizing: 'border-box',
    }}>
      <div style={{ ...DD_card, width: 'min(400px, 100%)', padding: '20px 18px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontSize: 14, color: 'var(--ink-soft)' }}>별의 심장 · 지하 {DD_num(s.deepest)} m</div>
        <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 800, color: 'var(--accent)' }}>별의 심장에서 찾은 별 수정</h2>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: 'var(--ink)' }}>
          별의 가장 깊은 곳에 잠든 별 수정을 찾아냈습니다. 익룡 친구가 수정을 마당의 등대로 옮기자, 오늘 밤 작은 별 꼭대기에 다시 별빛이 켜집니다.
        </p>
        <div style={{ ...DD_row, justifyContent: 'center', gap: 16, fontSize: 14, color: 'var(--ink-soft)' }}>
          <span>플레이 {DD_num(min)}분</span><span>번 은화 {DD_num(s.earned)}</span>
        </div>
        {coins && <p data-ending-coins style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--good)' }}>{coins}</p>}
        <PrimaryButton onClick={onClose}>계속 캐기</PrimaryButton>
        <p style={{ ...DD_mute, margin: 0 }}>남은 수정을 계속 캘 수 있습니다.</p>
      </div>
    </div>
  );
}

Object.assign(window, { DD_Shop, DD_Workshop, DD_Shelter, DD_Ending, DD_num });

// Input: held keys (arrows/WASD, Space to float up) and the left-thumb pad; right-side buttons for items and helps.
const DK_KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowDown: 'down', KeyS: 'down',
  ArrowUp: 'up', KeyW: 'up', Space: 'up',
};

// Tracks held directions in heldRef.current.keys; onPress(dir) fires once per new press.
function DK_useKeys(heldRef, onPress, enabled) {
  const pressRef = React.useRef(onPress);
  pressRef.current = onPress;
  React.useEffect(() => {
    if (!enabled) return;
    const keys = heldRef.current.keys;
    const down = e => {
      const dir = DK_KEYS[e.code];
      if (!dir || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON') && e.code === 'Space') return;
      e.preventDefault();
      if (!keys[dir]) { keys[dir] = true; pressRef.current(dir); }
    };
    const up = e => { const dir = DK_KEYS[e.code]; if (dir) keys[dir] = false; };
    const clear = () => { for (const k in keys) keys[k] = false; };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', clear); clear(); };
  }, [enabled]);
}

const DK_ARROW = { left: '15,5 5,15 15,25', right: '9,5 19,15 9,25', down: '5,9 15,19 25,9', up: '5,19 15,9 25,19' };
const DK_LABEL = { left: '왼쪽', right: '오른쪽', down: '아래로 파기', up: '떠오르기' };

function DK_PadButton({ dir, heldRef, onPress, style }) {
  const [on, setOn] = React.useState(false);
  const set = v => { heldRef.current.pad[dir] = v; setOn(v); };
  return (
    <button data-pad={dir} aria-label={DK_LABEL[dir]}
      onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture && e.currentTarget.setPointerCapture(e.pointerId); if (!heldRef.current.pad[dir]) onPress(dir); set(true); }}
      onPointerUp={() => set(false)} onPointerCancel={() => set(false)} onLostPointerCapture={() => set(false)}
      onContextMenu={e => e.preventDefault()}
      style={{
        position: 'absolute', width: 54, height: 54, borderRadius: 12, border: '1px solid var(--pad-edge)',
        background: on ? 'var(--pad-down)' : 'var(--pad-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center',
        touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none', padding: 0, cursor: 'pointer', ...style,
      }}>
      <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><polygon points={DK_ARROW[dir]} fill="var(--pad-ink)" /></svg>
    </button>
  );
}

function DK_Pad({ heldRef, onPress }) {
  return (
    <div data-pad-box style={{ position: 'absolute', left: 10, bottom: 10, width: 170, height: 170, touchAction: 'none' }}>
      <DK_PadButton dir="up" heldRef={heldRef} onPress={onPress} style={{ left: 58, top: 0 }} />
      <DK_PadButton dir="left" heldRef={heldRef} onPress={onPress} style={{ left: 0, top: 58 }} />
      <DK_PadButton dir="right" heldRef={heldRef} onPress={onPress} style={{ left: 116, top: 58 }} />
      <DK_PadButton dir="down" heldRef={heldRef} onPress={onPress} style={{ left: 58, top: 116 }} />
    </div>
  );
}

function DK_Action({ id, label, count, coin, disabled, onClick }) {
  return (
    <button data-action={id} disabled={disabled} onClick={onClick} onContextMenu={e => e.preventDefault()} style={{
      minWidth: 96, minHeight: 48, padding: '4px 10px', borderRadius: 12, border: `1px solid ${coin && !disabled ? 'var(--coin)' : 'var(--pad-edge)'}`,
      background: 'var(--pad-bg)', color: 'var(--pad-ink)', opacity: disabled ? 0.55 : 1, fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 14,
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, cursor: disabled ? 'not-allowed' : 'pointer',
      touchAction: 'manipulation', userSelect: 'none', WebkitUserSelect: 'none', boxSizing: 'border-box', whiteSpace: 'nowrap',
    }}>
      <span>{label}</span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontVariantNumeric: 'tabular-nums' }}>
        {coin && <span style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--coin)' }} />}
        {coin || count}
      </span>
    </button>
  );
}

Object.assign(window, { DK_useKeys, DK_Pad, DK_Action });

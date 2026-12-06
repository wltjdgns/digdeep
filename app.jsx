function App() {
  const [screen, setScreen] = React.useState('main');
  const [run, setRun] = React.useState(null);
  const [user, setUser] = React.useState(null);
  const [store, setStore] = React.useState(ProgressStore.get);

  React.useEffect(() => ProgressStore.subscribe(setStore), []);
  React.useEffect(() => {
    if (!FIREBASE_READY) { Coins.refresh(); return; }
    return auth.onAuthStateChanged(async u => {
      Coins.refresh();
      if (u && !u.isAnonymous) {
        const name = await window.fetchUserNickname(u.uid);
        setUser({ uid: u.uid, name, guest: false });
      } else {
        setUser(isGuest && currentUser ? { uid: currentUser.uid, name: currentUser.displayName, guest: true } : null);
      }
    });
  }, []);
  React.useEffect(() => {
    ProgressStore.setIdentity(user && { uid: user.uid, guest: user.guest });
    Coins.refresh();
  }, [user && user.uid, user && user.guest]);

  const playing = screen === 'game';
  React.useEffect(() => { GameHub.setPlaying(playing); }, [playing]);

  const play = state => {
    setRun(r => ({ key: (r ? r.key : 0) + 1, state }));
    setScreen('game');
  };
  const onContinue = () => {
    const state = DigSave.deserialize(ProgressStore.get().save);
    if (state) play(state);
    else window.alert('저장된 진행을 읽지 못했습니다. 새로 시작해 주세요.');
  };
  const onNew = () => {
    const state = DigRules.create((Math.random() * 4294967296) >>> 0);
    ProgressStore.put(DigSave.serialize(state));
    play(state);
  };
  const toMain = () => setScreen('main');

  const handleGuest = async name => {
    const nickname = name?.trim() || '게스트' + Math.floor(Math.random() * 9000 + 1000);
    window.resetGuestSession();
    isGuest = true;
    let uid = 'guest-' + Math.random().toString(36).slice(2, 10);
    try {
      uid = (await auth.signInAnonymously()).user.uid;
    } catch (e) {
      console.warn('익명 로그인 실패:', e.code || e.message);
    }
    currentUser = { uid, displayName: nickname };
    Coins.refresh();
    setUser({ uid, name: nickname, guest: true });
  };

  const handleLogout = async () => {
    await window.logout();
    Coins.refresh();
    setUser(null);
    setScreen('main');
  };

  const content = screen === 'game' && run ? (
    <GameScreen key={run.key} initial={run.state} onQuit={toMain} />
  ) : (
    <MainScreen
      user={user}
      offline={!FIREBASE_READY}
      store={store}
      onContinue={onContinue}
      onNew={onNew}
      onLogin={() => window.login()}
      onLogout={handleLogout}
      onGuest={handleGuest}
      onNickname={name => setUser(u => ({ ...u, name }))}
    />
  );

  return (
    <div style={{
      height: '100%', overflowX: 'hidden', overflowY: playing ? 'hidden' : 'auto',
      background: 'var(--paper)', color: 'var(--ink)', fontFamily: 'var(--font-body)',
    }}>
      {content}
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);

// The one save of whoever is playing: Google users in Firestore users/{uid}.digdeep (that field only, merged),
// everyone else in localStorage 'digdeep-save'. Local copies change at once; remote writes go out at most every
// PST_GAP_MS (flush() sends the latest at once, for pagehide).
const PST_KEY = 'digdeep-save';
const PST_TIMEOUT_MS = 10000;
const PST_GAP_MS = 15000;

const ProgressStore = (() => {
  const readLocal = () => { try { return JSON.parse(localStorage.getItem(PST_KEY)); } catch (e) { return null; } };
  const writeLocal = v => {
    try {
      if (v) localStorage.setItem(PST_KEY, JSON.stringify(v));
      else localStorage.removeItem(PST_KEY);
    } catch (e) { /* storage blocked: memory still holds it */ }
  };
  const state = { owner: 'out', save: readLocal(), persistent: false, loading: false, loadFailed: false, saveFailed: false };
  const listeners = new Set();
  let gen = 0, queue = Promise.resolve(), pending = null, timer = null, lastRemote = -Infinity;

  const emit = () => { const snap = { ...state }; listeners.forEach(f => f(snap)); };
  const ref = uid => db.collection('users').doc(uid);
  const timed = p => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), PST_TIMEOUT_MS))]);
  const remoteUid = () => (state.persistent ? state.owner.slice('user:'.length) : null);

  async function load(uid, my) {
    try {
      const remote = await timed(db.runTransaction(async tx => {
        const snap = await tx.get(ref(uid));
        const data = (snap.exists && snap.data()) || {};
        return data.digdeep || null;
      }));
      if (my !== gen) return;
      // a first sign-in keeps what was played on this device before
      const local = readLocal();
      Object.assign(state, { save: remote || local, persistent: true, loading: false });
      if (!remote && local) put(local);
    } catch (e) {
      if (my !== gen) return;
      console.error('진행 불러오기 실패:', e);
      Object.assign(state, { loading: false, loadFailed: true });
    }
    emit();
  }

  // id: null (signed out) | { uid, guest }
  function setIdentity(id) {
    const owner = !id ? 'out' : id.guest ? 'guest' : 'user:' + id.uid;
    if (owner === state.owner) return;
    flush();
    const my = ++gen;
    const remote = !!(id && !id.guest && window.FIREBASE_READY);
    Object.assign(state, { owner, persistent: false, loadFailed: false, saveFailed: false, loading: remote, save: remote ? null : readLocal() });
    emit();
    if (remote) load(id.uid, my);
  }

  function write(uid, value, my) {
    queue = queue.then(async () => {
      try {
        await timed(db.runTransaction(async tx => { tx.set(ref(uid), { digdeep: value }, { merge: true }); }));
        if (my === gen && state.saveFailed) { state.saveFailed = false; emit(); }
      } catch (e) {
        console.error('진행 저장 실패:', e);
        if (my === gen) { state.saveFailed = true; emit(); }
      }
    });
    return queue;
  }

  function sendPending() {
    clearTimeout(timer);
    timer = null;
    const uid = remoteUid();
    if (!pending || !uid) return;
    const v = pending;
    pending = null;
    lastRemote = Date.now();
    write(uid, v, gen);
  }

  // Replaces the save (a plain object from DigSave.serialize, or null for none).
  function put(value) {
    if (state.loading || state.owner.startsWith('user:') && !state.persistent) return false;
    state.save = value;
    if (state.persistent) {
      pending = value;
      if (!timer) timer = setTimeout(sendPending, Math.max(0, lastRemote + PST_GAP_MS - Date.now()));
    } else writeLocal(value);
    emit();
    return true;
  }

  function flush() {
    sendPending();
    return queue;
  }

  return {
    get: () => ({ ...state }),
    subscribe: f => { listeners.add(f); return () => listeners.delete(f); },
    setIdentity,
    put,
    flush,
  };
})();

window.ProgressStore = ProgressStore;

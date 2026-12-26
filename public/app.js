const state = {
  user: null,
  companion: null,
  personas: [],
  messages: [],
  memories: [],
  engine: 'local-persona',
  activeFocus: null,
  recentFocus: [],
  focusStats: { completedCount: 0, totalMinutes: 0 },
  selectedMinutes: 25,
  serverClockOffsetMs: 0,
  timerInterval: null,
  loungeEvents: [],
  onlineCount: 0,
  sse: null,
  activeView: 'studio',
  capsules: [],
  selectedCapsuleFilter: 'all',
  selectedSealSec: 300,
  capsuleTicker: null
};

const els = {
  toastRegion: document.getElementById('toast-region'),
  authGate: document.getElementById('auth-gate'),
  appShell: document.getElementById('app-shell'),
  tabLogin: document.getElementById('tab-login'),
  tabRegister: document.getElementById('tab-register'),
  loginForm: document.getElementById('login-form'),
  loginError: document.getElementById('login-error'),
  registerForm: document.getElementById('register-form'),
  registerError: document.getElementById('register-error'),
  guestLoginBtn: document.getElementById('guest-login-btn'),
  logoutBtn: document.getElementById('logout-btn'),
  userDisplayLabel: document.getElementById('user-display-label'),
  topbarOnlineCount: document.getElementById('topbar-online-count'),
  loungeOnlineCount: document.getElementById('lounge-online-count'),
  navMemoryCount: document.getElementById('nav-memory-count'),
  navCapsuleCount: document.getElementById('nav-capsule-count'),
  navLinks: document.querySelectorAll('.nav-link'),
  views: {
    studio: document.getElementById('view-studio'),
    memory: document.getElementById('view-memory'),
    capsules: document.getElementById('view-capsules'),
    lounge: document.getElementById('view-lounge')
  },
  companionAvatar: document.getElementById('companion-avatar'),
  companionName: document.getElementById('companion-name'),
  companionMood: document.getElementById('companion-mood'),
  companionRole: document.getElementById('companion-role'),
  bondLevelLabel: document.getElementById('bond-level-label'),
  bondXpLabel: document.getElementById('bond-xp-label'),
  bondProgressBar: document.getElementById('bond-progress-bar'),
  bondProgressFill: document.getElementById('bond-progress-fill'),
  personaChips: document.querySelectorAll('.persona-chip'),
  chatMessages: document.getElementById('chat-messages'),
  chatForm: document.getElementById('chat-form'),
  chatInput: document.getElementById('chat-input'),
  chatSendBtn: document.getElementById('chat-send-btn'),
  engineLabel: document.getElementById('engine-label'),
  suggestionChips: document.querySelectorAll('.suggestion-chip'),
  focusStateTag: document.getElementById('focus-state-tag'),
  focusClock: document.getElementById('focus-clock'),
  focusActiveGoal: document.getElementById('focus-active-goal'),
  focusStartForm: document.getElementById('focus-start-form'),
  focusGoalInput: document.getElementById('focus-goal-input'),
  presetBtns: document.querySelectorAll('.preset-btn'),
  focusActiveActions: document.getElementById('focus-active-actions'),
  focusCompleteBtn: document.getElementById('focus-complete-btn'),
  focusCancelBtn: document.getElementById('focus-cancel-btn'),
  focusCompletedCount: document.getElementById('focus-completed-count'),
  focusTotalMinutes: document.getElementById('focus-total-minutes'),
  recentFocusList: document.getElementById('recent-focus-list'),
  memoryForm: document.getElementById('memory-form'),
  memoryCategory: document.getElementById('memory-category'),
  memoryFactInput: document.getElementById('memory-fact-input'),
  memoryList: document.getElementById('memory-list'),
  cheerForm: document.getElementById('cheer-form'),
  cheerInput: document.getElementById('cheer-input'),
  loungeFeed: document.getElementById('lounge-feed'),
  openSealModalBtn: document.getElementById('open-seal-modal-btn'),
  sealModal: document.getElementById('seal-modal'),
  closeSealModalBtn: document.getElementById('close-seal-modal-btn'),
  cancelSealBtn: document.getElementById('cancel-seal-btn'),
  sealCapsuleForm: document.getElementById('seal-capsule-form'),
  sealTitleInput: document.getElementById('seal-title-input'),
  sealPersonaSelect: document.getElementById('seal-persona-select'),
  sealStyleSelect: document.getElementById('seal-style-select'),
  sealContentInput: document.getElementById('seal-content-input'),
  durationPresets: document.querySelectorAll('.duration-preset'),
  capsulesGrid: document.getElementById('capsules-grid'),
  filterAllBtn: document.getElementById('filter-all-btn'),
  filterSealedBtn: document.getElementById('filter-sealed-btn'),
  filterUnlockedBtn: document.getElementById('filter-unlocked-btn'),
  capsuleFilterCountAll: document.getElementById('capsule-filter-count-all'),
  capsuleFilterCountSealed: document.getElementById('capsule-filter-count-sealed'),
  capsuleFilterCountUnlocked: document.getElementById('capsule-filter-count-unlocked')
};

function showToast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type === 'error' ? 'is-error' : type === 'success' ? 'is-success' : ''}`;
  el.textContent = message;
  els.toastRegion.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3400);
}

async function api(url, options = {}) {
  const { headers: extraHeaders, ...restOptions } = options;
  const config = {
    credentials: 'same-origin',
    ...restOptions,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(extraHeaders || {})
    }
  };
  if (options.body && typeof options.body !== 'string') {
    config.body = JSON.stringify(options.body);
  }

  const res = await fetch(url, config);
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const err = new Error(data?.error || `Permintaan gagal (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

function formatTimeShort(iso) {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function switchAuthTab(tab) {
  const isLogin = tab === 'login';
  els.tabLogin.classList.toggle('is-active', isLogin);
  els.tabLogin.setAttribute('aria-selected', String(isLogin));
  els.tabRegister.classList.toggle('is-active', !isLogin);
  els.tabRegister.setAttribute('aria-selected', String(!isLogin));
  els.loginForm.hidden = !isLogin;
  els.registerForm.hidden = isLogin;
  els.loginError.hidden = true;
  els.registerError.hidden = true;
}

function switchView(viewName) {
  state.activeView = viewName;
  for (const [key, section] of Object.entries(els.views)) {
    section.hidden = key !== viewName;
  }
  for (const link of els.navLinks) {
    link.classList.toggle('is-active', link.dataset.view === viewName);
  }
  if (viewName === 'capsules') {
    loadCapsules();
  }
}

function renderCompanion() {
  const c = state.companion;
  if (!c) return;

  els.companionAvatar.src = c.personaAvatar;
  els.companionAvatar.alt = `Potret ${c.personaName}`;
  els.companionName.textContent = c.personaName;
  els.companionRole.textContent = c.personaRole;
  els.companionMood.textContent = c.moodLabel;
  els.bondLevelLabel.textContent = `Bond Lv. ${c.bondLevel}`;
  els.bondXpLabel.textContent = `${c.levelProgress}/${c.nextLevelXp} XP`;
  const pct = Math.min(100, Math.round((c.levelProgress / c.nextLevelXp) * 100));
  els.bondProgressFill.style.width = `${pct}%`;
  els.bondProgressBar.setAttribute('aria-valuenow', String(c.levelProgress));
  els.engineLabel.textContent = state.engine;

  for (const chip of els.personaChips) {
    chip.classList.toggle('is-active', chip.dataset.persona === c.activePersona);
  }
}

function renderMessages() {
  els.chatMessages.innerHTML = '';
  for (const msg of state.messages) {
    const bubble = document.createElement('div');
    bubble.className = `chat-bubble ${msg.role === 'user' ? 'is-user' : 'is-assistant'}`;

    const meta = document.createElement('div');
    meta.className = 'chat-bubble-meta';
    const sender =
      msg.role === 'user'
        ? state.user?.displayName || 'Kamu'
        : msg.persona
          ? msg.persona.charAt(0).toUpperCase() + msg.persona.slice(1)
          : 'Companion';
    const senderSpan = document.createElement('span');
    senderSpan.textContent = sender;
    const timeSpan = document.createElement('span');
    timeSpan.textContent = formatTimeShort(msg.createdAt);
    meta.append(senderSpan, timeSpan);

    const text = document.createElement('p');
    text.textContent = msg.content;

    bubble.append(meta, text);
    els.chatMessages.appendChild(bubble);
  }
  els.chatMessages.scrollTop = els.chatMessages.scrollHeight;
}

function renderMemories() {
  els.navMemoryCount.textContent = String(state.memories.length);
  els.memoryList.innerHTML = '';

  if (state.memories.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state-panel';
    empty.textContent = 'Belum ada memori tersimpan. Coba ceritakan namamu, hobi, atau target belajar di tab Companion & Fokus.';
    els.memoryList.appendChild(empty);
    return;
  }

  for (const mem of state.memories) {
    const card = document.createElement('article');
    card.className = 'memory-card';
    card.dataset.memoryId = String(mem.id);

    const top = document.createElement('div');
    top.className = 'memory-card-top';
    const cat = document.createElement('span');
    cat.className = 'memory-category';
    cat.textContent = mem.category;
    const src = document.createElement('span');
    src.className = 'memory-source';
    src.textContent = mem.source === 'auto' ? 'Otomatis' : 'Manual';
    top.append(cat, src);

    const fact = document.createElement('p');
    fact.className = 'memory-fact';
    fact.textContent = mem.fact;

    const footer = document.createElement('div');
    footer.className = 'memory-card-footer';
    const time = document.createElement('span');
    time.className = 'memory-time';
    time.textContent = formatTimeShort(mem.createdAt);
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn-delete';
    delBtn.textContent = 'Hapus';
    delBtn.addEventListener('click', () => handleDeleteMemory(mem.id));
    footer.append(time, delBtn);

    card.append(top, fact, footer);
    els.memoryList.appendChild(card);
  }
}

function stopTimerTick() {
  if (state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
  }
}

function updateFocusClockDisplay() {
  if (!state.activeFocus) {
    els.focusClock.textContent = formatClock(state.selectedMinutes * 60);
    return;
  }
  const approxServerNow = Date.now() + state.serverClockOffsetMs;
  const remaining = Math.ceil((Date.parse(state.activeFocus.endsAt) - approxServerNow) / 1000);
  els.focusClock.textContent = formatClock(Math.max(0, remaining));
  if (remaining <= 0) {
    els.focusActiveGoal.textContent = `Waktu habis! Klaim progres untuk "${state.activeFocus.goal}".`;
  }
}

function renderFocus() {
  stopTimerTick();

  const hasActive = Boolean(state.activeFocus);
  els.focusStateTag.textContent = hasActive ? 'Aktif' : 'Siap';
  els.focusStateTag.classList.toggle('is-active', hasActive);
  els.focusStartForm.hidden = hasActive;
  els.focusActiveActions.hidden = !hasActive;

  if (hasActive) {
    els.focusActiveGoal.textContent = state.activeFocus.goal;
    updateFocusClockDisplay();
    state.timerInterval = setInterval(updateFocusClockDisplay, 1000);
  } else {
    els.focusActiveGoal.textContent = 'Belum ada target aktif';
    updateFocusClockDisplay();
  }

  for (const btn of els.presetBtns) {
    btn.classList.toggle('is-active', Number(btn.dataset.minutes) === state.selectedMinutes);
  }

  els.focusCompletedCount.textContent = String(state.focusStats.completedCount);
  els.focusTotalMinutes.textContent = String(state.focusStats.totalMinutes);

  els.recentFocusList.innerHTML = '';
  if (state.recentFocus.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'empty-item';
    empty.textContent = 'Belum ada sesi yang selesai.';
    els.recentFocusList.appendChild(empty);
    return;
  }

  for (const item of state.recentFocus) {
    const li = document.createElement('li');
    li.className = 'recent-item';
    const goal = document.createElement('span');
    goal.textContent = item.goal;
    const dur = document.createElement('span');
    dur.className = 'recent-duration';
    dur.textContent = `${item.durationMinutes}m`;
    li.append(goal, dur);
    els.recentFocusList.appendChild(li);
  }
}

function renderOnlineCount() {
  els.topbarOnlineCount.textContent = String(state.onlineCount);
  els.loungeOnlineCount.textContent = String(state.onlineCount);
}

function renderLounge() {
  renderOnlineCount();
  els.loungeFeed.innerHTML = '';

  if (state.loungeEvents.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'empty-state-panel';
    empty.textContent = 'Belum ada aktivitas di lounge. Jadilah yang pertama mengirim semangat atau menyelesaikan sesi fokus!';
    els.loungeFeed.appendChild(empty);
    return;
  }

  for (const ev of state.loungeEvents) {
    const li = document.createElement('li');
    li.className = `lounge-item ${ev.eventType === 'milestone' ? 'is-milestone' : ''}`;
    li.dataset.eventId = String(ev.id);

    const body = document.createElement('div');
    body.className = 'lounge-item-body';

    const meta = document.createElement('div');
    meta.className = 'lounge-item-meta';

    const author = document.createElement('strong');
    author.textContent = ev.authorName;

    const tag = document.createElement('span');
    tag.className = `event-type-tag ${ev.eventType}`;
    tag.textContent =
      ev.eventType === 'milestone' ? 'Milestone' : ev.eventType === 'cheer' ? 'Semangat' : 'Gabung';

    const time = document.createElement('span');
    time.className = 'lounge-time';
    time.textContent = formatTimeShort(ev.createdAt);

    meta.append(author, tag, time);

    const msg = document.createElement('p');
    msg.textContent = ev.message;
    body.append(meta, msg);

    const reactBtn = document.createElement('button');
    reactBtn.type = 'button';
    reactBtn.className = 'cheer-react-btn';
    reactBtn.textContent = `Semangat (${ev.cheersCount || 0})`;
    reactBtn.addEventListener('click', () => handleCheerEvent(ev.id));

    li.append(body, reactBtn);
    els.loungeFeed.appendChild(li);
  }
}

function upsertLoungeEvent(event) {
  const idx = state.loungeEvents.findIndex((item) => item.id === event.id);
  if (idx !== -1) {
    state.loungeEvents[idx] = event;
  } else {
    state.loungeEvents.unshift(event);
    if (state.loungeEvents.length > 30) {
      state.loungeEvents.length = 30;
    }
  }
  renderLounge();
}

function connectLoungeStream() {
  disconnectLoungeStream();
  const source = new EventSource('/api/lounge/stream');
  state.sse = source;

  source.addEventListener('presence', (e) => {
    try {
      const payload = JSON.parse(e.data);
      state.onlineCount = Number(payload.onlineCount || 0);
      renderOnlineCount();
    } catch {
      // Ignore malformed SSE payload.
    }
  });

  source.addEventListener('milestone', (e) => {
    try {
      const ev = JSON.parse(e.data);
      upsertLoungeEvent(ev);
    } catch {
      // Ignore malformed SSE payload.
    }
  });

  source.addEventListener('join', (e) => {
    try {
      const ev = JSON.parse(e.data);
      upsertLoungeEvent(ev);
    } catch {
      // Ignore malformed SSE payload.
    }
  });

  source.addEventListener('cheer', (e) => {
    try {
      const payload = JSON.parse(e.data);
      if (payload?.event) {
        upsertLoungeEvent(payload.event);
      }
    } catch {
      // Ignore malformed SSE payload.
    }
  });
}

function disconnectLoungeStream() {
  if (state.sse) {
    state.sse.close();
    state.sse = null;
  }
}

async function loadWorkspace() {
  const [compData, focusData, loungeData, capsuleData] = await Promise.all([
    api('/api/companion/state'),
    api('/api/focus/state'),
    api('/api/lounge/events'),
    api('/api/capsules').catch(() => ({ capsules: [] }))
  ]);

  state.companion = compData.companion;
  state.personas = compData.personas || [];
  state.messages = compData.messages || [];
  state.memories = compData.memories || [];
  state.engine = compData.engine || 'local-persona';

  state.serverClockOffsetMs = Date.parse(focusData.serverNow) - Date.now();
  state.activeFocus = focusData.activeSession;
  state.recentFocus = focusData.recentSessions || [];
  state.focusStats = focusData.stats || { completedCount: 0, totalMinutes: 0 };

  state.loungeEvents = loungeData.events || [];
  state.onlineCount = Number(loungeData.onlineCount || 0);

  state.capsules = capsuleData.capsules || [];

  els.userDisplayLabel.textContent = state.user.displayName;
  renderCompanion();
  renderMessages();
  renderMemories();
  renderFocus();
  renderLounge();
  renderCapsules();
  connectLoungeStream();
}

function showAuthGate() {
  disconnectLoungeStream();
  stopTimerTick();
  if (state.capsuleTicker) {
    clearInterval(state.capsuleTicker);
    state.capsuleTicker = null;
  }
  state.user = null;
  els.appShell.hidden = true;
  els.authGate.hidden = false;
}

async function showAppShell(user) {
  state.user = user;
  els.authGate.hidden = true;
  els.appShell.hidden = false;
  switchView('studio');
  await loadWorkspace();
}

// Handlers
async function handlePersonaSwitch(personaId) {
  if (!state.companion || state.companion.activePersona === personaId) return;
  try {
    const data = await api('/api/companion/persona', {
      method: 'POST',
      body: { persona: personaId }
    });
    state.companion = data.companion;
    renderCompanion();
    showToast(`Sekarang ditemani ${data.companion.personaName}.`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleChatSubmit(event) {
  event.preventDefault();
  const message = els.chatInput.value.trim();
  if (!message) return;

  els.chatSendBtn.disabled = true;
  try {
    const data = await api('/api/companion/chat', {
      method: 'POST',
      body: { message }
    });
    els.chatInput.value = '';
    state.messages.push(data.userMessage, data.assistantMessage);
    state.companion = data.companion;
    state.engine = data.engine || state.engine;
    if (Array.isArray(data.newMemories) && data.newMemories.length > 0) {
      state.memories = [...data.newMemories, ...state.memories];
      showToast(`${data.newMemories.length} memori baru disimpan otomatis.`, 'success');
    }
    renderCompanion();
    renderMessages();
    renderMemories();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    els.chatSendBtn.disabled = false;
    els.chatInput.focus();
  }
}

async function handleAddMemory(event) {
  event.preventDefault();
  const fact = els.memoryFactInput.value.trim();
  if (!fact) return;

  try {
    const data = await api('/api/companion/memories', {
      method: 'POST',
      body: { category: els.memoryCategory.value, fact }
    });
    els.memoryFactInput.value = '';
    state.memories.unshift(data.memory);
    renderMemories();
    showToast('Memori berhasil ditambahkan.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleDeleteMemory(memoryId) {
  try {
    await api(`/api/companion/memories/${memoryId}`, { method: 'DELETE' });
    state.memories = state.memories.filter((m) => m.id !== memoryId);
    renderMemories();
    showToast('Memori dihapus.', 'info');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleStartFocus(event) {
  event.preventDefault();
  const goal = els.focusGoalInput.value.trim();
  if (!goal) return;

  try {
    const data = await api('/api/focus/start', {
      method: 'POST',
      body: { goal, durationMinutes: state.selectedMinutes }
    });
    els.focusGoalInput.value = '';
    state.serverClockOffsetMs = Date.parse(data.serverNow) - Date.now();
    state.activeFocus = data.session;
    if (data.companion) {
      state.companion = data.companion;
      renderCompanion();
    }
    renderFocus();
    showToast('Sesi fokus dimulai dan disinkronkan ke server.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleCompleteFocus() {
  if (!state.activeFocus) return;
  try {
    const data = await api('/api/focus/complete', {
      method: 'POST',
      body: { sessionId: state.activeFocus.id }
    });
    state.activeFocus = null;
    state.focusStats = data.stats;
    state.recentFocus.unshift(data.session);
    if (state.recentFocus.length > 8) state.recentFocus.length = 8;
    state.companion = data.companion;
    if (data.assistantMessage) {
      state.messages.push(data.assistantMessage);
    }
    if (data.loungeEvent) {
      upsertLoungeEvent(data.loungeEvent);
    }
    renderCompanion();
    renderMessages();
    renderFocus();
    showToast(`Sesi selesai! +${data.xpAwarded} Bond XP & milestone disiarkan ke Live Lounge.`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleCancelFocus() {
  if (!state.activeFocus) return;
  try {
    const data = await api('/api/focus/cancel', {
      method: 'POST',
      body: { sessionId: state.activeFocus.id }
    });
    state.activeFocus = null;
    if (data.companion) {
      state.companion = data.companion;
      renderCompanion();
    }
    renderFocus();
    showToast('Sesi fokus dibatalkan.', 'info');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleSendCheer(event) {
  event.preventDefault();
  const message = els.cheerInput.value.trim();
  if (!message) return;

  try {
    const data = await api('/api/lounge/cheer', {
      method: 'POST',
      body: { message }
    });
    els.cheerInput.value = '';
    if (data.event) {
      upsertLoungeEvent(data.event);
    }
    showToast('Pesan semangat terkirim ke Live Lounge.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleCheerEvent(eventId) {
  try {
    const data = await api('/api/lounge/cheer', {
      method: 'POST',
      body: { targetEventId: eventId }
    });
    if (data.event) {
      upsertLoungeEvent(data.event);
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// Wire listeners
els.tabLogin.addEventListener('click', () => switchAuthTab('login'));
els.tabRegister.addEventListener('click', () => switchAuthTab('register'));

els.loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  els.loginError.hidden = true;
  try {
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: {
        username: document.getElementById('login-username').value,
        password: document.getElementById('login-password').value
      }
    });
    await showAppShell(data.user);
  } catch (err) {
    els.loginError.textContent = err.message;
    els.loginError.hidden = false;
  }
});

els.registerForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  els.registerError.hidden = true;
  try {
    const data = await api('/api/auth/register', {
      method: 'POST',
      body: {
        displayName: document.getElementById('register-display-name').value,
        username: document.getElementById('register-username').value,
        password: document.getElementById('register-password').value
      }
    });
    await showAppShell(data.user);
  } catch (err) {
    els.registerError.textContent = err.message;
    els.registerError.hidden = false;
  }
});

els.guestLoginBtn.addEventListener('click', async () => {
  els.guestLoginBtn.disabled = true;
  try {
    const data = await api('/api/auth/guest', { method: 'POST' });
    await showAppShell(data.user);
    showToast(`Selamat datang, ${data.user.displayName}!`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    els.guestLoginBtn.disabled = false;
  }
});

els.logoutBtn.addEventListener('click', async () => {
  try {
    await api('/api/auth/logout', { method: 'POST' });
  } catch {
    // Still return to auth screen locally.
  }
  showAuthGate();
});

for (const link of els.navLinks) {
  link.addEventListener('click', () => switchView(link.dataset.view));
}

for (const chip of els.personaChips) {
  chip.addEventListener('click', () => handlePersonaSwitch(chip.dataset.persona));
}

for (const chip of els.suggestionChips) {
  chip.addEventListener('click', () => {
    els.chatInput.value = chip.dataset.prompt || '';
    els.chatInput.focus();
  });
}

for (const btn of els.presetBtns) {
  btn.addEventListener('click', () => {
    state.selectedMinutes = Number(btn.dataset.minutes);
    renderFocus();
  });
}

// ==========================================
// CAPSULE VAULT (Kapsul Waktu & Refleksi)
// ==========================================
function formatCountdownText(remainingSec) {
  if (remainingSec <= 0) return 'Siap Dibuka!';
  const hours = Math.floor(remainingSec / 3600);
  const mins = Math.floor((remainingSec % 3600) / 60);
  const secs = remainingSec % 60;
  if (hours > 0) {
    return `${hours}j ${mins}m ${secs}d`;
  }
  return `${mins}m ${secs}d`;
}

async function loadCapsules() {
  try {
    const data = await api('/api/capsules');
    state.capsules = data.capsules || [];
    renderCapsules();
  } catch (err) {
    console.error('Failed to load capsules', err);
  }
}

function startCapsuleCountdownTicker() {
  if (state.capsuleTicker) return;
  state.capsuleTicker = setInterval(() => {
    let hasActiveCountdowns = false;
    for (const c of state.capsules) {
      if (c.status === 'sealed' && c.remainingSec > 0) {
        c.remainingSec = Math.max(0, c.remainingSec - 1);
        if (c.remainingSec === 0) {
          c.canUnlock = true;
          c.isLocked = false;
        }
        hasActiveCountdowns = true;
      }
    }
    if (hasActiveCountdowns && state.activeView === 'capsules') {
      renderCapsules(false);
    }
  }, 1000);
}

function renderCapsules(resetCounts = true) {
  startCapsuleCountdownTicker();

  const total = state.capsules.length;
  const sealedCount = state.capsules.filter((c) => c.status === 'sealed').length;
  const unlockedCount = state.capsules.filter((c) => c.status !== 'sealed').length;

  if (els.navCapsuleCount) els.navCapsuleCount.textContent = total;
  if (els.capsuleFilterCountAll) els.capsuleFilterCountAll.textContent = total;
  if (els.capsuleFilterCountSealed) els.capsuleFilterCountSealed.textContent = sealedCount;
  if (els.capsuleFilterCountUnlocked) els.capsuleFilterCountUnlocked.textContent = unlockedCount;

  if (!els.capsulesGrid) return;

  const filtered = state.capsules.filter((c) => {
    if (state.selectedCapsuleFilter === 'sealed') return c.status === 'sealed';
    if (state.selectedCapsuleFilter === 'unlocked') return c.status !== 'sealed';
    return true;
  });

  els.capsulesGrid.innerHTML = '';

  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-capsules-box';
    const h3 = document.createElement('h3');
    h3.textContent = 'Belum Ada Kapsul Waktu';
    const p = document.createElement('p');
    p.textContent =
      state.selectedCapsuleFilter === 'all'
        ? 'Kamu belum memiliki kapsul waktu yang disegel. Segel surat pertamamu untuk dibuka di masa depan!'
        : `Tidak ada kapsul dengan status "${state.selectedCapsuleFilter}".`;
    empty.appendChild(h3);
    empty.appendChild(p);

    if (state.selectedCapsuleFilter === 'all') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-primary';
      btn.textContent = '+ Segel Kapsul Sekarang';
      btn.addEventListener('click', openSealModal);
      empty.appendChild(btn);
    }
    els.capsulesGrid.appendChild(empty);
    return;
  }

  for (const c of filtered) {
    const card = document.createElement('article');
    card.className = `capsule-card seal-${c.sealStyle || 'amber'}`;

    // Header
    const header = document.createElement('header');
    header.className = 'capsule-header';

    const titles = document.createElement('div');
    titles.className = 'capsule-titles';

    const h3 = document.createElement('h3');
    h3.className = 'capsule-title';
    h3.textContent = c.title;

    const metaRow = document.createElement('div');
    metaRow.className = 'capsule-meta-row';

    const personaBadge = document.createElement('span');
    personaBadge.className = 'persona-tag';
    personaBadge.textContent =
      c.persona === 'self'
        ? '👤 Diri Sendiri'
        : `🌸 ${c.persona.charAt(0).toUpperCase() + c.persona.slice(1)}`;

    const dateSpan = document.createElement('span');
    dateSpan.textContent = `Disegel: ${new Date(c.sealedAt).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    })}`;

    metaRow.appendChild(personaBadge);
    metaRow.appendChild(dateSpan);
    titles.appendChild(h3);
    titles.appendChild(metaRow);

    const waxBadge = document.createElement('div');
    waxBadge.className = `wax-seal-badge seal-${c.sealStyle || 'amber'}`;
    waxBadge.textContent = (c.title || 'P').charAt(0).toUpperCase();
    waxBadge.title = `Segel Lilin: ${c.sealStyle}`;

    header.appendChild(titles);
    header.appendChild(waxBadge);
    card.appendChild(header);

    // Status / Time section
    if (c.status === 'sealed') {
      const timeBox = document.createElement('div');
      timeBox.className = 'capsule-time-box';

      const countdown = document.createElement('span');
      countdown.className = `capsule-countdown ${c.canUnlock ? 'is-ready' : ''}`;
      countdown.textContent = c.canUnlock
        ? '✨ Waktu Buka Telah Tiba!'
        : `⏳ Terkunci: ${formatCountdownText(c.remainingSec)}`;

      const sub = document.createElement('span');
      sub.className = 'capsule-time-sub';
      sub.textContent = c.canUnlock
        ? 'Segel lilin siap dibuka untuk membaca isi surat dan pesan companion.'
        : `Tersimpan aman di server hingga ${new Date(c.unlocksAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;

      timeBox.appendChild(countdown);
      timeBox.appendChild(sub);
      card.appendChild(timeBox);
    } else {
      // Unlocked or Archived: Show Revealed Content
      if (c.content) {
        const letter = document.createElement('div');
        letter.className = 'capsule-letter-body';
        letter.textContent = c.content;
        card.appendChild(letter);
      }

      // Companion reflection card
      if (c.reflectionReply) {
        const refCard = document.createElement('div');
        refCard.className = 'companion-reflection-card';

        const refHeader = document.createElement('div');
        refHeader.className = 'companion-reflection-header';

        const pName = c.persona === 'self' ? 'sora' : c.persona;
        const refAvatar = document.createElement('img');
        refAvatar.className = 'reflection-avatar';
        refAvatar.src = `/assets/companion-${pName}.png`;
        refAvatar.alt = pName;

        const refTitle = document.createElement('strong');
        refTitle.className = 'reflection-name';
        refTitle.textContent = `Refleksi dari ${pName.charAt(0).toUpperCase() + pName.slice(1)}`;

        refHeader.appendChild(refAvatar);
        refHeader.appendChild(refTitle);

        const refText = document.createElement('p');
        refText.className = 'reflection-text';
        refText.textContent = `"${c.reflectionReply}"`;

        refCard.appendChild(refHeader);
        refCard.appendChild(refText);
        card.appendChild(refCard);
      }
    }

    // Actions
    const actions = document.createElement('div');
    actions.className = 'capsule-actions';

    if (c.status === 'sealed') {
      if (c.canUnlock) {
        const unlockBtn = document.createElement('button');
        unlockBtn.type = 'button';
        unlockBtn.className = 'btn btn-unlock';
        unlockBtn.textContent = '🔓 Buka Segel Sekarang (+20 XP)';
        unlockBtn.addEventListener('click', () => handleUnlockCapsule(c.id));
        actions.appendChild(unlockBtn);
      } else {
        const lockedNotice = document.createElement('span');
        lockedNotice.className = 'mono-stat';
        lockedNotice.textContent = '🔒 Isi rahasia terkunci di server';
        actions.appendChild(lockedNotice);
      }
    } else {
      const statusTag = document.createElement('span');
      statusTag.className = 'state-tag';
      statusTag.textContent = c.status === 'archived' ? 'Diarsipkan' : 'Terbuka';
      actions.appendChild(statusTag);
    }

    const rightActions = document.createElement('div');
    rightActions.className = 'capsule-actions-right';

    if (c.status === 'unlocked') {
      const archiveBtn = document.createElement('button');
      archiveBtn.type = 'button';
      archiveBtn.className = 'btn btn-ghost btn-sm';
      archiveBtn.textContent = 'Arsipkan';
      archiveBtn.title = 'Pindahkan ke arsip';
      archiveBtn.addEventListener('click', () => handleArchiveCapsule(c.id));
      rightActions.appendChild(archiveBtn);
    }

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'btn btn-ghost btn-sm';
    deleteBtn.textContent = 'Hapus';
    deleteBtn.title = 'Hapus kapsul waktu';
    deleteBtn.addEventListener('click', () => handleDeleteCapsule(c.id));
    rightActions.appendChild(deleteBtn);

    actions.appendChild(rightActions);
    card.appendChild(actions);

    els.capsulesGrid.appendChild(card);
  }
}

function openSealModal() {
  if (els.sealModal) {
    els.sealModal.hidden = false;
    els.sealTitleInput.focus();
  }
}

function closeSealModal() {
  if (els.sealModal) {
    els.sealModal.hidden = true;
    els.sealCapsuleForm.reset();
    state.selectedSealSec = 300;
    for (const b of els.durationPresets) {
      b.classList.toggle('is-active', Number(b.dataset.sec) === 300);
    }
  }
}

async function handleSealSubmit(e) {
  e.preventDefault();
  const title = els.sealTitleInput.value.trim();
  const content = els.sealContentInput.value.trim();
  const persona = els.sealPersonaSelect.value;
  const sealStyle = els.sealStyleSelect.value;

  if (!title || !content) return;

  try {
    await api('/api/capsules/seal', {
      method: 'POST',
      body: {
        title,
        content,
        persona,
        sealStyle,
        unlockInSec: state.selectedSealSec
      }
    });

    closeSealModal();
    showToast('Kapsul waktu berhasil disegel lilin!', 'success');
    await loadCapsules();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleUnlockCapsule(id) {
  try {
    const data = await api(`/api/capsules/${id}/unlock`, { method: 'POST' });
    showToast(`Segel dibuka! +${data.awardedXp} Reflection XP`, 'success');
    if (data.companion) {
      state.companion = data.companion;
      renderCompanion();
    }
    await loadCapsules();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleArchiveCapsule(id) {
  try {
    await api(`/api/capsules/${id}/archive`, { method: 'POST' });
    showToast('Kapsul berhasil diarsipkan.', 'info');
    await loadCapsules();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleDeleteCapsule(id) {
  if (!confirm('Yakin ingin menghapus kapsul waktu ini secara permanen?')) return;
  try {
    await api(`/api/capsules/${id}`, { method: 'DELETE' });
    showToast('Kapsul waktu dihapus.', 'info');
    await loadCapsules();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

if (els.openSealModalBtn) els.openSealModalBtn.addEventListener('click', openSealModal);
if (els.closeSealModalBtn) els.closeSealModalBtn.addEventListener('click', closeSealModal);
if (els.cancelSealBtn) els.cancelSealBtn.addEventListener('click', closeSealModal);
if (els.sealCapsuleForm) els.sealCapsuleForm.addEventListener('submit', handleSealSubmit);

for (const b of els.durationPresets) {
  b.addEventListener('click', () => {
    state.selectedSealSec = Number(b.dataset.sec);
    for (const other of els.durationPresets) {
      other.classList.toggle('is-active', other === b);
    }
  });
}

function setCapsuleFilter(filter) {
  state.selectedCapsuleFilter = filter;
  if (els.filterAllBtn) els.filterAllBtn.classList.toggle('is-active', filter === 'all');
  if (els.filterSealedBtn) els.filterSealedBtn.classList.toggle('is-active', filter === 'sealed');
  if (els.filterUnlockedBtn) els.filterUnlockedBtn.classList.toggle('is-active', filter === 'unlocked');
  renderCapsules();
}

if (els.filterAllBtn) els.filterAllBtn.addEventListener('click', () => setCapsuleFilter('all'));
if (els.filterSealedBtn) els.filterSealedBtn.addEventListener('click', () => setCapsuleFilter('sealed'));
if (els.filterUnlockedBtn) els.filterUnlockedBtn.addEventListener('click', () => setCapsuleFilter('unlocked'));

els.chatForm.addEventListener('submit', handleChatSubmit);
els.memoryForm.addEventListener('submit', handleAddMemory);
els.focusStartForm.addEventListener('submit', handleStartFocus);
els.focusCompleteBtn.addEventListener('click', handleCompleteFocus);
els.focusCancelBtn.addEventListener('click', handleCancelFocus);
els.cheerForm.addEventListener('submit', handleSendCheer);

// Bootstrap session
(async function init() {
  try {
    const data = await api('/api/auth/me');
    if (data.user) {
      await showAppShell(data.user);
    } else {
      showAuthGate();
    }
  } catch {
    showAuthGate();
  }
})();

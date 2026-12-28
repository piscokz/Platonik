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
  capsuleStats: { total: 0, sealed: 0, readyToUnseal: 0, unsealed: 0 },
  capsuleFilter: 'all',
  activeCapsuleDetailId: null,
  capsuleCountdownInterval: null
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
    capsule: document.getElementById('view-capsule'),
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
  capsuleStatTotal: document.getElementById('capsule-stat-total'),
  capsuleStatSealed: document.getElementById('capsule-stat-sealed'),
  capsuleStatReady: document.getElementById('capsule-stat-ready'),
  capsuleStatUnsealed: document.getElementById('capsule-stat-unsealed'),
  capsuleServerClock: document.getElementById('capsule-server-clock'),
  capsuleGrid: document.getElementById('capsule-grid'),
  openCreateCapsuleBtn: document.getElementById('open-create-capsule-btn'),
  dialogCreateCapsule: document.getElementById('dialog-create-capsule'),
  createCapsuleForm: document.getElementById('create-capsule-form'),
  capsuleTitleInput: document.getElementById('capsule-title-input'),
  capsuleCategorySelect: document.getElementById('capsule-category-select'),
  capsulePersonaSelect: document.getElementById('capsule-persona-select'),
  capsuleContentInput: document.getElementById('capsule-content-input'),
  capsuleHintInput: document.getElementById('capsule-hint-input'),
  capsuleUnlockAtInput: document.getElementById('capsule-unlock-at-input'),
  dialogCapsuleDetail: document.getElementById('dialog-capsule-detail'),
  detailCapsuleBadge: document.getElementById('detail-capsule-badge'),
  dialogDetailTitle: document.getElementById('dialog-detail-title'),
  detailCategoryTag: document.getElementById('detail-category-tag'),
  detailGuardianTag: document.getElementById('detail-guardian-tag'),
  detailDatesInfo: document.getElementById('detail-dates-info'),
  detailLetterContent: document.getElementById('detail-letter-content'),
  detailReflectionsList: document.getElementById('detail-reflections-list'),
  addReflectionForm: document.getElementById('add-reflection-form'),
  reflectionInput: document.getElementById('reflection-input'),
  saveToMemoryCheckbox: document.getElementById('save-to-memory-checkbox'),
  capsuleFilterPills: document.querySelectorAll('.filter-pill')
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
  const [compData, focusData, loungeData] = await Promise.all([
    api('/api/companion/state'),
    api('/api/focus/state'),
    api('/api/lounge/events')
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

  els.userDisplayLabel.textContent = state.user.displayName;
  renderCompanion();
  renderMessages();
  renderMemories();
  renderFocus();
  renderLounge();
  await loadCapsules();
  connectLoungeStream();
}

function showAuthGate() {
  disconnectLoungeStream();
  stopTimerTick();
  stopCapsuleCountdown();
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

els.chatForm.addEventListener('submit', handleChatSubmit);
els.memoryForm.addEventListener('submit', handleAddMemory);
els.focusStartForm.addEventListener('submit', handleStartFocus);
els.focusCompleteBtn.addEventListener('click', handleCompleteFocus);
els.focusCancelBtn.addEventListener('click', handleCancelFocus);
els.cheerForm.addEventListener('submit', handleSendCheer);

// ==========================================================================
// CAPSULE VAULT HANDLERS
// ==========================================================================

function formatDateTimeLocal(date) {
  const pad = (n) => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const h = pad(date.getHours());
  const min = pad(date.getMinutes());
  return `${y}-${m}-${d}T${h}:${min}`;
}

function setCapsulePreset(presetKey) {
  const now = new Date(Date.now() + state.serverClockOffsetMs);
  let target = new Date(now.getTime());

  if (presetKey === '1m') {
    target = new Date(now.getTime() + 60 * 1000 + 1000); // 1 minute
  } else if (presetKey === '24h') {
    target = new Date(now.getTime() + 24 * 3600 * 1000);
  } else if (presetKey === '7d') {
    target = new Date(now.getTime() + 7 * 24 * 3600 * 1000);
  } else if (presetKey === '30d') {
    target = new Date(now.getTime() + 30 * 24 * 3600 * 1000);
  }

  if (presetKey !== 'custom' && els.capsuleUnlockAtInput) {
    els.capsuleUnlockAtInput.value = formatDateTimeLocal(target);
  }

  document.querySelectorAll('.capsule-preset-chips .preset-chip').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.preset === presetKey);
  });
}

async function loadCapsules() {
  if (!state.user) return;
  try {
    const data = await api(`/api/capsules?status=${state.capsuleFilter}`);
    state.capsules = data.capsules || [];
    state.capsuleStats = data.stats || { total: 0, sealed: 0, readyToUnseal: 0, unsealed: 0 };
    if (data.serverNow) {
      state.serverClockOffsetMs = Date.parse(data.serverNow) - Date.now();
    }
    renderCapsules();
    startCapsuleCountdown();
  } catch (err) {
    console.error('Failed to load capsules:', err);
  }
}

function formatRemainingDuration(sec) {
  if (sec <= 0) return '00:00:00';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 24) {
    const days = Math.floor(h / 24);
    const remH = h % 24;
    return `${days} hari ${remH} jam lagi`;
  }
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function renderCapsules() {
  if (!els.capsuleGrid) return;

  if (els.navCapsuleCount) {
    els.navCapsuleCount.textContent = String(state.capsuleStats.total || 0);
  }
  if (els.capsuleStatTotal) els.capsuleStatTotal.textContent = String(state.capsuleStats.total || 0);
  if (els.capsuleStatSealed) els.capsuleStatSealed.textContent = String(state.capsuleStats.sealed || 0);
  if (els.capsuleStatReady) els.capsuleStatReady.textContent = String(state.capsuleStats.readyToUnseal || 0);
  if (els.capsuleStatUnsealed) els.capsuleStatUnsealed.textContent = String(state.capsuleStats.unsealed || 0);

  els.capsuleGrid.innerHTML = '';

  if (state.capsules.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state-panel';
    empty.style.gridColumn = '1 / -1';
    empty.textContent = 'Belum ada kapsul waktu di brankas. Klik "+ Segel Kapsul Baru" untuk menitipkan resolusi atau surat masa depan pada companion.';
    els.capsuleGrid.appendChild(empty);
    return;
  }

  const serverNowMs = Date.now() + state.serverClockOffsetMs;

  for (const c of state.capsules) {
    const unlockMs = Date.parse(c.unlockAt);
    const isPast = unlockMs <= serverNowMs;
    const isSealed = c.status === 'sealed';
    const isReady = isSealed && isPast;

    const card = document.createElement('article');
    card.className = `capsule-card ${isReady ? 'is-ready' : isSealed ? 'is-sealed' : 'is-unsealed'}`;
    card.dataset.id = c.id;
    card.dataset.unlockAt = c.unlockAt;

    // Header: badges & delete
    const header = document.createElement('div');
    header.className = 'capsule-card-header';

    const tagRow = document.createElement('div');
    tagRow.className = 'capsule-tag-row';

    const statusBadge = document.createElement('span');
    statusBadge.className = `capsule-badge ${
      isReady ? 'capsule-badge--ready' : isSealed ? 'capsule-badge--sealed' : 'capsule-badge--unsealed'
    }`;
    statusBadge.textContent = isReady ? '⚡ Siap Dibuka!' : isSealed ? '🔒 Tersegel' : '🔓 Terbuka';

    const catBadge = document.createElement('span');
    catBadge.className = 'capsule-category-tag';
    catBadge.textContent = `${c.categoryMeta?.icon || '📦'} ${c.categoryMeta?.label || c.category}`;

    tagRow.append(statusBadge, catBadge);

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'capsule-delete-btn';
    deleteBtn.title = 'Hapus kapsul ini';
    deleteBtn.setAttribute('aria-label', `Hapus kapsul ${c.title}`);
    deleteBtn.innerHTML = '🗑️';
    deleteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      handleDeleteCapsule(c.id, c.title);
    });

    header.append(tagRow, deleteBtn);

    // Title
    const titleEl = document.createElement('h3');
    titleEl.className = 'capsule-card-title';
    titleEl.textContent = c.title;

    card.append(header, titleEl);

    if (c.hint) {
      const hintBox = document.createElement('div');
      hintBox.className = 'capsule-hint-box';
      hintBox.textContent = `"${c.hint}"`;
      card.appendChild(hintBox);
    }

    if (isSealed) {
      const countdownBox = document.createElement('div');
      countdownBox.className = 'capsule-countdown-box';
      const label = document.createElement('span');
      label.className = 'countdown-label';
      label.textContent = isReady ? 'Status Kunci Server:' : 'Waktu Buka Segel Server:';
      const clock = document.createElement('span');
      clock.className = 'countdown-clock';
      clock.dataset.role = 'countdown-clock';
      clock.textContent = isReady
        ? 'WAKTU TIBA • SIAP DIBUKA'
        : formatRemainingDuration(Math.max(0, Math.ceil((unlockMs - serverNowMs) / 1000)));
      countdownBox.append(label, clock);
      card.appendChild(countdownBox);
    } else if (c.content) {
      const snippet = document.createElement('p');
      snippet.className = 'capsule-unsealed-snippet';
      snippet.textContent = c.content;
      card.appendChild(snippet);
    }

    // Footer: guardian & action button
    const footer = document.createElement('div');
    footer.className = 'capsule-card-footer';

    const guardianTag = document.createElement('span');
    guardianTag.className = 'capsule-guardian-tag';
    const guardianColor = c.persona === 'kai' ? '#3B4A54' : c.persona === 'hana' ? '#C96442' : '#2F6B57';
    guardianTag.innerHTML = `<span class="guardian-dot" style="background:${guardianColor}"></span> Dijaga oleh ${c.persona.toUpperCase()}`;

    let actionBtn;
    if (isReady) {
      actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = 'btn btn-accent btn-block';
      actionBtn.textContent = '🔓 Buka Segel Sekarang!';
      actionBtn.addEventListener('click', () => handleUnsealCapsule(c.id));
    } else if (isSealed) {
      actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = 'btn btn-ghost btn-block';
      actionBtn.disabled = true;
      actionBtn.dataset.role = 'locked-btn';
      actionBtn.textContent = '🔒 Masih Tersegel di Server';
    } else {
      actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = 'btn btn-primary btn-block';
      actionBtn.textContent = '📖 Baca & Refleksi';
      actionBtn.addEventListener('click', () => openCapsuleDetail(c.id));
    }

    footer.append(guardianTag, actionBtn);
    card.appendChild(footer);

    els.capsuleGrid.appendChild(card);
  }
}

function startCapsuleCountdown() {
  if (state.capsuleCountdownInterval) clearInterval(state.capsuleCountdownInterval);
  state.capsuleCountdownInterval = setInterval(() => {
    const serverNowMs = Date.now() + state.serverClockOffsetMs;
    const serverDate = new Date(serverNowMs);
    if (els.capsuleServerClock) {
      els.capsuleServerClock.textContent =
        serverDate.toLocaleTimeString('id-ID', { hour12: false }) + ' WIB';
    }

    let needsFullRerender = false;
    const cards = els.capsuleGrid ? els.capsuleGrid.querySelectorAll('.capsule-card') : [];
    for (const card of cards) {
      const unlockAt = card.dataset.unlockAt;
      if (!unlockAt) continue;
      const unlockMs = Date.parse(unlockAt);
      const remainingSec = Math.max(0, Math.ceil((unlockMs - serverNowMs) / 1000));
      const clockEl = card.querySelector('[data-role="countdown-clock"]');

      if (card.classList.contains('is-sealed')) {
        if (remainingSec <= 0) {
          needsFullRerender = true;
        } else if (clockEl) {
          clockEl.textContent = formatRemainingDuration(remainingSec);
        }
      }
    }

    if (needsFullRerender) {
      loadCapsules();
    }
  }, 1000);
}

function stopCapsuleCountdown() {
  if (state.capsuleCountdownInterval) {
    clearInterval(state.capsuleCountdownInterval);
    state.capsuleCountdownInterval = null;
  }
}

async function handleCreateCapsuleSubmit(event) {
  event.preventDefault();
  const title = els.capsuleTitleInput.value.trim();
  const category = els.capsuleCategorySelect.value;
  const persona = els.capsulePersonaSelect.value;
  const content = els.capsuleContentInput.value.trim();
  const hint = els.capsuleHintInput.value.trim();
  const unlockAt = els.capsuleUnlockAtInput.value;

  if (!title || !content || !unlockAt) {
    showToast('Mohon lengkapi judul, isi surat, dan waktu buka segel.', 'error');
    return;
  }

  const unlockDate = new Date(unlockAt);
  if (Number.isNaN(unlockDate.getTime())) {
    showToast('Format tanggal/jam buka segel tidak valid.', 'error');
    return;
  }

  try {
    const data = await api('/api/capsules', {
      method: 'POST',
      body: {
        title,
        category,
        persona,
        content,
        hint,
        unlockAt: unlockDate.toISOString()
      }
    });

    if (els.dialogCreateCapsule && typeof els.dialogCreateCapsule.close === 'function') {
      els.dialogCreateCapsule.close();
    }
    els.createCapsuleForm.reset();
    setCapsulePreset('1m');

    showToast(data.guardianMessage || 'Kapsul waktu berhasil disegel di server!', 'success');
    await loadCapsules();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleUnsealCapsule(id) {
  try {
    const data = await api(`/api/capsules/${id}/unseal`, { method: 'POST' });
    showToast('Segel kapsul waktu berhasil dibuka! 🔓 Milestone disiarkan ke Live Lounge.', 'success');
    await loadCapsules();
    renderCapsuleDetailModal(data.capsule, data.reflections);
    if (els.dialogCapsuleDetail && typeof els.dialogCapsuleDetail.showModal === 'function') {
      els.dialogCapsuleDetail.showModal();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function openCapsuleDetail(id) {
  try {
    const data = await api(`/api/capsules/${id}`);
    renderCapsuleDetailModal(data.capsule, data.reflections);
    if (els.dialogCapsuleDetail && typeof els.dialogCapsuleDetail.showModal === 'function') {
      els.dialogCapsuleDetail.showModal();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderCapsuleDetailModal(capsule, reflections = []) {
  state.activeCapsuleDetailId = capsule.id;
  if (els.dialogDetailTitle) els.dialogDetailTitle.textContent = capsule.title;
  if (els.detailCategoryTag)
    els.detailCategoryTag.textContent = `${capsule.categoryMeta?.icon || '📦'} ${capsule.categoryMeta?.label || capsule.category}`;
  if (els.detailGuardianTag) els.detailGuardianTag.textContent = `Dijaga oleh ${capsule.persona.toUpperCase()}`;
  if (els.detailDatesInfo) {
    const dt = new Date(capsule.createdAt).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
    els.detailDatesInfo.textContent = `Disegel: ${dt}`;
  }
  if (els.detailLetterContent) {
    els.detailLetterContent.textContent = capsule.content || '(Surat masih terkunci di server)';
  }

  renderReflectionsList(reflections);
}

function renderReflectionsList(reflections) {
  if (!els.detailReflectionsList) return;
  els.detailReflectionsList.innerHTML = '';

  if (!reflections || reflections.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'reflection-sub';
    empty.textContent = 'Belum ada catatan refleksi. Tuliskan responmu di bawah.';
    els.detailReflectionsList.appendChild(empty);
    return;
  }

  for (const r of reflections) {
    const bubble = document.createElement('div');
    bubble.className = `reflection-bubble ${r.authorRole === 'user' ? 'is-user' : 'is-companion'}`;

    const authorRow = document.createElement('div');
    authorRow.className = 'reflection-author-row';
    const authorSpan = document.createElement('span');
    authorSpan.textContent =
      r.authorRole === 'user' ? state.user?.displayName || 'Kamu' : 'Companion Penjaga';
    const timeSpan = document.createElement('span');
    timeSpan.textContent = formatTimeShort(r.createdAt);
    authorRow.append(authorSpan, timeSpan);

    const text = document.createElement('p');
    text.textContent = r.reflectionText;

    bubble.append(authorRow, text);
    els.detailReflectionsList.appendChild(bubble);
  }

  els.detailReflectionsList.scrollTop = els.detailReflectionsList.scrollHeight;
}

async function handleAddReflectionSubmit(event) {
  event.preventDefault();
  if (!state.activeCapsuleDetailId) return;

  const reflectionText = els.reflectionInput.value.trim();
  const saveToMemory = Boolean(els.saveToMemoryCheckbox?.checked);
  if (!reflectionText) return;

  try {
    const data = await api(`/api/capsules/${state.activeCapsuleDetailId}/reflections`, {
      method: 'POST',
      body: { reflectionText, saveToMemory }
    });
    els.reflectionInput.value = '';
    renderReflectionsList(data.reflections);

    if (data.savedMemory) {
      state.memories.unshift(data.savedMemory);
      renderMemories();
      showToast('Refleksi terkirim dan disimpan ke Memori Companion!', 'success');
    } else {
      showToast('Refleksi terkirim.', 'success');
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleDeleteCapsule(id, title) {
  if (!confirm(`Yakin ingin menghapus kapsul "${title}"?`)) return;
  try {
    await api(`/api/capsules/${id}`, { method: 'DELETE' });
    showToast(`Kapsul "${title}" dihapus.`, 'info');
    await loadCapsules();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function setupCapsuleUi() {
  if (els.openCreateCapsuleBtn) {
    els.openCreateCapsuleBtn.addEventListener('click', () => {
      setCapsulePreset('1m');
      if (els.dialogCreateCapsule && typeof els.dialogCreateCapsule.showModal === 'function') {
        els.dialogCreateCapsule.showModal();
      }
    });
  }

  document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.closeDialog;
      const dialog = document.getElementById(targetId);
      if (dialog && typeof dialog.close === 'function') {
        dialog.close();
      }
    });
  });

  [els.dialogCreateCapsule, els.dialogCapsuleDetail].forEach((dialog) => {
    if (!dialog) return;
    dialog.addEventListener('click', (e) => {
      const rect = dialog.getBoundingClientRect();
      const inDialog =
        rect.top <= e.clientY &&
        e.clientY <= rect.top + rect.height &&
        rect.left <= e.clientX &&
        e.clientX <= rect.left + rect.width;
      if (!inDialog && typeof dialog.close === 'function') {
        dialog.close();
      }
    });
  });

  document.querySelectorAll('.capsule-preset-chips .preset-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      setCapsulePreset(btn.dataset.preset);
    });
  });

  els.capsuleFilterPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      els.capsuleFilterPills.forEach((p) => p.classList.remove('is-active'));
      pill.classList.add('is-active');
      state.capsuleFilter = pill.dataset.filter || 'all';
      loadCapsules();
    });
  });

  if (els.createCapsuleForm) {
    els.createCapsuleForm.addEventListener('submit', handleCreateCapsuleSubmit);
  }
  if (els.addReflectionForm) {
    els.addReflectionForm.addEventListener('submit', handleAddReflectionSubmit);
  }
}

setupCapsuleUi();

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

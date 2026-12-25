const state = {
  user: null,
  companion: null,
  personas: [],
  messages: [],
  memories: [],
  capsules: [],
  capsulesStats: { totalCount: 0, sealedCount: 0, readyCount: 0, unlockedCount: 0 },
  capsuleFilter: 'all',
  selectedSealMinutes: 1,
  capsulesTimer: null,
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
  activeView: 'studio'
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
  navCapsulesCount: document.getElementById('nav-capsules-count'),
  navLinks: document.querySelectorAll('.nav-link'),
  views: {
    studio: document.getElementById('view-studio'),
    memory: document.getElementById('view-memory'),
    capsules: document.getElementById('view-capsules'),
    lounge: document.getElementById('view-lounge')
  },
  openSealModalBtn: document.getElementById('open-seal-modal-btn'),
  modalSealCapsule: document.getElementById('modal-seal-capsule'),
  closeSealModalBtn: document.getElementById('close-seal-modal-btn'),
  cancelSealBtn: document.getElementById('cancel-seal-btn'),
  sealForm: document.getElementById('seal-form'),
  sealTitleInput: document.getElementById('seal-title-input'),
  sealCategorySelect: document.getElementById('seal-category-select'),
  sealMoodSelect: document.getElementById('seal-mood-select'),
  sealContentInput: document.getElementById('seal-content-input'),
  sealPresetBtns: document.querySelectorAll('.seal-preset-btn'),
  sealCustomTimeGroup: document.getElementById('seal-custom-time-group'),
  sealCustomDateInput: document.getElementById('seal-custom-date-input'),
  sealCompanionName: document.getElementById('seal-companion-name'),
  sealWitnessPreview: document.getElementById('seal-witness-preview'),
  capsuleFilterBtns: document.querySelectorAll('.capsule-filter-btn'),
  capsuleCountAll: document.getElementById('capsule-count-all'),
  capsuleCountSealed: document.getElementById('capsule-count-sealed'),
  capsuleCountReady: document.getElementById('capsule-count-ready'),
  capsuleCountUnlocked: document.getElementById('capsule-count-unlocked'),
  capsulesServerTime: document.getElementById('capsules-server-time'),
  capsulesGrid: document.getElementById('capsules-grid'),
  modalViewCapsule: document.getElementById('modal-view-capsule'),
  closeViewModalBtn: document.getElementById('close-view-modal-btn'),
  viewModalTitle: document.getElementById('view-modal-title'),
  viewCapsuleBadge: document.getElementById('view-capsule-badge'),
  viewCapsuleBody: document.getElementById('view-capsule-body'),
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
  loungeFeed: document.getElementById('lounge-feed')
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
    api('/api/capsules')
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
  state.capsulesStats = capsuleData.stats || { totalCount: 0, sealedCount: 0, readyCount: 0, unlockedCount: 0 };

  els.userDisplayLabel.textContent = state.user.displayName;
  renderCompanion();
  renderMessages();
  renderMemories();
  renderFocus();
  renderLounge();
  renderCapsules();
  startCapsulesTimer();
  connectLoungeStream();
}

function showAuthGate() {
  disconnectLoungeStream();
  stopTimerTick();
  stopCapsulesTimer();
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

// --- Capsule Vault Functions ---

function formatDateTime(isoString) {
  if (!isoString) return '-';
  try {
    const d = new Date(isoString);
    return d.toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }) + ' WIB';
  } catch {
    return isoString;
  }
}

function formatCountdown(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  if (s >= 86400) {
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    return `${d}h ${h}j`;
  }
  if (s >= 3600) {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return `${h}j ${m}m`;
  }
  const m = Math.floor(s / 60);
  const remS = s % 60;
  return `${m}m ${remS}d`;
}

function updateSealWitnessPreview() {
  if (!els.sealWitnessPreview) return;
  const persona = state.companion?.activePersona || 'sora';
  const name = state.companion?.personaName || 'Sora';
  const title = els.sealTitleInput?.value.trim() || 'target ini';
  const category = els.sealCategorySelect?.value || 'refleksi';

  els.sealCompanionName.textContent = name;

  if (persona === 'kai') {
    if (category === 'tujuan') {
      els.sealWitnessPreview.textContent = `"Kai mencatat stempel waktu server untuk target '${title}'. Rencana terarsip rapi; mari kita buktikan eksekusinya."`;
    } else {
      els.sealWitnessPreview.textContent = `"Kai memverifikasi segel '${title}'. Catatan tersimpan dengan proteksi server sampai waktu buka."`;
    }
  } else if (persona === 'hana') {
    els.sealWitnessPreview.textContent = `"Hana menyegel '${title}' dengan pita keemasan penuh harapan! Semangat terus, ya! ✨"`;
  } else {
    els.sealWitnessPreview.textContent = `"Sora menjadi saksi segel '${title}'. Suratmu tersimpan damai di server sampai waktu tiba."`;
  }
}

async function loadCapsules() {
  try {
    const data = await api('/api/capsules');
    state.capsules = data.capsules || [];
    state.capsulesStats = data.stats || { totalCount: 0, sealedCount: 0, readyCount: 0, unlockedCount: 0 };
    renderCapsules();
  } catch (err) {
    console.error('Gagal memuat kapsul:', err);
  }
}

function renderCapsules() {
  if (!els.capsulesGrid) return;

  const stats = state.capsulesStats || {};
  els.capsuleCountAll.textContent = stats.totalCount || 0;
  els.capsuleCountSealed.textContent = stats.sealedCount || 0;
  els.capsuleCountReady.textContent = stats.readyCount || 0;
  els.capsuleCountUnlocked.textContent = stats.unlockedCount || 0;

  if (stats.readyCount > 0) {
    els.navCapsulesCount.textContent = `${stats.readyCount} Siap!`;
    els.navCapsulesCount.classList.add('is-ready');
  } else {
    els.navCapsulesCount.textContent = stats.totalCount || 0;
    els.navCapsulesCount.classList.remove('is-ready');
  }

  for (const btn of els.capsuleFilterBtns) {
    btn.classList.toggle('is-active', btn.dataset.filter === state.capsuleFilter);
  }

  let list = state.capsules;
  if (state.capsuleFilter === 'sealed') {
    list = list.filter((c) => c.status === 'sealed' && !c.isReady);
  } else if (state.capsuleFilter === 'ready') {
    list = list.filter((c) => c.status === 'sealed' && c.isReady);
  } else if (state.capsuleFilter === 'unlocked') {
    list = list.filter((c) => c.status === 'unlocked');
  }

  els.capsulesGrid.innerHTML = '';

  if (list.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'panel';
    empty.style.gridColumn = '1 / -1';
    empty.style.padding = '48px 24px';
    empty.style.textAlign = 'center';
    empty.innerHTML = `
      <div style="font-size: 2.2rem; margin-bottom: 12px;">📜</div>
      <h3 style="margin-bottom: 8px;">Belum ada kapsul pada kategori ini</h3>
      <p class="panel-sub" style="max-width: 440px; margin: 0 auto 20px;">
        Tulis surat refleksi atau komitmen targetmu dan kunci di server dengan segel waktu.
      </p>
      <button type="button" class="btn btn-accent btn-sm" onclick="document.getElementById('open-seal-modal-btn').click()">+ Segel Kapsul Baru</button>
    `;
    els.capsulesGrid.appendChild(empty);
    return;
  }

  for (const c of list) {
    const card = document.createElement('article');
    const isReadySealed = c.status === 'sealed' && c.isReady;
    const isUnlocked = c.status === 'unlocked';

    card.className = `capsule-card ${
      isUnlocked ? 'capsule-card--unlocked' : isReadySealed ? 'capsule-card--ready' : 'capsule-card--sealed'
    }`;

    const stampClass = isUnlocked
      ? 'capsule-wax-stamp--open'
      : isReadySealed
      ? 'capsule-wax-stamp--gold'
      : '';
    const stampIcon = isUnlocked ? '📜' : isReadySealed ? '✨' : '🔒';

    const statusBadge = isUnlocked
      ? '<span class="capsule-status-badge capsule-status-badge--unlocked">Terbuka</span>'
      : isReadySealed
      ? '<span class="capsule-status-badge capsule-status-badge--ready">✦ Siap Dibuka!</span>'
      : '<span class="capsule-status-badge capsule-status-badge--sealed">Terkunci</span>';

    const timelockDisplay = isUnlocked
      ? `<span class="timelock-label">Status Waktu</span><span class="timelock-time">Dibuka: ${formatDateTime(c.unlockedAt)}</span>`
      : isReadySealed
      ? `<span class="timelock-label">Status Kunci</span><span class="timelock-time" style="color:#92400e;">✦ Waktu Tercapai! Siap Diurai</span>`
      : `<span class="timelock-label">Terkunci Hingga</span><span class="timelock-time timelock-countdown" data-unlocks="${c.unlocksAt}">Sisa: ${formatCountdown(c.remainingSec)}</span>`;

    const actionButton = isReadySealed
      ? `<button class="btn btn-accent btn-sm btn-open-capsule" type="button" data-id="${c.id}">Buka Segel Sekarang</button>`
      : isUnlocked
      ? `<button class="btn btn-secondary btn-sm btn-open-capsule" type="button" data-id="${c.id}">Baca &amp; Refleksi</button>`
      : `<button class="btn btn-ghost btn-sm btn-open-capsule" type="button" data-id="${c.id}">Detail Segel</button>`;

    card.innerHTML = `
      <div class="capsule-card-header">
        <div class="capsule-badge-group">
          <span class="capsule-cat-badge">${escapeHtml(c.category)}</span>
          ${statusBadge}
          <span class="mono-stat" style="font-size: 0.75rem;">Mood: ${escapeHtml(c.moodTag)}</span>
        </div>
        <div class="capsule-wax-stamp ${stampClass}" aria-hidden="true">${stampIcon}</div>
      </div>

      <h3 class="capsule-title">${escapeHtml(c.title)}</h3>

      ${c.companionNote ? `<p class="capsule-companion-quote">"${escapeHtml(c.companionNote)}"</p>` : ''}

      <div class="capsule-timelock-box">
        ${timelockDisplay}
      </div>

      <div class="capsule-actions">
        ${actionButton}
        <button class="btn btn-ghost btn-sm btn-delete-capsule" type="button" data-id="${c.id}" title="Hapus kapsul">Hapus</button>
      </div>
    `;

    card.querySelector('.btn-open-capsule').addEventListener('click', () => openCapsuleModal(c.id));
    card.querySelector('.btn-delete-capsule').addEventListener('click', () => handleDeleteCapsule(c.id));

    els.capsulesGrid.appendChild(card);
  }
}

function startCapsulesTimer() {
  stopCapsulesTimer();
  updateCapsulesTimerTick();
  state.capsulesTimer = setInterval(updateCapsulesTimerTick, 1000);
}

function stopCapsulesTimer() {
  if (state.capsulesTimer) {
    clearInterval(state.capsulesTimer);
    state.capsulesTimer = null;
  }
}

function updateCapsulesTimerTick() {
  const serverNowMs = Date.now() + state.serverClockOffsetMs;
  if (els.capsulesServerTime) {
    const d = new Date(serverNowMs);
    els.capsulesServerTime.textContent =
      d.toLocaleTimeString('id-ID', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      }) + ' WIB';
  }

  const countdownEls = document.querySelectorAll('.timelock-countdown');
  let needRefresh = false;

  for (const el of countdownEls) {
    const unlocksMs = Date.parse(el.dataset.unlocks);
    const diffSec = Math.max(0, Math.ceil((unlocksMs - serverNowMs) / 1000));
    el.textContent = `Sisa: ${formatCountdown(diffSec)}`;
    if (diffSec <= 0) {
      needRefresh = true;
    }
  }

  if (needRefresh) {
    loadCapsules();
  }
}

function openSealModal() {
  els.sealTitleInput.value = '';
  els.sealContentInput.value = '';
  els.sealCategorySelect.value = 'refleksi';
  els.sealMoodSelect.value = 'tenang';
  state.selectedSealMinutes = 1;

  for (const btn of els.sealPresetBtns) {
    btn.classList.toggle('is-active', btn.dataset.minutes === '1');
  }
  els.sealCustomTimeGroup.hidden = true;

  updateSealWitnessPreview();
  if (typeof els.modalSealCapsule.showModal === 'function') {
    els.modalSealCapsule.showModal();
  }
}

function closeSealModal() {
  if (typeof els.modalSealCapsule.close === 'function') {
    els.modalSealCapsule.close();
  }
}

async function handleSealSubmit(event) {
  event.preventDefault();
  const title = els.sealTitleInput.value.trim();
  const content = els.sealContentInput.value.trim();
  const category = els.sealCategorySelect.value;
  const moodTag = els.sealMoodSelect.value;

  if (!title || !content) return;

  const payload = { title, content, category, moodTag };

  if (state.selectedSealMinutes === 'custom') {
    const customDate = els.sealCustomDateInput.value;
    if (!customDate) {
      showToast('Pilih tanggal dan waktu buka kustom.', 'error');
      return;
    }
    payload.unlocksAt = new Date(customDate).toISOString();
  } else {
    payload.durationMinutes = Number(state.selectedSealMinutes);
  }

  try {
    const data = await api('/api/capsules', {
      method: 'POST',
      body: payload
    });
    closeSealModal();
    await loadCapsules();
    showToast(data.message || 'Kapsul berhasil disegel di server!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openCapsuleModal(capsuleId) {
  const c = state.capsules.find((item) => item.id === capsuleId);
  if (!c) return;

  const isReadySealed = c.status === 'sealed' && c.isReady;
  const isUnlocked = c.status === 'unlocked';

  els.viewModalTitle.textContent = c.title;
  els.viewCapsuleBadge.textContent = isUnlocked ? 'Terbuka' : isReadySealed ? 'Siap Dibuka' : 'Terkunci';
  els.viewCapsuleBadge.className = `capsule-status-pill ${
    isUnlocked ? 'capsule-status-pill--unlocked' : isReadySealed ? 'capsule-status-pill--ready' : ''
  }`;

  els.viewCapsuleBody.innerHTML = '';

  if (isReadySealed) {
    // Ready to unlock!
    els.viewCapsuleBody.innerHTML = `
      <div class="celebration-banner">
        <span style="font-size: 1.5rem;">⏳ ✨</span>
        <div>
          <strong>Waktu Kunci Server Telah Tercapai!</strong>
          <p class="panel-sub" style="margin-top: 2px;">
            Timestamp server telah melampaui ${formatDateTime(c.unlocksAt)}. Segel kriptografis kini siap diurai dan diungkapkan.
          </p>
        </div>
      </div>

      <div class="companion-witness-box">
        <div class="witness-header">
          <span class="witness-icon">📜</span>
          <span>Catatan Saksi Segel Awal:</span>
        </div>
        <p class="witness-preview">"${escapeHtml(c.companionNote || '')}"</p>
      </div>

      <p style="font-size: 0.9rem; color: var(--ink-secondary); margin: 16px 0;">
        Membuka segel ini akan mencatat pembukaan di database, menambah <strong>+15 Bond XP</strong> ke companion aktifmu, dan membuka seluruh teks surat rahasiamu.
      </p>

      <button id="btn-trigger-unlock" type="button" class="btn btn-accent btn-block" style="padding: 14px; font-size: 1rem; font-weight: 600;">
        ✨ Buka Segel Kapsul Sekarang (+15 XP)
      </button>
    `;

    els.viewCapsuleBody.querySelector('#btn-trigger-unlock').addEventListener('click', async () => {
      await handleDoUnlock(c.id);
    });
  } else if (isUnlocked) {
    // Unlocked and revealed!
    els.viewCapsuleBody.innerHTML = `
      <div class="capsule-meta-row" style="display: flex; gap: 8px; margin-bottom: 12px; font-size: 0.82rem; color: var(--ink-secondary); flex-wrap: wrap;">
        <span>Kategori: <strong>${escapeHtml(c.category)}</strong></span> •
        <span>Mood: <strong>${escapeHtml(c.moodTag)}</strong></span> •
        <span>Dibuka: <strong>${formatDateTime(c.unlockedAt)}</strong></span>
      </div>

      ${c.companionNote ? `<p class="capsule-companion-quote" style="margin-bottom: 14px;">"${escapeHtml(c.companionNote)}"</p>` : ''}

      <div class="parchment-letter">${escapeHtml(c.content || '(Surat kosong)')}</div>

      <div class="reflection-box" style="margin-top: 20px; padding: 16px; background: var(--bg-soft); border-radius: var(--radius-md); border: 1px solid var(--border-hairline);">
        <h4 style="margin: 0 0 8px; font-size: 0.95rem;">Catatan Refleksi Masa Depan:</h4>
        <p id="reflection-display-text" class="panel-sub" style="font-style: italic; margin-bottom: 10px;">
          ${c.reflectionNote ? `"${escapeHtml(c.reflectionNote)}"` : 'Belum ada catatan refleksi yang ditulis.'}
        </p>
        <form id="reflection-form" style="display: flex; gap: 8px; margin-top: 8px;">
          <input id="reflection-input" type="text" placeholder="Tulis bagaimana perasaan atau pencapaianmu setelah membaca kembali surat ini..." maxlength="1000" style="flex: 1; padding: 8px 12px; border: 1px solid var(--border-hairline); border-radius: var(--radius-sm);" required>
          <button type="submit" class="btn btn-primary btn-sm">Simpan Refleksi</button>
        </form>
      </div>

      <div style="margin-top: 20px; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;">
        <button id="btn-share-capsule-lounge" type="button" class="btn btn-accent btn-sm" ${c.isMilestoneShared ? 'disabled' : ''}>
          ${c.isMilestoneShared ? '✓ Sudah Dibagikan ke Lounge' : '📢 Bagikan Momen ke Live Lounge'}
        </button>
        <span class="panel-sub" style="font-size: 0.8rem;">Dibuat: ${formatDateTime(c.createdAt)}</span>
      </div>
    `;

    const refForm = els.viewCapsuleBody.querySelector('#reflection-form');
    refForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = els.viewCapsuleBody.querySelector('#reflection-input').value.trim();
      if (!text) return;
      await handleSaveReflection(c.id, text);
    });

    const shareBtn = els.viewCapsuleBody.querySelector('#btn-share-capsule-lounge');
    if (shareBtn && !c.isMilestoneShared) {
      shareBtn.addEventListener('click', async () => {
        await handleShareCapsuleToLounge(c.id);
      });
    }
  } else {
    // Sealed and locked
    els.viewCapsuleBody.innerHTML = `
      <div class="capsule-timelock-box" style="margin-bottom: 16px;">
        <span class="timelock-label">Terkunci Hingga</span>
        <span class="timelock-time">${formatDateTime(c.unlocksAt)}</span>
      </div>

      <div class="companion-witness-box">
        <div class="witness-header">
          <span class="witness-icon">📜</span>
          <span>Catatan Saksi Segel:</span>
        </div>
        <p class="witness-preview">"${escapeHtml(c.companionNote || '')}"</p>
      </div>

      <div class="panel" style="padding: 20px; text-align: center; background: var(--bg-soft); margin-top: 16px;">
        <div style="font-size: 1.8rem; margin-bottom: 8px;">🔒</div>
        <h4>Isi Surat Terproteksi Server</h4>
        <p class="panel-sub" style="font-size: 0.85rem; max-width: 420px; margin: 4px auto 0;">
          Teks surat dirahasiakan di database dan tidak akan dikirimkan ke peramban sampai jam server melewati waktu buka.
        </p>
      </div>
    `;
  }

  if (typeof els.modalViewCapsule.showModal === 'function') {
    els.modalViewCapsule.showModal();
  }
}

async function handleDoUnlock(capsuleId) {
  try {
    const data = await api(`/api/capsules/${capsuleId}/unlock`, { method: 'POST' });
    if (data.companion) {
      state.companion = data.companion;
      renderCompanion();
    }
    await loadCapsules();
    showToast(data.celebrationMessage || 'Segel berhasil dibuka! +15 Bond XP', 'success');
    openCapsuleModal(capsuleId);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleSaveReflection(capsuleId, reflectionNote) {
  try {
    const data = await api(`/api/capsules/${capsuleId}/reflect`, {
      method: 'POST',
      body: { reflectionNote }
    });
    await loadCapsules();
    showToast('Catatan refleksi berhasil disimpan!', 'success');
    openCapsuleModal(capsuleId);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleShareCapsuleToLounge(capsuleId) {
  try {
    const data = await api(`/api/capsules/${capsuleId}/share-lounge`, { method: 'POST' });
    if (data.loungeEvent) {
      upsertLoungeEvent(data.loungeEvent);
    }
    await loadCapsules();
    showToast('Momen pembukaan kapsul telah dibagikan ke Live Lounge!', 'success');
    openCapsuleModal(capsuleId);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleDeleteCapsule(capsuleId) {
  if (!confirm('Apakah kamu yakin ingin menghapus kapsul waktu ini?')) return;
  try {
    await api(`/api/capsules/${capsuleId}`, { method: 'DELETE' });
    if (typeof els.modalViewCapsule.close === 'function') {
      els.modalViewCapsule.close();
    }
    await loadCapsules();
    showToast('Kapsul waktu berhasil dihapus.', 'info');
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

// Capsule Vault listeners
if (els.openSealModalBtn) {
  els.openSealModalBtn.addEventListener('click', openSealModal);
}
if (els.closeSealModalBtn) {
  els.closeSealModalBtn.addEventListener('click', closeSealModal);
}
if (els.cancelSealBtn) {
  els.cancelSealBtn.addEventListener('click', closeSealModal);
}
if (els.sealForm) {
  els.sealForm.addEventListener('submit', handleSealSubmit);
}
if (els.closeViewModalBtn) {
  els.closeViewModalBtn.addEventListener('click', () => {
    if (typeof els.modalViewCapsule.close === 'function') {
      els.modalViewCapsule.close();
    }
  });
}
if (els.sealCategorySelect) {
  els.sealCategorySelect.addEventListener('change', updateSealWitnessPreview);
}
if (els.sealTitleInput) {
  els.sealTitleInput.addEventListener('input', updateSealWitnessPreview);
}

for (const btn of els.sealPresetBtns) {
  btn.addEventListener('click', () => {
    for (const b of els.sealPresetBtns) b.classList.remove('is-active');
    btn.classList.add('is-active');
    state.selectedSealMinutes = btn.dataset.minutes;
    els.sealCustomTimeGroup.hidden = btn.dataset.minutes !== 'custom';
  });
}

for (const btn of els.capsuleFilterBtns) {
  btn.addEventListener('click', () => {
    state.capsuleFilter = btn.dataset.filter;
    renderCapsules();
  });
}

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

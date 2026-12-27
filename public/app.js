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
  capsuleStats: { total: 0, locked: 0, ready: 0, unsealed: 0 },
  selectedWaxColor: 'ruby',
  selectedUnlockPreset: { type: 'duration', value: 15 },
  capsuleFilter: 'all',
  capsuleCountdownInterval: null,
  publicCapsules: [],
  activeDialogCapsule: null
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
  capsulesLockedCount: document.getElementById('capsules-locked-count'),
  capsulesReadyCount: document.getElementById('capsules-ready-count'),
  capsulesUnsealedCount: document.getElementById('capsules-unsealed-count'),
  capsuleCreateForm: document.getElementById('capsule-create-form'),
  capsuleTitle: document.getElementById('capsule-title'),
  capsuleCategory: document.getElementById('capsule-category'),
  waxChips: document.querySelectorAll('.wax-chip'),
  capsulePresets: document.querySelectorAll('.capsule-preset'),
  capsuleCustomDateContainer: document.getElementById('capsule-custom-date-container'),
  capsuleCustomDate: document.getElementById('capsule-custom-date'),
  capsuleContent: document.getElementById('capsule-content'),
  capsuleIsPublic: document.getElementById('capsule-is-public'),
  capsuleFilterChips: document.querySelectorAll('#capsule-filters .filter-chip'),
  capsulesGrid: document.getElementById('capsules-grid'),
  capsuleUnsealDialog: document.getElementById('capsule-unseal-dialog'),
  dialogWaxBadge: document.getElementById('dialog-wax-badge'),
  dialogCapsuleTitle: document.getElementById('dialog-capsule-title'),
  dialogCapsuleMeta: document.getElementById('dialog-capsule-meta'),
  dialogLetterContent: document.getElementById('dialog-letter-content'),
  dialogReflectionContainer: document.getElementById('dialog-reflection-container'),
  dialogReflectionInput: document.getElementById('dialog-reflection-input'),
  dialogCompanionBox: document.getElementById('dialog-companion-box'),
  dialogCompanionAvatar: document.getElementById('dialog-companion-avatar'),
  dialogCompanionName: document.getElementById('dialog-companion-name'),
  dialogCompanionText: document.getElementById('dialog-companion-text'),
  dialogCancelBtn: document.getElementById('dialog-cancel-btn'),
  dialogUnsealConfirmBtn: document.getElementById('dialog-unseal-confirm-btn')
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

function formatCapsuleCountdown(totalSeconds) {
  if (totalSeconds <= 0) {
    return 'Siap Dibuka!';
  }
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) {
    return `${days}h ${hours}j ${minutes}m`;
  }
  if (hours > 0) {
    return `${hours}j ${minutes}m ${seconds}d`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function stopCapsuleCountdown() {
  if (state.capsuleCountdownInterval) {
    clearInterval(state.capsuleCountdownInterval);
    state.capsuleCountdownInterval = null;
  }
}

function startCapsuleCountdown() {
  stopCapsuleCountdown();
  state.capsuleCountdownInterval = setInterval(() => {
    const approxServerNow = Date.now() + state.serverClockOffsetMs;
    const countdownEls = document.querySelectorAll('[data-capsule-unlock]');
    let hasTransitioned = false;

    for (const el of countdownEls) {
      const unlockMs = Date.parse(el.dataset.capsuleUnlock);
      const remainingSec = Math.max(0, Math.ceil((unlockMs - approxServerNow) / 1000));
      el.textContent = formatCapsuleCountdown(remainingSec);
      if (remainingSec <= 0) {
        el.classList.add('is-ready');
        if (el.dataset.wasLocked === 'true') {
          el.dataset.wasLocked = 'false';
          hasTransitioned = true;
        }
      }
    }

    if (hasTransitioned) {
      loadCapsules();
    }
  }, 1000);
}

const CATEGORY_NAMES = {
  resolusi: 'Resolusi Target',
  surat_masa_depan: 'Surat Masa Depan',
  prediksi: 'Prediksi Pribadi',
  catatan_rahasia: 'Catatan Rahasia',
  target_karir: 'Target Karir'
};

function renderCapsules() {
  els.capsulesLockedCount.textContent = String(state.capsuleStats.locked);
  els.capsulesReadyCount.textContent = String(state.capsuleStats.ready);
  els.capsulesUnsealedCount.textContent = String(state.capsuleStats.unsealed);
  els.navCapsulesCount.textContent = String(state.capsuleStats.total);

  els.capsulesGrid.innerHTML = '';

  const isPublicFeed = state.capsuleFilter === 'public_feed';
  const list = isPublicFeed ? state.publicCapsules : state.capsules;

  let filtered = list;
  if (!isPublicFeed) {
    if (state.capsuleFilter === 'locked') {
      filtered = list.filter((c) => c.isLocked);
    } else if (state.capsuleFilter === 'ready') {
      filtered = list.filter((c) => !c.isLocked && !c.isUnsealed);
    } else if (state.capsuleFilter === 'unsealed') {
      filtered = list.filter((c) => c.isUnsealed);
    }
  }

  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state-panel';
    empty.textContent = isPublicFeed
      ? 'Belum ada kapsul publik yang terbuka di galeri inspirasi.'
      : 'Belum ada kapsul dalam kategori ini. Tulis dan segel kapsul pertamamu!';
    els.capsulesGrid.appendChild(empty);
    return;
  }

  const approxServerNow = Date.now() + state.serverClockOffsetMs;

  for (const cap of filtered) {
    const isOwner = !isPublicFeed;
    const unlockMs = Date.parse(cap.unlockAt);
    const isLockedNow = approxServerNow < unlockMs;
    const isReadyToUnseal = !isLockedNow && !cap.isUnsealed;
    const remainingSec = isLockedNow ? Math.max(0, Math.ceil((unlockMs - approxServerNow) / 1000)) : 0;

    const card = document.createElement('article');
    card.className = `capsule-card ${isReadyToUnseal ? 'is-ready' : ''} ${cap.isUnsealed ? 'is-unsealed' : ''}`;

    // Header
    const header = document.createElement('header');
    header.className = 'capsule-card-header';

    const sealBadge = document.createElement('span');
    sealBadge.className = `wax-seal-badge ${cap.sealColor || 'ruby'}`;
    sealBadge.textContent = '封';
    sealBadge.title = `Segel lilin warna ${cap.sealColor}`;

    const titleGroup = document.createElement('div');
    titleGroup.className = 'capsule-card-title-group';

    const title = document.createElement('h4');
    title.className = 'capsule-card-title';
    title.textContent = cap.title;

    const metaRow = document.createElement('div');
    metaRow.className = 'capsule-meta-row';

    const catBadge = document.createElement('span');
    catBadge.className = 'capsule-cat-badge';
    catBadge.textContent = CATEGORY_NAMES[cap.category] || cap.category;

    const statusPill = document.createElement('span');
    statusPill.className = `capsule-status-pill ${cap.isUnsealed ? 'unsealed' : isLockedNow ? 'locked' : 'ready'}`;
    statusPill.textContent = cap.isUnsealed ? 'Terbuka' : isLockedNow ? 'Tersegel' : 'Siap Dibuka!';

    metaRow.append(catBadge, statusPill);
    if (cap.authorName) {
      const authorSpan = document.createElement('span');
      authorSpan.className = 'capsule-cat-badge';
      authorSpan.textContent = `oleh ${cap.authorName}`;
      metaRow.appendChild(authorSpan);
    }

    titleGroup.append(title, metaRow);
    header.append(sealBadge, titleGroup);

    // Body
    const body = document.createElement('div');
    body.className = 'capsule-card-body';

    if (cap.isUnsealed && cap.content) {
      const snippet = document.createElement('p');
      snippet.className = 'capsule-letter-snippet';
      snippet.textContent = cap.content.length > 120 ? `${cap.content.slice(0, 120)}...` : cap.content;
      body.appendChild(snippet);
    } else {
      const timerBlock = document.createElement('div');
      timerBlock.className = 'capsule-timer-block';

      const timerLabel = document.createElement('span');
      timerLabel.className = 'capsule-timer-label';
      timerLabel.textContent = isLockedNow ? 'Buka dalam:' : 'Status:';

      const countdown = document.createElement('span');
      countdown.className = `capsule-countdown ${isReadyToUnseal ? 'is-ready' : ''}`;
      countdown.dataset.capsuleUnlock = cap.unlockAt;
      countdown.dataset.wasLocked = String(isLockedNow);
      countdown.textContent = formatCapsuleCountdown(remainingSec);

      timerBlock.append(timerLabel, countdown);
      body.appendChild(timerBlock);
    }

    // Footer
    const footer = document.createElement('footer');
    footer.className = 'capsule-card-footer';

    const dateSpan = document.createElement('span');
    dateSpan.className = 'mono-stat';
    dateSpan.textContent = cap.isUnsealed
      ? `Dibuka: ${formatTimeShort(cap.unsealedAt)}`
      : `Batas: ${new Date(cap.unlockAt).toLocaleDateString('id-ID')}`;

    const actions = document.createElement('div');
    actions.className = 'capsule-actions';

    if (isReadyToUnseal && isOwner) {
      const unsealBtn = document.createElement('button');
      unsealBtn.type = 'button';
      unsealBtn.className = 'btn-unseal';
      unsealBtn.textContent = 'Pecahkan Segel';
      unsealBtn.addEventListener('click', () => openUnsealDialog(cap));
      actions.appendChild(unsealBtn);
    } else if (cap.isUnsealed) {
      const viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.className = 'btn btn-ghost';
      viewBtn.textContent = 'Lihat Utuh';
      viewBtn.addEventListener('click', () => openUnsealDialog(cap));
      actions.appendChild(viewBtn);
    }

    if (isOwner) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'cheer-react-btn';
      delBtn.title = 'Hapus kapsul ini';
      delBtn.textContent = '×';
      delBtn.addEventListener('click', () => handleDeleteCapsule(cap.id));
      actions.appendChild(delBtn);
    }

    footer.append(dateSpan, actions);
    card.append(header, body, footer);
    els.capsulesGrid.appendChild(card);
  }

  startCapsuleCountdown();
}

async function loadCapsules() {
  try {
    const data = await api('/api/capsules');
    state.capsules = data.capsules || [];
    state.capsuleStats = data.stats || { total: 0, locked: 0, ready: 0, unsealed: 0 };
    renderCapsules();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadPublicCapsules() {
  try {
    const data = await api('/api/capsules/public');
    state.publicCapsules = data.capsules || [];
    renderCapsules();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openUnsealDialog(cap) {
  state.activeDialogCapsule = cap;
  els.dialogWaxBadge.className = `wax-seal-badge ${cap.sealColor || 'ruby'}`;
  els.dialogWaxBadge.textContent = '封';
  els.dialogCapsuleTitle.textContent = cap.title;
  els.dialogCapsuleMeta.textContent = `Kategori: ${CATEGORY_NAMES[cap.category] || cap.category} · Disegel: ${new Date(cap.createdAt).toLocaleDateString('id-ID')}`;

  if (cap.isUnsealed) {
    els.dialogLetterContent.textContent = cap.content;
    els.dialogReflectionContainer.hidden = !cap.reflection;
    if (cap.reflection) {
      els.dialogReflectionInput.value = cap.reflection;
      els.dialogReflectionInput.readOnly = true;
    }
    els.dialogUnsealConfirmBtn.hidden = true;
    if (cap.companionReaction) {
      els.dialogCompanionBox.hidden = false;
      els.dialogCompanionName.textContent = state.companion?.personaName || 'Companion';
      els.dialogCompanionAvatar.src = state.companion?.personaAvatar || '/assets/companion-sora.png';
      els.dialogCompanionText.textContent = cap.companionReaction;
    } else {
      els.dialogCompanionBox.hidden = true;
    }
  } else {
    els.dialogLetterContent.textContent = 'Segel lilin masih utuh. Klik tombol di bawah untuk memecahkan segel dan membaca isi surat masa lalumu!';
    els.dialogReflectionContainer.hidden = false;
    els.dialogReflectionInput.value = '';
    els.dialogReflectionInput.readOnly = false;
    els.dialogCompanionBox.hidden = true;
    els.dialogUnsealConfirmBtn.hidden = false;
    els.dialogUnsealConfirmBtn.textContent = 'Pecahkan Segel Lilin (+15 XP)';
  }

  els.capsuleUnsealDialog.showModal();
}

async function handleUnsealConfirm() {
  const cap = state.activeDialogCapsule;
  if (!cap) return;

  els.dialogUnsealConfirmBtn.disabled = true;
  try {
    const reflection = els.dialogReflectionInput.value.trim();
    const data = await api(`/api/capsules/${cap.id}/unseal`, {
      method: 'POST',
      body: { reflection }
    });

    els.dialogLetterContent.textContent = data.capsule.content;
    els.dialogCompanionBox.hidden = false;
    els.dialogCompanionName.textContent = data.companion?.personaName || state.companion?.personaName || 'Companion';
    els.dialogCompanionAvatar.src = data.companion?.personaAvatar || state.companion?.personaAvatar || '/assets/companion-sora.png';
    els.dialogCompanionText.textContent = data.companionReaction;
    els.dialogUnsealConfirmBtn.hidden = true;

    if (data.companion) {
      state.companion = data.companion;
      renderCompanion();
    }

    showToast(`Segel lilin berhasil dipecahkan! +${data.bondXpEarned} Bond XP!`, 'success');
    await loadCapsules();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    els.dialogUnsealConfirmBtn.disabled = false;
  }
}

async function handleDeleteCapsule(id) {
  if (!confirm('Hapus kapsul waktu ini?')) return;
  try {
    await api(`/api/capsules/${id}`, { method: 'DELETE' });
    showToast('Kapsul waktu berhasil dihapus.', 'info');
    await loadCapsules();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleCreateCapsule(event) {
  event.preventDefault();
  const title = els.capsuleTitle.value.trim();
  const content = els.capsuleContent.value.trim();
  const category = els.capsuleCategory.value;
  const sealColor = state.selectedWaxColor;
  const isPublic = els.capsuleIsPublic.checked;

  if (!title || !content) return;

  const payload = {
    title,
    content,
    category,
    sealColor,
    isPublic
  };

  if (state.selectedUnlockPreset.type === 'duration') {
    payload.durationSec = state.selectedUnlockPreset.value;
  } else if (state.selectedUnlockPreset.type === 'target') {
    payload.unlockAt = state.selectedUnlockPreset.value;
  } else if (state.selectedUnlockPreset.type === 'custom') {
    const val = els.capsuleCustomDate.value;
    if (!val) {
      showToast('Harap pilih tanggal dan jam untuk waktu kustom.', 'error');
      return;
    }
    payload.unlockAt = new Date(val).toISOString();
  }

  const submitBtn = els.capsuleCreateForm.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.disabled = true;
  try {
    const data = await api('/api/capsules', {
      method: 'POST',
      body: payload
    });

    els.capsuleTitle.value = '';
    els.capsuleContent.value = '';
    els.capsuleIsPublic.checked = false;

    showToast(data.message || 'Kapsul berhasil disegel!', 'success');
    await loadCapsules();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    if (submitBtn) submitBtn.disabled = false;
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
  state.capsuleStats = capsuleData.stats || { total: 0, locked: 0, ready: 0, unsealed: 0 };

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

// Capsule Vault Event Listeners
for (const chip of els.waxChips) {
  chip.addEventListener('click', () => {
    state.selectedWaxColor = chip.dataset.color;
    for (const c of els.waxChips) {
      c.classList.toggle('is-active', c.dataset.color === state.selectedWaxColor);
    }
  });
}

for (const preset of els.capsulePresets) {
  preset.addEventListener('click', () => {
    for (const p of els.capsulePresets) {
      p.classList.remove('is-active');
    }
    preset.classList.add('is-active');

    if (preset.dataset.duration) {
      state.selectedUnlockPreset = { type: 'duration', value: Number(preset.dataset.duration) };
      els.capsuleCustomDateContainer.hidden = true;
    } else if (preset.dataset.target) {
      state.selectedUnlockPreset = { type: 'target', value: preset.dataset.target };
      els.capsuleCustomDateContainer.hidden = true;
    } else if (preset.dataset.custom) {
      state.selectedUnlockPreset = { type: 'custom' };
      els.capsuleCustomDateContainer.hidden = false;
      if (!els.capsuleCustomDate.value) {
        const tomorrow = new Date(Date.now() + 86400000);
        els.capsuleCustomDate.value = tomorrow.toISOString().slice(0, 16);
      }
    }
  });
}

for (const filter of els.capsuleFilterChips) {
  filter.addEventListener('click', async () => {
    state.capsuleFilter = filter.dataset.filter;
    for (const f of els.capsuleFilterChips) {
      f.classList.toggle('is-active', f.dataset.filter === state.capsuleFilter);
    }
    if (state.capsuleFilter === 'public_feed') {
      await loadPublicCapsules();
    } else {
      renderCapsules();
    }
  });
}

if (els.capsuleCreateForm) {
  els.capsuleCreateForm.addEventListener('submit', handleCreateCapsule);
}

if (els.dialogUnsealConfirmBtn) {
  els.dialogUnsealConfirmBtn.addEventListener('click', handleUnsealConfirm);
}

if (els.dialogCancelBtn) {
  els.dialogCancelBtn.addEventListener('click', () => {
    els.capsuleUnsealDialog.close();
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

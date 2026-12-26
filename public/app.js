(() => {
  'use strict';

  // Register PWA Service Worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  const AVATARS = ['🦁', '🦊', '🐼', '🐯', '🦉', '👑', '🔥', '⚡', '🌙', '🦋'];

  // Custom Illustrated SVG Card Emblems
  const CARD_SVG = {
    minus1: `<svg class="card-art-svg" viewBox="0 0 32 32" fill="none"><path d="M5 22L8 10L16 15L24 10L27 22H5Z" fill="#fde047" stroke="#f59e0b" stroke-width="2" stroke-linejoin="round"/><circle cx="16" cy="8" r="2.2" fill="#fff"/></svg>`,
    zero: `<svg class="card-art-svg" viewBox="0 0 32 32" fill="none"><path d="M16 4L19.5 11.5L27.5 12.5L21.5 18L23 26L16 22L9 26L10.5 18L4.5 12.5L12.5 11.5L16 4Z" fill="#fef08a" stroke="#fff" stroke-width="1.5"/></svg>`,
    peek_own: `<svg class="card-art-svg" viewBox="0 0 32 32" fill="none"><path d="M3 16C6.5 9.5 11 7 16 7C21 7 25.5 9.5 29 16C25.5 22.5 21 25 16 25C11 25 6.5 22.5 3 16Z" fill="rgba(28,16,2,0.18)" stroke="#1c1002" stroke-width="2.2"/><circle cx="16" cy="16" r="4.5" fill="#1c1002"/><circle cx="17.5" cy="14.5" r="1.4" fill="#fff"/></svg>`,
    peek_other: `<svg class="card-art-svg" viewBox="0 0 32 32" fill="none"><circle cx="11" cy="17" r="5.5" stroke="#fff" stroke-width="2.3" fill="rgba(255,255,255,0.18)"/><circle cx="21" cy="17" r="5.5" stroke="#fff" stroke-width="2.3" fill="rgba(255,255,255,0.18)"/><path d="M16 14L17 14M7 12L10 8M25 12L22 8" stroke="#fef08a" stroke-width="2.2" stroke-linecap="round"/></svg>`,
    swap_other: `<svg class="card-art-svg" viewBox="0 0 32 32" fill="none"><path d="M7 11H24M24 11L19.5 6.5M24 11L19.5 15.5" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M25 21H8M8 21L12.5 16.5M8 21L12.5 25.5" stroke="#fef08a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    kaab_dayer: `<svg class="card-art-svg" viewBox="0 0 32 32" fill="none"><circle cx="16" cy="16" r="10.5" stroke="#fef08a" stroke-width="2" stroke-dasharray="4 3"/><circle cx="16" cy="16" r="5.5" fill="#fff"/><circle cx="16" cy="16" r="2.5" fill="#be185d"/></svg>`,
    basra_card: `<svg class="card-art-svg" viewBox="0 0 32 32" fill="none"><path d="M18 3L7 17H16L14 29L25 15H16L18 3Z" fill="#fef08a" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
    plus20: `<svg class="card-art-svg" viewBox="0 0 32 32" fill="none"><path d="M16 4C16 4 24 10.5 24 18.5C24 23.2 20.4 27 16 27C11.6 27 8 23.2 8 18.5C8 14.5 10.5 11.5 12 10C12 12.5 13.5 14 14.5 14C14 10 16 4 16 4Z" fill="#fde047" stroke="#fff" stroke-width="1.5"/></svg>`,
    red_skrew: `<svg class="card-art-svg" viewBox="0 0 32 32" fill="none"><path d="M16 4L28 25H4L16 4Z" fill="#fde047" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><path d="M16 12V18" stroke="#9f1239" stroke-width="2.6" stroke-linecap="round"/><circle cx="16" cy="21.5" r="1.5" fill="#9f1239"/></svg>`,
  };

  function getCardSvg(card) {
    if (!card) return '';
    if (CARD_SVG[card.key]) return CARD_SVG[card.key];
    if (card.power && CARD_SVG[card.power]) return CARD_SVG[card.power];
    return '';
  }

  // Confetti Celebration Engine
  const confettiCanvas = document.getElementById('confetti-canvas');
  const confettiCtx = confettiCanvas ? confettiCanvas.getContext('2d') : null;
  let confettiPieces = [];
  let confettiRaf = null;

  function resizeConfetti() {
    if (!confettiCanvas) return;
    confettiCanvas.width = window.innerWidth;
    confettiCanvas.height = window.innerHeight;
  }
  window.addEventListener('resize', resizeConfetti);
  resizeConfetti();

  function launchConfetti(count = 75) {
    if (!confettiCtx) return;
    resizeConfetti();
    const colors = ['#fde047', '#f59e0b', '#34d399', '#38bdf8', '#f472b6', '#f43f5e', '#a78bfa'];
    for (let i = 0; i < count; i++) {
      confettiPieces.push({
        x: window.innerWidth * (0.2 + Math.random() * 0.6),
        y: window.innerHeight * 0.35 + (Math.random() - 0.5) * 60,
        vx: (Math.random() - 0.5) * 11,
        vy: -5 - Math.random() * 9,
        size: 6 + Math.random() * 6,
        color: colors[Math.floor(Math.random() * colors.length)],
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.3,
        life: 90 + Math.random() * 45,
      });
    }
    if (!confettiRaf) animateConfetti();
  }

  function animateConfetti() {
    if (!confettiCtx) return;
    confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    confettiPieces = confettiPieces.filter((p) => p.life > 0);
    for (const p of confettiPieces) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.32;
      p.rot += p.vrot;
      p.life -= 1;
      confettiCtx.save();
      confettiCtx.translate(p.x, p.y);
      confettiCtx.rotate(p.rot);
      confettiCtx.globalAlpha = Math.min(1, p.life / 25);
      confettiCtx.fillStyle = p.color;
      confettiCtx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
      confettiCtx.restore();
    }
    if (confettiPieces.length > 0) {
      confettiRaf = requestAnimationFrame(animateConfetti);
    } else {
      confettiRaf = null;
      confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    }
  }

  let calloutTimer = null;
  function showFxCallout(text, kind = 'skrew') {
    const el = $('fx-callout');
    if (!el) return;
    el.className = `fx-callout fx-${kind}`;
    el.textContent = text;
    void el.offsetWidth; // restart CSS animation
    clearTimeout(calloutTimer);
    calloutTimer = setTimeout(() => el.classList.add('hidden'), 1550);
  }

  // Persistent Player Profile
  let playerId = localStorage.getItem('skrew_pid');
  if (!playerId) {
    playerId = 'p_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    localStorage.setItem('skrew_pid', playerId);
  }
  let playerName = localStorage.getItem('skrew_name') || '';
  let playerAvatar = localStorage.getItem('skrew_avatar') || AVATARS[0];
  let soundEnabled = localStorage.getItem('skrew_sound') !== '0';

  // Client UI State
  let state = null;
  let basraMode = false;
  let soloBots = 3;
  let soloRounds = 5;
  let lastEventSeq = 0;
  let lastFlashSeq = 0;
  let flashOverlay = null;
  let reactionMap = {};
  let currentLobbyQrCode = null;
  let lastJoinUrl = '';

  // Socket.IO
  const socket = io({
    reconnection: true,
    reconnectionDelay: 800,
    reconnectionAttempts: 25,
  });

  // Web Audio Synthesizer
  let audioCtx = null;
  function playTone(freq, duration = 0.12, type = 'sine', vol = 0.14, delay = 0) {
    if (!soundEnabled) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime + delay);
      gain.gain.setValueAtTime(vol, audioCtx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + delay + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(audioCtx.currentTime + delay);
      osc.stop(audioCtx.currentTime + delay + duration);
    } catch (_) {}
  }

  const SFX = {
    tap: () => playTone(540, 0.055, 'triangle', 0.1),
    draw: () => { playTone(380, 0.08, 'sine', 0.12); playTone(580, 0.09, 'sine', 0.12, 0.06); },
    swap: () => { playTone(440, 0.08, 'triangle', 0.12); playTone(660, 0.1, 'triangle', 0.12, 0.07); },
    power: () => { playTone(523, 0.09, 'sine', 0.13); playTone(659, 0.09, 'sine', 0.13, 0.08); playTone(784, 0.15, 'sine', 0.14, 0.16); },
    basraOk: () => { playTone(587, 0.09, 'triangle', 0.16); playTone(880, 0.22, 'triangle', 0.18, 0.09); },
    basraFail: () => { playTone(220, 0.18, 'sawtooth', 0.14); playTone(165, 0.25, 'sawtooth', 0.14, 0.14); },
    skrew: () => { playTone(440, 0.14, 'sawtooth', 0.14); playTone(554, 0.14, 'sawtooth', 0.14, 0.13); playTone(659, 0.3, 'sawtooth', 0.16, 0.26); },
    win: () => { [523, 659, 784, 1046].forEach((f, i) => playTone(f, 0.18, 'triangle', 0.15, i * 0.1)); },
  };

  // DOM Helpers
  const $ = (id) => document.getElementById(id);
  const screens = {
    home: $('screen-home'),
    lobby: $('screen-lobby'),
    game: $('screen-game'),
  };

  function showScreen(name) {
    Object.entries(screens).forEach(([k, el]) => el.classList.toggle('active', k === name));
  }

  let toastTimer = null;
  function showToast(msg, ms = 2500) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
  }

  function openModal(id) { $(id).classList.remove('hidden'); }
  function closeModal(id) { $(id).classList.add('hidden'); }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // Render Illustrated Skrew Card Face
  function renderCardFace(card, compact = false) {
    if (!card) return '';
    const art = compact ? '' : getCardSvg(card);
    const sub = compact ? '' : `<div class="card-sub">${escapeHtml(card.nameAr || '')}</div>`;
    const pts = compact ? '' : `<div class="card-corner-top">${card.value > 0 ? '+' + card.value : card.value}</div>`;
    return `
      <div class="skrew-card c-${card.color || 'teal'}${art ? ' has-art' : ''}">
        <div class="card-inner-frame">
          ${pts}
          ${art}
          <div class="card-val">${escapeHtml(card.label)}</div>
          ${sub}
        </div>
      </div>
    `;
  }

  // Initialize Home UI
  function initHome() {
    $('input-name').value = playerName;
    $('selected-avatar-preview').textContent = playerAvatar;
    const picker = $('avatar-picker');
    picker.innerHTML = '';
    AVATARS.forEach((av) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'avatar-opt' + (av === playerAvatar ? ' selected' : '');
      btn.textContent = av;
      btn.addEventListener('click', () => {
        playerAvatar = av;
        localStorage.setItem('skrew_avatar', av);
        $('selected-avatar-preview').textContent = av;
        picker.querySelectorAll('.avatar-opt').forEach((b) => b.classList.toggle('selected', b === btn));
        SFX.tap();
      });
      picker.appendChild(btn);
    });

    $('input-name').addEventListener('input', (e) => {
      playerName = e.target.value.trim();
      localStorage.setItem('skrew_name', playerName);
    });

    // Auto-fill ?room=XXXX from QR scan or shared link
    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get('room');
    if (urlRoom) {
      $('input-room-code').value = urlRoom.toUpperCase();
      showToast(`جاهز لدخول غرفة ${urlRoom.toUpperCase()} — اكتب اسمك واضغط دخول!`);
    }
  }

  function getValidatedName() {
    const val = $('input-name').value.trim();
    if (!val) {
      const fallback = 'لاعب ' + Math.floor(10 + Math.random() * 89);
      $('input-name').value = fallback;
      playerName = fallback;
      localStorage.setItem('skrew_name', fallback);
      return fallback;
    }
    playerName = val;
    localStorage.setItem('skrew_name', val);
    return val;
  }

  async function fetchNetworkQr(roomCode, imgEl, urlEl) {
    try {
      const q = roomCode ? `?room=${encodeURIComponent(roomCode)}` : '';
      const res = await fetch(`/api/network-info${q}`);
      const data = await res.json();
      if (data.qrDataUrl) {
        imgEl.src = data.qrDataUrl;
        imgEl.classList.remove('hidden');
      }
      lastJoinUrl = data.joinUrl || data.baseUrl || window.location.href;
      if (urlEl) urlEl.textContent = lastJoinUrl;
    } catch (_) {}
  }

  function requireSocketConnected() {
    if (!socket.connected) {
      showToast('جاري الاتصال بالسيرفر... ثواني 🔄', 2800);
      socket.connect();
      return false;
    }
    return true;
  }

  // Home & Modal Buttons
  $('btn-create-room').addEventListener('click', () => {
    SFX.tap();
    if (!requireSocketConnected()) return;
    const name = getValidatedName();
    socket.emit('create_room', { playerId, name, avatar: playerAvatar, maxRounds: 5, isSolo: false }, (res) => {
      if (!res || !res.ok) return showToast(res?.error || 'حصل خطأ في إنشاء الغرفة');
      sessionStorage.setItem('skrew_active_room', res.code);
    });
  });

  $('btn-join-room').addEventListener('click', () => {
    SFX.tap();
    if (!requireSocketConnected()) return;
    const code = $('input-room-code').value.trim().toUpperCase();
    if (code.length < 3) return showToast('اكتب كود الغرفة الأول!');
    const name = getValidatedName();
    socket.emit('join_room', { code, playerId, name, avatar: playerAvatar }, (res) => {
      if (!res || !res.ok) return showToast(res?.error || 'تعذر دخول الغرفة');
      sessionStorage.setItem('skrew_active_room', res.code);
    });
  });

  $('btn-solo-open').addEventListener('click', () => { SFX.tap(); openModal('modal-solo'); });
  $('btn-rules-home').addEventListener('click', () => { SFX.tap(); openModal('modal-rules'); });
  $('btn-rules-lobby').addEventListener('click', () => { SFX.tap(); openModal('modal-rules'); });
  $('btn-rules-game').addEventListener('click', () => { SFX.tap(); openModal('modal-rules'); });
  $('btn-scoreboard').addEventListener('click', () => { SFX.tap(); renderScoreboardModal(); openModal('modal-scoreboard'); });

  $('btn-connect-phone').addEventListener('click', () => {
    SFX.tap();
    openModal('modal-phone');
    fetchNetworkQr('', $('home-qr'), $('home-url'));
  });

  $('btn-copy-home-url').addEventListener('click', () => {
    const url = lastJoinUrl || window.location.href;
    navigator.clipboard?.writeText(url).catch(() => {});
    showToast('تم نسخ لينك اللعبة! 📋');
    SFX.tap();
  });

  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.close));
  });

  // Solo Setup Pills
  $('solo-bot-pills').querySelectorAll('.round-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      soloBots = Number(btn.dataset.bots);
      $('solo-bot-pills').querySelectorAll('.round-pill').forEach((b) => b.classList.toggle('active', b === btn));
      SFX.tap();
    });
  });
  $('solo-round-pills').querySelectorAll('.round-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      soloRounds = Number(btn.dataset.rounds);
      $('solo-round-pills').querySelectorAll('.round-pill').forEach((b) => b.classList.toggle('active', b === btn));
      SFX.tap();
    });
  });
  $('btn-start-solo').addEventListener('click', () => {
    SFX.tap();
    if (!requireSocketConnected()) return;
    closeModal('modal-solo');
    const name = getValidatedName();
    socket.emit(
      'create_room',
      { playerId, name, avatar: playerAvatar, maxRounds: soloRounds, isSolo: true, botCount: soloBots },
      (res) => {
        if (!res || !res.ok) return showToast(res?.error || 'تعذر بدء اللعبة');
        sessionStorage.setItem('skrew_active_room', res.code);
      }
    );
  });

  // Lobby Controls
  $('btn-lobby-leave').addEventListener('click', leaveCurrentRoom);
  $('btn-game-leave').addEventListener('click', () => {
    if (confirm('عايز تخرج من الغرفة الحالية؟')) leaveCurrentRoom();
  });

  function leaveCurrentRoom() {
    socket.emit('leave_room');
    sessionStorage.removeItem('skrew_active_room');
    state = null;
    basraMode = false;
    currentLobbyQrCode = null;
    closeModal('modal-round');
    showScreen('home');
  }

  $('btn-copy-code').addEventListener('click', () => {
    if (!state) return;
    const shareText = lastJoinUrl || state.code;
    navigator.clipboard?.writeText(shareText).catch(() => {});
    showToast(`تم نسخ لينك الغرفة (${state.code}) 📋`);
    SFX.tap();
  });

  $('btn-add-bot').addEventListener('click', () => {
    SFX.tap();
    socket.emit('add_bot', {}, (res) => {
      if (res && !res.ok) showToast(res.error);
    });
  });

  $('host-settings').querySelectorAll('.round-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      SFX.tap();
      socket.emit('set_rounds', { rounds: Number(btn.dataset.rounds) });
    });
  });

  $('btn-start-match').addEventListener('click', () => {
    SFX.tap();
    socket.emit('start_match', {}, (res) => {
      if (res && !res.ok) showToast(res.error);
    });
  });

  // Sound toggle
  function updateSoundIcon() { $('btn-sound').textContent = soundEnabled ? '🔊' : '🔇'; }
  updateSoundIcon();
  $('btn-sound').addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    localStorage.setItem('skrew_sound', soundEnabled ? '1' : '0');
    updateSoundIcon();
    if (soundEnabled) SFX.tap();
  });

  // Game Table Listeners
  $('btn-confirm-peek').addEventListener('click', () => {
    SFX.tap();
    socket.emit('confirm_peek', {});
  });

  $('pile-deck').addEventListener('click', () => {
    if (!state || !state.isMyTurn || state.turnSubPhase !== 'choose_action') return;
    basraMode = false;
    SFX.draw();
    socket.emit('draw_deck', {}, (res) => {
      if (res && !res.ok) showToast(res.error);
    });
  });

  $('pile-discard').addEventListener('click', () => {
    if (!state || !state.isMyTurn) return;
    if (state.turnSubPhase === 'choose_action' && state.topDiscard) {
      basraMode = false;
      SFX.tap();
      socket.emit('start_take_discard', {}, (res) => {
        if (res && !res.ok) showToast(res.error);
      });
    } else if (state.turnSubPhase === 'swap_discard') {
      SFX.tap();
      socket.emit('cancel_take_discard', {});
    }
  });

  $('btn-basra-mode').addEventListener('click', () => {
    if (!state || !state.canBasra) {
      showToast('البصرة مش متاحة دلوقتي');
      return;
    }
    basraMode = !basraMode;
    SFX.tap();
    if (basraMode) showToast('اضغط على ورقتك المطابقة للأرض! ⚡', 2600);
    renderGame();
  });

  $('btn-call-skrew').addEventListener('click', () => {
    if (!state || !state.canCallSkrew) {
      if (state && state.turnCount < state.players.length) {
        showToast('تقدر تقول سكرو بعد ما الكل ياخد أول دور!');
      }
      return;
    }
    SFX.tap();
    openModal('modal-skrew-confirm');
  });

  $('btn-skrew-yes').addEventListener('click', () => {
    closeModal('modal-skrew-confirm');
    basraMode = false;
    socket.emit('call_skrew', {}, (res) => {
      if (res && !res.ok) showToast(res.error);
    });
  });

  $('btn-reactions-toggle').addEventListener('click', () => {
    $('reactions-bar').classList.toggle('hidden');
  });

  document.querySelectorAll('.react-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      socket.emit('send_reaction', { text: btn.dataset.text });
      $('reactions-bar').classList.add('hidden');
      SFX.tap();
    });
  });

  // Socket Events
  socket.on('connect', () => {
    const savedRoom = sessionStorage.getItem('skrew_active_room');
    if (savedRoom && !state) {
      socket.emit('join_room', { code: savedRoom, playerId, name: playerName || 'لاعب', avatar: playerAvatar }, (res) => {
        if (!res || !res.ok) sessionStorage.removeItem('skrew_active_room');
      });
    }
  });

  socket.on('reaction', ({ playerId: pid, text }) => {
    if (reactionMap[pid]?.timer) clearTimeout(reactionMap[pid].timer);
    reactionMap[pid] = {
      text,
      timer: setTimeout(() => {
        delete reactionMap[pid];
        if (state && state.phase !== 'lobby') renderOpponents();
      }, 3200),
    };
    if (pid === playerId) showToast(`إنت: ${text}`, 2000);
    else if (state && state.phase !== 'lobby') renderOpponents();
  });

  socket.on('game_state', (newState) => {
    state = newState;

    // Trigger SFX + Visual FX
    if (state.lastEvent && state.lastEvent.seq > lastEventSeq) {
      lastEventSeq = state.lastEvent.seq;
      const t = state.lastEvent.type;
      if (t === 'skrew_called') {
        SFX.skrew();
        showFxCallout('🔥 سكرو!! 🔥', 'skrew');
      } else if (t === 'basra_ok' || t === 'power_basra') {
        SFX.basraOk();
        showFxCallout('⚡ بصرة صح! ⚡', 'basra');
        launchConfetti(48);
      } else if (t === 'basra_fail') {
        SFX.basraFail();
        showFxCallout('😂 بصرة غلط!', 'fail');
      } else if (t === 'power_start') {
        SFX.power();
      } else if (t === 'swap_drawn' || t === 'swap_discard' || t === 'power_swap') {
        SFX.swap();
      } else if (t === 'round_over') {
        SFX.win();
        launchConfetti(60);
      } else if (t === 'match_over') {
        SFX.win();
        launchConfetti(120);
      }
    }

    // Wrong Basra flash card
    if (state.lastFlashCard && state.lastFlashCard.seq > lastFlashSeq) {
      lastFlashSeq = state.lastFlashCard.seq;
      flashOverlay = { ...state.lastFlashCard, expiresAt: Date.now() + 2200 };
      setTimeout(() => {
        flashOverlay = null;
        if (state && state.phase !== 'lobby') renderGame();
      }, 2250);
    }

    if (!state.canBasra) basraMode = false;

    if (state.phase === 'lobby') {
      closeModal('modal-round');
      showScreen('lobby');
      renderLobby();
    } else {
      showScreen('game');
      renderGame();
      if (state.phase === 'round_over' || state.phase === 'match_over') {
        renderRoundOverModal();
        openModal('modal-round');
      } else {
        closeModal('modal-round');
      }
    }
  });

  // Render Lobby
  function renderLobby() {
    const isHost = state.hostId === playerId;
    $('btn-copy-code').textContent = state.code;
    $('lobby-player-count').textContent = state.players.length;

    if (currentLobbyQrCode !== state.code) {
      currentLobbyQrCode = state.code;
      fetchNetworkQr(state.code, $('lobby-qr'), $('lobby-url'));
    }

    $('btn-add-bot').classList.toggle('hidden', !isHost || state.players.length >= 6);
    $('host-settings').classList.toggle('hidden', !isHost);
    $('btn-start-match').classList.toggle('hidden', !isHost);
    $('waiting-host-msg').classList.toggle('hidden', isHost);

    $('host-settings').querySelectorAll('.round-pill').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.rounds) === state.maxRounds);
    });

    const list = $('lobby-players');
    list.innerHTML = '';
    state.players.forEach((p) => {
      const row = document.createElement('div');
      row.className = 'lobby-player-row';
      row.innerHTML = `
        <div class="lp-info">
          <span class="lp-avatar">${escapeHtml(p.avatar)}</span>
          <span>${escapeHtml(p.name)}</span>
          ${p.isHost ? '<span class="lp-badge">صاحب الغرفة</span>' : ''}
          ${p.id === playerId ? '<span class="lp-badge">إنت</span>' : ''}
        </div>
        ${isHost && p.isBot ? `<button class="lp-remove" data-bot-id="${p.id}">حذف</button>` : ''}
      `;
      const rem = row.querySelector('.lp-remove');
      if (rem) {
        rem.addEventListener('click', () => {
          SFX.tap();
          socket.emit('remove_bot', { botId: p.id });
        });
      }
      list.appendChild(row);
    });
  }

  // Render Game Table
  function renderGame() {
    const me = state.players.find((p) => p.id === playerId);
    if (!me) return;

    $('badge-round').textContent = `جولة ${state.currentRound}/${state.maxRounds}`;
    $('badge-room-code').textContent = state.isSolo ? 'فردي' : state.code;
    $('my-avatar').textContent = me.avatar;
    $('my-name').textContent = me.name;
    $('my-total-score').textContent = me.totalScore;
    $('my-skrew-tag').classList.toggle('hidden', !me.isSkrewCaller);
    $('my-turn-pill').classList.toggle('hidden', !state.isMyTurn);

    renderOpponents();
    renderCenter();
    renderMyHand(me);
    renderDock();
  }

  function isOppSlotSelectable(oppId) {
    if (!state || !state.isMyTurn || state.turnSubPhase !== 'use_power' || !state.activePower) return false;
    const ap = state.activePower;
    if (ap.step === 'viewing') return false;
    if (ap.type === 'peek_other') return oppId !== playerId;
    if (ap.type === 'swap_other' && ap.step === 'select_second') return oppId !== playerId;
    if (ap.type === 'kaab_dayer') return ap.nextTargetId === oppId;
    return false;
  }

  function isMySlotSelectable() {
    if (!state) return false;
    if (state.phase === 'initial_peek' && !state.myPeekReady && state.myPeekCount < 2) return true;
    if (basraMode && state.canBasra) return true;
    if (!state.isMyTurn) return false;
    if (state.turnSubPhase === 'after_draw' || state.turnSubPhase === 'swap_discard') return true;
    if (state.turnSubPhase === 'use_power' && state.activePower && state.activePower.step !== 'viewing') {
      const ap = state.activePower;
      if (ap.type === 'peek_own' || ap.type === 'basra_card') return true;
      if (ap.type === 'swap_other' && ap.step === 'select') return true;
      if (ap.type === 'kaab_dayer' && ap.nextTargetId === playerId) return true;
    }
    return false;
  }

  function renderOpponents() {
    const container = $('opponents-area');
    const opps = state.players.filter((p) => p.id !== playerId);
    container.innerHTML = '';

    opps.forEach((opp) => {
      const pod = document.createElement('div');
      const isActive = state.phase === 'playing' && state.currentTurnId === opp.id;
      pod.className = 'opp-pod' + (isActive ? ' active-turn' : '') + (opp.isSkrewCaller ? ' skrew-caller' : '');

      const canPick = isOppSlotSelectable(opp.id);
      const cardsGrid = document.createElement('div');
      cardsGrid.className = 'opp-cards' + (opp.hand.length > 4 ? ' many-cards' : '');

      opp.hand.forEach((c) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        const isFlashed = flashOverlay && flashOverlay.playerId === opp.id && flashOverlay.slotIndex === c.slotIndex;
        const shownCard = !c.hidden ? c : isFlashed ? flashOverlay.card : null;

        if (shownCard) {
          btn.className = `opp-mini-card revealed c-${shownCard.color}`;
          btn.textContent = shownCard.label;
        } else {
          btn.className = 'opp-mini-card' + (canPick ? ' selectable' : '');
          btn.textContent = '✦';
        }

        if (canPick) {
          btn.addEventListener('click', () => {
            SFX.tap();
            socket.emit('power_select', { targetId: opp.id, slotIndex: c.slotIndex }, (res) => {
              if (res && !res.ok) showToast(res.error);
            });
          });
        }
        cardsGrid.appendChild(btn);
      });

      const react = reactionMap[opp.id];
      pod.innerHTML = `
        <div class="opp-head">
          <div class="opp-name-wrap">
            <span class="opp-avatar">${escapeHtml(opp.avatar)}</span>
            <span class="opp-name">${escapeHtml(opp.name)}${opp.isSkrewCaller ? ' 🔥' : ''}</span>
          </div>
          <span class="opp-score">${opp.totalScore}</span>
        </div>
      `;
      pod.appendChild(cardsGrid);

      if (react) {
        const bubble = document.createElement('div');
        bubble.className = 'opp-reaction';
        bubble.textContent = react.text;
        pod.appendChild(bubble);
      }

      container.appendChild(pod);
    });
  }

  function renderCenter() {
    const banner = $('status-banner');
    banner.className = 'status-banner';

    if (state.phase === 'initial_peek') {
      banner.classList.add('my-turn-banner');
      banner.textContent = state.myPeekReady
        ? 'مستنيين باقي اللاعبين يحفظوا ورقهم... ⏳'
        : `بص على ورقتين من ورقك واحفظهم! (${state.myPeekCount}/2)`;
    } else if (basraMode) {
      banner.classList.add('alert-banner');
      banner.textContent = '⚡ وضع البصرة: اضغط على ورقتك المطابقة لورقة الأرض!';
    } else if (state.phase === 'playing') {
      if (state.isMyTurn) {
        banner.classList.add('my-turn-banner');
        if (state.turnSubPhase === 'choose_action') {
          banner.textContent = state.skrewCallerId
            ? '🔥 دورك الأخير بعد سكرو! اسحب من الميدان أو الأرض'
            : '🎯 دورك! اسحب من الميدان أو خد من الأرض';
        } else if (state.turnSubPhase === 'after_draw') {
          banner.textContent = 'اختار ورقة من ورقك تبدّلها أو ارمي الورقة المسحوبة';
        } else if (state.turnSubPhase === 'swap_discard') {
          banner.textContent = 'اختار ورقة من ورقك تبدّلها بورقة الأرض (أو اضغط الأرض للإلغاء)';
        } else if (state.turnSubPhase === 'use_power') {
          banner.textContent = getPowerPromptText(state.activePower);
        }
      } else {
        banner.textContent = state.lastEvent?.textAr || 'استنى دورك...';
        if (state.skrewCallerId) banner.classList.add('alert-banner');
      }
    } else {
      banner.textContent = state.lastEvent?.textAr || 'انتهت الجولة!';
    }

    // Piles
    $('deck-count').textContent = state.deckCount;
    const deckCanTap = state.isMyTurn && state.turnSubPhase === 'choose_action';
    $('pile-deck').classList.toggle('glow-pile', deckCanTap);
    $('pile-deck').classList.toggle('disabled-pile', !deckCanTap);

    const discardSlot = $('discard-card-slot');
    if (state.topDiscard) {
      discardSlot.innerHTML = renderCardFace(state.topDiscard);
    } else {
      discardSlot.innerHTML = '<div class="card-face-down"><div class="down-inner"><span class="down-mark">فاضي</span></div></div>';
    }
    const discardCanTap = state.isMyTurn && ((state.turnSubPhase === 'choose_action' && !!state.topDiscard) || state.turnSubPhase === 'swap_discard');
    $('pile-discard').classList.toggle('glow-pile', discardCanTap && state.turnSubPhase === 'swap_discard');

    // Action Tray
    const tray = $('action-tray');
    tray.innerHTML = '';

    if (state.isMyTurn && state.turnSubPhase === 'after_draw' && state.drawnCard) {
      const c = state.drawnCard;
      tray.classList.remove('hidden');
      tray.innerHTML = `
        <div class="tray-card-preview">${renderCardFace(c)}</div>
        <div class="tray-info">
          <div class="tray-title">سحبت: ${escapeHtml(c.nameAr)} (${c.value > 0 ? '+' + c.value : c.value})</div>
          <div class="tray-desc">${escapeHtml(c.descAr)} • اضغط على ورقة من ورقك للتبديل</div>
          <div class="tray-btns">
            ${
              c.power
                ? `<button id="btn-discard-power" class="btn btn-gold btn-3d">⚡ ارميها وشغّل القدرة</button>
                   <button id="btn-discard-plain" class="btn btn-glass">ارميها بس</button>`
                : `<button id="btn-discard-plain" class="btn btn-crimson btn-3d">ارميها على الأرض</button>`
            }
          </div>
        </div>
      `;
      const pBtn = $('btn-discard-power');
      if (pBtn) pBtn.addEventListener('click', () => { SFX.tap(); socket.emit('discard_drawn', { usePower: true }); });
      const dBtn = $('btn-discard-plain');
      if (dBtn) dBtn.addEventListener('click', () => { SFX.tap(); socket.emit('discard_drawn', { usePower: false }); });
    } else if (state.isMyTurn && state.turnSubPhase === 'use_power' && state.activePower) {
      const ap = state.activePower;
      tray.classList.remove('hidden');
      if (ap.step === 'viewing' && ap.peeked) {
        const targetPlayer = state.players.find((p) => p.id === ap.peeked.targetId);
        tray.innerHTML = `
          <div class="tray-card-preview">${renderCardFace(ap.peeked.card)}</div>
          <div class="tray-info">
            <div class="tray-title">👀 ورقة ${escapeHtml(targetPlayer?.name || '')}</div>
            <div class="tray-desc">احفظها كويس قبل ما تقفلها!</div>
            <div class="tray-btns">
              <button id="btn-power-done" class="btn btn-gold btn-3d">حفظتها ✅</button>
            </div>
          </div>
        `;
        $('btn-power-done').addEventListener('click', () => { SFX.tap(); socket.emit('power_finish', {}); });
      } else {
        tray.innerHTML = `
          <div class="tray-info">
            <div class="tray-title">⚡ ${escapeHtml(ap.cardName)}</div>
            <div class="tray-desc">${escapeHtml(getPowerPromptText(ap))}</div>
            <div class="tray-btns">
              <button id="btn-power-skip" class="btn btn-glass">تخطي القدرة</button>
            </div>
          </div>
        `;
        $('btn-power-skip').addEventListener('click', () => { SFX.tap(); socket.emit('power_skip', {}); });
      }
    } else {
      tray.classList.add('hidden');
    }
  }

  function getPowerPromptText(ap) {
    if (!ap) return '';
    if (ap.step === 'viewing') return 'بص على الورقة واحفظها ثم اضغط «حفظتها»';
    if (ap.type === 'peek_own') return 'اختار ورقة من ورقك تبص فيها 👀';
    if (ap.type === 'peek_other') return 'اختار ورقة عند أي خصم فوق تتجسس عليها 🕵️';
    if (ap.type === 'swap_other') {
      return ap.step === 'select'
        ? 'خد وهات (1/2): اختار ورقة من ورقك الأول'
        : 'خد وهات (2/2): دلوقتي اختار ورقة عند أي خصم فوق!';
    }
    if (ap.type === 'kaab_dayer') {
      const target = state.players.find((p) => p.id === ap.nextTargetId);
      if (target) {
        return target.id === playerId
          ? 'كعب داير: اختار ورقة من ورقك إنت تبص فيها 👁'
          : `كعب داير: اختار ورقة من عند ${target.name} فوق 👁`;
      }
      return 'كعب داير: اختار ورقة تبص فيها';
    }
    if (ap.type === 'basra_card') return 'البصرة: اختار ورقة من ورقك ترميها وتتخلص منها! ✨';
    return '';
  }

  function renderMyHand(me) {
    const handEl = $('my-hand');
    handEl.innerHTML = '';
    handEl.className = 'my-hand' + (me.hand.length === 5 ? ' hand-5' : me.hand.length >= 6 ? ' hand-6' : '');

    const selectable = isMySlotSelectable();

    me.hand.forEach((card) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isSelectedSwap =
        state.activePower &&
        state.activePower.playerId === playerId &&
        state.activePower.type === 'swap_other' &&
        state.activePower.mySlot === card.slotIndex;

      const isFlashed = flashOverlay && flashOverlay.playerId === playerId && flashOverlay.slotIndex === card.slotIndex;
      const shownCard = !card.hidden ? card : isFlashed ? flashOverlay.card : null;

      btn.className =
        'hand-slot' +
        (selectable ? ' selectable' : '') +
        (isSelectedSwap ? ' selected-slot' : '') +
        (shownCard ? ' is-flipped' : '');

      btn.innerHTML = `
        <span class="slot-num">${card.slotIndex + 1}</span>
        <div class="card-3d-inner">
          <div class="card-3d-face card-3d-back">
            <div class="card-face-down">
              <div class="down-inner">
                <span class="down-diamond">✦</span>
                <span class="down-mark">سكرو</span>
                <span class="down-diamond">✦</span>
              </div>
            </div>
          </div>
          <div class="card-3d-face card-3d-front">
            ${shownCard ? renderCardFace(shownCard) : ''}
          </div>
        </div>
      `;

      btn.addEventListener('click', () => handleMyCardClick(card.slotIndex));
      handEl.appendChild(btn);
    });
  }

  function handleMyCardClick(slotIndex) {
    if (!state) return;

    if (state.phase === 'initial_peek' && !state.myPeekReady) {
      SFX.tap();
      socket.emit('initial_peek', { slotIndex }, (res) => {
        if (res && !res.ok) showToast(res.error);
      });
      return;
    }

    if (basraMode && state.canBasra) {
      basraMode = false;
      socket.emit('attempt_basra', { slotIndex }, (res) => {
        if (res && !res.ok) showToast(res.error);
      });
      return;
    }

    if (!state.isMyTurn) return;

    if (state.turnSubPhase === 'after_draw') {
      socket.emit('swap_drawn', { slotIndex }, (res) => {
        if (res && !res.ok) showToast(res.error);
      });
      return;
    }

    if (state.turnSubPhase === 'swap_discard') {
      socket.emit('swap_discard', { slotIndex }, (res) => {
        if (res && !res.ok) showToast(res.error);
      });
      return;
    }

    if (state.turnSubPhase === 'use_power' && state.activePower && state.activePower.step !== 'viewing') {
      const ap = state.activePower;
      if (
        ap.type === 'peek_own' ||
        ap.type === 'basra_card' ||
        (ap.type === 'swap_other' && ap.step === 'select') ||
        (ap.type === 'kaab_dayer' && ap.nextTargetId === playerId)
      ) {
        SFX.tap();
        socket.emit('power_select', { targetId: playerId, slotIndex }, (res) => {
          if (res && !res.ok) showToast(res.error);
        });
      }
    }
  }

  function renderDock() {
    const isPeek = state.phase === 'initial_peek';
    const isPlaying = state.phase === 'playing';
    $('dock-peek').classList.toggle('hidden', !isPeek);
    $('dock-play').classList.toggle('hidden', !isPlaying);

    if (isPeek) {
      $('peek-progress').textContent = state.myPeekReady
        ? 'جاهز! مستنيين الباقي ⏳'
        : `بصيت على (${state.myPeekCount}/2)`;
      $('btn-confirm-peek').disabled = state.myPeekReady;
    }

    if (isPlaying) {
      const bBtn = $('btn-basra-mode');
      bBtn.disabled = !state.canBasra;
      bBtn.classList.toggle('active-mode', basraMode);
      bBtn.textContent = basraMode ? 'إلغاء البصرة ✕' : '⚡ بصرة!';

      const sBtn = $('btn-call-skrew');
      sBtn.disabled = !state.canCallSkrew;
    }
  }

  // Round Over / Match Over Modal
  function renderRoundOverModal() {
    const isMatchOver = state.phase === 'match_over';
    const isHost = state.hostId === playerId || state.isSolo;
    $('round-modal-title').textContent = isMatchOver
      ? '🏆 انتهت اللعبة!'
      : `✨ نتيجة الجولة ${state.currentRound} من ${state.maxRounds}`;

    const sorted = [...state.players].sort((a, b) =>
      isMatchOver ? a.totalScore - b.totalScore : a.lastRoundScore - b.lastRoundScore
    );

    const winner = sorted[0];
    $('round-winner-banner').textContent = isMatchOver
      ? `👑 الفائز بالبطولة: ${winner.avatar} ${winner.name} (${winner.totalScore} نقطة)`
      : `🌟 أقل سكور في الجولة: ${winner.avatar} ${winner.name} (${winner.lastRoundScore} نقطة)`;

    const list = $('round-results-list');
    list.innerHTML = '';
    sorted.forEach((p, idx) => {
      const badge =
        p.skrewResult === 'won'
          ? '<span class="res-badge-win">سكرو ناجح = 0 🎉</span>'
          : p.skrewResult === 'penalized'
          ? '<span class="res-badge-fail">سكرو فاشل ×2 💀</span>'
          : '';
      const cardsHtml = p.hand
        .map((c) => `<span class="res-mini-chip c-${c.color}">${escapeHtml(c.label)}</span>`)
        .join('');
      const row = document.createElement('div');
      row.className = 'res-row';
      row.innerHTML = `
        <div class="res-top">
          <div class="res-name">
            <span>#${idx + 1}</span>
            <span>${escapeHtml(p.avatar)}</span>
            <span>${escapeHtml(p.name)}</span>
            ${badge}
          </div>
          <div class="res-points">الجولة: ${p.lastRoundScore} | الإجمالي: ${p.totalScore}</div>
        </div>
        <div class="res-cards">${cardsHtml || '<span class="muted-text">خلص كل ورقه! 🎉</span>'}</div>
      `;
      list.appendChild(row);
    });

    const actions = $('round-modal-actions');
    actions.innerHTML = '';
    if (isHost) {
      const btn = document.createElement('button');
      btn.className = 'btn btn-gold btn-3d btn-lg';
      btn.textContent = isMatchOver ? '🔄 العب جيم جديد' : '➡️ الجولة التالية';
      btn.addEventListener('click', () => {
        SFX.tap();
        socket.emit(isMatchOver ? 'restart_match' : 'next_round', {});
      });
      actions.appendChild(btn);
    } else {
      const msg = document.createElement('div');
      msg.className = 'waiting-msg';
      msg.textContent = 'مستنيين صاحب الغرفة يكمل... ⏳';
      actions.appendChild(msg);
    }

    const leaveBtn = document.createElement('button');
    leaveBtn.className = 'btn btn-glass';
    leaveBtn.textContent = 'الرجوع للرئيسية';
    leaveBtn.addEventListener('click', leaveCurrentRoom);
    actions.appendChild(leaveBtn);
  }

  function renderScoreboardModal() {
    if (!state) return;
    const container = $('scoreboard-content');
    const sorted = [...state.players].sort((a, b) => a.totalScore - b.totalScore);
    let html = '<table class="score-table"><thead><tr><th>اللاعب</th>';
    state.roundHistory.forEach((r) => { html += `<th>ج${r.round}</th>`; });
    html += '<th>الإجمالي</th></tr></thead><tbody>';
    sorted.forEach((p) => {
      html += `<tr><td>${escapeHtml(p.avatar)} ${escapeHtml(p.name)}</td>`;
      state.roundHistory.forEach((r) => { html += `<td>${r.scores[p.id] ?? '-'}</td>`; });
      html += `<td><strong>${p.totalScore}</strong></td></tr>`;
    });
    html += '</tbody></table>';
    container.innerHTML = html;
  }

  initHome();
})();

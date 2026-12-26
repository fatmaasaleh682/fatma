(() => {
  'use strict';

  // Register PWA Service Worker (relative path for GitHub Pages compatibility)
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  const { SkrewRoom } = window.SkrewEngine;
  const AVATARS = ['🦁', '🦊', '🐼', '🐯', '🦉', '👑', '🔥', '⚡', '🌙', '🦋'];

  // Map Skrew cards to our bespoke Modern Egyptian Pharaoh Pop character illustrations
  const CARD_ART = {
    minus1: './art/char_minus1.jpg',
    zero: './art/char_zero.jpg',
    '7': './art/char_peek_own.jpg',
    '8': './art/char_peek_own.jpg',
    '9': './art/char_peek_other.jpg',
    '10': './art/char_peek_other.jpg',
    swap: './art/char_swap.jpg',
    kaab: './art/char_kaab.jpg',
    basra: './art/char_basra.jpg',
    plus20: './art/char_red_skrew.jpg',
    red_skrew: './art/char_red_skrew.jpg',
  };

  // Preload all character art so flips are instantaneous
  Object.values(CARD_ART).concat(['./art/card_back.jpg', './art/table_bg.jpg']).forEach((src) => {
    const img = new Image();
    img.src = src;
  });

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
    const colors = ['#fde047', '#f59e0b', '#34d399', '#38bdf8', '#f472b6', '#f43f5e', '#fb923c'];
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

  // Persistent Profile
  let playerId = localStorage.getItem('skrew_pid');
  if (!playerId) {
    playerId = 'p_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    localStorage.setItem('skrew_pid', playerId);
  }
  let playerName = localStorage.getItem('skrew_name') || '';
  let playerAvatar = localStorage.getItem('skrew_avatar') || AVATARS[0];
  let soundEnabled = localStorage.getItem('skrew_sound') !== '0';

  // UI State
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

  // =====================================================================
  // SERVERLESS GAME ENGINE + PEERJS P2P MULTIPLAYER CONTROLLER
  // Works 100% free forever on GitHub Pages (Solo offline + P2P online!)
  // =====================================================================
  const PEER_PREFIX = 'skrew-eg-room-';
  const PEER_CONFIG = {
    debug: 0,
    config: {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:global.stun.twilio.com:3478' },
      ],
    },
  };

  let mode = null; // 'solo' | 'host' | 'guest'
  let hostRoom = null;
  let botTimer = null;
  let peer = null;
  let guestConnections = new Map(); // playerId -> DataConnection (on Host)
  let hostConnection = null; // DataConnection to Host (on Guest)

  function generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
  }

  function destroyNetwork() {
    clearTimeout(botTimer);
    botTimer = null;
    hostRoom = null;
    mode = null;
    guestConnections.forEach((c) => { try { c.close(); } catch (_) {} });
    guestConnections.clear();
    if (hostConnection) { try { hostConnection.close(); } catch (_) {} hostConnection = null; }
    if (peer) { try { peer.destroy(); } catch (_) {} peer = null; }
  }

  function broadcastHostState() {
    if (!hostRoom) return;
    // Update local host UI
    applyIncomingState(hostRoom.getStateForPlayer(playerId));
    // Push sanitized private state to each connected guest phone
    for (const [pid, conn] of guestConnections.entries()) {
      if (conn && conn.open) {
        try {
          conn.send({ type: 'game_state', state: hostRoom.getStateForPlayer(pid) });
        } catch (_) {}
      }
    }
    scheduleLocalBots();
  }

  function broadcastHostReaction(pid, name, text) {
    handleIncomingReaction({ playerId: pid, name, text });
    for (const conn of guestConnections.values()) {
      if (conn && conn.open) {
        try { conn.send({ type: 'reaction', playerId: pid, name, text }); } catch (_) {}
      }
    }
  }

  function scheduleLocalBots() {
    clearTimeout(botTimer);
    botTimer = null;
    if (!hostRoom || hostRoom.phase !== 'playing') return;

    const current = hostRoom.getCurrentPlayer();
    const botTurn = current && current.isBot;
    const hasAnyBot = hostRoom.players.some((p) => p.isBot);

    if (botTurn) {
      const delay = hostRoom.turnSubPhase === 'after_draw' ? 1100 : hostRoom.turnSubPhase === 'use_power' ? 950 : 1050;
      botTimer = setTimeout(() => {
        if (!hostRoom) return;
        const acted = hostRoom.runBotStep();
        if (acted) broadcastHostState();
      }, delay);
    } else if (hasAnyBot && hostRoom.turnSubPhase === 'choose_action' && !hostRoom.basraUsedOnTopCard) {
      botTimer = setTimeout(() => {
        if (!hostRoom || hostRoom.phase !== 'playing') return;
        const cur = hostRoom.getCurrentPlayer();
        if (cur && !cur.isBot && hostRoom.turnSubPhase === 'choose_action' && !hostRoom.basraUsedOnTopCard) {
          const acted = hostRoom.runBotStep();
          if (acted) broadcastHostState();
        }
      }, 2400);
    }
  }

  function executeRoomAction(room, actorId, action, payload = {}) {
    switch (action) {
      case 'add_bot':
        return room.hostId === actorId ? room.addBot() : { ok: false, error: 'صاحب الغرفة بس يقدر يضيف بوت' };
      case 'remove_bot': {
        if (room.hostId !== actorId) return { ok: false };
        const t = room.getPlayer(payload.botId);
        return t && t.isBot ? room.removePlayer(payload.botId) : { ok: false };
      }
      case 'set_rounds':
        return room.hostId === actorId ? room.setMaxRounds(payload.rounds) : { ok: false };
      case 'start_match': return room.startMatch(actorId);
      case 'initial_peek': return room.initialPeekCard(actorId, payload.slotIndex);
      case 'confirm_peek': return room.confirmInitialPeek(actorId);
      case 'draw_deck': return room.drawDeck(actorId);
      case 'start_take_discard': return room.startTakeDiscard(actorId);
      case 'cancel_take_discard': return room.cancelTakeDiscard(actorId);
      case 'swap_discard': return room.swapWithDiscard(actorId, payload.slotIndex);
      case 'swap_drawn': return room.swapWithDrawn(actorId, payload.slotIndex);
      case 'discard_drawn': return room.discardDrawn(actorId, payload.usePower !== false);
      case 'power_select': return room.usePowerSelect(actorId, payload.targetId, payload.slotIndex);
      case 'power_finish': return room.finishPowerStep(actorId);
      case 'power_skip': return room.skipPower(actorId);
      case 'attempt_basra': return room.attemptBasra(actorId, payload.slotIndex);
      case 'call_skrew': return room.callSkrew(actorId);
      case 'next_round': return room.nextRound(actorId);
      case 'restart_match': return room.restartMatch(actorId);
      default: return { ok: false, error: 'حركة غير معروفة' };
    }
  }

  function dispatchAction(action, payload = {}, cb = null) {
    if (mode === 'solo' || mode === 'host') {
      if (!hostRoom) return;
      const res = executeRoomAction(hostRoom, playerId, action, payload);
      if (cb) cb(res);
      if (!res || res.ok) broadcastHostState();
    } else if (mode === 'guest') {
      if (!hostConnection || !hostConnection.open) {
        showToast('الاتصال بالغرفة انقطع — جاري المحاولة 🔄');
        return;
      }
      hostConnection.send({ type: 'action', playerId, action, payload });
    }
  }

  function startSoloGame(name, botCount, maxRounds) {
    destroyNetwork();
    mode = 'solo';
    const code = 'SOLO';
    hostRoom = new SkrewRoom(
      code,
      { id: playerId, name, avatar: playerAvatar, isBot: false },
      { maxRounds, isSolo: true }
    );
    const count = Math.min(5, Math.max(1, Number(botCount) || 3));
    for (let i = 0; i < count; i++) hostRoom.addBot();
    hostRoom.startMatch(playerId);
    broadcastHostState();
  }

  function createOnlineRoom(name) {
    if (typeof window.Peer === 'undefined') {
      showToast('جاري تحميل الاتصال الأونلاين... حاول تاني بعد ثانية');
      return;
    }
    destroyNetwork();
    mode = 'host';
    const code = generateRoomCode();
    hostRoom = new SkrewRoom(
      code,
      { id: playerId, name, avatar: playerAvatar, isBot: false },
      { maxRounds: 5, isSolo: false }
    );

    const netHint = $('lobby-net-status');
    if (netHint) netHint.textContent = 'جاري فتح الغرفة الأونلاين... ⏳';
    broadcastHostState();

    peer = new window.Peer(PEER_PREFIX + code, PEER_CONFIG);
    peer.on('open', () => {
      const h = $('lobby-net-status');
      if (h) h.textContent = '✅ الغرفة مفتوحة أونلاين — ابعت الكود أو الـ QR لصحابك!';
    });

    peer.on('error', (err) => {
      if (err && err.type === 'unavailable-id') {
        createOnlineRoom(name);
        return;
      }
      const h = $('lobby-net-status');
      if (h) h.textContent = '⚠️ تأكد من اتصال الإنترنت للعب الأونلاين';
    });

    peer.on('connection', (conn) => {
      let guestPid = null;
      conn.on('data', (msg) => {
        if (!msg || !hostRoom) return;
        if (msg.type === 'join') {
          guestPid = msg.playerId;
          const existing = hostRoom.getPlayer(guestPid);
          if (existing) {
            existing.connected = true;
            guestConnections.set(guestPid, conn);
            conn.send({ type: 'join_result', ok: true, code: hostRoom.code });
            broadcastHostState();
          } else {
            const res = hostRoom.addPlayer({
              id: guestPid,
              name: msg.name,
              avatar: msg.avatar,
              isBot: false,
            });
            conn.send({ type: 'join_result', ok: res.ok, error: res.error, code: hostRoom.code });
            if (res.ok) {
              guestConnections.set(guestPid, conn);
              broadcastHostState();
            }
          }
        } else if (msg.type === 'action' && guestPid) {
          const res = executeRoomAction(hostRoom, guestPid, msg.action, msg.payload || {});
          if (res && !res.ok && res.error) {
            conn.send({ type: 'error', error: res.error });
          } else {
            broadcastHostState();
          }
        } else if (msg.type === 'reaction' && guestPid) {
          const p = hostRoom.getPlayer(guestPid);
          if (p) broadcastHostReaction(p.id, p.name, String(msg.text || '').slice(0, 32));
        } else if (msg.type === 'leave' && guestPid) {
          guestConnections.delete(guestPid);
          hostRoom.removePlayer(guestPid);
          broadcastHostState();
        }
      });

      conn.on('close', () => {
        if (guestPid && hostRoom) {
          guestConnections.delete(guestPid);
          const p = hostRoom.getPlayer(guestPid);
          if (p) p.connected = false;
          if (hostRoom.phase === 'initial_peek') hostRoom.checkAllPeekReady();
          broadcastHostState();
        }
      });
    });
  }

  function joinOnlineRoom(code, name) {
    if (typeof window.Peer === 'undefined') {
      showToast('جاري تحميل الاتصال الأونلاين... حاول تاني بعد ثانية');
      return;
    }
    const cleanCode = code.trim().toUpperCase();
    destroyNetwork();
    mode = 'guest';
    showToast(`جاري الدخول لغرفة ${cleanCode}... ⏳`, 4000);

    peer = new window.Peer(PEER_CONFIG);
    let settled = false;

    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        destroyNetwork();
        showToast('تعذر العثور على الغرفة — اتأكد إن الكود صح وإن صاحب الغرفة فاتحها!', 3600);
      }
    }, 10000);

    peer.on('open', () => {
      const conn = peer.connect(PEER_PREFIX + cleanCode, { reliable: true });
      hostConnection = conn;

      conn.on('open', () => {
        conn.send({ type: 'join', playerId, name, avatar: playerAvatar });
      });

      conn.on('data', (msg) => {
        if (!msg) return;
        if (msg.type === 'join_result') {
          settled = true;
          clearTimeout(timeout);
          if (!msg.ok) {
            destroyNetwork();
            showToast(msg.error || 'تعذر دخول الغرفة');
          } else {
            showToast(`دخلت غرفة ${cleanCode} بنجاح! 🎉`);
          }
        } else if (msg.type === 'game_state') {
          settled = true;
          clearTimeout(timeout);
          applyIncomingState(msg.state);
        } else if (msg.type === 'reaction') {
          handleIncomingReaction(msg);
        } else if (msg.type === 'error' && msg.error) {
          showToast(msg.error);
        }
      });

      conn.on('close', () => {
        if (mode === 'guest') {
          showToast('انقطع الاتصال بصاحب الغرفة ⚠️', 3200);
        }
      });
    });

    peer.on('error', () => {
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        destroyNetwork();
        showToast('كود الغرفة غير موجود أو صاحب الغرفة قفلها!', 3500);
      }
    });
  }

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

  let calloutTimer = null;
  function showFxCallout(text, kind = 'skrew') {
    const el = $('fx-callout');
    if (!el) return;
    el.className = `fx-callout fx-${kind}`;
    el.textContent = text;
    void el.offsetWidth;
    clearTimeout(calloutTimer);
    calloutTimer = setTimeout(() => el.classList.add('hidden'), 1550);
  }

  function openModal(id) { $(id).classList.remove('hidden'); }
  function closeModal(id) { $(id).classList.add('hidden'); }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // Render Illustrated Character Card OR Egyptian Jewel Number Card
  function renderCardFace(card) {
    if (!card) return '';
    const artUrl = CARD_ART[card.key];
    if (artUrl) {
      const pts = card.value > 0 ? `+${card.value}` : `${card.value}`;
      const showSeparatePts = card.label !== String(card.value) && card.label !== pts;
      return `
        <div class="skrew-card has-char-art">
          <img class="char-art-img" src="${artUrl}" alt="${escapeHtml(card.nameAr || card.label)}" />
          <div class="char-top-badge">${escapeHtml(card.label)}</div>
          ${showSeparatePts ? `<div class="char-pts-pill">${pts}</div>` : ''}
          <div class="char-bottom-ribbon">${escapeHtml(card.nameAr || '')}</div>
        </div>
      `;
    }
    return `
      <div class="skrew-card num-card c-${card.color || 'teal'}">
        <div class="card-inner-frame">
          <div class="card-corner-top">+${card.value}</div>
          <div class="card-lotus-top">✦</div>
          <div class="card-val">${escapeHtml(card.label)}</div>
          <div class="card-sub">${escapeHtml(card.nameAr || '')}</div>
        </div>
      </div>
    `;
  }

  // Build Share URL & QR Code client-side (works on GitHub Pages with zero backend!)
  function setQrDisplay(roomCode, imgEl, urlEl) {
    const base = window.location.origin + window.location.pathname;
    const joinUrl = roomCode ? `${base}?room=${encodeURIComponent(roomCode)}` : base;
    lastJoinUrl = joinUrl;
    if (urlEl) urlEl.textContent = joinUrl;
    if (imgEl) {
      imgEl.src = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=6&color=1b0f08&bgcolor=ffffff&data=${encodeURIComponent(joinUrl)}`;
      imgEl.classList.remove('hidden');
    }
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

  // Home & Modal Listeners
  $('btn-create-room').addEventListener('click', () => {
    SFX.tap();
    createOnlineRoom(getValidatedName());
  });

  $('btn-join-room').addEventListener('click', () => {
    SFX.tap();
    const code = $('input-room-code').value.trim().toUpperCase();
    if (code.length < 3) return showToast('اكتب كود الغرفة الأول!');
    joinOnlineRoom(code, getValidatedName());
  });

  $('btn-solo-open').addEventListener('click', () => { SFX.tap(); openModal('modal-solo'); });
  $('btn-rules-home').addEventListener('click', () => { SFX.tap(); openModal('modal-rules'); });
  $('btn-rules-lobby').addEventListener('click', () => { SFX.tap(); openModal('modal-rules'); });
  $('btn-rules-game').addEventListener('click', () => { SFX.tap(); openModal('modal-rules'); });
  $('btn-scoreboard').addEventListener('click', () => { SFX.tap(); renderScoreboardModal(); openModal('modal-scoreboard'); });

  $('btn-connect-phone').addEventListener('click', () => {
    SFX.tap();
    openModal('modal-phone');
    setQrDisplay('', $('home-qr'), $('home-url'));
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
    closeModal('modal-solo');
    startSoloGame(getValidatedName(), soloBots, soloRounds);
  });

  // Lobby Controls
  $('btn-lobby-leave').addEventListener('click', leaveCurrentRoom);
  $('btn-game-leave').addEventListener('click', () => {
    if (confirm('عايز تخرج من الغرفة الحالية؟')) leaveCurrentRoom();
  });

  function leaveCurrentRoom() {
    if (mode === 'guest' && hostConnection && hostConnection.open) {
      try { hostConnection.send({ type: 'leave', playerId }); } catch (_) {}
    }
    destroyNetwork();
    state = null;
    basraMode = false;
    currentLobbyQrCode = null;
    closeModal('modal-round');
    showScreen('home');
  }

  $('btn-copy-code').addEventListener('click', () => {
    if (!state) return;
    navigator.clipboard?.writeText(lastJoinUrl || state.code).catch(() => {});
    showToast(`تم نسخ لينك الغرفة (${state.code}) 📋`);
    SFX.tap();
  });

  $('btn-add-bot').addEventListener('click', () => {
    SFX.tap();
    dispatchAction('add_bot', {}, (res) => { if (res && !res.ok) showToast(res.error); });
  });

  $('host-settings').querySelectorAll('.round-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      SFX.tap();
      dispatchAction('set_rounds', { rounds: Number(btn.dataset.rounds) });
    });
  });

  $('btn-start-match').addEventListener('click', () => {
    SFX.tap();
    dispatchAction('start_match', {}, (res) => { if (res && !res.ok) showToast(res.error); });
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
    dispatchAction('confirm_peek');
  });

  $('pile-deck').addEventListener('click', () => {
    if (!state || !state.isMyTurn || state.turnSubPhase !== 'choose_action') return;
    basraMode = false;
    SFX.draw();
    dispatchAction('draw_deck', {}, (res) => { if (res && !res.ok) showToast(res.error); });
  });

  $('pile-discard').addEventListener('click', () => {
    if (!state || !state.isMyTurn) return;
    if (state.turnSubPhase === 'choose_action' && state.topDiscard) {
      basraMode = false;
      SFX.tap();
      dispatchAction('start_take_discard', {}, (res) => { if (res && !res.ok) showToast(res.error); });
    } else if (state.turnSubPhase === 'swap_discard') {
      SFX.tap();
      dispatchAction('cancel_take_discard');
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
    dispatchAction('call_skrew', {}, (res) => { if (res && !res.ok) showToast(res.error); });
  });

  $('btn-reactions-toggle').addEventListener('click', () => {
    $('reactions-bar').classList.toggle('hidden');
  });

  document.querySelectorAll('.react-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const text = btn.dataset.text;
      if (mode === 'solo' || mode === 'host') {
        broadcastHostReaction(playerId, playerName || 'أنا', text);
      } else if (mode === 'guest' && hostConnection && hostConnection.open) {
        hostConnection.send({ type: 'reaction', playerId, text });
      }
      $('reactions-bar').classList.add('hidden');
      SFX.tap();
    });
  });

  function handleIncomingReaction({ playerId: pid, text }) {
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
  }

  function applyIncomingState(newState) {
    state = newState;

    if (state.lastEvent && state.lastEvent.seq > lastEventSeq) {
      lastEventSeq = state.lastEvent.seq;
      const t = state.lastEvent.type;
      if (t === 'skrew_called') { SFX.skrew(); showFxCallout('🔥 سكرو!! 🔥', 'skrew'); }
      else if (t === 'basra_ok' || t === 'power_basra') { SFX.basraOk(); showFxCallout('⚡ بصرة صح! ⚡', 'basra'); launchConfetti(48); }
      else if (t === 'basra_fail') { SFX.basraFail(); showFxCallout('😂 بصرة غلط!', 'fail'); }
      else if (t === 'power_start') SFX.power();
      else if (t === 'swap_drawn' || t === 'swap_discard' || t === 'power_swap') SFX.swap();
      else if (t === 'round_over') { SFX.win(); launchConfetti(60); }
      else if (t === 'match_over') { SFX.win(); launchConfetti(120); }
    }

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
  }

  // Render Lobby
  function renderLobby() {
    const isHost = state.hostId === playerId;
    $('btn-copy-code').textContent = state.code;
    $('lobby-player-count').textContent = state.players.length;

    if (currentLobbyQrCode !== state.code) {
      currentLobbyQrCode = state.code;
      setQrDisplay(state.code, $('lobby-qr'), $('lobby-url'));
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
          dispatchAction('remove_bot', { botId: p.id });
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
        }

        if (canPick) {
          btn.addEventListener('click', () => {
            SFX.tap();
            dispatchAction('power_select', { targetId: opp.id, slotIndex: c.slotIndex }, (res) => {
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

    $('deck-count').textContent = state.deckCount;
    const deckCanTap = state.isMyTurn && state.turnSubPhase === 'choose_action';
    $('pile-deck').classList.toggle('glow-pile', deckCanTap);
    $('pile-deck').classList.toggle('disabled-pile', !deckCanTap);

    const discardSlot = $('discard-card-slot');
    if (state.topDiscard) {
      discardSlot.innerHTML = renderCardFace(state.topDiscard);
    } else {
      discardSlot.innerHTML = '<div class="card-face-down"></div>';
    }
    const discardCanTap = state.isMyTurn && ((state.turnSubPhase === 'choose_action' && !!state.topDiscard) || state.turnSubPhase === 'swap_discard');
    $('pile-discard').classList.toggle('glow-pile', discardCanTap && state.turnSubPhase === 'swap_discard');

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
      if (pBtn) pBtn.addEventListener('click', () => { SFX.tap(); dispatchAction('discard_drawn', { usePower: true }); });
      const dBtn = $('btn-discard-plain');
      if (dBtn) dBtn.addEventListener('click', () => { SFX.tap(); dispatchAction('discard_drawn', { usePower: false }); });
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
        $('btn-power-done').addEventListener('click', () => { SFX.tap(); dispatchAction('power_finish'); });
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
        $('btn-power-skip').addEventListener('click', () => { SFX.tap(); dispatchAction('power_skip'); });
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
            <div class="card-face-down"></div>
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
      dispatchAction('initial_peek', { slotIndex }, (res) => { if (res && !res.ok) showToast(res.error); });
      return;
    }

    if (basraMode && state.canBasra) {
      basraMode = false;
      dispatchAction('attempt_basra', { slotIndex }, (res) => { if (res && !res.ok) showToast(res.error); });
      return;
    }

    if (!state.isMyTurn) return;

    if (state.turnSubPhase === 'after_draw') {
      dispatchAction('swap_drawn', { slotIndex }, (res) => { if (res && !res.ok) showToast(res.error); });
      return;
    }

    if (state.turnSubPhase === 'swap_discard') {
      dispatchAction('swap_discard', { slotIndex }, (res) => { if (res && !res.ok) showToast(res.error); });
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
        dispatchAction('power_select', { targetId: playerId, slotIndex }, (res) => {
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
        dispatchAction(isMatchOver ? 'restart_match' : 'next_round');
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

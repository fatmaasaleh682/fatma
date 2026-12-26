const express = require('express');
const http = require('http');
const os = require('os');
const path = require('path');
const QRCode = require('qrcode');
const { Server } = require('socket.io');
const { SkrewRoom } = require('./game-engine');

const PORT = process.env.PORT || 3000;
const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
  pingInterval: 10000,
  pingTimeout: 25000,
});

app.get('/health', (_req, res) => {
  res.status(200).json({ ok: true, rooms: rooms.size, uptime: Math.floor(process.uptime()) });
});

app.use(express.static(path.join(__dirname, 'public')));

// Detect local Wi-Fi IPv4 address for easy mobile access
function getLocalIp() {
  const nets = os.networkInterfaces();
  const candidates = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal && !net.address.startsWith('169.254.')) {
        candidates.push({ name, address: net.address });
      }
    }
  }
  const wifi = candidates.find((c) => /wi-?fi|wlan|wireless/i.test(c.name));
  return (wifi || candidates[0] || { address: 'localhost' }).address;
}

app.get('/api/network-info', async (req, res) => {
  const hostHeader = req.headers.host || '';
  const localIp = getLocalIp();
  const isLocalHost = hostHeader.startsWith('localhost') || hostHeader.startsWith('127.0.0.1');
  const roomCode = (req.query.room || '').toString().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

  // If accessed via public cloud URL, keep that origin; if via laptop localhost, provide LAN IP so phones can connect!
  let baseUrl;
  if (isLocalHost || !hostHeader) {
    baseUrl = `http://${localIp}:${PORT}`;
  } else {
    const proto = req.headers['x-forwarded-proto'] || 'http';
    baseUrl = `${proto}://${hostHeader}`;
  }

  const joinUrl = roomCode ? `${baseUrl}/?room=${roomCode}` : baseUrl;
  try {
    const qrDataUrl = await QRCode.toDataURL(joinUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#0b221a', light: '#ffffff' },
    });
    res.json({ localIp, port: PORT, baseUrl, joinUrl, qrDataUrl });
  } catch (err) {
    res.json({ localIp, port: PORT, baseUrl, joinUrl, qrDataUrl: null });
  }
});

// Room Storage
const rooms = new Map(); // code -> SkrewRoom
const botTimers = new Map(); // code -> timeoutId
const socketMeta = new Map(); // socketId -> { roomCode, playerId }

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let attempt = 0; attempt < 20; attempt++) {
    code = '';
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `SK${Math.floor(10 + Math.random() * 89)}`;
}

function broadcastRoom(room) {
  for (const player of room.players) {
    if (!player.isBot && player.socketId) {
      const sock = io.sockets.sockets.get(player.socketId);
      if (sock) {
        sock.emit('game_state', room.getStateForPlayer(player.id));
      }
    }
  }
  scheduleBotIfNeeded(room);
}

function scheduleBotIfNeeded(room) {
  if (botTimers.has(room.code)) {
    clearTimeout(botTimers.get(room.code));
    botTimers.delete(room.code);
  }
  if (room.phase !== 'playing') return;

  const current = room.getCurrentPlayer();
  const botTurn = current && current.isBot;
  const hasAnyBot = room.players.some((p) => p.isBot);

  if (botTurn) {
    const delay = room.turnSubPhase === 'after_draw' ? 1100 : room.turnSubPhase === 'use_power' ? 950 : 1050;
    const t = setTimeout(() => {
      botTimers.delete(room.code);
      if (!rooms.has(room.code)) return;
      const acted = room.runBotStep();
      if (acted) {
        broadcastRoom(room);
      }
    }, delay);
    botTimers.set(room.code, t);
  } else if (hasAnyBot && room.turnSubPhase === 'choose_action' && !room.basraUsedOnTopCard) {
    // Allow a slight human-like reaction window before a bot tries Basra on a discard
    const t = setTimeout(() => {
      botTimers.delete(room.code);
      if (!rooms.has(room.code) || room.phase !== 'playing') return;
      if (room.turnSubPhase === 'choose_action' && !room.basraUsedOnTopCard) {
        const cur = room.getCurrentPlayer();
        if (cur && !cur.isBot) {
          const acted = room.runBotStep();
          if (acted) broadcastRoom(room);
        }
      }
    }, 2400);
    botTimers.set(room.code, t);
  }
}

function cleanupRoomIfEmpty(room) {
  const hasConnectedHuman = room.players.some((p) => !p.isBot && p.connected);
  if (!hasConnectedHuman) {
    setTimeout(() => {
      const stillEmpty = room.players.every((p) => p.isBot || !p.connected);
      if (stillEmpty && rooms.get(room.code) === room) {
        if (botTimers.has(room.code)) {
          clearTimeout(botTimers.get(room.code));
          botTimers.delete(room.code);
        }
        rooms.delete(room.code);
      }
    }, 120000); // 2 min grace for mobile reconnects
  }
}

io.on('connection', (socket) => {
  socket.on('create_room', ({ playerId, name, avatar, maxRounds, isSolo, botCount }, cb) => {
    const code = generateRoomCode();
    const pid = playerId || `p_${socket.id}`;
    const room = new SkrewRoom(
      code,
      { id: pid, name, avatar, isBot: false, socketId: socket.id },
      { maxRounds: maxRounds || 5, isSolo: !!isSolo }
    );
    rooms.set(code, room);
    socketMeta.set(socket.id, { roomCode: code, playerId: pid });
    socket.join(code);

    if (isSolo) {
      const count = Math.min(5, Math.max(1, Number(botCount) || 3));
      for (let i = 0; i < count; i++) {
        room.addBot();
      }
      room.startMatch(pid);
    }

    if (cb) cb({ ok: true, code, playerId: pid });
    broadcastRoom(room);
  });

  socket.on('join_room', ({ code, playerId, name, avatar }, cb) => {
    const cleanCode = (code || '').toString().trim().toUpperCase();
    const room = rooms.get(cleanCode);
    if (!room) {
      if (cb) cb({ ok: false, error: 'كود الغرفة غير موجود — اتأكدي من الكود!' });
      return;
    }

    const pid = playerId || `p_${socket.id}`;
    const existing = room.getPlayer(pid);
    if (existing) {
      existing.socketId = socket.id;
      existing.connected = true;
      socketMeta.set(socket.id, { roomCode: cleanCode, playerId: pid });
      socket.join(cleanCode);
      if (cb) cb({ ok: true, code: cleanCode, playerId: pid });
      broadcastRoom(room);
      return;
    }

    const res = room.addPlayer({ id: pid, name, avatar, isBot: false, socketId: socket.id });
    if (!res.ok) {
      if (cb) cb(res);
      return;
    }
    socketMeta.set(socket.id, { roomCode: cleanCode, playerId: pid });
    socket.join(cleanCode);
    if (cb) cb({ ok: true, code: cleanCode, playerId: pid });
    broadcastRoom(room);
  });

  socket.on('leave_room', () => {
    const meta = socketMeta.get(socket.id);
    if (!meta) return;
    const room = rooms.get(meta.roomCode);
    socket.leave(meta.roomCode);
    socketMeta.delete(socket.id);
    if (room) {
      room.removePlayer(meta.playerId);
      broadcastRoom(room);
      cleanupRoomIfEmpty(room);
    }
  });

  function withRoom(handler) {
    return (payload, cb) => {
      const meta = socketMeta.get(socket.id);
      if (!meta) {
        if (cb) cb({ ok: false, error: 'مش جوه غرفة!' });
        return;
      }
      const room = rooms.get(meta.roomCode);
      if (!room) {
        if (cb) cb({ ok: false, error: 'الغرفة انتهت' });
        return;
      }
      const res = handler(room, meta.playerId, payload || {});
      if (cb) cb(res || { ok: true });
      if (!res || res.ok) {
        broadcastRoom(room);
      }
    };
  }

  socket.on('add_bot', withRoom((room, pid) => {
    if (room.hostId !== pid) return { ok: false, error: 'صاحب الغرفة بس يقدر يضيف بوت' };
    return room.addBot();
  }));

  socket.on('remove_bot', withRoom((room, pid, { botId }) => {
    if (room.hostId !== pid) return { ok: false, error: 'صاحب الغرفة بس يقدر يشيل بوت' };
    const target = room.getPlayer(botId);
    if (!target || !target.isBot) return { ok: false };
    return room.removePlayer(botId);
  }));

  socket.on('set_rounds', withRoom((room, pid, { rounds }) => {
    if (room.hostId !== pid) return { ok: false };
    return room.setMaxRounds(rounds);
  }));

  socket.on('start_match', withRoom((room, pid) => room.startMatch(pid)));
  socket.on('initial_peek', withRoom((room, pid, { slotIndex }) => room.initialPeekCard(pid, slotIndex)));
  socket.on('confirm_peek', withRoom((room, pid) => room.confirmInitialPeek(pid)));
  socket.on('draw_deck', withRoom((room, pid) => room.drawDeck(pid)));
  socket.on('start_take_discard', withRoom((room, pid) => room.startTakeDiscard(pid)));
  socket.on('cancel_take_discard', withRoom((room, pid) => room.cancelTakeDiscard(pid)));
  socket.on('swap_discard', withRoom((room, pid, { slotIndex }) => room.swapWithDiscard(pid, slotIndex)));
  socket.on('swap_drawn', withRoom((room, pid, { slotIndex }) => room.swapWithDrawn(pid, slotIndex)));
  socket.on('discard_drawn', withRoom((room, pid, { usePower }) => room.discardDrawn(pid, usePower !== false)));
  socket.on('power_select', withRoom((room, pid, { targetId, slotIndex }) => room.usePowerSelect(pid, targetId, slotIndex)));
  socket.on('power_finish', withRoom((room, pid) => room.finishPowerStep(pid)));
  socket.on('power_skip', withRoom((room, pid) => room.skipPower(pid)));
  socket.on('attempt_basra', withRoom((room, pid, { slotIndex }) => room.attemptBasra(pid, slotIndex)));
  socket.on('call_skrew', withRoom((room, pid) => room.callSkrew(pid)));
  socket.on('next_round', withRoom((room, pid) => room.nextRound(pid)));
  socket.on('restart_match', withRoom((room, pid) => room.restartMatch(pid)));

  socket.on('send_reaction', ({ text }) => {
    const meta = socketMeta.get(socket.id);
    if (!meta) return;
    const room = rooms.get(meta.roomCode);
    if (!room) return;
    const player = room.getPlayer(meta.playerId);
    if (!player) return;
    const clean = (text || '').toString().slice(0, 32);
    if (!clean) return;
    io.to(meta.roomCode).emit('reaction', {
      playerId: player.id,
      name: player.name,
      text: clean,
    });
  });

  socket.on('disconnect', () => {
    const meta = socketMeta.get(socket.id);
    if (!meta) return;
    const room = rooms.get(meta.roomCode);
    socketMeta.delete(socket.id);
    if (room) {
      const p = room.getPlayer(meta.playerId);
      if (p) {
        p.connected = false;
        p.socketId = null;
      }
      if (room.phase === 'initial_peek') {
        room.checkAllPeekReady();
      }
      broadcastRoom(room);
      cleanupRoomIfEmpty(room);
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  const ip = getLocalIp();
  console.log('\n================================================');
  console.log('🃏  لعبة سكرو (Skrew Mobile) شغالة دلوقتي!');
  console.log(`💻  على اللابتوب:  http://localhost:${PORT}`);
  console.log(`📱  على الموبايل (نفس الواي فاي):  http://${ip}:${PORT}`);
  console.log('================================================\n');
});

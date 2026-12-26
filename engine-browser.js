(function(global){
/**
 * Skrew (سكرو) — Authentic Egyptian Card Game Engine
 * Authoritative game state manager supporting Multiplayer (Wi-Fi/Online) + Smart AI Bots
 */

const CARD_DEFINITIONS = [
  { key: 'minus1', label: '-1', nameAr: 'سكرو أسود', value: -1, count: 2, color: 'black', power: null, descAr: 'أقوى كارت في اللعبة! ينقصك نقطة' },
  { key: 'zero', label: '0', nameAr: 'سكرو أخضر', value: 0, count: 4, color: 'green', power: null, descAr: 'صفر نقط — ممتاز!' },
  { key: '1', label: '1', nameAr: 'واحد', value: 1, count: 4, color: 'teal', power: null, descAr: 'نقطة واحدة' },
  { key: '2', label: '2', nameAr: 'اتنين', value: 2, count: 4, color: 'teal', power: null, descAr: 'نقطتين' },
  { key: '3', label: '3', nameAr: 'تلاتة', value: 3, count: 4, color: 'blue', power: null, descAr: '٣ نقط' },
  { key: '4', label: '4', nameAr: 'أربعة', value: 4, count: 4, color: 'blue', power: null, descAr: '٤ نقط' },
  { key: '5', label: '5', nameAr: 'خمسة', value: 5, count: 4, color: 'indigo', power: null, descAr: '٥ نقط' },
  { key: '6', label: '6', nameAr: 'ستة', value: 6, count: 4, color: 'indigo', power: null, descAr: '٦ نقط' },
  { key: '7', label: '7', nameAr: 'بص في ورقتك', value: 7, count: 4, color: 'amber', power: 'peek_own', descAr: 'بص على ورقة من ورقك المقلوب' },
  { key: '8', label: '8', nameAr: 'بص في ورقتك', value: 8, count: 4, color: 'amber', power: 'peek_own', descAr: 'بص على ورقة من ورقك المقلوب' },
  { key: '9', label: '9', nameAr: 'بص في ورقة غيرك', value: 9, count: 4, color: 'purple', power: 'peek_other', descAr: 'اتجسس على ورقة عند أي خصم' },
  { key: '10', label: '10', nameAr: 'بص في ورقة غيرك', value: 10, count: 4, color: 'purple', power: 'peek_other', descAr: 'اتجسس على ورقة عند أي خصم' },
  { key: 'swap', label: '⇄', nameAr: 'خد وهات', value: 10, count: 4, color: 'orange', power: 'swap_other', descAr: 'بدّل ورقة من ورقك بورقة عند خصمك' },
  { key: 'kaab', label: '👁', nameAr: 'كعب داير', value: 10, count: 4, color: 'pink', power: 'kaab_dayer', descAr: 'بص في ورقة من عند كل لاعب على الطاولة' },
  { key: 'basra', label: '✦', nameAr: 'البصرة', value: 10, count: 4, color: 'cyan', power: 'basra_card', descAr: 'ارمي أي ورقة من ورقك وتخلص منها!' },
  { key: 'plus20', label: '+20', nameAr: 'عشرين', value: 20, count: 2, color: 'red', power: null, descAr: 'رقم تقيل! اتخلص منه بسرعة' },
  { key: 'red_skrew', label: '+25', nameAr: 'سكرو أحمر', value: 25, count: 2, color: 'crimson', power: null, descAr: 'أسوأ كارت في اللعبة! ٢٥ نقطة' },
];

const BOT_NAMES = ['أبو حميد', 'كريم', 'سارة', 'يوسف', 'ندى'];
const AVATARS = ['🦁', '🦊', '🐼', '🐯', '🦉', '🐙', '👑', '🔥', '⚡', '🌙'];

let cardUidCounter = 1;

function createDeck() {
  const deck = [];
  for (const def of CARD_DEFINITIONS) {
    for (let i = 0; i < def.count; i++) {
      deck.push({
        uid: `c_${cardUidCounter++}`,
        key: def.key,
        label: def.label,
        nameAr: def.nameAr,
        value: def.value,
        color: def.color,
        power: def.power,
        descAr: def.descAr,
      });
    }
  }
  return shuffle(deck);
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

class SkrewRoom {
  constructor(roomCode, hostPlayer, options = {}) {
    this.code = roomCode;
    this.hostId = hostPlayer.id;
    this.maxRounds = options.maxRounds || 5;
    this.isSolo = !!options.isSolo;
    this.phase = 'lobby'; // lobby | initial_peek | playing | round_over | match_over
    this.players = [];
    this.deck = [];
    this.discardPile = [];
    this.currentTurnIndex = 0;
    this.turnCount = 0;
    this.turnSubPhase = 'choose_action'; // choose_action | after_draw | swap_discard | use_power
    this.drawnCard = null;
    this.activePower = null; // { type, playerId, step, mySlot, remainingTargets, peekedCard }
    this.skrewCallerId = null;
    this.finalTurnsRemaining = 0;
    this.basraUsedOnTopCard = false;
    this.currentRound = 0;
    this.roundHistory = [];
    this.lastEvent = null;
    this.eventSeq = 0;
    this.peekState = {}; // playerId -> { peekedSlots: number[], ready: boolean, currentPeek: { targetId, slotIndex, card } | null }
    this.botMemory = {}; // botId -> { [playerId]: { [slotIndex]: card } }
    this.lastFlashCard = null; // { playerId, slotIndex, card, reason, seq }
    this.createdAt = Date.now();

    this.addPlayer(hostPlayer);
  }

  emitEvent(type, textAr, extra = {}) {
    this.eventSeq += 1;
    this.lastEvent = {
      seq: this.eventSeq,
      type,
      textAr,
      at: Date.now(),
      ...extra,
    };
  }

  addPlayer({ id, name, avatar, isBot = false, socketId = null }) {
    if (this.phase !== 'lobby') {
      return { ok: false, error: 'اللعبة بدأت بالفعل!' };
    }
    if (this.players.length >= 6) {
      return { ok: false, error: 'الغرفة ممتلئة (الحد الأقصى ٦ لاعبين)' };
    }
    const existing = this.players.find((p) => p.id === id);
    if (existing) {
      existing.socketId = socketId;
      existing.connected = true;
      return { ok: true, player: existing };
    }
    const cleanName = (name || 'لاعب').trim().slice(0, 16) || 'لاعب';
    const player = {
      id,
      name: cleanName,
      avatar: avatar || AVATARS[this.players.length % AVATARS.length],
      isBot,
      socketId,
      connected: true,
      hand: [],
      totalScore: 0,
      lastRoundScore: 0,
      lastRoundRaw: 0,
      skrewResult: null, // 'won' | 'penalized' | null
    };
    this.players.push(player);
    this.emitEvent('join', `انضم ${player.name} للطاولة`);
    return { ok: true, player };
  }

  addBot() {
    if (this.phase !== 'lobby') return { ok: false, error: 'اللعبة بدأت بالفعل' };
    if (this.players.length >= 6) return { ok: false, error: 'الغرفة ممتلئة' };
    const usedNames = new Set(this.players.map((p) => p.name));
    const botName = BOT_NAMES.find((n) => !usedNames.has(n)) || `بوت ${this.players.length} 🤖`;
    const botId = `bot_${Date.now()}_${Math.floor(Math.random() * 9999)}`;
    return this.addPlayer({
      id: botId,
      name: botName,
      avatar: '🤖',
      isBot: true,
      socketId: null,
    });
  }

  removePlayer(playerId) {
    const idx = this.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return { ok: false };
    const removed = this.players[idx];
    if (this.phase === 'lobby') {
      this.players.splice(idx, 1);
      if (this.hostId === playerId && this.players.length > 0) {
        const nextHuman = this.players.find((p) => !p.isBot) || this.players[0];
        this.hostId = nextHuman.id;
      }
      this.emitEvent('leave', `غادر ${removed.name}`);
      return { ok: true };
    } else {
      // Mid-game disconnect: mark offline (can convert to bot or allow reconnect)
      removed.connected = false;
      removed.socketId = null;
      this.emitEvent('disconnect', `انقطع اتصال ${removed.name}`);
      return { ok: true };
    }
  }

  setMaxRounds(rounds) {
    if (this.phase !== 'lobby') return { ok: false };
    if ([3, 5, 7].includes(Number(rounds))) {
      this.maxRounds = Number(rounds);
      return { ok: true };
    }
    return { ok: false };
  }

  startMatch(requesterId) {
    if (requesterId !== this.hostId) {
      return { ok: false, error: 'فقط صاحب الغرفة يقدر يبدأ اللعبة' };
    }
    if (this.players.length < 2) {
      return { ok: false, error: 'محتاجين لاعبين على الأقل (أو ضيف بوت!)' };
    }
    this.currentRound = 0;
    this.roundHistory = [];
    for (const p of this.players) {
      p.totalScore = 0;
      p.lastRoundScore = 0;
      p.lastRoundRaw = 0;
      p.skrewResult = null;
    }
    this.startRound();
    return { ok: true };
  }

  startRound() {
    this.currentRound += 1;
    this.deck = createDeck();
    this.discardPile = [];
    this.turnCount = 0;
    this.currentTurnIndex = (this.currentRound - 1) % this.players.length;
    this.turnSubPhase = 'choose_action';
    this.drawnCard = null;
    this.activePower = null;
    this.skrewCallerId = null;
    this.finalTurnsRemaining = 0;
    this.basraUsedOnTopCard = false;
    this.lastFlashCard = null;
    this.peekState = {};
    this.botMemory = {};

    for (const p of this.players) {
      p.hand = [this.drawFromDeckInternal(), this.drawFromDeckInternal(), this.drawFromDeckInternal(), this.drawFromDeckInternal()];
      p.lastRoundScore = 0;
      p.lastRoundRaw = 0;
      p.skrewResult = null;
      if (p.isBot) {
        this.peekState[p.id] = { peekedSlots: [2, 3], ready: true, currentPeek: null };
        this.botMemory[p.id] = {};
        this.botMemory[p.id][p.id] = {
          2: { ...p.hand[2] },
          3: { ...p.hand[3] },
        };
      } else {
        this.peekState[p.id] = { peekedSlots: [], ready: false, currentPeek: null };
      }
    }

    // Place 1 starter card on discard pile
    const firstDiscard = this.drawFromDeckInternal();
    this.discardPile.push(firstDiscard);

    this.phase = 'initial_peek';
    this.emitEvent('round_start', `بدأت الجولة ${this.currentRound} — بص على ورقتين من ورقك واحفظهم!`);

    // If all players are bots (edge case), start immediately
    this.checkAllPeekReady();
  }

  drawFromDeckInternal() {
    if (this.deck.length === 0) {
      if (this.discardPile.length <= 1) {
        // Fallback: generate fresh cards if completely exhausted
        this.deck = createDeck();
      } else {
        const top = this.discardPile.pop();
        this.deck = shuffle(this.discardPile);
        this.discardPile = [top];
        this.emitEvent('reshuffle', 'تم خلط ورق الأرض من جديد 🔄');
      }
    }
    return this.deck.pop();
  }

  // Initial Peek Phase Actions
  initialPeekCard(playerId, slotIndex) {
    if (this.phase !== 'initial_peek') return { ok: false, error: 'مش وقت الحفظ دلوقتي' };
    const player = this.getPlayer(playerId);
    if (!player) return { ok: false, error: 'لاعب غير موجود' };
    const ps = this.peekState[playerId];
    if (!ps || ps.ready) return { ok: false, error: 'إنت أكدت إنك جاهز بالفعل' };
    if (slotIndex < 0 || slotIndex >= player.hand.length) return { ok: false, error: 'ورقة غير صالحة' };

    if (!ps.peekedSlots.includes(slotIndex)) {
      if (ps.peekedSlots.length >= 2) {
        return { ok: false, error: 'مسموح تبص على ورقتين بس في البداية!' };
      }
      ps.peekedSlots.push(slotIndex);
    }
    return { ok: true };
  }

  confirmInitialPeek(playerId) {
    if (this.phase !== 'initial_peek') return { ok: false };
    const ps = this.peekState[playerId];
    if (!ps) return { ok: false };
    ps.ready = true;
    this.checkAllPeekReady();
    return { ok: true };
  }

  checkAllPeekReady() {
    if (this.phase !== 'initial_peek') return;
    const allReady = this.players.every((p) => p.isBot || !p.connected || (this.peekState[p.id] && this.peekState[p.id].ready));
    if (allReady) {
      this.phase = 'playing';
      const cur = this.getCurrentPlayer();
      this.emitEvent('turn_start', `دور ${cur.name} 🎯`);
    }
  }

  getPlayer(id) {
    return this.players.find((p) => p.id === id) || null;
  }

  getCurrentPlayer() {
    return this.players[this.currentTurnIndex] || null;
  }

  canCallSkrew() {
    return (
      this.phase === 'playing' &&
      this.turnSubPhase === 'choose_action' &&
      !this.skrewCallerId &&
      this.turnCount >= this.players.length
    );
  }

  // Main Turn Actions
  drawDeck(playerId) {
    const check = this.validateTurn(playerId, 'choose_action');
    if (!check.ok) return check;
    this.drawnCard = this.drawFromDeckInternal();
    this.turnSubPhase = 'after_draw';
    this.emitEvent('draw_deck', `${check.player.name} سحب ورقة من الميدان`, { actorId: playerId });
    return { ok: true };
  }

  startTakeDiscard(playerId) {
    const check = this.validateTurn(playerId, 'choose_action');
    if (!check.ok) return check;
    if (this.discardPile.length === 0) return { ok: false, error: 'الأرض فاضية!' };
    this.turnSubPhase = 'swap_discard';
    return { ok: true };
  }

  cancelTakeDiscard(playerId) {
    const check = this.validateTurn(playerId, 'swap_discard');
    if (!check.ok) return check;
    this.turnSubPhase = 'choose_action';
    return { ok: true };
  }

  swapWithDiscard(playerId, slotIndex) {
    const check = this.validateTurn(playerId, 'swap_discard');
    if (!check.ok) return check;
    const player = check.player;
    if (slotIndex < 0 || slotIndex >= player.hand.length) {
      return { ok: false, error: 'اختار ورقة صح من ورقك' };
    }
    const taken = this.discardPile.pop();
    const oldCard = player.hand[slotIndex];
    player.hand[slotIndex] = taken;
    this.discardPile.push(oldCard);
    this.basraUsedOnTopCard = false;

    // Everyone saw what card went into player's slotIndex!
    this.updateBotsAfterKnownPlacement(player.id, slotIndex, taken);
    this.emitEvent('swap_discard', `${player.name} خد «${taken.label}» من الأرض ورمى «${oldCard.label}»`, {
      actorId: playerId,
      card: oldCard,
    });
    this.advanceTurn();
    return { ok: true };
  }

  swapWithDrawn(playerId, slotIndex) {
    const check = this.validateTurn(playerId, 'after_draw');
    if (!check.ok) return check;
    const player = check.player;
    if (slotIndex < 0 || slotIndex >= player.hand.length) {
      return { ok: false, error: 'اختار ورقة صح من ورقك' };
    }
    const newCard = this.drawnCard;
    const oldCard = player.hand[slotIndex];
    player.hand[slotIndex] = newCard;
    this.drawnCard = null;
    this.discardPile.push(oldCard);
    this.basraUsedOnTopCard = false;

    this.invalidateBotsSlot(player.id, slotIndex);
    if (player.isBot) {
      this.rememberForBot(player.id, player.id, slotIndex, newCard);
    }

    this.emitEvent('swap_drawn', `${player.name} بدّل ورقة ورمى «${oldCard.label}»`, {
      actorId: playerId,
      card: oldCard,
    });
    this.advanceTurn();
    return { ok: true };
  }

  discardDrawn(playerId, usePower = true) {
    const check = this.validateTurn(playerId, 'after_draw');
    if (!check.ok) return check;
    const player = check.player;
    const card = this.drawnCard;
    this.drawnCard = null;
    this.discardPile.push(card);
    this.basraUsedOnTopCard = false;

    if (usePower && card.power) {
      // Check if power has valid targets
      const opponentsWithCards = this.players.filter((p) => p.id !== player.id && p.hand.length > 0);
      const canUse =
        (card.power === 'peek_own' && player.hand.length > 0) ||
        (card.power === 'peek_other' && opponentsWithCards.length > 0) ||
        (card.power === 'swap_other' && player.hand.length > 0 && opponentsWithCards.length > 0) ||
        (card.power === 'kaab_dayer' && this.players.some((p) => p.hand.length > 0)) ||
        (card.power === 'basra_card' && player.hand.length > 0);

      if (canUse) {
        this.turnSubPhase = 'use_power';
        this.activePower = {
          type: card.power,
          cardName: card.nameAr,
          playerId: player.id,
          step: 'select', // select | viewing | select_second
          mySlot: null,
          remainingTargets:
            card.power === 'kaab_dayer'
              ? this.players.filter((p) => p.hand.length > 0).map((p) => p.id)
              : [],
          peeked: null, // { targetId, slotIndex, card }
        };
        this.emitEvent('power_start', `${player.name} لعب كارت «${card.nameAr}» ⚡`, {
          actorId: playerId,
          power: card.power,
        });
        return { ok: true };
      }
    }

    this.emitEvent('discard_drawn', `${player.name} رمى «${card.label}» على الأرض`, {
      actorId: playerId,
      card,
    });
    this.advanceTurn();
    return { ok: true };
  }

  // Special Power Resolution
  usePowerSelect(playerId, targetPlayerId, slotIndex) {
    const check = this.validateTurn(playerId, 'use_power');
    if (!check.ok) return check;
    const ap = this.activePower;
    if (!ap || ap.playerId !== playerId) return { ok: false, error: 'مفيش قدرة شغالة' };
    const target = this.getPlayer(targetPlayerId);
    if (!target || slotIndex < 0 || slotIndex >= target.hand.length) {
      return { ok: false, error: 'اختيار غير صالح' };
    }

    if (ap.type === 'peek_own') {
      if (targetPlayerId !== playerId) return { ok: false, error: 'اختار ورقة من ورقك إنت!' };
      ap.peeked = { targetId: targetPlayerId, slotIndex, card: target.hand[slotIndex] };
      ap.step = 'viewing';
      if (check.player.isBot) {
        this.rememberForBot(playerId, targetPlayerId, slotIndex, target.hand[slotIndex]);
      }
      this.emitEvent('power_peek', `${check.player.name} بص في ورقة من ورقه 👀`, { actorId: playerId });
      return { ok: true };
    }

    if (ap.type === 'peek_other') {
      if (targetPlayerId === playerId) return { ok: false, error: 'اختار ورقة عند واحد من صحابك!' };
      ap.peeked = { targetId: targetPlayerId, slotIndex, card: target.hand[slotIndex] };
      ap.step = 'viewing';
      if (check.player.isBot) {
        this.rememberForBot(playerId, targetPlayerId, slotIndex, target.hand[slotIndex]);
      }
      this.emitEvent('power_peek', `${check.player.name} اتجسس على ورقة عند ${target.name} 🕵️`, { actorId: playerId });
      return { ok: true };
    }

    if (ap.type === 'swap_other') {
      if (ap.step === 'select') {
        if (targetPlayerId !== playerId) return { ok: false, error: 'الأول اختار ورقة من ورقك إنت!' };
        ap.mySlot = slotIndex;
        ap.step = 'select_second';
        return { ok: true };
      } else if (ap.step === 'select_second') {
        if (targetPlayerId === playerId) return { ok: false, error: 'دلوقتي اختار ورقة من عند خصمك!' };
        const me = check.player;
        const myOld = me.hand[ap.mySlot];
        const oppOld = target.hand[slotIndex];
        me.hand[ap.mySlot] = oppOld;
        target.hand[slotIndex] = myOld;

        // Swap bot memories accurately
        this.handleBotsCardSwap(me.id, ap.mySlot, target.id, slotIndex);

        this.emitEvent('power_swap', `${me.name} عمل خد وهات مع ${target.name}! ⇄`, {
          actorId: playerId,
          targetId: target.id,
        });
        this.activePower = null;
        this.advanceTurn();
        return { ok: true };
      }
    }

    if (ap.type === 'kaab_dayer') {
      const expectedTargetId = ap.remainingTargets[0];
      if (targetPlayerId !== expectedTargetId) {
        const expectedP = this.getPlayer(expectedTargetId);
        return { ok: false, error: `اختار ورقة من عند ${expectedP ? expectedP.name : 'اللاعب المطلوب'}!` };
      }
      ap.peeked = { targetId: targetPlayerId, slotIndex, card: target.hand[slotIndex] };
      ap.step = 'viewing';
      ap.remainingTargets.shift();
      if (check.player.isBot) {
        this.rememberForBot(playerId, targetPlayerId, slotIndex, target.hand[slotIndex]);
      }
      this.emitEvent('power_peek', `${check.player.name} (كعب داير) بص عند ${target.name} 👁`, { actorId: playerId });
      return { ok: true };
    }

    if (ap.type === 'basra_card') {
      if (targetPlayerId !== playerId) return { ok: false, error: 'اختار ورقة من ورقك ترميها!' };
      const me = check.player;
      const discarded = me.hand.splice(slotIndex, 1)[0];
      this.discardPile.push(discarded);
      this.basraUsedOnTopCard = false;
      this.shiftBotMemoryAfterRemove(me.id, slotIndex);
      this.emitEvent('power_basra', `${me.name} لعب البصرة واتخلص من «${discarded.label}»! ✨`, {
        actorId: playerId,
        card: discarded,
      });
      this.activePower = null;
      if (me.hand.length === 0) {
        this.finishRound();
      } else {
        this.advanceTurn();
      }
      return { ok: true };
    }

    return { ok: false, error: 'حركة غير معروفة' };
  }

  finishPowerStep(playerId) {
    const check = this.validateTurn(playerId, 'use_power');
    if (!check.ok) return check;
    const ap = this.activePower;
    if (!ap) return { ok: false };

    if (ap.type === 'kaab_dayer' && ap.remainingTargets.length > 0) {
      ap.peeked = null;
      ap.step = 'select';
      return { ok: true };
    }

    this.activePower = null;
    this.advanceTurn();
    return { ok: true };
  }

  skipPower(playerId) {
    const check = this.validateTurn(playerId, 'use_power');
    if (!check.ok) return check;
    this.activePower = null;
    this.emitEvent('power_skip', `${check.player.name} تخطى القدرة`);
    this.advanceTurn();
    return { ok: true };
  }

  // Anytime Basra (Matching Discard)
  attemptBasra(playerId, slotIndex) {
    if (this.phase !== 'playing') return { ok: false, error: 'اللعبة مش شغالة دلوقتي' };
    if (this.turnSubPhase === 'use_power' || this.turnSubPhase === 'swap_discard') {
      return { ok: false, error: 'استنى لما الحركة الحالية تخلص' };
    }
    if (this.skrewCallerId === playerId) {
      return { ok: false, error: 'ورقك مقفول بعد ما قلت سكرو!' };
    }
    if (this.discardPile.length === 0 || this.basraUsedOnTopCard) {
      return { ok: false, error: 'مفيش ورقة متاحة للبصرة دلوقتي' };
    }
    const player = this.getPlayer(playerId);
    if (!player || slotIndex < 0 || slotIndex >= player.hand.length) {
      return { ok: false, error: 'ورقة غير صالحة' };
    }

    const topDiscard = this.discardPile[this.discardPile.length - 1];
    const chosenCard = player.hand[slotIndex];

    if (chosenCard.key === topDiscard.key) {
      // SUCCESSFUL BASRA!
      player.hand.splice(slotIndex, 1);
      this.discardPile.push(chosenCard);
      this.basraUsedOnTopCard = true;
      this.shiftBotMemoryAfterRemove(player.id, slotIndex);
      this.emitEvent('basra_ok', `بصرة صح! 🔥 ${player.name} رمى «${chosenCard.label}»`, {
        actorId: playerId,
        card: chosenCard,
      });

      if (player.hand.length === 0) {
        this.finishRound();
      }
      return { ok: true, matched: true };
    } else {
      // WRONG BASRA -> Penalty card!
      this.lastFlashCard = {
        playerId,
        slotIndex,
        card: chosenCard,
        reason: 'wrong_basra',
        seq: this.eventSeq + 1,
      };
      // Everyone saw that card!
      this.updateBotsAfterKnownPlacement(player.id, slotIndex, chosenCard);

      if (player.hand.length < 6) {
        const penalty = this.drawFromDeckInternal();
        player.hand.push(penalty);
      }
      this.emitEvent('basra_fail', `بصرة غلط! 😂 ${player.name} فتح «${chosenCard.label}» وخد ورقة عقوبة`, {
        actorId: playerId,
        card: chosenCard,
      });
      return { ok: true, matched: false };
    }
  }

  // Call SKREW!
  callSkrew(playerId) {
    const check = this.validateTurn(playerId, 'choose_action');
    if (!check.ok) return check;
    if (!this.canCallSkrew()) {
      return { ok: false, error: 'تقدر تقول سكرو بعد ما الكل ياخد أول دور!' };
    }
    this.skrewCallerId = playerId;
    this.finalTurnsRemaining = this.players.length - 1;
    this.emitEvent('skrew_called', `🔥 ${check.player.name} قال سكرو!! آخر دور لكل لاعب!`, {
      actorId: playerId,
    });
    this.advanceTurn(true);
    return { ok: true };
  }

  advanceTurn(justCalledSkrew = false) {
    this.drawnCard = null;
    this.activePower = null;
    this.turnSubPhase = 'choose_action';
    this.turnCount += 1;

    if (this.skrewCallerId && !justCalledSkrew) {
      this.finalTurnsRemaining -= 1;
      if (this.finalTurnsRemaining <= 0) {
        this.finishRound();
        return;
      }
    }

    this.currentTurnIndex = (this.currentTurnIndex + 1) % this.players.length;
    // Skip skrew caller if somehow looped back
    if (this.skrewCallerId && this.players[this.currentTurnIndex].id === this.skrewCallerId) {
      this.finishRound();
      return;
    }

    const next = this.getCurrentPlayer();
    if (!justCalledSkrew) {
      this.emitEvent('turn_start', `دور ${next.name}`, { actorId: next.id });
    }
  }

  finishRound() {
    this.drawnCard = null;
    this.activePower = null;
    this.turnSubPhase = 'choose_action';

    const rawScores = this.players.map((p) => ({
      id: p.id,
      raw: p.hand.reduce((sum, c) => sum + c.value, 0),
    }));

    const roundEntry = {
      round: this.currentRound,
      skrewCallerId: this.skrewCallerId,
      scores: {},
    };

    if (this.skrewCallerId) {
      const callerRaw = rawScores.find((r) => r.id === this.skrewCallerId)?.raw ?? 0;
      const othersMin = Math.min(
        ...rawScores.filter((r) => r.id !== this.skrewCallerId).map((r) => r.raw)
      );
      const callerWon = callerRaw <= othersMin;

      for (const p of this.players) {
        const raw = rawScores.find((r) => r.id === p.id).raw;
        p.lastRoundRaw = raw;
        if (p.id === this.skrewCallerId) {
          if (callerWon) {
            p.lastRoundScore = Math.min(0, raw); // 0 (or -1 if negative!)
            p.skrewResult = 'won';
          } else {
            p.lastRoundScore = raw > 0 ? raw * 2 : 10;
            p.skrewResult = 'penalized';
          }
        } else {
          p.lastRoundScore = raw;
          p.skrewResult = null;
        }
        p.totalScore += p.lastRoundScore;
        roundEntry.scores[p.id] = p.lastRoundScore;
      }
    } else {
      // Ended via empty hand
      for (const p of this.players) {
        const raw = rawScores.find((r) => r.id === p.id).raw;
        p.lastRoundRaw = raw;
        p.lastRoundScore = raw;
        p.skrewResult = null;
        p.totalScore += p.lastRoundScore;
        roundEntry.scores[p.id] = p.lastRoundScore;
      }
    }

    this.roundHistory.push(roundEntry);

    if (this.currentRound >= this.maxRounds) {
      this.phase = 'match_over';
      const sorted = [...this.players].sort((a, b) => a.totalScore - b.totalScore);
      this.emitEvent('match_over', `🏆 انتهت اللعبة! الفائز هو ${sorted[0].name} بـ ${sorted[0].totalScore} نقطة!`);
    } else {
      this.phase = 'round_over';
      const sorted = [...this.players].sort((a, b) => a.lastRoundScore - b.lastRoundScore);
      this.emitEvent('round_over', `انتهت الجولة ${this.currentRound}! أقل سكور: ${sorted[0].name} (${sorted[0].lastRoundScore})`);
    }
  }

  nextRound(requesterId) {
    if (this.phase !== 'round_over') return { ok: false };
    if (requesterId !== this.hostId && !this.isSolo) {
      return { ok: false, error: 'صاحب الغرفة بس اللي يبدأ الجولة الجديدة' };
    }
    this.startRound();
    return { ok: true };
  }

  restartMatch(requesterId) {
    if (this.phase !== 'match_over' && this.phase !== 'round_over') return { ok: false };
    if (requesterId !== this.hostId && !this.isSolo) {
      return { ok: false, error: 'صاحب الغرفة بس اللي يقدر يعيد اللعبة' };
    }
    return this.startMatch(this.hostId);
  }

  validateTurn(playerId, expectedSubPhase) {
    if (this.phase !== 'playing') return { ok: false, error: 'اللعبة مش شغالة دلوقتي' };
    const current = this.getCurrentPlayer();
    if (!current || current.id !== playerId) return { ok: false, error: 'مش دورك دلوقتي!' };
    if (expectedSubPhase && this.turnSubPhase !== expectedSubPhase) {
      return { ok: false, error: 'مش وقت الحركة دي' };
    }
    return { ok: true, player: current };
  }

  // --- Bot Memory Helpers ---
  rememberForBot(botId, targetId, slotIndex, card) {
    if (!this.botMemory[botId]) this.botMemory[botId] = {};
    if (!this.botMemory[botId][targetId]) this.botMemory[botId][targetId] = {};
    this.botMemory[botId][targetId][slotIndex] = { ...card };
  }

  updateBotsAfterKnownPlacement(targetId, slotIndex, card) {
    for (const p of this.players) {
      if (p.isBot) {
        this.rememberForBot(p.id, targetId, slotIndex, card);
      }
    }
  }

  invalidateBotsSlot(targetId, slotIndex) {
    for (const p of this.players) {
      if (p.isBot && this.botMemory[p.id] && this.botMemory[p.id][targetId]) {
        delete this.botMemory[p.id][targetId][slotIndex];
      }
    }
  }

  handleBotsCardSwap(p1Id, s1, p2Id, s2) {
    for (const p of this.players) {
      if (!p.isBot) continue;
      const mem = this.botMemory[p.id] || {};
      const c1 = mem[p1Id]?.[s1] ? { ...mem[p1Id][s1] } : null;
      const c2 = mem[p2Id]?.[s2] ? { ...mem[p2Id][s2] } : null;
      if (!mem[p1Id]) mem[p1Id] = {};
      if (!mem[p2Id]) mem[p2Id] = {};
      if (c2) mem[p1Id][s1] = c2; else delete mem[p1Id][s1];
      if (c1) mem[p2Id][s2] = c1; else delete mem[p2Id][s2];
    }
  }

  shiftBotMemoryAfterRemove(targetId, removedSlot) {
    for (const p of this.players) {
      if (!p.isBot) continue;
      const tMem = this.botMemory[p.id]?.[targetId];
      if (!tMem) continue;
      const next = {};
      for (const [k, v] of Object.entries(tMem)) {
        const idx = Number(k);
        if (idx < removedSlot) next[idx] = v;
        else if (idx > removedSlot) next[idx - 1] = v;
      }
      this.botMemory[p.id][targetId] = next;
    }
  }

  // --- Smart AI Bot Decision Step ---
  runBotStep() {
    if (this.phase !== 'playing') return false;

    // 1. Check if any bot can do a smart Basra!
    if (this.turnSubPhase === 'choose_action' && this.discardPile.length > 0 && !this.basraUsedOnTopCard) {
      const top = this.discardPile[this.discardPile.length - 1];
      for (const bot of this.players) {
        if (!bot.isBot || bot.id === this.skrewCallerId) continue;
        const ownMem = this.botMemory[bot.id]?.[bot.id] || {};
        for (const [slotStr, card] of Object.entries(ownMem)) {
          const slot = Number(slotStr);
          if (slot < bot.hand.length && card.key === top.key && card.value >= 2) {
            if (Math.random() < 0.72) {
              this.attemptBasra(bot.id, slot);
              return true;
            }
          }
        }
      }
    }

    const current = this.getCurrentPlayer();
    if (!current || !current.isBot) return false;

    const botId = current.id;
    const ownMem = this.botMemory[botId]?.[botId] || {};

    if (this.turnSubPhase === 'choose_action') {
      // Estimate own hand score
      let knownSum = 0;
      let knownCount = 0;
      let worstKnownSlot = -1;
      let worstKnownVal = -99;
      let unknownSlot = -1;

      for (let i = 0; i < current.hand.length; i++) {
        if (ownMem[i]) {
          knownSum += ownMem[i].value;
          knownCount += 1;
          if (ownMem[i].value > worstKnownVal) {
            worstKnownVal = ownMem[i].value;
            worstKnownSlot = i;
          }
        } else if (unknownSlot === -1) {
          unknownSlot = i;
        }
      }

      const estimatedTotal = knownSum + (current.hand.length - knownCount) * 6.5;

      // Call Skrew if confident!
      if (this.canCallSkrew() && knownCount >= Math.max(2, current.hand.length - 1) && estimatedTotal <= 8) {
        this.callSkrew(botId);
        return true;
      }
      if (this.canCallSkrew() && this.turnCount >= this.players.length * 4 && estimatedTotal <= 12) {
        this.callSkrew(botId);
        return true;
      }

      // Check top discard pile
      const topDiscard = this.discardPile[this.discardPile.length - 1];
      if (topDiscard && topDiscard.value <= 3 && (worstKnownVal >= topDiscard.value + 4 || unknownSlot !== -1)) {
        this.startTakeDiscard(botId);
        return true;
      }

      this.drawDeck(botId);
      return true;
    }

    if (this.turnSubPhase === 'swap_discard') {
      const slot = this.pickWorstSlotForBot(current, ownMem);
      this.swapWithDiscard(botId, slot);
      return true;
    }

    if (this.turnSubPhase === 'after_draw') {
      const card = this.drawnCard;
      const worstSlot = this.pickWorstSlotForBot(current, ownMem);
      const worstVal = ownMem[worstSlot] ? ownMem[worstSlot].value : 7;

      // Use power cards if useful (high value cards like 7-10, swap, kaab, basra)
      if (card.power && card.value >= 7) {
        // Keep 7 only if we have a terrible card (+20 / +25) and don't want to peek
        if (worstVal >= 18 && card.power === 'peek_own') {
          this.swapWithDrawn(botId, worstSlot);
        } else {
          this.discardDrawn(botId, true);
        }
        return true;
      }

      if (card.value < worstVal - 1 || card.value <= 4) {
        this.swapWithDrawn(botId, worstSlot);
      } else {
        this.discardDrawn(botId, false);
      }
      return true;
    }

    if (this.turnSubPhase === 'use_power') {
      const ap = this.activePower;
      if (!ap) return false;
      if (ap.step === 'viewing') {
        this.finishPowerStep(botId);
        return true;
      }

      if (ap.type === 'peek_own') {
        const unknown = current.hand.findIndex((_, i) => !ownMem[i]);
        const slot = unknown !== -1 ? unknown : 0;
        this.usePowerSelect(botId, botId, slot);
        return true;
      }

      if (ap.type === 'peek_other') {
        const opps = this.players.filter((p) => p.id !== botId && p.hand.length > 0);
        const target = opps[Math.floor(Math.random() * opps.length)];
        const slot = Math.floor(Math.random() * target.hand.length);
        this.usePowerSelect(botId, target.id, slot);
        return true;
      }

      if (ap.type === 'swap_other') {
        if (ap.step === 'select') {
          const myWorst = this.pickWorstSlotForBot(current, ownMem);
          this.usePowerSelect(botId, botId, myWorst);
          return true;
        } else {
          // Pick best known opponent card, else random
          const opps = this.players.filter((p) => p.id !== botId && p.hand.length > 0);
          let bestTarget = opps[0];
          let bestSlot = 0;
          let bestVal = 99;
          for (const opp of opps) {
            const oppMem = this.botMemory[botId]?.[opp.id] || {};
            for (const [s, c] of Object.entries(oppMem)) {
              const idx = Number(s);
              if (idx < opp.hand.length && c.value < bestVal) {
                bestVal = c.value;
                bestTarget = opp;
                bestSlot = idx;
              }
            }
          }
          if (bestVal === 99) {
            bestTarget = opps[Math.floor(Math.random() * opps.length)];
            bestSlot = Math.floor(Math.random() * bestTarget.hand.length);
          }
          this.usePowerSelect(botId, bestTarget.id, bestSlot);
          return true;
        }
      }

      if (ap.type === 'kaab_dayer') {
        const targetId = ap.remainingTargets[0];
        const target = this.getPlayer(targetId);
        if (!target || target.hand.length === 0) {
          this.skipPower(botId);
          return true;
        }
        const tMem = this.botMemory[botId]?.[targetId] || {};
        const unknown = target.hand.findIndex((_, i) => !tMem[i]);
        const slot = unknown !== -1 ? unknown : Math.floor(Math.random() * target.hand.length);
        this.usePowerSelect(botId, targetId, slot);
        return true;
      }

      if (ap.type === 'basra_card') {
        const worst = this.pickWorstSlotForBot(current, ownMem);
        this.usePowerSelect(botId, botId, worst);
        return true;
      }

      this.skipPower(botId);
      return true;
    }

    return false;
  }

  pickWorstSlotForBot(bot, ownMem) {
    let worstSlot = -1;
    let worstVal = -99;
    let unknownSlot = -1;
    for (let i = 0; i < bot.hand.length; i++) {
      if (ownMem[i]) {
        if (ownMem[i].value > worstVal) {
          worstVal = ownMem[i].value;
          worstSlot = i;
        }
      } else if (unknownSlot === -1) {
        unknownSlot = i;
      }
    }
    if (worstSlot !== -1 && worstVal >= 7) return worstSlot;
    if (unknownSlot !== -1) return unknownSlot;
    return worstSlot !== -1 ? worstSlot : 0;
  }

  // --- Sanitized State Serializer ---
  getStateForPlayer(viewerId) {
    const revealAll = this.phase === 'round_over' || this.phase === 'match_over';
    const viewerPeek = this.peekState[viewerId] || { peekedSlots: [], ready: false };
    const currentPlayer = this.getCurrentPlayer();
    const isMyTurn = this.phase === 'playing' && currentPlayer && currentPlayer.id === viewerId;

    const playersView = this.players.map((p) => {
      const isMe = p.id === viewerId;
      const handView = p.hand.map((card, idx) => {
        let visible = revealAll;

        // During initial peek, viewer sees their own peeked cards (until ready)
        if (this.phase === 'initial_peek' && isMe && !viewerPeek.ready && viewerPeek.peekedSlots.includes(idx)) {
          visible = true;
        }

        // During power viewing, only the power caster sees the peeked card
        if (
          this.phase === 'playing' &&
          this.turnSubPhase === 'use_power' &&
          this.activePower &&
          this.activePower.playerId === viewerId &&
          this.activePower.peeked &&
          this.activePower.peeked.targetId === p.id &&
          this.activePower.peeked.slotIndex === idx
        ) {
          visible = true;
        }

        if (visible) {
          return { slotIndex: idx, hidden: false, ...card };
        }
        return { slotIndex: idx, hidden: true, uid: card.uid };
      });

      return {
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        isBot: p.isBot,
        connected: p.connected,
        isHost: p.id === this.hostId,
        isSkrewCaller: p.id === this.skrewCallerId,
        totalScore: p.totalScore,
        lastRoundScore: p.lastRoundScore,
        lastRoundRaw: p.lastRoundRaw,
        skrewResult: p.skrewResult,
        peekReady: !!(this.peekState[p.id] && this.peekState[p.id].ready),
        hand: handView,
      };
    });

    const topDiscard = this.discardPile.length > 0 ? this.discardPile[this.discardPile.length - 1] : null;

    let powerView = null;
    if (this.activePower) {
      powerView = {
        type: this.activePower.type,
        cardName: this.activePower.cardName,
        playerId: this.activePower.playerId,
        step: this.activePower.step,
        mySlot: this.activePower.playerId === viewerId ? this.activePower.mySlot : null,
        nextTargetId: this.activePower.remainingTargets[0] || null,
        peeked:
          this.activePower.playerId === viewerId && this.activePower.peeked
            ? {
                targetId: this.activePower.peeked.targetId,
                slotIndex: this.activePower.peeked.slotIndex,
                card: this.activePower.peeked.card,
              }
            : null,
      };
    }

    return {
      code: this.code,
      hostId: this.hostId,
      isSolo: this.isSolo,
      phase: this.phase,
      currentRound: this.currentRound,
      maxRounds: this.maxRounds,
      turnCount: this.turnCount,
      currentTurnId: currentPlayer ? currentPlayer.id : null,
      isMyTurn,
      turnSubPhase: this.turnSubPhase,
      deckCount: this.deck.length,
      topDiscard,
      discardCount: this.discardPile.length,
      drawnCard: isMyTurn && this.drawnCard ? this.drawnCard : null,
      activePower: powerView,
      skrewCallerId: this.skrewCallerId,
      finalTurnsRemaining: this.finalTurnsRemaining,
      canCallSkrew: isMyTurn && this.canCallSkrew(),
      canBasra:
        this.phase === 'playing' &&
        (this.turnSubPhase === 'choose_action' || this.turnSubPhase === 'after_draw') &&
        !this.basraUsedOnTopCard &&
        !!topDiscard &&
        this.skrewCallerId !== viewerId,
      myPeekCount: viewerPeek.peekedSlots.length,
      myPeekReady: viewerPeek.ready,
      players: playersView,
      roundHistory: this.roundHistory,
      lastEvent: this.lastEvent,
      lastFlashCard: this.lastFlashCard,
    };
  }
}

global.SkrewEngine = { SkrewRoom, CARD_DEFINITIONS, AVATARS };

})(window);
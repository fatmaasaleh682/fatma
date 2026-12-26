const assert = require('assert');
const { SkrewRoom } = require('./game-engine');

console.log('Running Skrew Engine Tests...');

// 1. Setup & Privacy check
const room = new SkrewRoom('TEST', { id: 'p1', name: 'نور', avatar: '🦁' }, { maxRounds: 3 });
assert.strictEqual(room.addPlayer({ id: 'p2', name: 'سارة', avatar: '🦊' }).ok, true);
assert.strictEqual(room.startMatch('p1').ok, true);
assert.strictEqual(room.phase, 'initial_peek');
assert.strictEqual(room.players[0].hand.length, 4);
assert.strictEqual(room.players[1].hand.length, 4);

// Peek 2 cards only
assert.strictEqual(room.initialPeekCard('p1', 0).ok, true);
assert.strictEqual(room.initialPeekCard('p1', 1).ok, true);
assert.strictEqual(room.initialPeekCard('p1', 2).ok, false, 'Should block 3rd peek');

// Check state sanitization: p1 sees own 0,1 and NOT 2,3 or p2's cards
const s1 = room.getStateForPlayer('p1');
assert.strictEqual(s1.players[0].hand[0].hidden, false);
assert.strictEqual(s1.players[0].hand[2].hidden, true);
assert.strictEqual(s1.players[1].hand[0].hidden, true);

// Both confirm peek -> playing
room.confirmInitialPeek('p1');
room.confirmInitialPeek('p2');
assert.strictEqual(room.phase, 'playing');

// 2. Test Swap Drawn & Turn Passing
assert.strictEqual(room.getCurrentPlayer().id, 'p1');
assert.strictEqual(room.drawDeck('p1').ok, true);
assert.strictEqual(room.getStateForPlayer('p2').drawnCard, null, 'Opponent must not see drawn card');
assert.ok(room.getStateForPlayer('p1').drawnCard, 'Active player must see drawn card');
assert.strictEqual(room.swapWithDrawn('p1', 0).ok, true);
assert.strictEqual(room.getCurrentPlayer().id, 'p2');

// 3. Test Basra Match & Mismatch
const topKey = room.discardPile[room.discardPile.length - 1].key;
room.players[0].hand[1] = { uid: 'forced_match', key: topKey, label: topKey, nameAr: 'test', value: 5, color: 'blue', power: null };
const bOk = room.attemptBasra('p1', 1);
assert.strictEqual(bOk.ok, true);
assert.strictEqual(bOk.matched, true);
assert.strictEqual(room.players[0].hand.length, 3, 'Matched Basra should shrink hand by 1');

// Second Basra on same top card should be blocked
assert.strictEqual(room.attemptBasra('p2', 0).ok, false);

// 4. Test Power Card (Kaab Dayer)
room.deck.push({ uid: 'forced_kaab', key: 'kaab', label: '👁', nameAr: 'كعب داير', value: 10, color: 'pink', power: 'kaab_dayer' });
assert.strictEqual(room.drawDeck('p2').ok, true);
assert.strictEqual(room.discardDrawn('p2', true).ok, true);
assert.strictEqual(room.turnSubPhase, 'use_power');
assert.strictEqual(room.usePowerSelect('p2', 'p1', 0).ok, true);
assert.strictEqual(room.finishPowerStep('p2').ok, true);
assert.strictEqual(room.usePowerSelect('p2', 'p2', 0).ok, true);
assert.strictEqual(room.finishPowerStep('p2').ok, true);
assert.strictEqual(room.getCurrentPlayer().id, 'p1');

// 5. Test Skrew Calling & Scoring (Failed Skrew -> 2x penalty)
room.players[0].hand = [{ uid: 'a', key: 'plus20', label: '+20', value: 20, color: 'red' }];
room.players[1].hand = [{ uid: 'b', key: 'zero', label: '0', value: 0, color: 'green' }];
assert.strictEqual(room.canCallSkrew(), true);
assert.strictEqual(room.callSkrew('p1').ok, true);
assert.strictEqual(room.getCurrentPlayer().id, 'p2');
assert.strictEqual(room.drawDeck('p2').ok, true);
assert.strictEqual(room.discardDrawn('p2', false).ok, true);
assert.strictEqual(room.phase, 'round_over');
assert.strictEqual(room.players[0].skrewResult, 'penalized');
assert.strictEqual(room.players[0].lastRoundScore, 40, 'Failed Skrew should double points');
assert.strictEqual(room.players[1].lastRoundScore, 0);

// 6. Full Bot Simulation (3 rounds, 4 bots)
const botRoom = new SkrewRoom('BOTS', { id: 'b1', name: 'بوت 1', isBot: true }, { maxRounds: 3, isSolo: true });
botRoom.addBot();
botRoom.addBot();
botRoom.addBot();
assert.strictEqual(botRoom.startMatch('b1').ok, true);

let safety = 0;
while (botRoom.phase !== 'match_over' && safety < 1500) {
  safety++;
  if (botRoom.phase === 'playing') {
    const acted = botRoom.runBotStep();
    assert.strictEqual(acted, true, 'Bot must always have a valid action');
  } else if (botRoom.phase === 'round_over') {
    assert.strictEqual(botRoom.nextRound('b1').ok, true);
  }
}
assert.strictEqual(botRoom.phase, 'match_over', 'Bot match must reach match_over cleanly');
assert.strictEqual(botRoom.roundHistory.length, 3, 'Should finish all 3 rounds');

console.log(`ALL TESTS PASSED! (Bot 3-round simulation finished in ${safety} steps)`);

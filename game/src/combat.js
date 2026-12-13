// Pure turn-based tactical combat state machine.

import { advanceEnemyIntent } from './enemies.js';

export function initCombatState({ run, enemies, rng }) {
  const drawPile = rng.shuffle(run.deck.map((c) => ({ ...c })));
  const state = {
    enemies,
    drawPile,
    hand: [],
    discardPile: [],
    exhaustPile: [],
    energy: run.maxEnergy,
    maxEnergy: run.maxEnergy,
    playerBlock: 0,
    playerRiposte: 0,
    retainBlockCap: 0,
    energyPerTurnBonus: 0,
    selfBurnPerTurn: 0,
    nextCardDiscount: 0,
    attacksPlayedThisCombat: 0,
    cardsPlayedThisTurn: 0,
    resonanceTriggeredThisTurn: false,
    turn: 1,
    phase: 'player', // 'player' | 'enemy' | 'victory' | 'defeat'
    selectedTargetUid: enemies[0] ? enemies[0].uid : null,
    popups: [],
    combatLog: ['Combat begun! Plan around enemy intents.'],
  };

  // Apply Turn-1 relic triggers
  const hasRelic = (id) => run.relics.includes(id);
  if (hasRelic('brass_chronometer')) {
    state.energy += 1;
    state.combatLog.push('Brass Chronometer: +1 Energy on Turn 1.');
  }
  if (hasRelic('pendulum_heart')) {
    state.maxEnergy += 1;
    state.energy += 1;
  }
  if (hasRelic('warden_spring')) {
    state.playerBlock += 4;
    state.playerRiposte += 2;
    state.combatLog.push('Warden Mainspring: +4 Block, +2 Riposte.');
  }
  if (hasRelic('ash_lantern')) {
    for (const enemy of state.enemies) {
      enemy.burn += 3;
    }
    state.combatLog.push('Ashen Lantern: All enemies start with 3 Burn.');
  }

  const initialDraw = 5 + (hasRelic('silver_quill') ? 1 : 0);
  drawCards(state, initialDraw, rng);
  return state;
}

export function getCardEffectiveCost(card, combat) {
  return Math.max(0, card.cost - (combat.nextCardDiscount || 0));
}

export function computeCardPreview(card, target, run, combat) {
  if (!card || !target) return null;
  const hasRelic = (id) => run.relics.includes(id);
  const parts = [];
  let totalDmg = 0;

  if (card.type === 'Attack') {
    const hits = card.hits || 1;
    let baseDmg = card.damage || 0;
    if (card.damageFromBlock) baseDmg = combat.playerBlock + (card.damage || 0);
    if (card.burnBonus && target.burn > 0) baseDmg += card.burnBonus;
    if (hasRelic('resonance_tuning') && (combat.attacksPlayedThisCombat + 1) % 3 === 0) {
      baseDmg += 5;
    }
    let perHit = baseDmg;
    if (target.vulnerable > 0) perHit = Math.floor(perHit * 1.5);
    totalDmg = perHit * hits;
    parts.push(hits > 1 ? `⚔ ${perHit}×${hits} DMG` : `⚔ ${totalDmg} DMG`);
  }

  if (card.burn) {
    const burnAmt = card.burn + (hasRelic('ember_bellows') ? 2 : 0);
    parts.push(`🔥 +${burnAmt} Burn`);
  }
  if (card.blockFromBurn && target.burn > 0) {
    parts.push(`🛡 +${target.burn}`);
  }
  if (card.vulnerable) {
    parts.push(`💥 +${card.vulnerable} Vuln`);
  }

  const lethal = totalDmg > 0 && totalDmg >= target.hp + (target.block || 0);
  if (lethal) parts.unshift('💀 LETHAL');

  return {
    text: parts.join(' • '),
    lethal,
    totalDmg,
  };
}

export function drawCards(combat, count, rng) {
  let drawn = 0;
  for (let i = 0; i < count; i++) {
    if (combat.hand.length >= 8) break;
    if (combat.drawPile.length === 0) {
      if (combat.discardPile.length === 0) break;
      combat.drawPile = rng.shuffle(combat.discardPile);
      combat.discardPile = [];
    }
    const top = combat.drawPile.pop();
    if (top) {
      combat.hand.push(top);
      drawn++;
    }
  }
  return drawn;
}

export function pushPopup(combat, targetUid, text, tone = 'dmg') {
  combat.popups.push({
    id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    targetUid,
    text,
    tone,
  });
  if (combat.popups.length > 14) {
    combat.popups.splice(0, combat.popups.length - 14);
  }
}

export function ensureValidTarget(combat) {
  const alive = combat.enemies.filter((e) => e.hp > 0);
  if (alive.length === 0) {
    combat.selectedTargetUid = null;
    return null;
  }
  const current = alive.find((e) => e.uid === combat.selectedTargetUid);
  if (current) return current;
  combat.selectedTargetUid = alive[0].uid;
  return alive[0];
}

function dealDamageToEnemy(run, combat, enemy, rawAmount) {
  let dmg = rawAmount;
  if (enemy.vulnerable > 0) {
    dmg = Math.floor(dmg * 1.5);
  }
  dmg = Math.max(0, dmg);

  let absorbed = 0;
  if (enemy.block > 0) {
    absorbed = Math.min(enemy.block, dmg);
    enemy.block -= absorbed;
    dmg -= absorbed;
  }
  if (dmg > 0) {
    enemy.hp = Math.max(0, enemy.hp - dmg);
    run.stats.damageDealt += dmg;
    pushPopup(combat, enemy.uid, `-${dmg}`, 'dmg');
  } else if (absorbed > 0) {
    pushPopup(combat, enemy.uid, `Blocked`, 'block');
  }
  return dmg;
}

export function playCardFromHand({ run, combat, cardUid, targetUid, rng, audio }) {
  if (combat.phase !== 'player') return { ok: false, reason: 'Not player turn' };

  const idx = combat.hand.findIndex((c) => c.uid === cardUid);
  if (idx === -1) return { ok: false, reason: 'Card not in hand' };

  const card = combat.hand[idx];
  const cost = getCardEffectiveCost(card, combat);
  if (combat.energy < cost) {
    return { ok: false, reason: 'Not enough Energy' };
  }

  let target = null;
  if (card.target === 'enemy') {
    const chosenId = targetUid || combat.selectedTargetUid;
    target = combat.enemies.find((e) => e.uid === chosenId && e.hp > 0) || ensureValidTarget(combat);
    if (!target) return { ok: false, reason: 'No valid enemy' };
    combat.selectedTargetUid = target.uid;
  }

  combat.energy -= cost;
  combat.nextCardDiscount = 0;
  combat.hand.splice(idx, 1);
  combat.cardsPlayedThisTurn += 1;
  run.stats.cardsPlayed += 1;

  const hasRelic = (id) => run.relics.includes(id);
  const aliveEnemies = () => combat.enemies.filter((e) => e.hp > 0);
  const burnBonusFromRelic = hasRelic('ember_bellows') ? 2 : 0;

  let resonanceBonus = 0;
  if (card.type === 'Attack') {
    combat.attacksPlayedThisCombat += 1;
    if (hasRelic('resonance_tuning') && combat.attacksPlayedThisCombat % 3 === 0) {
      resonanceBonus = 5;
      combat.combatLog.push('Resonance Fork: +5 bonus Attack damage!');
    }
  }

  // Block effects
  if (card.block) {
    combat.playerBlock += card.block;
    pushPopup(combat, 'player', `+${card.block} Block`, 'block');
    audio?.playBlock();
  }
  if (card.blockFromBurn && target) {
    const gain = target.burn;
    if (gain > 0) {
      combat.playerBlock += gain;
      pushPopup(combat, 'player', `+${gain} Block`, 'block');
    }
  }
  if (card.riposte) {
    combat.playerRiposte += card.riposte;
    pushPopup(combat, 'player', `+${card.riposte} Riposte`, 'buff');
  }

  // Damage effects
  if (card.type === 'Attack') {
    audio?.playAttack();
    const hits = card.hits || 1;
    let baseDmg = card.damage || 0;
    if (card.damageFromBlock) {
      baseDmg = combat.playerBlock + (card.damage || 0);
    }
    if (card.burnBonus && target && target.burn > 0) {
      baseDmg += card.burnBonus;
    }
    baseDmg += resonanceBonus;

    if (card.target === 'all') {
      for (const e of aliveEnemies()) {
        for (let h = 0; h < hits; h++) {
          if (e.hp > 0) dealDamageToEnemy(run, combat, e, baseDmg);
        }
      }
    } else if (target) {
      for (let h = 0; h < hits; h++) {
        if (target.hp > 0) dealDamageToEnemy(run, combat, target, baseDmg);
      }
    }
  }

  // Burn & Status effects
  if (card.burn) {
    const burnAmt = card.burn + burnBonusFromRelic;
    if (card.target === 'all') {
      for (const e of aliveEnemies()) {
        e.burn += burnAmt;
        pushPopup(combat, e.uid, `+${burnAmt} Burn`, 'burn');
      }
    } else if (target) {
      target.burn += burnAmt;
      pushPopup(combat, target.uid, `+${burnAmt} Burn`, 'burn');
    }
    audio?.playBurn();
  }

  if (card.triggerBurn && target && target.hp > 0 && target.burn > 0) {
    const bDmg = target.burn;
    target.hp = Math.max(0, target.hp - bDmg);
    run.stats.damageDealt += bDmg;
    pushPopup(combat, target.uid, `-${bDmg} 🔥`, 'burn');
    target.burn = Math.max(0, target.burn - 1);
    audio?.playBurn();
  }

  if (card.vulnerable) {
    const targets = card.target === 'all' ? aliveEnemies() : target ? [target] : [];
    for (const e of targets) {
      if (e.hp > 0) {
        e.vulnerable += card.vulnerable;
        pushPopup(combat, e.uid, `+${card.vulnerable} Vuln`, 'debuff');
      }
    }
  }

  if (card.weak) {
    const targets = card.target === 'all' ? aliveEnemies() : target ? [target] : [];
    for (const e of targets) {
      if (e.hp > 0) {
        e.weak += card.weak;
        pushPopup(combat, e.uid, `+${card.weak} Weak`, 'debuff');
      }
    }
  }

  // Tempo / Energy / Draw / Recall
  if (card.gainEnergy) {
    combat.energy += card.gainEnergy;
    pushPopup(combat, 'player', `+${card.gainEnergy} ⚡`, 'buff');
    audio?.playClick();
  }

  if (card.draw) {
    drawCards(combat, card.draw, rng);
    audio?.playCardDraw();
  }

  if (card.nextDiscount) {
    combat.nextCardDiscount += card.nextDiscount;
  }

  if (card.recallDiscard && combat.discardPile.length > 0 && combat.hand.length < 8) {
    const bestIdx = combat.discardPile.length - 1;
    const recalled = combat.discardPile.splice(bestIdx, 1)[0];
    combat.hand.push(recalled);
    pushPopup(combat, 'player', `Recalled ${recalled.name}`, 'buff');
    audio?.playCardDraw();
  }

  // Power effects
  if (card.power) {
    if (card.power.energyPerTurn) combat.energyPerTurnBonus += card.power.energyPerTurn;
    if (card.power.selfBurnDmg) combat.selfBurnPerTurn += card.power.selfBurnDmg;
    if (card.power.retainBlock) combat.retainBlockCap = Math.max(combat.retainBlockCap, card.power.retainBlock);
    pushPopup(combat, 'player', `${card.name} Active`, 'buff');
  }

  // Destination pile
  if (card.type === 'Power' || card.exhaust) {
    combat.exhaustPile.push(card);
  } else {
    combat.discardPile.push(card);
  }

  // Clockwork Resonance: playing 3+ cards in one turn triggers +1 Energy & +3 Burn to ALL enemies
  if (combat.cardsPlayedThisTurn >= 3 && !combat.resonanceTriggeredThisTurn) {
    combat.resonanceTriggeredThisTurn = true;
    combat.energy += 1;
    pushPopup(combat, 'player', 'Resonance +1⚡', 'buff');
    for (const e of aliveEnemies()) {
      e.burn += 3;
      pushPopup(combat, e.uid, '+3 Burn 🔥', 'burn');
    }
    combat.combatLog.push('Clockwork Resonance! +1 Energy & +3 Burn to ALL.');
  } else {
    combat.combatLog.push(`Played ${card.name}.`);
  }

  ensureValidTarget(combat);

  if (aliveEnemies().length === 0) {
    combat.phase = 'victory';
    audio?.playVictory();
  }

  return { ok: true };
}

export function endPlayerTurn({ run, combat, rng, audio }) {
  if (combat.phase !== 'player') return;
  combat.phase = 'enemy';
  combat.nextCardDiscount = 0;

  // Discard remaining hand
  while (combat.hand.length > 0) {
    combat.discardPile.push(combat.hand.pop());
  }

  audio?.playTurnChime();

  // Execute each alive enemy's turn
  for (const enemy of combat.enemies) {
    if (enemy.hp <= 0) continue;

    // Enemy Burn tick at start of its turn
    if (enemy.burn > 0) {
      const burnDmg = enemy.burn;
      enemy.hp = Math.max(0, enemy.hp - burnDmg);
      run.stats.damageDealt += burnDmg;
      pushPopup(combat, enemy.uid, `-${burnDmg} 🔥`, 'burn');
      enemy.burn = Math.max(0, enemy.burn - 1);
      audio?.playBurn();
      if (enemy.hp <= 0) continue;
    }

    // Reset enemy block before its new defensive action
    enemy.block = 0;

    const intent = enemy.intent;
    const calcEnemyAttack = (base) => {
      let val = base + enemy.strength;
      if (enemy.weak > 0) val = Math.floor(val * 0.75);
      return Math.max(0, val);
    };

    if (intent.block) {
      enemy.block += intent.block;
      pushPopup(combat, enemy.uid, `+${intent.block} Block`, 'block');
    }
    if (intent.buffStrength) {
      enemy.strength += intent.buffStrength;
      pushPopup(combat, enemy.uid, `+${intent.buffStrength} Str`, 'buff');
    }

    if (intent.kind === 'attack' || intent.kind === 'multi' || intent.kind === 'burn' || intent.kind === 'debuff') {
      const hits = intent.hits || 1;
      const perHit = calcEnemyAttack(intent.value || 0);
      for (let h = 0; h < hits; h++) {
        if (perHit <= 0) continue;
        let rem = perHit;
        if (combat.playerBlock > 0) {
          const absorbed = Math.min(combat.playerBlock, rem);
          combat.playerBlock -= absorbed;
          rem -= absorbed;
        }
        if (rem > 0) {
          run.hp = Math.max(0, run.hp - rem);
          pushPopup(combat, 'player', `-${rem}`, 'dmg');
          audio?.playEnemyHit();
        } else {
          pushPopup(combat, 'player', 'Blocked', 'block');
          audio?.playBlock();
        }

        // Riposte counter-hit
        if (combat.playerRiposte > 0 && enemy.hp > 0) {
          dealDamageToEnemy(run, combat, enemy, combat.playerRiposte);
        }
      }
    }

    if (intent.burn && run.hp > 0) {
      // Enemy flame attack singes through unless fully blocked; keep simple & clear: minor 2 HP ember sting if unblocked or just log
      pushPopup(combat, 'player', `Singed!`, 'burn');
    }

    // Tick down enemy debuffs & advance next intent
    if (enemy.weak > 0) enemy.weak -= 1;
    if (enemy.vulnerable > 0) enemy.vulnerable -= 1;
    advanceEnemyIntent(enemy);
  }

  // Check end-of-round win/loss
  if (run.hp <= 0) {
    combat.phase = 'defeat';
    audio?.playDefeat();
    return;
  }

  if (combat.enemies.every((e) => e.hp <= 0)) {
    combat.phase = 'victory';
    audio?.playVictory();
    return;
  }

  // Start next Player Turn
  combat.turn += 1;
  combat.cardsPlayedThisTurn = 0;
  combat.resonanceTriggeredThisTurn = false;
  run.stats.turnsTaken += 1;

  // Retain block up to cap, otherwise clear
  combat.playerBlock = combat.retainBlockCap > 0 ? Math.min(combat.playerBlock, combat.retainBlockCap) : 0;
  combat.playerRiposte = Math.floor(combat.playerRiposte / 2);

  combat.energy = combat.maxEnergy + combat.energyPerTurnBonus;
  if (combat.selfBurnPerTurn > 0) {
    run.hp = Math.max(1, run.hp - combat.selfBurnPerTurn);
    pushPopup(combat, 'player', `-${combat.selfBurnPerTurn} Overclock`, 'burn');
  }

  drawCards(combat, 5, rng);
  ensureValidTarget(combat);
  combat.phase = 'player';
  combat.combatLog.push(`Turn ${combat.turn} — ${combat.energy} Energy ready.`);
}

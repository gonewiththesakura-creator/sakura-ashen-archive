// Top-level roguelike run state controller: combat, route map, draft, forge, shop, and run end.

import { buildStarterDeck, createCardInstance, getRewardPool, upgradeCard } from './cards.js';
import { endPlayerTurn, initCombatState, playCardFromHand } from './combat.js';
import { buildEncounter } from './enemies.js';
import { generateVaultMap, getNodeById, getReachableNodeIds } from './map.js';
import { RELICS, getRelicById } from './relics.js';
import { renderGame } from './renderer.js';
import { createRng } from './rng.js';

export function createGameController({ rootEl, audio }) {
  let state = null;
  let rng = null;

  function createNewRun(customSeed = null) {
    const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const seedParam = customSeed ?? (urlParams && urlParams.get('seed')) ?? Date.now();
    rng = createRng(Number(seedParam) || 20261212);

    const map = generateVaultMap(rng);
    const firstNode = map.rows[0][0];
    map.currentNodeId = firstNode.id;
    map.visitedIds.push(firstNode.id);

    const run = {
      seed: Number(seedParam) || 20261212,
      hp: 64,
      maxHp: 64,
      maxEnergy: 3,
      gold: 75,
      tier: 0,
      deck: buildStarterDeck(),
      relics: ['brass_chronometer'],
      map,
      stats: {
        roomsCleared: 0,
        turnsTaken: 1,
        cardsPlayed: 0,
        damageDealt: 0,
      },
    };

    const enemies = buildEncounter(firstNode.type, 0, rng);
    const combat = initCombatState({ run, enemies, rng });

    state = {
      run,
      screen: 'combat',
      returnScreen: 'map',
      combat,
      draft: null,
      forge: null,
      shop: null,
      modal: null,
      victory: false,
      muted: audio.isMuted(),
    };
    render();
  }

  function render() {
    renderGame(rootEl, state);
  }

  function openNode(node) {
    state.run.map.currentNodeId = node.id;
    if (!state.run.map.visitedIds.includes(node.id)) {
      state.run.map.visitedIds.push(node.id);
    }
    state.run.tier = node.row;

    if (node.type === 'combat' || node.type === 'elite' || node.type === 'boss') {
      const enemies = buildEncounter(node.type, node.row, rng);
      state.combat = initCombatState({ run: state.run, enemies, rng });
      state.screen = 'combat';
    } else if (node.type === 'forge') {
      state.forge = { mode: 'choose' };
      state.screen = 'forge';
    } else if (node.type === 'merchant') {
      state.shop = generateShopInventory();
      state.screen = 'shop';
    }
    state.modal = null;
    audio.playClick();
    render();
  }

  function generateShopInventory() {
    const pool = rng.sample(getRewardPool(), 3);
    const cards = pool.map((def) => {
      const card = createCardInstance(def.id, rng.next() < 0.2);
      const basePrice = def.rarity === 'Rare' ? 85 : def.rarity === 'Uncommon' ? 60 : 42;
      return { card, price: basePrice + (card.upgraded ? 15 : 0), sold: false };
    });

    const unowned = RELICS.filter((r) => !state.run.relics.includes(r.id));
    const relics = rng.sample(unowned, 2).map((relic) => ({
      relic,
      price: relic.rarity === 'Rare' ? 120 : 85,
      sold: false,
    }));

    return { cards, relics };
  }

  function grantCombatVictory() {
    const node = getNodeById(state.run.map, state.run.map.currentNodeId);
    if (node) node.cleared = true;
    state.run.stats.roomsCleared += 1;

    if (node && node.type === 'boss') {
      state.victory = true;
      state.screen = 'summary';
      render();
      return;
    }

    const goldGain = node && node.type === 'elite' ? rng.int(34, 44) : rng.int(20, 28);
    state.run.gold += goldGain;

    let healed = 0;
    if (state.run.relics.includes('slag_ingot')) {
      const before = state.run.hp;
      state.run.hp = Math.min(state.run.maxHp, state.run.hp + 6);
      healed = state.run.hp - before;
    }

    let relicReward = null;
    if (node && node.type === 'elite') {
      const unowned = RELICS.filter((r) => !state.run.relics.includes(r.id));
      if (unowned.length > 0) {
        relicReward = rng.pick(unowned);
        acquireRelic(relicReward.id);
      }
    }

    const rewardCards = rng.sample(getRewardPool(), 3).map((def) => {
      const upChance = node && node.type === 'elite' ? 0.45 : 0.15;
      return createCardInstance(def.id, rng.next() < upChance);
    });

    state.draft = {
      cards: rewardCards,
      gold: goldGain,
      healed,
      relic: relicReward,
    };
    state.screen = 'draft';
    render();
  }

  function acquireRelic(relicId) {
    if (state.run.relics.includes(relicId)) return;
    state.run.relics.push(relicId);
    if (relicId === 'pendulum_heart') {
      state.run.maxHp += 8;
      state.run.hp += 8;
    }
  }

  function finishRoomToMap() {
    state.draft = null;
    state.forge = null;
    state.shop = null;
    state.combat = null;
    state.screen = 'map';
    render();
  }

  const controller = {
    isInCombat: () => state && state.screen === 'combat' && state.combat && state.combat.phase === 'player',

    playHandCard(cardUid, targetUid = null) {
      if (!controller.isInCombat() || state.modal) return;
      const res = playCardFromHand({
        run: state.run,
        combat: state.combat,
        cardUid,
        targetUid,
        rng,
        audio,
      });
      if (!res.ok) {
        state.combat.combatLog.push(res.reason);
        render();
        return;
      }
      if (state.combat.phase === 'victory') {
        grantCombatVictory();
        return;
      }
      render();
    },

    playHandIndex(idx) {
      if (!controller.isInCombat() || state.modal) return;
      const card = state.combat.hand[idx];
      if (card) controller.playHandCard(card.uid);
    },

    selectEnemy(enemyUid) {
      if (!controller.isInCombat()) return;
      const target = state.combat.enemies.find((e) => e.uid === enemyUid && e.hp > 0);
      if (target) {
        state.combat.selectedTargetUid = target.uid;
        audio.playClick();
        render();
      }
    },

    cycleTarget(dir) {
      if (!controller.isInCombat()) return;
      const alive = state.combat.enemies.filter((e) => e.hp > 0);
      if (alive.length <= 1) return;
      const curIdx = alive.findIndex((e) => e.uid === state.combat.selectedTargetUid);
      const nextIdx = (curIdx + dir + alive.length) % alive.length;
      state.combat.selectedTargetUid = alive[nextIdx].uid;
      audio.playClick();
      render();
    },

    clickCard(cardUid, cardEl) {
      if (state.modal) return;
      if (state.screen === 'combat') {
        if (cardEl.closest('.hand-fan')) {
          controller.playHandCard(cardUid);
        }
        return;
      }
      if (state.screen === 'draft' && state.draft) {
        const picked = state.draft.cards.find((c) => c.uid === cardUid);
        if (picked) {
          state.run.deck.push(picked);
          audio.playClick();
          finishRoomToMap();
        }
        return;
      }
      if (state.screen === 'forge' && state.forge && state.forge.mode === 'upgrade') {
        const idx = state.run.deck.findIndex((c) => c.uid === cardUid && !c.upgraded);
        if (idx !== -1) {
          state.run.deck[idx] = upgradeCard(state.run.deck[idx]);
          const node = getNodeById(state.run.map, state.run.map.currentNodeId);
          if (node) node.cleared = true;
          state.run.stats.roomsCleared += 1;
          audio.playVictory();
          finishRoomToMap();
        }
      }
    },

    enterMapNode(nodeId) {
      if (state.screen !== 'map' || state.modal) return;
      const reachable = getReachableNodeIds(state.run.map);
      if (!reachable.includes(nodeId)) return;
      const node = getNodeById(state.run.map, nodeId);
      if (node) openNode(node);
    },

    buyShopCard(cardUid) {
      if (state.screen !== 'shop' || !state.shop) return;
      const item = state.shop.cards.find((i) => i.card.uid === cardUid);
      if (!item || item.sold || state.run.gold < item.price) return;
      state.run.gold -= item.price;
      item.sold = true;
      state.run.deck.push(item.card);
      audio.playClick();
      render();
    },

    buyShopRelic(relicId) {
      if (state.screen !== 'shop' || !state.shop) return;
      const item = state.shop.relics.find((i) => i.relic.id === relicId);
      if (!item || item.sold || state.run.gold < item.price) return;
      state.run.gold -= item.price;
      item.sold = true;
      acquireRelic(relicId);
      audio.playVictory();
      render();
    },

    handleAction(action) {
      if (action === 'new-run') {
        createNewRun();
        return;
      }
      if (action === 'toggle-mute') {
        state.muted = audio.toggleMute();
        render();
        return;
      }
      if (action === 'toggle-deck') {
        if (state.modal && state.modal.kind === 'deck') {
          state.modal = null;
        } else {
          state.modal = { kind: 'deck', title: 'Full Grimoire Deck', cards: state.run.deck };
        }
        render();
        return;
      }
      if (action === 'inspect-draw' && state.combat) {
        state.modal = { kind: 'draw', title: 'Draw Pile', cards: state.combat.drawPile };
        render();
        return;
      }
      if (action === 'inspect-discard' && state.combat) {
        state.modal = { kind: 'discard', title: 'Discard Pile', cards: state.combat.discardPile };
        render();
        return;
      }
      if (action === 'inspect-exhaust' && state.combat) {
        state.modal = { kind: 'exhaust', title: 'Exhausted Cards', cards: state.combat.exhaustPile };
        render();
        return;
      }
      if (action === 'toggle-map') {
        state.modal = null;
        if (state.screen === 'map' && state.combat && state.combat.phase === 'player') {
          state.screen = 'combat';
        } else if (state.screen === 'combat') {
          state.screen = 'map';
        }
        render();
        return;
      }
      if (action === 'end-turn' && controller.isInCombat() && !state.modal) {
        endPlayerTurn({ run: state.run, combat: state.combat, rng, audio });
        if (state.combat.phase === 'victory') {
          grantCombatVictory();
          return;
        }
        if (state.combat.phase === 'defeat') {
          state.victory = false;
          state.screen = 'summary';
          render();
          return;
        }
        render();
        return;
      }
      if (action === 'skip-draft' && state.screen === 'draft') {
        state.run.gold += 10;
        audio.playClick();
        finishRoomToMap();
        return;
      }
      if (action === 'forge-rest' && state.screen === 'forge') {
        const healAmt = Math.max(10, Math.round(state.run.maxHp * 0.35));
        state.run.hp = Math.min(state.run.maxHp, state.run.hp + healAmt);
        const node = getNodeById(state.run.map, state.run.map.currentNodeId);
        if (node) node.cleared = true;
        state.run.stats.roomsCleared += 1;
        audio.playBlock();
        finishRoomToMap();
        return;
      }
      if (action === 'forge-smith' && state.screen === 'forge') {
        state.forge.mode = 'upgrade';
        render();
        return;
      }
      if (action === 'forge-back' && state.screen === 'forge') {
        state.forge.mode = 'choose';
        render();
        return;
      }
      if (action === 'leave-shop' && state.screen === 'shop') {
        const node = getNodeById(state.run.map, state.run.map.currentNodeId);
        if (node) node.cleared = true;
        state.run.stats.roomsCleared += 1;
        audio.playClick();
        finishRoomToMap();
      }
    },

    closeModal() {
      if (state.modal) {
        state.modal = null;
        render();
      }
    },

    getState: () => state,
    startNewRun: createNewRun,
    jumpToBossForDemo: () => {
      // Allows deterministic Boss Vault encounter jump via ?boss=1 or test harness
      const bossNode = state.run.map.rows[state.run.map.rows.length - 1][0];
      state.run.relics = ['brass_chronometer', 'ember_bellows', 'warden_spring', 'silver_quill', 'ash_lantern'];
      state.run.stats.roomsCleared = 5;
      state.run.deck.push(
        createCardInstance('furnace_vent', true),
        createCardInstance('molten_pendulum', true),
        createCardInstance('aegis_gear', true),
        createCardInstance('chrono_echo', true),
        createCardInstance('combust', true)
      );
      openNode(bossNode);
    },
  };

  return controller;
}

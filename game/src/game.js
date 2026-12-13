// Top-level roguelike run state controller: combat, route map, draft, forge, shop, and run end.

import { buildStarterDeck, createCardInstance, getRewardPool, upgradeCard } from './cards.js';
import { endPlayerTurn, initCombatState, playCardFromHand } from './combat.js';
import { buildEncounter } from './enemies.js';
import { generateVaultMap, getNodeById, getReachableNodeIds } from './map.js';
import { RELICS, getRelicById } from './relics.js';
import { renderGame, updateTargetingOverlay } from './renderer.js';
import { createRng } from './rng.js';
import { createVaultFx } from './fx.js';

export function createGameController({ rootEl, audio }) {
  let state = null;
  let rng = null;
  let vaultFx = null;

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
      hoveredCardUid: null,
      victory: false,
      muted: audio.isMuted(),
    };
    render();
  }

  function render() {
    if (vaultFx) {
      vaultFx.destroy();
      vaultFx = null;
    }
    renderGame(rootEl, state);
    const fxCanvas = rootEl.querySelector('#vault-fx');
    if (fxCanvas) {
      vaultFx = createVaultFx(fxCanvas);
    }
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

    setHoveredCard(cardUid) {
      if (!state || state.hoveredCardUid === cardUid) return;
      state.hoveredCardUid = cardUid;
      rootEl.querySelectorAll('.hand-fan .game-card').forEach((el) => {
        el.classList.toggle('card-hovered-active', el.dataset.cardUid === cardUid);
      });
      updateTargetingOverlay(rootEl, state);
    },

    playHandCard(cardUid, targetUid = null) {
      if (!controller.isInCombat() || state.modal) return;
      state.hoveredCardUid = null;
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
    setupCombatShowcase: () => {
      // Authentic mid-run Room 3 tactical showcase with synergy cards, relics, and live combat state
      const r0 = state.run.map.rows[0][0];
      const r1 = state.run.map.rows[1][2]; // Shop
      const r2 = state.run.map.rows[2][0]; // Forge/Elite/Combat
      r0.cleared = true;
      r1.cleared = true;
      state.run.map.visitedIds = [r0.id, r1.id, r2.id];
      state.run.map.currentNodeId = r2.id;
      state.run.tier = 2;
      state.run.hp = 56;
      state.run.gold = 115;
      state.run.relics = ['brass_chronometer', 'ember_bellows', 'silver_quill'];
      state.run.stats = { roomsCleared: 2, turnsTaken: 5, cardsPlayed: 11, damageDealt: 84 };

      const synergyDeck = [
        createCardInstance('ash_siphon', true),
        createCardInstance('ember_cascade', false),
        createCardInstance('twin_escapement', false),
        createCardInstance('chrono_bastion', true),
        createCardInstance('voltaic_coil', false),
        createCardInstance('molten_pendulum', true),
        createCardInstance('combust', false),
        createCardInstance('razor_parry', false),
        createCardInstance('shatter_lens', false),
        createCardInstance('chrono_echo', false),
        createCardInstance('brass_strike', true),
        createCardInstance('iron_ward', true),
        createCardInstance('ember_spark', false),
        createCardInstance('gearshift', false),
      ];
      state.run.deck = synergyDeck;

      const enemies = buildEncounter('combat', 2, rng);
      if (enemies[0]) {
        enemies[0].name = 'Pendulum Knight';
        enemies[0].sprite = 'knight';
        enemies[0].hp = 29;
        enemies[0].maxHp = 40;
        enemies[0].burn = 6;
        enemies[0].vulnerable = 2;
        enemies[0].intent = { kind: 'multi', value: 7, hits: 2, label: 'Double Swing' };
      }
      if (enemies[1]) {
        enemies[1].name = 'Cinder Drone';
        enemies[1].sprite = 'drone';
        enemies[1].hp = 22;
        enemies[1].maxHp = 26;
        enemies[1].block = 8;
        enemies[1].burn = 4;
        enemies[1].intent = { kind: 'burn', value: 5, burn: 3, label: 'Ember Jet' };
      }

      const handCards = synergyDeck.slice(0, 5).map((c) => ({ ...c }));
      const drawPile = synergyDeck.slice(5, 11).map((c) => ({ ...c }));
      const discardPile = synergyDeck.slice(11, 14).map((c) => ({ ...c }));
      const exhaustPile = [createCardInstance('arcane_dynamo', false)];

      state.hoveredCardUid = handCards[0].uid;
      state.combat = {
        enemies,
        drawPile,
        hand: handCards,
        discardPile,
        exhaustPile,
        energy: 2,
        maxEnergy: 3,
        playerBlock: 14,
        playerRiposte: 4,
        retainBlockCap: 0,
        energyPerTurnBonus: 0,
        selfBurnPerTurn: 0,
        nextCardDiscount: 0,
        attacksPlayedThisCombat: 4,
        cardsPlayedThisTurn: 2,
        resonanceTriggeredThisTurn: false,
        turn: 2,
        phase: 'player',
        selectedTargetUid: enemies[0].uid,
        popups: [
          { id: 'sc_1', targetUid: 'player', text: '+14 Block', tone: 'block' },
          { id: 'sc_2', targetUid: enemies[0].uid, text: '-11', tone: 'dmg' },
          { id: 'sc_3', targetUid: enemies[0].uid, text: '+6 Burn 🔥', tone: 'burn' },
          { id: 'sc_4', targetUid: enemies[1].uid, text: '+8 Block', tone: 'block' },
        ],
        combatLog: ['Turn 2 — Play 1 more card to trigger Clockwork Resonance!'],
      };
      state.screen = 'combat';
      render();
    },
  };

  return controller;
}

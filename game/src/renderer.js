// Full DOM + SVG renderer for Combat, Map, Draft, Forge, Merchant, Deck Modal, and Run Summary.

import { renderCardArtSvg } from './cards.js';
import { computeCardPreview, getCardEffectiveCost } from './combat.js';
import { renderEnemySvg, renderPlayerSvg } from './enemies.js';
import { NODE_META, getReachableNodeIds } from './map.js';
import { getRelicById, renderRelicSvg } from './relics.js';

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function calcIncomingPreview(enemy, playerBlock) {
  const it = enemy.intent;
  if (!it || (!it.value && it.kind !== 'multi')) return null;
  let perHit = (it.value || 0) + enemy.strength;
  if (enemy.weak > 0) perHit = Math.floor(perHit * 0.75);
  perHit = Math.max(0, perHit);
  const hits = it.hits || 1;
  const total = perHit * hits;
  const unblocked = Math.max(0, total - playerBlock);
  return { perHit, hits, total, unblocked };
}

function formatIntentBadge(enemy, playerBlock) {
  const it = enemy.intent;
  if (!it) return '';
  let dmg = (it.value || 0) + enemy.strength;
  if (enemy.weak > 0) dmg = Math.floor(dmg * 0.75);
  dmg = Math.max(0, dmg);

  const preview = calcIncomingPreview(enemy, playerBlock);
  const previewTip = preview
    ? preview.unblocked === 0
      ? `Blocked by your ${playerBlock} Block`
      : `${preview.total} incoming (${preview.unblocked} unblocked)`
    : it.label;

  const netChip =
    preview && preview.total > 0
      ? preview.unblocked === 0
        ? `<span class="intent-net net-safe">BLOCKED</span>`
        : `<span class="intent-net net-warn">-${preview.unblocked} HP</span>`
      : '';

  if (it.kind === 'multi') {
    return `<div class="intent-pill intent-attack" title="${escapeHtml(it.label)}: ${escapeHtml(previewTip)}">
      <span class="intent-icon">⚔</span><span class="intent-val">${dmg}×${it.hits}</span>
      <span class="intent-sub">${escapeHtml(it.label)}</span>
      ${netChip}
    </div>`;
  }
  if (it.kind === 'defend') {
    const buffStr = it.buffStrength ? ` +⚡${it.buffStrength}` : '';
    return `<div class="intent-pill intent-defend" title="${escapeHtml(it.label)}: Gains ${it.block} Block${it.buffStrength ? ` and +${it.buffStrength} Str` : ''}">
      <span class="intent-icon">🛡</span><span class="intent-val">${it.block}${buffStr}</span>
      <span class="intent-sub">${escapeHtml(it.label)}</span>
    </div>`;
  }
  if (it.kind === 'burn') {
    const blk = it.block ? `🛡${it.block} + ` : '';
    return `<div class="intent-pill intent-burn" title="${escapeHtml(it.label)}: ${escapeHtml(previewTip)} + ${it.burn} Burn">
      <span class="intent-icon">🔥</span><span class="intent-val">${blk}${dmg} + ${it.burn}B</span>
      <span class="intent-sub">${escapeHtml(it.label)}</span>
      ${netChip}
    </div>`;
  }
  if (it.kind === 'debuff') {
    const deb = it.weak ? `Wk ${it.weak}` : `Vl ${it.vulnerable}`;
    return `<div class="intent-pill intent-debuff" title="${escapeHtml(it.label)}: ${escapeHtml(previewTip)}">
      <span class="intent-icon">⚠</span><span class="intent-val">${dmg} + ${deb}</span>
      <span class="intent-sub">${escapeHtml(it.label)}</span>
      ${netChip}
    </div>`;
  }
  const blk = it.block ? ` 🛡${it.block}` : '';
  return `<div class="intent-pill intent-attack" title="${escapeHtml(it.label)}: ${escapeHtml(previewTip)}">
    <span class="intent-icon">⚔</span><span class="intent-val">${dmg}${blk}</span>
    <span class="intent-sub">${escapeHtml(it.label)}</span>
    ${netChip}
  </div>`;
}

export function renderCardHtml(card, opts = {}) {
  const { playable = false, effectiveCost = card.cost, index = null, clickable = false, badge = '', hovered = false, showRarity = false } = opts;
  const typeClass = `card-type-${card.type.toLowerCase()}`;
  const rarityClass = `card-rarity-${(card.rarity || 'common').toLowerCase()}`;
  const stateClass = playable ? 'card-playable' : clickable ? 'card-selectable' : 'card-dim';
  const upClass = card.upgraded ? 'card-upgraded' : '';
  const hoverClass = hovered ? 'card-hovered-active' : '';
  const discounted = effectiveCost < card.cost ? 'cost-discounted' : '';
  const descLines = escapeHtml(card.desc).replaceAll('\n', '<br>');
  const tags = (card.tags || [])
    .slice(0, 2)
    .map((t) => `<span class="kw-tag kw-${t.toLowerCase()}">${escapeHtml(t)}</span>`)
    .join('');

  return `<button class="game-card ${typeClass} ${rarityClass} ${stateClass} ${upClass} ${hoverClass}" data-card-uid="${card.uid}" ${index !== null ? `data-hand-index="${index}"` : ''}>
    <div class="card-cost ${discounted}">${effectiveCost}</div>
    ${index !== null ? `<div class="card-hotkey">${index + 1}</div>` : ''}
    ${badge ? `<div class="card-price-tag">${escapeHtml(badge)}</div>` : ''}
    ${showRarity ? `<div class="card-rarity-gem rarity-${(card.rarity || 'common').toLowerCase()}">${escapeHtml((card.rarity || 'Common').toUpperCase())}</div>` : ''}
    <div class="card-title">${escapeHtml(card.name)}</div>
    <div class="card-art-frame">${renderCardArtSvg(card.art, card.type)}</div>
    <div class="card-tags-row">
      <span class="card-type-pill">${card.type.toUpperCase()}</span>
      ${tags}
    </div>
    <div class="card-desc">${descLines}</div>
  </button>`;
}

export function renderGame(rootEl, state) {
  const { run, screen, combat, draft, forge, shop, modal } = state;

  const routeSlots = [
    { idx: 0, icon: '⚔', label: 'Start' },
    { idx: 1, icon: '💎', label: 'Shop' },
    { idx: 2, icon: '🔥', label: 'Forge' },
    { idx: 3, icon: '💀', label: 'Elite' },
    { idx: 4, icon: '⚔', label: 'Vault' },
    { idx: 5, icon: '👑', label: 'BOSS' },
  ];

  const breadcrumbHtml = routeSlots
    .map((slot) => {
      const row = run.map.rows[slot.idx] || [];
      const visitedInRow = row.find((n) => run.map.visitedIds.includes(n.id));
      const isCurrent = row.some((n) => n.id === run.map.currentNodeId);
      const isDone = visitedInRow && !isCurrent;
      const isBoss = slot.idx === 5;
      const cls = isCurrent ? 'crumb-current' : isDone ? 'crumb-done' : isBoss ? 'crumb-boss' : 'crumb-next';
      const icon = isDone ? '✓' : visitedInRow ? NODE_META[visitedInRow.type].icon : slot.icon;
      const lbl = visitedInRow ? NODE_META[visitedInRow.type].short : slot.label;
      return `<span class="crumb-node ${cls}" title="Tier ${slot.idx + 1}: ${lbl}">
        <span class="crumb-ico">${icon}</span><span class="crumb-txt">${lbl}</span>
      </span>`;
    })
    .join('<span class="crumb-arrow">›</span>');

  const topHud = `<header class="top-hud">
    <div class="hud-left">
      <div class="brand-badge">
        <span class="brand-gear">⚙</span>
        <div>
          <div class="brand-title">ASHEN ARCHIVE</div>
          <div class="brand-sub">Clockwork Grimoire</div>
        </div>
      </div>
      <div class="hud-stat hp-stat" title="Archivist Health">
        <span class="stat-icon">❤</span>
        <span class="stat-val">${run.hp}/${run.maxHp}</span>
      </div>
      <div class="hud-stat gold-stat" title="Arcane Gold">
        <span class="stat-icon">🪙</span>
        <span class="stat-val">${run.gold}g</span>
      </div>
    </div>

    <div class="hud-center" title="Vault Route Progress (Tier ${run.tier + 1}/6)">
      <div class="crumb-track">${breadcrumbHtml}</div>
    </div>

    <div class="hud-right">
      <button class="hud-btn" data-action="toggle-deck" title="Inspect Deck [D]">
        <span>📚 Deck</span><span class="pill-count">${run.deck.length}</span>
      </button>
      <button class="hud-btn ${screen === 'map' ? 'hud-btn-active' : ''}" data-action="toggle-map" title="View Route Map [M]">
        <span>🗺 Map</span>
      </button>
      <button class="hud-btn" data-action="toggle-mute" title="Toggle Sound">
        ${state.muted ? '🔇' : '🔊'}
      </button>
      <button class="hud-btn hud-btn-ghost" data-action="new-run" title="Start Fresh Run">↻</button>
    </div>
  </header>`;

  const relicPillsHtml = run.relics
    .map((id) => {
      const r = getRelicById(id);
      return `<div class="relic-pill" title="${escapeHtml(r.name)}: ${escapeHtml(r.desc)}">
        ${renderRelicSvg(r.icon, r.color)}
        <span class="relic-pill-name">${escapeHtml(r.name)}</span>
        <span class="relic-pill-fx">${escapeHtml(r.short)}</span>
      </div>`;
    })
    .join('');

  const resonanceHtml =
    screen === 'combat' && combat
      ? `<div class="resonance-meter ${combat.resonanceTriggeredThisTurn ? 'res-active' : ''}" title="Play 3 cards in one turn for +1 Energy and +3 Burn to ALL enemies">
          <span class="res-icon">⚡</span>
          <span class="res-label">${
            combat.resonanceTriggeredThisTurn
              ? 'RESONANCE ACTIVE (+1⚡, +3🔥)'
              : `RESONANCE ${Math.min(3, combat.cardsPlayedThisTurn)}/3`
          }</span>
          <span class="res-pips">
            <i class="${combat.cardsPlayedThisTurn >= 1 ? 'pip-on' : ''}"></i>
            <i class="${combat.cardsPlayedThisTurn >= 2 ? 'pip-on' : ''}"></i>
            <i class="${combat.cardsPlayedThisTurn >= 3 ? 'pip-on' : ''}"></i>
          </span>
        </div>`
      : '';

  const subBar = `<div class="sub-hud-strip">
    <div class="relic-ribbon">${relicPillsHtml}</div>
    ${resonanceHtml}
  </div>`;

  let bodyHtml = '';

  if (screen === 'combat' && combat) {
    bodyHtml = renderCombatScreen(run, combat, state.hoveredCardUid);
  } else if (screen === 'map') {
    bodyHtml = renderMapScreen(run);
  } else if (screen === 'draft' && draft) {
    bodyHtml = renderDraftScreen(run, draft);
  } else if (screen === 'forge' && forge) {
    bodyHtml = renderForgeScreen(run, forge);
  } else if (screen === 'shop' && shop) {
    bodyHtml = renderShopScreen(run, shop);
  } else if (screen === 'summary') {
    bodyHtml = renderSummaryScreen(run, state.victory);
  }

  let modalHtml = '';
  if (modal) {
    modalHtml = renderPileModal(modal);
  }

  rootEl.innerHTML = `<div class="app-shell">${topHud}${subBar}<main class="main-stage">${bodyHtml}</main>${modalHtml}</div>`;
  updateTargetingOverlay(rootEl, state);
}

export function updateTargetingOverlay(rootEl, state) {
  const svgEl = rootEl.querySelector('#targeting-layer');
  if (!svgEl) return;
  const { run, combat, hoveredCardUid } = state;
  if (!combat || combat.phase !== 'player' || !hoveredCardUid) {
    svgEl.innerHTML = '';
    return;
  }

  const card = combat.hand.find((c) => c.uid === hoveredCardUid);
  if (!card || card.target === 'self') {
    svgEl.innerHTML = '';
    return;
  }
  const cost = getCardEffectiveCost(card, combat);
  if (combat.energy < cost) {
    svgEl.innerHTML = '';
    return;
  }

  const cardEl = rootEl.querySelector(`.hand-fan .game-card[data-card-uid="${hoveredCardUid}"]`);
  const targetUid = combat.selectedTargetUid;
  const targetEl = targetUid
    ? rootEl.querySelector(`.enemy-slot[data-enemy-uid="${targetUid}"] .enemy-sprite-wrap`)
    : null;
  if (!cardEl || !targetEl) {
    svgEl.innerHTML = '';
    return;
  }

  const stageRect = rootEl.querySelector('.main-stage').getBoundingClientRect();
  const cRect = cardEl.getBoundingClientRect();
  const tRect = targetEl.getBoundingClientRect();

  const x1 = cRect.left + cRect.width / 2 - stageRect.left;
  const y1 = cRect.top + 8 - stageRect.top;
  const x2 = tRect.left + tRect.width / 2 - stageRect.left;
  const y2 = tRect.top + tRect.height * 0.45 - stageRect.top;

  const cx = (x1 + x2) * 0.5 - 40;
  const cy = Math.min(y1, y2) - 115;

  const targetObj = combat.enemies.find((e) => e.uid === targetUid);
  const preview = computeCardPreview(card, targetObj, run, combat);
  const badgeText = preview ? preview.text : '';
  const badgeColor = preview && preview.lethal ? '#ff3b3b' : '#ffb443';

  svgEl.innerHTML = `
    <defs>
      <linearGradient id="aimGrad" x1="0%" y1="100%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#38e4ff"/>
        <stop offset="55%" stop-color="#f5d27a"/>
        <stop offset="100%" stop-color="#ff5a4f"/>
      </linearGradient>
      <filter id="aimGlow" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="3.5" result="blur"/>
        <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>
    <path d="M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}" fill="none" stroke="url(#aimGrad)" stroke-width="6" stroke-dasharray="12 8" stroke-linecap="round" filter="url(#aimGlow)" class="aim-dash"/>
    <circle cx="${x2}" cy="${y2}" r="14" fill="rgba(255,90,79,0.22)" stroke="#ff6b4a" stroke-width="2.5"/>
    <circle cx="${x2}" cy="${y2}" r="5" fill="#fff"/>
    ${
      badgeText
        ? `<g transform="translate(${x2}, ${y2 - 38})">
            <rect x="-86" y="-14" width="172" height="24" rx="12" fill="rgba(18,12,20,0.94)" stroke="${badgeColor}" stroke-width="1.8"/>
            <text x="0" y="2" text-anchor="middle" fill="#fff4d6" font-size="11.5" font-weight="900">${escapeHtml(badgeText)}</text>
          </g>`
        : ''
    }
  `;
}

function renderCombatScreen(run, combat, hoveredCardUid) {
  const playerPopups = combat.popups.filter((p) => p.targetUid === 'player');
  const enemyCards = combat.enemies
    .map((enemy) => {
      const dead = enemy.hp <= 0;
      const selected = enemy.uid === combat.selectedTargetUid && !dead;
      const hpPct = Math.max(0, Math.round((enemy.hp / enemy.maxHp) * 100));
      const popups = combat.popups
        .filter((p) => p.targetUid === enemy.uid)
        .slice(-3)
        .map((p) => `<div class="float-popup popup-${p.tone}">${escapeHtml(p.text)}</div>`)
        .join('');

      const statuses = [
        enemy.burn > 0 ? `<span class="status-pill st-burn">🔥 Burn ${enemy.burn}</span>` : '',
        enemy.vulnerable > 0 ? `<span class="status-pill st-vuln">💥 Vuln ${enemy.vulnerable}</span>` : '',
        enemy.weak > 0 ? `<span class="status-pill st-weak">💢 Weak ${enemy.weak}</span>` : '',
        enemy.strength > 0 ? `<span class="status-pill st-str">⚡ +${enemy.strength} Str</span>` : '',
      ]
        .filter(Boolean)
        .join('');

      return `<div class="enemy-slot ${selected ? 'enemy-targeted' : ''} ${dead ? 'enemy-dead' : ''}" data-enemy-uid="${enemy.uid}">
        <div class="popup-layer">${popups}</div>
        ${!dead ? formatIntentBadge(enemy, combat.playerBlock) : '<div class="intent-pill intent-dead">DESTROYED</div>'}
        <div class="enemy-sprite-wrap ${enemy.tier === 'boss' ? 'boss-sprite-wrap' : ''}">
          ${selected ? '<div class="target-reticle"></div>' : ''}
          ${renderEnemySvg(enemy.sprite)}
        </div>
        <div class="actor-plate enemy-plate">
          <div class="actor-name-row">
            <span class="actor-name">${escapeHtml(enemy.name)}</span>
            ${enemy.tier !== 'normal' ? `<span class="tier-badge tier-${enemy.tier}">${enemy.tier.toUpperCase()}</span>` : ''}
          </div>
          <div class="hp-bar-row">
            <div class="hp-bar-track">
              <div class="hp-bar-fill enemy-hp-fill" style="width:${hpPct}%"></div>
              <span class="hp-bar-text">${enemy.hp} / ${enemy.maxHp}</span>
            </div>
            ${enemy.block > 0 ? `<div class="block-shield">🛡 ${enemy.block}</div>` : ''}
          </div>
          <div class="status-row">${statuses}</div>
        </div>
      </div>`;
    })
    .join('');

  const playerHpPct = Math.max(0, Math.round((run.hp / run.maxHp) * 100));
  const playerStatuses = [
    combat.playerRiposte > 0 ? `<span class="status-pill st-riposte">⚔ Riposte ${combat.playerRiposte}</span>` : '',
    combat.energyPerTurnBonus > 0 ? `<span class="status-pill st-str">⚙ Overclock +${combat.energyPerTurnBonus}⚡</span>` : '',
    combat.retainBlockCap > 0 ? `<span class="status-pill st-block">🛡 Bulwark ${combat.retainBlockCap}</span>` : '',
    combat.nextCardDiscount > 0 ? `<span class="status-pill st-echo">✨ Next -${combat.nextCardDiscount}⚡</span>` : '',
  ]
    .filter(Boolean)
    .join('');

  const playerPopupHtml = playerPopups
    .slice(-3)
    .map((p) => `<div class="float-popup popup-${p.tone}">${escapeHtml(p.text)}</div>`)
    .join('');

  const handHtml = combat.hand
    .map((card, i) => {
      const cost = getCardEffectiveCost(card, combat);
      const playable = combat.phase === 'player' && combat.energy >= cost;
      return `<div class="hand-slot" style="--idx:${i};--total:${combat.hand.length}">
        ${renderCardHtml(card, { playable, effectiveCost: cost, index: i, hovered: card.uid === hoveredCardUid })}
      </div>`;
    })
    .join('');

  const lastLog = combat.combatLog[combat.combatLog.length - 1] || '';

  return `<div class="combat-screen">
    <div class="arena-backdrop">
      <svg class="arena-arch-bg" viewBox="0 0 1280 390" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <radialGradient id="roseAmberGlow" cx="50%" cy="28%" r="48%">
            <stop offset="0%" stop-color="rgba(255,168,76,0.34)"/>
            <stop offset="45%" stop-color="rgba(204,64,74,0.16)"/>
            <stop offset="100%" stop-color="rgba(12,15,24,0)"/>
          </radialGradient>
          <linearGradient id="cathedralSunbeam" x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stop-color="rgba(245,200,110,0.16)"/>
            <stop offset="100%" stop-color="rgba(245,200,110,0)"/>
          </linearGradient>
          <radialGradient id="candleLeft" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="rgba(56,228,255,0.22)"/>
            <stop offset="100%" stop-color="rgba(56,228,255,0)"/>
          </radialGradient>
          <radialGradient id="candleRight" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="rgba(255,112,67,0.24)"/>
            <stop offset="100%" stop-color="rgba(255,112,67,0)"/>
          </radialGradient>
        </defs>
        <rect width="1280" height="390" fill="url(#roseAmberGlow)"/>
        <!-- Cathedral Light Cone from Rose Window -->
        <polygon points="520,20 760,20 960,380 320,380" fill="url(#cathedralSunbeam)"/>
        <!-- Gothic Stone Pillars & Pointed Vault Arches -->
        <path d="M90 390V115Q210 10 330 115V390M430 390V85Q640 -25 850 85V390M950 390V115Q1070 10 1190 115V390" fill="none" stroke="rgba(224,178,92,0.24)" stroke-width="3"/>
        <path d="M120 390V130Q210 45 300 130V390M980 390V130Q1070 45 1160 130V390" fill="none" stroke="rgba(224,178,92,0.14)" stroke-width="1.8"/>
        <!-- Stained-Glass Rose Window -->
        <g transform="translate(640, 118)">
          <circle r="92" fill="rgba(28,18,28,0.68)" stroke="rgba(245,210,122,0.45)" stroke-width="3"/>
          <circle r="76" fill="rgba(180,58,64,0.18)" stroke="rgba(245,180,90,0.38)" stroke-width="2" stroke-dasharray="10 6"/>
          <circle r="52" fill="rgba(245,184,80,0.2)" stroke="rgba(56,228,255,0.34)" stroke-width="2"/>
          <circle r="24" fill="rgba(255,214,132,0.34)" stroke="rgba(255,235,175,0.6)" stroke-width="2"/>
          <path d="M-92 0h184M0 -92v184M-65 -65l130 130M-65 65l130 -130" stroke="rgba(245,210,122,0.28)" stroke-width="1.6"/>
        </g>
        <!-- Interlocked Background Brass Gears -->
        <circle cx="290" cy="185" r="88" fill="none" stroke="rgba(212,168,79,0.18)" stroke-width="9" stroke-dasharray="14 9" class="spin-slow"/>
        <circle cx="990" cy="185" r="96" fill="none" stroke="rgba(255,120,72,0.16)" stroke-width="10" stroke-dasharray="16 10" class="spin-reverse"/>
        <circle cx="640" cy="240" r="142" fill="none" stroke="rgba(212,168,79,0.12)" stroke-width="3" stroke-dasharray="8 8"/>
        <!-- Hanging Brass Candelabras -->
        <g stroke="rgba(245,210,122,0.45)" stroke-width="2" fill="none">
          <path d="M210 0v62M196 62h28"/><circle cx="196" cy="56" r="3.5" fill="#ffbe66" stroke="none"/><circle cx="224" cy="56" r="3.5" fill="#ffbe66" stroke="none"/>
          <path d="M1070 0v62M1056 62h28"/><circle cx="1056" cy="56" r="3.5" fill="#ffbe66" stroke="none"/><circle cx="1084" cy="56" r="3.5" fill="#ffbe66" stroke="none"/>
        </g>
        <!-- Stone Vault Floor & Candlelight Pools -->
        <path d="M60 356 Q640 290 1220 356" fill="none" stroke="rgba(245,210,122,0.32)" stroke-width="2.5"/>
        <ellipse cx="225" cy="342" rx="135" ry="24" fill="url(#candleLeft)"/>
        <ellipse cx="945" cy="342" rx="245" ry="26" fill="url(#candleRight)"/>
      </svg>
      <canvas id="vault-fx" width="1280" height="390" class="arena-fx-canvas"></canvas>

      <div class="turn-banner">
        <span class="turn-pill">TURN ${combat.turn}</span>
        <span class="log-pill">${escapeHtml(lastLog)}</span>
      </div>

      <div class="combatants-row">
        <div class="player-slot">
          <div class="popup-layer">${playerPopupHtml}</div>
          <div class="player-sprite-wrap">${renderPlayerSvg(combat.playerBlock > 0)}</div>
          <div class="actor-plate player-plate">
            <div class="actor-name-row">
              <span class="actor-name">Vault Archivist</span>
              ${combat.playerBlock > 0 ? `<span class="block-shield-top">🛡 ${combat.playerBlock} Block</span>` : ''}
            </div>
            <div class="hp-bar-row">
              <div class="hp-bar-track">
                <div class="hp-bar-fill player-hp-fill" style="width:${playerHpPct}%"></div>
                <span class="hp-bar-text">${run.hp} / ${run.maxHp}</span>
              </div>
            </div>
            <div class="status-row">${playerStatuses}</div>
          </div>
        </div>

        <div class="enemies-group">${enemyCards}</div>
      </div>
    </div>

    <div class="command-deck">
      <div class="deck-left-cluster">
        <div class="energy-orb" title="Current / Max Energy">
          <div class="energy-ring"></div>
          <div class="energy-num">${combat.energy}<span class="energy-slash">/${combat.maxEnergy}</span></div>
          <div class="energy-lbl">ENERGY</div>
        </div>
        <button class="pile-btn draw-pile-btn" data-action="inspect-draw" title="Click to inspect Draw Pile">
          <span class="pile-count">${combat.drawPile.length}</span>
          <span class="pile-label">DRAW</span>
        </button>
      </div>

      <div class="hand-fan">${handHtml}</div>

      <div class="deck-right-cluster">
        <div class="pile-pair">
          <button class="pile-btn discard-pile-btn" data-action="inspect-discard" title="Click to inspect Discard Pile">
            <span class="pile-count">${combat.discardPile.length}</span>
            <span class="pile-label">DISCARD</span>
          </button>
          <button class="pile-btn exhaust-pile-btn" data-action="inspect-exhaust" title="Click to inspect Exhaust Pile">
            <span class="pile-count">${combat.exhaustPile.length}</span>
            <span class="pile-label">EXHAUST</span>
          </button>
        </div>
        <button class="end-turn-btn" data-action="end-turn" ${combat.phase !== 'player' ? 'disabled' : ''}>
          <span class="end-turn-main">END TURN</span>
          <span class="end-turn-key">[E]</span>
        </button>
      </div>
    </div>
    <svg id="targeting-layer" class="targeting-svg" aria-hidden="true"></svg>
  </div>`;
}

function renderMapScreen(run) {
  const reachable = new Set(getReachableNodeIds(run.map));
  const width = 820;
  const height = 470;

  const nodePos = (node) => {
    const x = 170 + node.col * 240;
    const y = 415 - node.row * 72;
    return { x, y };
  };

  let edgesSvg = '';
  for (const row of run.map.rows) {
    for (const node of row) {
      const from = nodePos(node);
      for (const nextId of node.next) {
        const target = run.map.rows.flat().find((n) => n.id === nextId);
        if (!target) continue;
        const to = nodePos(target);
        const travelled = run.map.visitedIds.includes(node.id) && run.map.visitedIds.includes(target.id);
        const activeEdge =
          (node.id === run.map.currentNodeId && reachable.has(target.id)) ||
          (!run.map.currentNodeId && reachable.has(node.id));
        const cls = travelled ? 'map-edge-done' : activeEdge ? 'map-edge-open' : 'map-edge';
        edgesSvg += `<line x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}" class="${cls}" />`;
      }
    }
  }

  const nodesHtml = run.map.rows
    .flat()
    .map((node) => {
      const pos = nodePos(node);
      const meta = NODE_META[node.type];
      const isCurrent = node.id === run.map.currentNodeId;
      const isVisited = run.map.visitedIds.includes(node.id);
      const isReachable = reachable.has(node.id);
      const cls = [
        'map-node',
        `map-type-${node.type}`,
        isCurrent ? 'map-node-current' : '',
        isVisited ? 'map-node-visited' : '',
        isReachable ? 'map-node-reachable' : '',
      ]
        .filter(Boolean)
        .join(' ');

      return `<button class="${cls}" style="left:${pos.x}px;top:${pos.y}px;--node-color:${meta.color}" data-node-id="${node.id}" ${isReachable ? '' : 'disabled'}>
        <span class="map-node-icon">${meta.icon}</span>
        <span class="map-node-label">${meta.short}</span>
        ${isVisited && !isCurrent ? '<span class="map-check">✓</span>' : ''}
      </button>`;
    })
    .join('');

  return `<div class="map-screen">
    <div class="map-panel">
      <div class="map-header">
        <div>
          <h2 class="panel-title">ASHEN VAULT ROUTE</h2>
          <p class="panel-sub">Select a pulsing golden room to advance toward the Vault Sovereign.</p>
        </div>
        <div class="map-legend">
          <span class="legend-item">⚔ Battle</span>
          <span class="legend-item">💀 Elite</span>
          <span class="legend-item">🔥 Forge</span>
          <span class="legend-item">💎 Shop</span>
          <span class="legend-item">👑 Boss</span>
        </div>
      </div>
      <div class="map-canvas" style="width:${width}px;height:${height}px">
        <svg viewBox="0 0 ${width} ${height}" class="map-edges-svg">${edgesSvg}</svg>
        ${nodesHtml}
      </div>
    </div>
  </div>`;
}

function renderDraftScreen(run, draft) {
  const cardsHtml = draft.cards
    .map((c) => renderCardHtml(c, { clickable: true, effectiveCost: c.cost, showRarity: true }))
    .join('');

  const relicBanner = draft.relic
    ? `<div class="reward-relic-banner">
        ${renderRelicSvg(draft.relic.icon, draft.relic.color)}
        <div>
          <div class="reward-relic-title">Relic Acquired: ${escapeHtml(draft.relic.name)}</div>
          <div class="reward-relic-desc">${escapeHtml(draft.relic.desc)}</div>
        </div>
      </div>`
    : '';

  return `<div class="overlay-screen">
    <div class="reward-panel">
      <div class="reward-kicker">ENCOUNTER CLEARED</div>
      <h2 class="panel-title">CHOOSE A CARD FOR YOUR GRIMOIRE</h2>
      <div class="reward-pills">
        <span class="reward-pill">+${draft.gold} Gold</span>
        ${draft.healed > 0 ? `<span class="reward-pill">+${draft.healed} HP (Slag Ingot)</span>` : ''}
      </div>
      ${relicBanner}
      <div class="draft-cards-row">${cardsHtml}</div>
      <div class="reward-actions">
        <button class="action-btn secondary-btn" data-action="skip-draft">Skip Card (+10 Gold)</button>
      </div>
    </div>
  </div>`;
}

function renderForgeScreen(run, forge) {
  if (forge.mode === 'upgrade') {
    const upgradable = run.deck.filter((c) => !c.upgraded);
    const cardsHtml = upgradable
      .map((c) => renderCardHtml(c, { clickable: true, effectiveCost: c.cost }))
      .join('');
    return `<div class="overlay-screen">
      <div class="reward-panel forge-upgrade-panel">
        <h2 class="panel-title">SELECT A CARD TO TEMPER (+)</h2>
        <div class="pile-grid">${cardsHtml || '<p>All cards are already upgraded!</p>'}</div>
        <div class="reward-actions">
          <button class="action-btn secondary-btn" data-action="forge-back">Back</button>
        </div>
      </div>
    </div>`;
  }

  const healAmt = Math.max(10, Math.round(run.maxHp * 0.35));
  return `<div class="overlay-screen">
    <div class="reward-panel">
      <div class="reward-kicker">RELIC FORGE</div>
      <h2 class="panel-title">TEND THE CLOCKWORK HEARTH</h2>
      <p class="panel-sub">Restore your Archivist vitality or permanently temper one card in your deck.</p>
      <div class="forge-choices">
        <button class="forge-choice-card" data-action="forge-rest">
          <div class="forge-icon">🔥</div>
          <div class="forge-title">Rest by the Hearth</div>
          <div class="forge-desc">Restore +${healAmt} HP (up to ${run.maxHp}).</div>
        </button>
        <button class="forge-choice-card" data-action="forge-smith">
          <div class="forge-icon">⚒</div>
          <div class="forge-title">Temper a Card</div>
          <div class="forge-desc">Upgrade any card in your deck to its + form.</div>
        </button>
      </div>
    </div>
  </div>`;
}

function renderShopScreen(run, shop) {
  const cardsHtml = shop.cards
    .map((item) => {
      const canAfford = run.gold >= item.price && !item.sold;
      return `<div class="shop-item ${item.sold ? 'shop-sold' : ''} ${canAfford ? '' : 'shop-cant-afford'}" data-shop-card="${item.card.uid}">
        ${renderCardHtml(item.card, { clickable: canAfford, effectiveCost: item.card.cost, badge: item.sold ? 'SOLD' : `${item.price}g` })}
      </div>`;
    })
    .join('');

  const relicsHtml = shop.relics
    .map((item) => {
      const canAfford = run.gold >= item.price && !item.sold;
      return `<button class="shop-relic-card ${item.sold ? 'shop-sold' : ''}" data-shop-relic="${item.relic.id}" ${canAfford ? '' : 'disabled'}>
        ${renderRelicSvg(item.relic.icon, item.relic.color)}
        <div class="shop-relic-info">
          <div class="shop-relic-name">${escapeHtml(item.relic.name)}</div>
          <div class="shop-relic-desc">${escapeHtml(item.relic.short)}</div>
        </div>
        <div class="shop-price">${item.sold ? 'SOLD' : `${item.price}g`}</div>
      </button>`;
    })
    .join('');

  return `<div class="overlay-screen">
    <div class="reward-panel shop-panel">
      <div class="reward-kicker">ARCANE MERCHANT — GOLD: ${run.gold}g</div>
      <h2 class="panel-title">BRASS & CINDER EMPORIUM</h2>
      <div class="draft-cards-row">${cardsHtml}</div>
      <div class="shop-relics-row">${relicsHtml}</div>
      <div class="reward-actions">
        <button class="action-btn primary-btn" data-action="leave-shop">Continue Expedition →</button>
      </div>
    </div>
  </div>`;
}

function renderSummaryScreen(run, victory) {
  const relicIcons = run.relics
    .map((id) => {
      const r = getRelicById(id);
      return `<div class="summary-relic">${renderRelicSvg(r.icon, r.color)}<span>${escapeHtml(r.name)}</span></div>`;
    })
    .join('');

  const deckChips = run.deck
    .slice(0, 12)
    .map((c) => `<span class="summary-card-chip chip-${c.type.toLowerCase()}">${escapeHtml(c.name)}</span>`)
    .join('');

  return `<div class="overlay-screen">
    <div class="reward-panel summary-panel ${victory ? 'summary-victory' : 'summary-defeat'}">
      <div class="summary-crest">${victory ? '👑' : '💀'}</div>
      <div class="reward-kicker">${victory ? 'EXPEDITION COMPLETE' : 'RUN ENDED'}</div>
      <h2 class="panel-title">${victory ? 'VAULT SOVEREIGN DEFEATED' : 'THE ARCHIVE CLAIMS YOU'}</h2>
      <p class="panel-sub">${
        victory
          ? 'The Clockwork Vault falls silent. Your grimoire is inscribed in the Ashen Archive.'
          : 'Your brass core shattered in the deep vault, yet another chronicle awaits.'
      }</p>

      <div class="summary-stats-grid">
        <div class="summary-stat"><div class="s-val">${run.stats.roomsCleared}/6</div><div class="s-lbl">Rooms Cleared</div></div>
        <div class="summary-stat"><div class="s-val">${run.stats.turnsTaken}</div><div class="s-lbl">Turns Taken</div></div>
        <div class="summary-stat"><div class="s-val">${run.stats.cardsPlayed}</div><div class="s-lbl">Cards Played</div></div>
        <div class="summary-stat"><div class="s-val">${run.stats.damageDealt}</div><div class="s-lbl">Damage Dealt</div></div>
        <div class="summary-stat"><div class="s-val">${run.deck.length}</div><div class="s-lbl">Final Deck</div></div>
        <div class="summary-stat"><div class="s-val">${run.gold}g</div><div class="s-lbl">Gold Left</div></div>
      </div>

      <div class="summary-relics-row">${relicIcons}</div>
      <div class="summary-deck-strip">${deckChips}${run.deck.length > 12 ? `<span class="summary-card-chip">+${run.deck.length - 12} more</span>` : ''}</div>

      <div class="reward-actions">
        <button class="action-btn primary-btn" data-action="new-run">Start New Expedition</button>
      </div>
    </div>
  </div>`;
}

function renderPileModal(modal) {
  const cardsHtml = modal.cards
    .map((c) => renderCardHtml(c, { clickable: false, effectiveCost: c.cost }))
    .join('');
  return `<div class="modal-backdrop" data-action="close-modal">
    <div class="modal-card" data-stop-prop="true">
      <div class="modal-head">
        <h3>${escapeHtml(modal.title)} (${modal.cards.length})</h3>
        <button class="hud-btn" data-action="close-modal">✕ Close</button>
      </div>
      <div class="pile-grid">${cardsHtml || '<p class="empty-msg">No cards in this pile.</p>'}</div>
    </div>
  </div>`;
}

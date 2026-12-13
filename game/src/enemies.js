// Clockwork & Ashen Construct enemies, intent AI patterns, and multi-part SVG sprites.

export const ENEMY_TEMPLATES = {
  brass_hound: {
    id: 'brass_hound',
    name: 'Brass Hound',
    tier: 'normal',
    minHp: 20,
    maxHp: 24,
    sprite: 'hound',
    pattern: [
      { kind: 'attack', value: 7, label: 'Sawjaw Bite' },
      { kind: 'attack', value: 5, block: 5, label: 'Coil Snap' },
      { kind: 'multi', value: 4, hits: 2, label: 'Twin Fang' },
    ],
  },
  cinder_drone: {
    id: 'cinder_drone',
    name: 'Cinder Drone',
    tier: 'normal',
    minHp: 18,
    maxHp: 22,
    sprite: 'drone',
    pattern: [
      { kind: 'burn', value: 5, burn: 2, label: 'Ember Jet' },
      { kind: 'defend', block: 8, buffStrength: 1, label: 'Stoke Boiler' },
      { kind: 'attack', value: 9, label: 'Slag Burst' },
    ],
  },
  aegis_turret: {
    id: 'aegis_turret',
    name: 'Aegis Turret',
    tier: 'normal',
    minHp: 30,
    maxHp: 36,
    sprite: 'turret',
    pattern: [
      { kind: 'defend', block: 10, label: 'Iron Shutter' },
      { kind: 'attack', value: 10, label: 'Rivet Cannon' },
      { kind: 'attack', value: 6, block: 6, label: 'Braced Shot' },
    ],
  },
  pendulum_knight: {
    id: 'pendulum_knight',
    name: 'Pendulum Knight',
    tier: 'normal',
    minHp: 36,
    maxHp: 42,
    sprite: 'knight',
    pattern: [
      { kind: 'attack', value: 11, label: 'Arc Cleave' },
      { kind: 'defend', block: 9, buffStrength: 2, label: 'Wind Pendulum' },
      { kind: 'multi', value: 6, hits: 2, label: 'Double Swing' },
    ],
  },
  ash_alchemist: {
    id: 'ash_alchemist',
    name: 'Ash Scribe',
    tier: 'normal',
    minHp: 26,
    maxHp: 31,
    sprite: 'scribe',
    pattern: [
      { kind: 'burn', value: 4, burn: 3, label: 'Soot Hex' },
      { kind: 'debuff', value: 6, weak: 2, label: 'Dampen Gear' },
      { kind: 'attack', value: 10, label: 'Quill Lance' },
    ],
  },
  forge_warden: {
    id: 'forge_warden',
    name: 'Forge Sentinel',
    tier: 'elite',
    minHp: 58,
    maxHp: 66,
    sprite: 'sentinel',
    pattern: [
      { kind: 'attack', value: 13, block: 6, label: 'Anvil Crush' },
      { kind: 'burn', value: 8, burn: 3, label: 'Furnace Breath' },
      { kind: 'defend', block: 14, buffStrength: 2, label: 'Temper Plate' },
      { kind: 'multi', value: 8, hits: 2, label: 'Dual Piston' },
    ],
  },
  chrono_executioner: {
    id: 'chrono_executioner',
    name: 'Chrono Reaver',
    tier: 'elite',
    minHp: 54,
    maxHp: 60,
    sprite: 'reaver',
    pattern: [
      { kind: 'multi', value: 6, hits: 2, label: 'Scythe Flurry' },
      { kind: 'debuff', value: 9, vulnerable: 2, label: 'Fracture Time' },
      { kind: 'attack', value: 16, label: 'Final Stroke' },
    ],
  },
  vault_sovereign: {
    id: 'vault_sovereign',
    name: 'Vault Sovereign',
    tier: 'boss',
    minHp: 112,
    maxHp: 118,
    sprite: 'sovereign',
    pattern: [
      { kind: 'attack', value: 12, block: 10, label: 'Sovereign Bulwark' },
      { kind: 'multi', value: 7, hits: 2, label: 'Clockwork Tempest' },
      { kind: 'burn', value: 10, burn: 4, label: 'Grimoire Incinerate' },
      { kind: 'defend', block: 16, buffStrength: 3, label: 'Grand Overclock' },
      { kind: 'attack', value: 20, label: 'Vault Annihilation' },
    ],
  },
};

export function createEnemyInstance(templateId, rng, scaling = 0) {
  const tpl = ENEMY_TEMPLATES[templateId] || ENEMY_TEMPLATES.brass_hound;
  const maxHp = rng.int(tpl.minHp, tpl.maxHp) + scaling;
  const startStep = tpl.tier === 'boss' ? 0 : rng.int(0, tpl.pattern.length - 1);
  const enemy = {
    uid: `e_${templateId}_${Math.floor(rng.next() * 1e6)}`,
    templateId: tpl.id,
    name: tpl.name,
    tier: tpl.tier,
    sprite: tpl.sprite,
    hp: maxHp,
    maxHp,
    block: 0,
    burn: 0,
    weak: 0,
    vulnerable: 0,
    strength: 0,
    pattern: tpl.pattern,
    step: startStep,
    intent: null,
  };
  enemy.intent = computeNextIntent(enemy);
  return enemy;
}

export function computeNextIntent(enemy) {
  const raw = enemy.pattern[enemy.step % enemy.pattern.length];
  return { ...raw };
}

export function advanceEnemyIntent(enemy) {
  enemy.step = (enemy.step + 1) % enemy.pattern.length;
  enemy.intent = computeNextIntent(enemy);
}

export function buildEncounter(nodeType, tierIndex, rng) {
  const scale = tierIndex * 2;
  if (nodeType === 'boss') {
    return [createEnemyInstance('vault_sovereign', rng, 0)];
  }
  if (nodeType === 'elite') {
    const eliteId = rng.pick(['forge_warden', 'chrono_executioner']);
    return [createEnemyInstance(eliteId, rng, Math.floor(scale / 2))];
  }
  if (tierIndex === 0) {
    return [
      createEnemyInstance('brass_hound', rng, 0),
      createEnemyInstance('cinder_drone', rng, 0),
    ];
  }
  const pairs = [
    ['brass_hound', 'cinder_drone'],
    ['aegis_turret', 'cinder_drone'],
    ['pendulum_knight', 'ash_alchemist'],
    ['brass_hound', 'pendulum_knight'],
    ['aegis_turret', 'ash_alchemist'],
  ];
  const chosen = rng.pick(pairs);
  return chosen.map((id) => createEnemyInstance(id, rng, scale));
}

export function renderPlayerSvg() {
  return `<svg viewBox="0 0 140 160" class="actor-svg player-svg" aria-hidden="true">
    <defs>
      <radialGradient id="archivistAura" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#38e4ff" stop-opacity="0.28"/>
        <stop offset="100%" stop-color="#38e4ff" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <ellipse cx="70" cy="144" rx="44" ry="10" fill="#06080f" opacity="0.75"/>
    <circle cx="70" cy="82" r="56" fill="url(#archivistAura)"/>
    <!-- Brass Halo Gear -->
    <circle cx="70" cy="54" r="30" fill="none" stroke="#d4a84f" stroke-width="4" stroke-dasharray="7 5" class="spin-slow"/>
    <!-- Cloak -->
    <path d="M40 138L52 68h36l12 70z" fill="#1d2b44" stroke="#4f74a8" stroke-width="2.2"/>
    <path d="M56 72l14 48 14-48" fill="#131b2e"/>
    <!-- Brass Shoulder Plates -->
    <path d="M44 74c0-9 10-12 26-12s26 3 26 12l-6 10H50z" fill="#8b6b33" stroke="#f0c76e" stroke-width="1.8"/>
    <!-- Hood & Visor -->
    <path d="M52 56c0-14 8-22 18-22s18 8 18 22v10H52z" fill="#233252" stroke="#d4a84f" stroke-width="2"/>
    <rect x="59" y="50" width="22" height="8" rx="4" fill="#0c1220"/>
    <circle cx="65" cy="54" r="2.6" fill="#38e4ff"/>
    <circle cx="75" cy="54" r="2.6" fill="#38e4ff"/>
    <!-- Floating Clockwork Grimoire -->
    <g transform="translate(88, 72)">
      <rect x="0" y="0" width="28" height="34" rx="3" fill="#2b1e36" stroke="#d4a84f" stroke-width="2"/>
      <rect x="4" y="4" width="20" height="26" rx="1" fill="#141826"/>
      <circle cx="14" cy="17" r="6" fill="none" stroke="#38e4ff" stroke-width="2"/>
      <circle cx="14" cy="17" r="2.2" fill="#fff"/>
    </g>
  </svg>`;
}

export function renderEnemySvg(spriteKey) {
  const sprites = {
    hound: `
      <ellipse cx="70" cy="142" rx="42" ry="9" fill="#06080f" opacity="0.7"/>
      <circle cx="46" cy="96" r="18" fill="#4e3d28" stroke="#d4a84f" stroke-width="3" stroke-dasharray="6 4"/>
      <rect x="42" y="72" width="54" height="34" rx="10" fill="#6b512e" stroke="#f0c76e" stroke-width="2.2"/>
      <path d="M88 64l28 8-12 24H82z" fill="#8b6938" stroke="#f0c76e" stroke-width="2"/>
      <polygon points="104,78 122,84 102,94" fill="#dce3eb"/>
      <circle cx="99" cy="73" r="4" fill="#ff5a4f"/>
      <path d="M50 106l-8 32M66 106l4 32M86 106l10 32" stroke="#c89c4c" stroke-width="5" stroke-linecap="round"/>
      <circle cx="68" cy="89" r="9" fill="#211410" stroke="#ff7a48" stroke-width="2"/>
      <circle cx="68" cy="89" r="4" fill="#ff7a48"/>
    `,
    drone: `
      <ellipse cx="70" cy="142" rx="34" ry="8" fill="#06080f" opacity="0.65"/>
      <path d="M30 56l14-14M110 56L96 42" stroke="#d4a84f" stroke-width="4" stroke-linecap="round"/>
      <ellipse cx="30" cy="40" rx="16" ry="4" fill="#52e6ff" opacity="0.6"/>
      <ellipse cx="110" cy="40" rx="16" ry="4" fill="#52e6ff" opacity="0.6"/>
      <circle cx="70" cy="78" r="32" fill="#3a2520" stroke="#e68a4c" stroke-width="3"/>
      <circle cx="70" cy="78" r="18" fill="#1c1110" stroke="#ff6b4a" stroke-width="2.2"/>
      <circle cx="70" cy="78" r="9" fill="#ff8a4c"/>
      <path d="M56 108l-8 20M84 108l8 20" stroke="#9b7b4c" stroke-width="4" stroke-linecap="round"/>
    `,
    turret: `
      <ellipse cx="70" cy="142" rx="46" ry="9" fill="#06080f" opacity="0.7"/>
      <path d="M36 138l10-44h48l10 44z" fill="#2c3545" stroke="#859bb5" stroke-width="2.5"/>
      <rect x="38" y="54" width="64" height="44" rx="8" fill="#3b485e" stroke="#b5c9df" stroke-width="2.5"/>
      <rect x="86" y="64" width="38" height="14" rx="3" fill="#202836" stroke="#d4a84f" stroke-width="2"/>
      <circle cx="66" cy="76" r="11" fill="#121a26" stroke="#3cd48b" stroke-width="2.5"/>
      <circle cx="66" cy="76" r="5" fill="#3cd48b"/>
    `,
    knight: `
      <ellipse cx="70" cy="144" rx="44" ry="9" fill="#06080f" opacity="0.7"/>
      <circle cx="70" cy="54" r="24" fill="none" stroke="#d4a84f" stroke-width="3.5" stroke-dasharray="8 4" class="spin-slow"/>
      <path d="M44 138l8-68h36l8 68z" fill="#363c52" stroke="#c89c4c" stroke-width="2.4"/>
      <rect x="52" y="42" width="36" height="30" rx="8" fill="#464e6b" stroke="#f0c76e" stroke-width="2.2"/>
      <path d="M59 56h22" stroke="#ff5a4f" stroke-width="4" stroke-linecap="round"/>
      <path d="M104 42v76" stroke="#dce3eb" stroke-width="5" stroke-linecap="round"/>
      <path d="M94 108c10 12 22 12 30 0l-6-18H100z" fill="#ff6355" stroke="#fff" stroke-width="1.5"/>
    `,
    scribe: `
      <ellipse cx="70" cy="142" rx="38" ry="8" fill="#06080f" opacity="0.7"/>
      <path d="M44 138l12-66h28l12 66z" fill="#2a2238" stroke="#9e74d4" stroke-width="2.2"/>
      <circle cx="70" cy="54" r="18" fill="#1e172b" stroke="#d4a84f" stroke-width="2.2"/>
      <circle cx="64" cy="54" r="3" fill="#ffb766"/>
      <circle cx="76" cy="54" r="3" fill="#ffb766"/>
      <path d="M26 96L54 68M114 96L86 68" stroke="#d4a84f" stroke-width="3"/>
      <circle cx="24" cy="96" r="8" fill="#ff6b4a"/>
    `,
    sentinel: `
      <ellipse cx="70" cy="144" rx="50" ry="10" fill="#06080f" opacity="0.78"/>
      <circle cx="70" cy="70" r="40" fill="#33221c" stroke="#f0c76e" stroke-width="3" stroke-dasharray="10 5"/>
      <rect x="34" y="44" width="72" height="68" rx="12" fill="#4b3228" stroke="#f0c76e" stroke-width="3"/>
      <rect x="46" y="56" width="48" height="14" rx="4" fill="#18100d"/>
      <circle cx="58" cy="63" r="4" fill="#ff5a4f"/>
      <circle cx="82" cy="63" r="4" fill="#ff5a4f"/>
      <circle cx="70" cy="92" r="13" fill="#ff6b4a" stroke="#ffd79a" stroke-width="2"/>
      <path d="M46 112v28M94 112v28" stroke="#c89c4c" stroke-width="9" stroke-linecap="round"/>
    `,
    reaver: `
      <ellipse cx="70" cy="144" rx="44" ry="9" fill="#06080f" opacity="0.75"/>
      <circle cx="70" cy="64" r="32" fill="none" stroke="#38e4ff" stroke-width="2.5" stroke-dasharray="6 4" class="spin-slow"/>
      <path d="M48 138L62 52h16l14 86z" fill="#1d273b" stroke="#38e4ff" stroke-width="2.2"/>
      <polygon points="70,26 88,52 70,70 52,52" fill="#2c3a54" stroke="#f0c76e" stroke-width="2"/>
      <circle cx="70" cy="49" r="5" fill="#ff4d6d"/>
      <path d="M20 42c16-14 34-10 42 8M120 42c-16-14-34-10-42 8" fill="none" stroke="#dce3eb" stroke-width="5" stroke-linecap="round"/>
    `,
    sovereign: `
      <ellipse cx="70" cy="146" rx="56" ry="11" fill="#06080f" opacity="0.82"/>
      <circle cx="70" cy="68" r="48" fill="none" stroke="#f5d27a" stroke-width="3.5" stroke-dasharray="10 5" class="spin-slow"/>
      <circle cx="70" cy="68" r="36" fill="none" stroke="#ff5a4f" stroke-width="2" stroke-dasharray="4 4"/>
      <polygon points="70,14 96,34 112,72 96,126 44,126 28,72 44,34" fill="#281d33" stroke="#f0c76e" stroke-width="3"/>
      <!-- Crown -->
      <polygon points="48,34 56,14 70,26 84,14 92,34" fill="#f0c76e" stroke="#fff" stroke-width="1.4"/>
      <!-- Core Furnace -->
      <circle cx="70" cy="76" r="18" fill="#170e1f" stroke="#ff6355" stroke-width="2.8"/>
      <circle cx="70" cy="76" r="10" fill="#ff8243"/>
      <circle cx="60" cy="50" r="4" fill="#38e4ff"/>
      <circle cx="80" cy="50" r="4" fill="#38e4ff"/>
      <!-- Floating Blades -->
      <polygon points="14,54 30,44 26,96 14,84" fill="#c89c4c" stroke="#fff" stroke-width="1.3"/>
      <polygon points="126,54 110,44 114,96 126,84" fill="#c89c4c" stroke="#fff" stroke-width="1.3"/>
    `,
  };

  return `<svg viewBox="0 0 140 156" class="actor-svg enemy-svg" aria-hidden="true">
    ${sprites[spriteKey] || sprites.hound}
  </svg>`;
}

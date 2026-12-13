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
      <ellipse cx="70" cy="144" rx="46" ry="10" fill="#06080f" opacity="0.75"/>
      <circle cx="48" cy="90" r="24" fill="none" stroke="#d4a84f" stroke-width="3.5" stroke-dasharray="6 4" class="spin-slow"/>
      <!-- Articulated Piston Legs -->
      <path d="M46 106l-10 34M64 108l4 32M88 106l12 34" stroke="#b3843e" stroke-width="6" stroke-linecap="round"/>
      <path d="M46 106l-10 34M88 106l12 34" stroke="#f5d27a" stroke-width="1.8" stroke-linecap="round"/>
      <!-- Chassis -->
      <rect x="38" y="68" width="60" height="38" rx="11" fill="#5e4324" stroke="#f5d27a" stroke-width="2.4"/>
      <rect x="44" y="73" width="48" height="28" rx="7" fill="#3a2715"/>
      <!-- Furnace Core -->
      <circle cx="68" cy="87" r="11" fill="#1e0d09" stroke="#ff7a48" stroke-width="2.2"/>
      <circle cx="68" cy="87" r="5.5" fill="#ff944d"/>
      <!-- Head & Sawjaw -->
      <path d="M88 58l32 9-14 27H82z" fill="#8b6633" stroke="#f5d27a" stroke-width="2.2"/>
      <polygon points="102,74 126,80 116,92 100,90" fill="#e6edf5" stroke="#859bb5" stroke-width="1.2"/>
      <circle cx="101" cy="68" r="4.5" fill="#ff4c42"/>
      <circle cx="101" cy="68" r="1.8" fill="#fff"/>
    `,
    drone: `
      <ellipse cx="70" cy="144" rx="38" ry="9" fill="#06080f" opacity="0.7"/>
      <!-- Twin Brass Rotor Arms -->
      <path d="M26 54l18-16M114 54L96 38" stroke="#d4a84f" stroke-width="4.5" stroke-linecap="round"/>
      <ellipse cx="26" cy="36" rx="19" ry="5" fill="#52e6ff" opacity="0.65" stroke="#bdf6ff" stroke-width="1"/>
      <ellipse cx="114" cy="36" rx="19" ry="5" fill="#52e6ff" opacity="0.65" stroke="#bdf6ff" stroke-width="1"/>
      <!-- Outer Brass Ring -->
      <circle cx="70" cy="78" r="36" fill="#2d1b17" stroke="#f0a85c" stroke-width="3"/>
      <circle cx="70" cy="78" r="28" fill="none" stroke="#d4a84f" stroke-width="2" stroke-dasharray="6 4" class="spin-slow"/>
      <!-- Molten Furnace Core -->
      <circle cx="70" cy="78" r="20" fill="#180c0b" stroke="#ff6b4a" stroke-width="2.4"/>
      <circle cx="70" cy="78" r="11" fill="#ff7d40"/>
      <circle cx="70" cy="78" r="5" fill="#ffd9a0"/>
      <!-- Exhaust Stabilizers -->
      <path d="M52 110l-9 22M88 110l9 22M70 114v18" stroke="#b3844c" stroke-width="4.5" stroke-linecap="round"/>
    `,
    turret: `
      <ellipse cx="70" cy="144" rx="48" ry="10" fill="#06080f" opacity="0.75"/>
      <path d="M34 140l12-46h48l12 46z" fill="#263042" stroke="#859bb5" stroke-width="2.6"/>
      <rect x="34" y="50" width="68" height="48" rx="9" fill="#354359" stroke="#c7dbf0" stroke-width="2.5"/>
      <rect x="88" y="60" width="42" height="16" rx="4" fill="#1d2534" stroke="#f5d27a" stroke-width="2.2"/>
      <circle cx="64" cy="74" r="13" fill="#101824" stroke="#3cd48b" stroke-width="2.6"/>
      <circle cx="64" cy="74" r="6" fill="#3cd48b"/>
      <circle cx="44" cy="58" r="2.5" fill="#d4a84f"/>
      <circle cx="44" cy="88" r="2.5" fill="#d4a84f"/>
    `,
    knight: `
      <ellipse cx="70" cy="146" rx="46" ry="10" fill="#06080f" opacity="0.75"/>
      <circle cx="70" cy="54" r="28" fill="none" stroke="#d4a84f" stroke-width="4" stroke-dasharray="8 4" class="spin-slow"/>
      <path d="M40 140l10-72h40l10 72z" fill="#2f374f" stroke="#d4a84f" stroke-width="2.5"/>
      <path d="M54 78l16 32 16-32" fill="#1e2436" stroke="#f5d27a" stroke-width="1.5"/>
      <rect x="50" y="38" width="40" height="32" rx="9" fill="#424b6b" stroke="#f5d27a" stroke-width="2.4"/>
      <path d="M58 54h24" stroke="#ff5a4f" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M108 36v82" stroke="#e6edf5" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M96 108c12 14 24 14 34 0l-7-20h-20z" fill="#ff6355" stroke="#ffd49e" stroke-width="1.8"/>
    `,
    scribe: `
      <ellipse cx="70" cy="144" rx="40" ry="9" fill="#06080f" opacity="0.72"/>
      <path d="M42 140l14-68h28l14 68z" fill="#281f38" stroke="#b87cff" stroke-width="2.4"/>
      <circle cx="70" cy="54" r="20" fill="#1a1428" stroke="#f5d27a" stroke-width="2.4"/>
      <circle cx="63" cy="54" r="3.4" fill="#ffb766"/>
      <circle cx="77" cy="54" r="3.4" fill="#ffb766"/>
      <path d="M24 96L54 68M116 96L86 68" stroke="#d4a84f" stroke-width="3.2"/>
      <circle cx="22" cy="96" r="9" fill="#ff6b4a" stroke="#ffd9a0" stroke-width="1.5"/>
    `,
    sentinel: `
      <ellipse cx="70" cy="146" rx="52" ry="11" fill="#06080f" opacity="0.8"/>
      <circle cx="70" cy="70" r="44" fill="#33221c" stroke="#f5d27a" stroke-width="3.5" stroke-dasharray="10 5" class="spin-slow"/>
      <rect x="32" y="42" width="76" height="72" rx="13" fill="#4b3228" stroke="#f5d27a" stroke-width="3"/>
      <rect x="44" y="54" width="52" height="16" rx="5" fill="#18100d"/>
      <circle cx="56" cy="62" r="4.5" fill="#ff5a4f"/>
      <circle cx="84" cy="62" r="4.5" fill="#ff5a4f"/>
      <circle cx="70" cy="92" r="15" fill="#ff6b4a" stroke="#ffd79a" stroke-width="2.2"/>
      <path d="M44 114v28M96 114v28" stroke="#d4a84f" stroke-width="10" stroke-linecap="round"/>
    `,
    reaver: `
      <ellipse cx="70" cy="146" rx="46" ry="10" fill="#06080f" opacity="0.78"/>
      <circle cx="70" cy="64" r="34" fill="none" stroke="#38e4ff" stroke-width="2.8" stroke-dasharray="6 4" class="spin-slow"/>
      <path d="M46 140L62 50h16l16 90z" fill="#1b263b" stroke="#38e4ff" stroke-width="2.4"/>
      <polygon points="70,22 90,50 70,70 50,50" fill="#2c3a54" stroke="#f5d27a" stroke-width="2.2"/>
      <circle cx="70" cy="48" r="5.5" fill="#ff4d6d"/>
      <path d="M18 40c18-14 36-10 44 10M122 40c-18-14-36-10-44 10" fill="none" stroke="#e6edf5" stroke-width="5.5" stroke-linecap="round"/>
    `,
    sovereign: `
      <ellipse cx="70" cy="148" rx="58" ry="12" fill="#06080f" opacity="0.85"/>
      <circle cx="70" cy="68" r="50" fill="none" stroke="#f5d27a" stroke-width="4" stroke-dasharray="10 5" class="spin-slow"/>
      <circle cx="70" cy="68" r="38" fill="none" stroke="#ff5a4f" stroke-width="2.2" stroke-dasharray="4 4"/>
      <polygon points="70,12 98,34 114,74 98,128 42,128 26,74 42,34" fill="#281d33" stroke="#f5d27a" stroke-width="3.2"/>
      <polygon points="46,34 55,12 70,25 85,12 94,34" fill="#f5d27a" stroke="#fff" stroke-width="1.5"/>
      <circle cx="70" cy="76" r="20" fill="#170e1f" stroke="#ff6355" stroke-width="3"/>
      <circle cx="70" cy="76" r="11" fill="#ff8243"/>
      <circle cx="59" cy="49" r="4.5" fill="#38e4ff"/>
      <circle cx="81" cy="49" r="4.5" fill="#38e4ff"/>
      <polygon points="12,52 29,42 25,98 12,86" fill="#d4a84f" stroke="#fff" stroke-width="1.4"/>
      <polygon points="128,52 111,42 115,98 128,86" fill="#d4a84f" stroke="#fff" stroke-width="1.4"/>
    `,
  };

  return `<svg viewBox="0 0 140 156" class="actor-svg enemy-svg" aria-hidden="true">
    ${sprites[spriteKey] || sprites.hound}
  </svg>`;
}

// Clockwork relics granting persistent passive synergies across a run.

export const RELICS = [
  {
    id: 'brass_chronometer',
    name: 'Brass Chronometer',
    rarity: 'Starter',
    short: '+1 Energy on Turn 1',
    desc: 'At the start of each combat, gain +1 Energy on Turn 1.',
    color: '#e6b84c',
    icon: 'clock',
  },
  {
    id: 'ember_bellows',
    name: 'Ember Bellows',
    rarity: 'Common',
    short: '+2 Burn on Burn cards',
    desc: 'Whenever you apply Burn to an enemy, apply +2 additional Burn.',
    color: '#ff6b4a',
    icon: 'flame',
  },
  {
    id: 'warden_spring',
    name: 'Warden Mainspring',
    rarity: 'Common',
    short: '+4 Block Turn 1',
    desc: 'Start every combat with 4 Block and 2 Riposte.',
    color: '#3cd48b',
    icon: 'shield',
  },
  {
    id: 'silver_quill',
    name: 'Silver Archive Quill',
    rarity: 'Uncommon',
    short: '+1 Draw Turn 1',
    desc: 'Draw 1 extra card on the first turn of every combat.',
    color: '#38e4ff',
    icon: 'quill',
  },
  {
    id: 'slag_ingot',
    name: 'Slag Iron Ingot',
    rarity: 'Common',
    short: 'Heal 6 after combat',
    desc: 'Recover 6 HP at the end of every victorious combat.',
    color: '#e07a5f',
    icon: 'anvil',
  },
  {
    id: 'resonance_tuning',
    name: 'Resonance Fork',
    rarity: 'Uncommon',
    short: '+2 Attack dmg every 3rd attack',
    desc: 'Every 3rd Attack played in combat deals +5 bonus damage.',
    color: '#f2c14e',
    icon: 'fork',
  },
  {
    id: 'ash_lantern',
    name: 'Ashen Lantern',
    rarity: 'Rare',
    short: 'Enemies start w/ 3 Burn',
    desc: 'All enemies begin combat afflicted with 3 Burn.',
    color: '#ff8243',
    icon: 'lantern',
  },
  {
    id: 'pendulum_heart',
    name: 'Pendulum Heart',
    rarity: 'Rare',
    short: '+1 Max Energy, +8 Max HP',
    desc: 'Gain +1 Max Energy for the rest of the run (or +3 Block per turn).',
    color: '#a970ff',
    icon: 'heart',
  },
];

export function getRelicById(id) {
  return RELICS.find((r) => r.id === id) || RELICS[0];
}

export function renderRelicSvg(icon, color) {
  const stroke = color || '#d4a84f';
  const shapes = {
    clock: `<circle cx="16" cy="16" r="11" fill="#171c2b" stroke="${stroke}" stroke-width="2.2"/><path d="M16 9v7l5 3" stroke="#fff" stroke-width="2" stroke-linecap="round"/><circle cx="16" cy="16" r="2" fill="${stroke}"/>`,
    flame: `<path d="M16 4c2 5 7 7 7 13a7 7 0 1 1-14 0c0-4 3-7 5-10 0 2 1 3 2 3 0-3 0-6 0-6z" fill="${stroke}" stroke="#ffd79a" stroke-width="1.3"/>`,
    shield: `<path d="M16 4l10 4v7c0 6.5-4.3 11.2-10 13-5.7-1.8-10-6.5-10-13V8l10-4z" fill="#162825" stroke="${stroke}" stroke-width="2.2"/><path d="M16 9v13M11 14h10" stroke="#9fffe0" stroke-width="1.8" stroke-linecap="round"/>`,
    quill: `<path d="M25 5C18 6 12 12 9 20l-3 7 7-3c8-3 14-9 15-16l-3-3z" fill="${stroke}" opacity="0.9"/><path d="M7 26L23 10" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>`,
    anvil: `<path d="M6 12h16l4 4-4 3v5H8v-5l-4-2 2-5z" fill="#2c2a35" stroke="${stroke}" stroke-width="2"/><path d="M11 24h10" stroke="#fff" stroke-width="2"/>`,
    fork: `<path d="M12 5v9c0 2.5 2 4 4 4s4-1.5 4-4V5M16 18v9M13 27h6" fill="none" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round"/>`,
    lantern: `<rect x="10" y="9" width="12" height="15" rx="3" fill="#2a1c17" stroke="${stroke}" stroke-width="2"/><circle cx="16" cy="16.5" r="3.8" fill="#ffb766"/><path d="M13 9V6h6v3" stroke="${stroke}" stroke-width="2"/>`,
    heart: `<circle cx="16" cy="16" r="10" fill="#241a35" stroke="${stroke}" stroke-width="2"/><path d="M16 22l-5.5-5.2A3.6 3.6 0 0 1 15.6 11.6L16 12l.4-.4a3.6 3.6 0 0 1 5.1 5.2L16 22z" fill="${stroke}"/>`,
  };
  return `<svg viewBox="0 0 32 32" class="relic-svg" aria-hidden="true">${shapes[icon] || shapes.clock}</svg>`;
}

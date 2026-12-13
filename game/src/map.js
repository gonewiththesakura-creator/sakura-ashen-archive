// Branching 6-tier Vault Route Map generator and reachability helpers.

export const NODE_META = {
  combat: { label: 'Construct Battle', short: 'Battle', icon: '⚔', color: '#ff6b5a' },
  elite: { label: 'Elite Automaton', short: 'Elite', icon: '💀', color: '#ff9d3b' },
  forge: { label: 'Relic Forge', short: 'Forge', icon: '🔥', color: '#3cd48b' },
  merchant: { label: 'Arcane Merchant', short: 'Shop', icon: '💎', color: '#38e4ff' },
  boss: { label: 'Vault Sovereign', short: 'BOSS', icon: '👑', color: '#f5d27a' },
};

export function generateVaultMap(rng) {
  // 6 tiers (rows 0..5): Row 0 has 1 entry combat, Rows 1..4 branch across 3 lanes, Row 5 is Boss.
  const rows = [];

  const row0 = [{ id: 'n_0_0', row: 0, col: 1, type: 'combat', next: [], cleared: false }];
  rows.push(row0);

  const tierTemplates = [
    ['combat', 'combat', 'merchant'],
    ['elite', 'forge', 'combat'],
    ['combat', 'merchant', 'elite'],
    ['forge', 'forge', 'combat'],
  ];

  for (let r = 1; r <= 4; r++) {
    const pool = rng.shuffle([...tierTemplates[r - 1]]);
    const count = r === 1 || r === 3 ? 3 : 2;
    const cols = count === 3 ? [0, 1, 2] : [0.5, 1.5];
    const rowNodes = [];
    for (let i = 0; i < count; i++) {
      rowNodes.push({
        id: `n_${r}_${i}`,
        row: r,
        col: cols[i],
        type: pool[i],
        next: [],
        cleared: false,
      });
    }
    rows.push(rowNodes);
  }

  const bossRow = [{ id: 'n_5_0', row: 5, col: 1, type: 'boss', next: [], cleared: false }];
  rows.push(bossRow);

  // Wire forward edges cleanly with no orphans or dead ends
  for (let r = 0; r < rows.length - 1; r++) {
    const curr = rows[r];
    const next = rows[r + 1];

    for (const node of curr) {
      // Connect to nearest 1-2 nodes in next row
      const sorted = [...next].sort((a, b) => Math.abs(a.col - node.col) - Math.abs(b.col - node.col));
      node.next.push(sorted[0].id);
      if (sorted.length > 1 && (curr.length === 1 || rng.next() < 0.65)) {
        if (!node.next.includes(sorted[1].id)) node.next.push(sorted[1].id);
      }
    }

    // Guarantee every node in next row has at least one incoming edge
    for (const target of next) {
      const hasIncoming = curr.some((src) => src.next.includes(target.id));
      if (!hasIncoming) {
        const nearestSrc = [...curr].sort((a, b) => Math.abs(a.col - target.col) - Math.abs(b.col - target.col))[0];
        nearestSrc.next.push(target.id);
      }
    }
  }

  return {
    rows,
    currentNodeId: null,
    visitedIds: [],
  };
}

export function getNodeById(map, id) {
  for (const row of map.rows) {
    const found = row.find((n) => n.id === id);
    if (found) return found;
  }
  return null;
}

export function getReachableNodeIds(map) {
  if (!map.currentNodeId) {
    return [map.rows[0][0].id];
  }
  const current = getNodeById(map, map.currentNodeId);
  return current ? [...current.next] : [];
}

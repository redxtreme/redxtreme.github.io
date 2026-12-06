import { WORLD, TIERS, HYPER_COUNT, NEUTRAL_SCALE, HOME_GARRISON, NEIGHBOR_LINKS, FLEET_SPEED, HYPER_SPEED } from './config.js';
import { mulberry32 } from './rng.js';

const TAU = Math.PI * 2;

/** Ring templates per player count: [radiusFraction, nodeCount] */
const RING_TEMPLATES = {
  2: [[0.24,2], [0.44,3], [0.66,3], [0.86,2]],
  3: [[0.28,2], [0.52,2], [0.74,3], [0.90,1]],
  4: [[0.32,2], [0.62,2], [0.88,2]],
};

/**
 * Generates a rotationally symmetric map.
 * Every faction gets one wedge sector; the whole graph is symmetric,
 * so no side has a structural advantage.
 */
export function generateMap(seed, playerCount){
  const rnd   = mulberry32(seed >>> 0);
  const nodes = [];
  const edges = [];

  const wedge = TAU / playerCount;
  const cx = WORLD.w / 2;
  const cy = WORLD.h / 2;
  const R  = Math.min(WORLD.w, WORLD.h) * 0.46;

  const rings = RING_TEMPLATES[playerCount] || RING_TEMPLATES[2];

  const addNode = (x, y, tier, owner) => {
    const id = nodes.length;
    const isNeutral = (owner === -1);
    nodes.push({
      id, x, y, tier, owner,
      garrison: isNeutral
        ? Math.max(1, Math.round(TIERS[tier].cost * NEUTRAL_SCALE))
        : (tier === 2 ? HOME_GARRISON : 0),
      isHome: false,
      isContested: false,
      flash: 0,
      pulse: rnd() * TAU,
      links: [],
    });
    return id;
  };

  // ---- per-sector wedge layout -------------------------------------
  for (let s = 0; s < playerCount; s++){
    const base = s * wedge + wedge * 0.5;

    // home node sits on the sector centreline, outer ring
    const homeId = addNode(
      cx + Math.cos(base) * R * 0.92,
      cy + Math.sin(base) * R * 0.92,
      2, s
    );
    nodes[homeId].isHome = true;

    // rings inside the wedge
    for (const [rf, n] of rings){
      for (let i = 0; i < n; i++){
        const t = (n === 1) ? 0.5 : (i + 0.5) / n;
        const a  = base + (t - 0.5) * wedge * 0.86;
        const aj = a + (rnd() - 0.5) * wedge * 0.10;
        const rj = rf + (rnd() - 0.5) * 0.07;
        addNode(
          cx + Math.cos(aj) * R * rj,
          cy + Math.sin(aj) * R * rj,
          pickTier(rf, rnd),
          -1
        );
      }
    }
  }

  // ---- contested centre cluster ------------------------------------
  const centreCount = playerCount + 1;
  for (let i = 0; i < centreCount; i++){
    const a = (i / centreCount) * TAU + wedge * 0.5;
    const id = addNode(
      cx + Math.cos(a) * R * 0.10,
      cy + Math.sin(a) * R * 0.10,
      1, -1
    );
    nodes[id].isContested = true;
  }
  {
    const id = addNode(cx, cy, 2, -1);
    nodes[id].isContested = true;
  }

  buildGraph(nodes, edges, rnd, playerCount);
  nodes.edges = edges;

  return nodes;
}

/** Inner nodes are more likely to be high tier; the perimeter is cheap ground. */
function pickTier(radiusFraction, rnd){
  const u = radiusFraction;                 // 0 = centre, 1 = edge
  const w3 = 0.34 * (1 - u) + 0.03;
  const w2 = 0.34;
  const roll = rnd();
  if (roll < w3) return 2;
  if (roll < w3 + w2) return 1;
  return 0;
}

function buildGraph(nodes, edges, rnd, playerCount){
  const N = nodes.length;
  const seen = new Set();
  const key = (a, b) => (a < b ? a + '_' + b : b + '_' + a);
  const dist = (a, b) => Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y);

  const addEdge = (a, b, hyper) => {
    if (a === b) return null;
    const k = key(a, b);
    if (seen.has(k)) return null;
    seen.add(k);

    const A = nodes[a], B = nodes[b];
    const len = Math.hypot(B.x - A.x, B.y - A.y);
    const e = {
      id: edges.length,
      a, b, len,
      hyper: !!hyper,
      speed: hyper ? HYPER_SPEED : FLEET_SPEED,
      flow: 0,
    };
    edges.push(e);
    nodes[a].links.push(e.id);
    nodes[b].links.push(e.id);
    return e;
  };

  // ---- k-nearest-neighbour lanes ---------------------------------
  for (let i = 0; i < N; i++){
    const order = [];
    for (let j = 0; j < N; j++){
      if (j === i) continue;
      order.push([dist(i, j), j]);
    }
    order.sort((p, q) => p[0] - q[0]);
    for (let k = 0; k < Math.min(NEIGHBOR_LINKS, order.length); k++){
      addEdge(i, order[k][1], false);
    }
  }

  // ---- guarantee connectivity -------------------------------------
  const parent = new Int32Array(N);
  for (let i = 0; i < N; i++) parent[i] = i;
  const find = (x) => { while (parent[x] !== x){ parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb; };

  for (const e of edges) union(e.a, e.b);

  let comps = new Set();
  for (let i = 0; i < N; i++) comps.add(find(i));

  let guard = 0;
  while (comps.size > 1 && guard++ < 600){
    let best = null;
    for (let i = 0; i < N; i++){
      for (let j = i + 1; j < N; j++){
        if (find(i) === find(j)) continue;
        const d = dist(i, j);
        if (!best || d < best.d) best = { i, j, d };
      }
    }
    if (!best) break;
    addEdge(best.i, best.j, false);
    union(best.i, best.j);
    comps = new Set();
    for (let i = 0; i < N; i++) comps.add(find(i));
  }

  // ---- teleport / hyperlane edges ----------------------------------
  const cand = [];
  const threshold = Math.min(WORLD.w, WORLD.h) * 0.55;
  for (let i = 0; i < N; i++){
    for (let j = i + 1; j < N; j++){
      const d = dist(i, j);
      if (d > threshold) cand.push([d, i, j]);
    }
  }
  cand.sort((a, b) => b[0] - a[0]);

  let placed = 0, tries = 0;
  while (placed < HYPER_COUNT && tries++ < 600 && cand.length){
    const idx = Math.floor(rnd() * Math.min(cand.length, 24));
    const [, i, j] = cand[idx];

    const alreadyLinked = nodes[i].links.some(eid => {
      const e = edges[eid];
      return (e.a === j || e.b === j);
    });

    if (!alreadyLinked){
      addEdge(i, j, true);
      placed++;
    }
    cand.splice(idx, 1);
  }
}

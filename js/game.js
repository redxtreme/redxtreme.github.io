import { TIERS, FACTIONS, SEND_OPTIONS, DIFFICULTY, SURGE_COOLDOWN, SURGE_DURATION, SURGE_MULT } from './config.js';
import { generateMap } from './map.js';
import { aiTick } from './ai.js';
import { spawnFleet, fleetTarget } from './fleet.js';
import { reachFromTarget, pathFrom } from './path.js';
import { randomSeed } from './rng.js';

export const game = {
  nodes: [],
  edges: [],
  fleets: [],
  particles: [],
  rings: [],
  players: [],

  selection: new Set(),
  hover: null,
  routePreview: null,

  time: 0,
  running: false,
  over: false,
  winner: -1,

  sendIndex: 1,
  difficulty: DIFFICULTY.veteran,
  seed: 0,

  surge: { ready: 0, active: 0 },
  events: [],
};

export function newGame({ players = 2, difficulty = 'veteran', seed = null } = {}){
  game.difficulty = (typeof difficulty === 'string') ? DIFFICULTY[difficulty] : difficulty;
  game.seed = (seed == null) ? randomSeed() : (seed >>> 0);

  game.nodes = generateMap(game.seed, players);
  game.edges = game.nodes.edges;

  game.fleets.length = 0;
  game.particles.length = 0;
  game.rings.length = 0;
  game.events.length = 0;

  game.selection.clear();
  game.hover = null;
  game.routePreview = null;

  game.time = 0;
  game.over = false;
  game.winner = -1;
  game.running = true;
  game.sendIndex = 1;
  game.surge.ready = 0;
  game.surge.active = 0;

  game.players = [];
  for (let i = 0; i < players; i++){
    game.players.push({
      id: i,
      ...FACTIONS[i],
      isHuman: (i === 0),
      alive: true,
      income: (i === 0) ? 1 : game.difficulty.income,
      nodes: 0,
      units: 0,
      produced: 0,
      lost: 0,
      captured: 0,
      ai: {
        timer: 0.6 + Math.random() * 0.8,
        thinks: 0,
        attacks: 0,
      },
    });
  }

  recount();
  return game;
}

export function nodeColor(n){
  if (n.owner < 0) return 'rgb(74,90,120)';
  const f = FACTIONS[n.owner];
  return f ? f.color : 'rgb(74,90,120)';
}

export function recount(){
  for (const p of game.players){ p.nodes = 0; p.units = 0; }
  for (const n of game.nodes){
    if (n.owner >= 0){
      const p = game.players[n.owner];
      if (p){ p.nodes++; p.units += n.garrison; }
    }
  }
}

export function productionOf(pId){
  let rate = 0;
  for (const n of game.nodes){
    if (n.owner === pId) rate += TIERS[n.tier].prod;
  }
  const mult = (game.players[pId]?.income ?? 1);
  const surge = (pId === 0 && game.surge.active > 0) ? SURGE_MULT : 1;
  return rate * mult * surge;
}

/**
 * Human action: send units from selected owned nodes toward a target,
 * routing through the owned network. Only the final hop may be hostile.
 */
export function attack(targetId, fromIds = null){
  const target = game.nodes[targetId];
  if (!target) return { ok:false, msg:'NO TARGET' };

  const reach = reachFromTarget(game, targetId, 0);
  const pool  = (fromIds ?? [...game.selection]).filter(id => id !== targetId);

  if (!pool.length) return { ok:false, msg:'NO SOURCE SELECTED' };

  const srcs = pool
    .map(id => game.nodes[id])
    .filter(n => n && n.owner === 0 && n.garrison >= 1 && reach.dist[n.id] !== Infinity);

  if (!srcs.length) return { ok:false, msg:'NO ROUTE THROUGH OWNED TERRITORY' };

  const opt = SEND_OPTIONS[game.sendIndex];
  let sent = 0, launched = 0, maxHops = 0;

  for (const n of srcs){
    const amount = (opt === -1)
      ? Math.floor(n.garrison)
      : Math.min(Math.floor(n.garrison), opt);

    if (amount <= 0) continue;

    const path = pathFrom(reach, n.id, targetId);
    if (!path) continue;

    n.garrison -= amount;
    launched++;
    sent += amount;
    maxHops = Math.max(maxHops, path.length - 1);
    spawnFleet(game, 0, path, amount);
  }

  if (!sent) return { ok:false, msg:'NOTHING TO SEND' };

  game.events.push({ type:'launch', count:sent });
  return {
    ok:true,
    msg:`${sent} UNITS · ${launched} SRC · ${maxHops} HOP${maxHops === 1 ? '' : 'S'}`,
  };
}

/** Resolve a fleet that has reached the end of its route. */
function resolveArrival(f){
  const n = game.nodes[fleetTarget(f)];
  if (!n) return;

  if (n.owner === f.owner){
    n.garrison += f.count;
    ripple(n.x, n.y, nodeColor(n), 0.5);
    return;
  }

  n.garrison -= f.count;
  n.flash = 1;
  spark(n.x, n.y, nodeColor(f.owner), 10);

  if (n.garrison <= 0){
    const prevOwner = n.owner;
    n.owner = f.owner;
    n.garrison = Math.max(0, -n.garrison);

    if (prevOwner >= 0 && game.players[prevOwner]) game.players[prevOwner].lost++;
    if (game.players[f.owner]) game.players[f.owner].captured++;

    ripple(n.x, n.y, nodeColor(n), 1.7);
    spark(n.x, n.y, nodeColor(n), 36);
    game.events.push({ type:'capture', node:n, by:f.owner, prev:prevOwner });

    if (prevOwner === 0) game.selection.delete(n.id);
  }
}

export function ripple(x, y, color, strength){
  game.rings.push({ x, y, color, t:0, life:0.9, strength });
}

export function spark(x, y, color, count){
  for (let i = 0; i < count; i++){
    const a = Math.random() * Math.PI * 2;
    const s = 40 + Math.random() * 190;
    game.particles.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      t: 0,
      life: 0.35 + Math.random() * 0.6,
      color,
    });
  }
}

export function update(dt){
  if (!game.running || game.over) return;
  game.time += dt;

  // ---- surge timers ----
  if (game.surge.ready  > 0) game.surge.ready  = Math.max(0, game.surge.ready  - dt);
  if (game.surge.active > 0) game.surge.active = Math.max(0, game.surge.active - dt);

  // ---- production ----
  for (const n of game.nodes){
    if (n.owner >= 0){
      const p = game.players[n.owner];
      if (!p) continue;
      let gain = TIERS[n.tier].prod * p.income * dt;
      if (n.owner === 0 && game.surge.active > 0) gain *= SURGE_MULT;
      n.garrison += gain;
      p.produced += gain;
    }
    if (n.flash > 0) n.flash = Math.max(0, n.flash - dt * 2.2);
  }

  // ---- fleets ----
  for (let i = game.fleets.length - 1; i >= 0; i--){
    const f = game.fleets[i];
    f.px = f.x;
    f.py = f.y;

    const a = game.nodes[f.route[f.hop - 1]];
    const b = game.nodes[f.route[f.hop]];
    if (!a || !b){ game.fleets.splice(i, 1); continue; }

    const len = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
    f.progress += (f.speeds[f.hop - 1] * dt) / len;

    if (f.progress >= 1){
      const isFinal = (f.hop === f.route.length - 1);
      if (isFinal){
        resolveArrival(f);
        game.fleets.splice(i, 1);
        continue;
      }
      // relay through an owned intermediate node
      f.hop++;
      f.progress = 0;
      const at = game.nodes[f.route[f.hop - 1]];
      f.x = at.x; f.y = at.y; f.px = at.x; f.py = at.y;
      continue;
    }

    f.x = a.x + (b.x - a.x) * f.progress;
    f.y = a.y + (b.y - a.y) * f.progress;
  }

  // ---- particles ----
  for (let i = game.particles.length - 1; i >= 0; i--){
    const p = game.particles[i];
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.94;
    p.vy *= 0.94;
    if (p.t >= p.life) game.particles.splice(i, 1);
  }

  // ---- rings ----
  for (let i = game.rings.length - 1; i >= 0; i--){
    const r = game.rings[i];
    r.t += dt;
    if (r.t >= r.life) game.rings.splice(i, 1);
  }

  // ---- AI ----
  aiTick(game, dt);

  // ---- win / loss ----
  checkEnd();
  recount();
}

function checkEnd(){
  for (const p of game.players){
    const hasNodes  = game.nodes.some(n => n.owner === p.id);
    const hasFleets = game.fleets.some(f => f.owner === p.id);
    p.alive = hasNodes || hasFleets;
  }

  if (game.over) return;

  const humanAlive = game.players[0]?.alive;
  const aiAlive = game.players.slice(1).some(p => p.alive);

  if (!humanAlive){
    game.over = true;
    game.running = false;
    game.winner = -1;
    game.events.push({ type:'defeat' });
  } else if (game.players.length > 1 && !aiAlive){
    game.over = true;
    game.running = false;
    game.winner = 0;
    game.events.push({ type:'victory' });
  }
}

export function toggleSurge(){
  if (!game.running || game.over) return { ok:false, msg:'SURGE OFFLINE' };
  if (game.surge.ready > 0) return { ok:false, msg:`SURGE CHARGING ${Math.ceil(game.surge.ready)}s` };

  game.surge.ready  = SURGE_COOLDOWN;
  game.surge.active = SURGE_DURATION;

  for (const n of game.nodes){
    if (n.owner === 0) ripple(n.x, n.y, nodeColor(n), 1.2);
  }

  game.events.push({ type:'surge' });
  return { ok:true, msg:`OVERDRIVE ${SURGE_DURATION}s` };
}

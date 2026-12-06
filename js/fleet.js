import { FLEET_SPEED, HYPER_SPEED } from './config.js';

/** Speed of the leg between two directly connected nodes. */
export function edgeSpeedBetween(g, aId, bId){
  for (const eid of g.nodes[aId].links){
    const e = g.edges[eid];
    if (e.a !== aId && e.b !== aId) continue;
    const other = (e.a === aId) ? e.b : e.a;
    if (other === bId) return e.speed;
  }
  return FLEET_SPEED;
}

/**
 * The ONE fleet shape used by both player and AI.
 *
 *   route  : [fromId, ...intermediateIds, targetId]
 *   hop    : index into route of the node currently being travelled toward
 *   speeds : speeds[i] applies to the leg route[i] -> route[i+1]
 *
 * The AI always passes a two-element route: [fromId, toId].
 */
export function spawnFleet(g, owner, route, count){
  if (!route || route.length < 2) return null;
  if (!(count > 0)) return null;

  const speeds = [];
  for (let i = 0; i < route.length - 1; i++){
    speeds.push(edgeSpeedBetween(g, route[i], route[i + 1]));
  }

  const start = g.nodes[route[0]];
  if (!start) return null;

  const fleet = {
    owner,
    route,
    hop: 1,
    progress: 0,
    speeds,
    count,
    x: start.x,
    y: start.y,
    px: start.x,
    py: start.y,
  };

  g.fleets.push(fleet);
  return fleet;
}

/** Final destination node id of a fleet. */
export function fleetTarget(f){
  return f.route[f.route.length - 1];
}

/** Node id the fleet is currently travelling away from. */
export function fleetOrigin(f){
  return f.route[f.hop - 1];
}

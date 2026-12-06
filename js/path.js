import { FLEET_SPEED, HYPER_SPEED } from './config.js';

/**
 * Dijkstra outward from a target node.
 *
 * Intermediate hops MUST be owned by `owner`; the target itself may be any owner.
 * Cost is travel time, so hyperlanes are naturally preferred for long jumps.
 *
 * Used by the HUMAN player only. The AI attacks along direct lanes.
 *
 * Returns { dist, prev, ok }:
 *   dist[v] = cheapest travel time from v to the target (Infinity = unreachable)
 *   prev[v] = the next hop on the way toward the target
 */
export function reachFromTarget(g, targetId, owner){
  const N = g.nodes.length;
  const dist = new Float64Array(N).fill(Infinity);
  const prev = new Int32Array(N).fill(-1);
  const done = new Uint8Array(N);

  if (targetId < 0 || targetId >= N) return { dist, prev, ok:false };

  dist[targetId] = 0;

  for (let iter = 0; iter < N; iter++){
    let u = -1, best = Infinity;
    for (let i = 0; i < N; i++){
      if (!done[i] && dist[i] < best){ best = dist[i]; u = i; }
    }
    if (u === -1) break;
    done[u] = 1;

    for (const eid of g.nodes[u].links){
      const e = g.edges[eid];
      const v = (e.a === u) ? e.b : e.a;
      if (done[v]) continue;
      if (g.nodes[v].owner !== owner) continue;   // never tunnel through enemy/neutral ground
      const w = e.len / (e.hyper ? HYPER_SPEED : FLEET_SPEED);
      const nd = dist[u] + w;
      if (nd < dist[v]){ dist[v] = nd; prev[v] = u; }
    }
  }

  return { dist, prev, ok:true };
}

/** Walk prev pointers from a source back to the target. Null if unreachable. */
export function pathFrom(reach, startId, targetId){
  if (startId === targetId) return null;
  if (reach.dist[startId] === Infinity) return null;

  const path = [startId];
  let cur = startId;
  let guard = 0;

  while (cur !== targetId && guard++ < 4096){
    const p = reach.prev[cur];
    if (p === -1) return null;
    cur = p;
    path.push(cur);
  }

  return (cur === targetId) ? path : null;
}

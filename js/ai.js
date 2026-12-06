import { TIERS, FLEET_SPEED, HYPER_SPEED } from './config.js';
import { spawnFleet, fleetTarget } from './fleet.js';

/**
 * The AI deliberately does NOT use pathfinding.
 * It only ever launches along a direct lane: [fromId, toId].
 * Human players get routed transfers; the AI stays simple and readable.
 */

export function aiTick(g, dt){
  if (!g || !g.running || g.over) return;

  for (const p of g.players){
    if (p.isHuman || !p.alive) continue;

    p.ai.timer -= dt;
    if (p.ai.timer <= 0){
      p.ai.timer = (g.difficulty.think / 1000) * (0.85 + Math.random() * 0.3);
      p.ai.thinks++;
      try {
        aiThink(g, p);
      } catch (err){
        console.warn('AI error', err);
      }
    }
  }
}

// ---------- graph helpers ----------

function laneTo(g, fromId, toId){
  for (const eid of g.nodes[fromId].links){
    const e = g.edges[eid];
    if (e.a === fromId || e.b === fromId){
      const other = (e.a === fromId) ? e.b : e.a;
      if (other === toId) return e;
    }
  }
  return null;
}

function launch(g, owner, fromId, toId, count){
  const from = g.nodes[fromId];
  if (!from) return false;

  const n = Math.min(Math.floor(count), Math.floor(from.garrison));
  if (n <= 0) return false;

  const e = laneTo(g, fromId, toId);
  if (!e) return false;

  from.garrison -= n;
  spawnFleet(g, owner, [fromId, toId], n);

  g.events.push({ type:'aiLaunch', player:owner, count:n });
  return true;
}

/** BFS distance from the frontier. 0 = touches something not mine, deeper = rear. */
function computeDepth(g, myNodes, myIds){
  const depth = new Map();
  const queue = [];

  for (const n of myNodes){
    let frontier = false;
    for (const eid of n.links){
      const e = g.edges[eid];
      const other = (e.a === n.id) ? e.b : e.a;
      if (!myIds.has(other)){ frontier = true; break; }
    }
    if (frontier){ depth.set(n.id, 0); queue.push(n.id); }
  }

  while (queue.length){
    const id = queue.shift();
    const d = depth.get(id);
    for (const eid of g.nodes[id].links){
      const e = g.edges[eid];
      const other = (e.a === id) ? e.b : e.a;
      if (myIds.has(other) && depth.get(other) === undefined){
        depth.set(other, d + 1);
        queue.push(other);
      }
    }
  }

  return depth;
}

function nodeValue(t, D){
  let v = TIERS[t.tier].prod * 10 + 4;
  if (t.isHome)      v += 25;
  if (t.isContested) v += 15;
  if (t.owner === 0)   v += D.aggression * 20;   // pressure the human
  if (t.owner === -1)  v += 6;                    // cheap land grab
  return v;
}

// ---------- main decision ----------

export function aiThink(g, p){
  const D = g.difficulty;
  const my = g.nodes.filter(n => n.owner === p.id);
  if (!my.length) return;

  const myIds = new Set(my.map(n => n.id));

  // ---- intel -------------------------------------------------------
  const threat  = new Map();   // my node -> hostile units inbound
  const inbound = new Map();   // any node -> my units inbound

  for (const f of g.fleets){
    const destId = fleetTarget(f);
    if (destId == null) continue;

    if (f.owner === p.id){
      inbound.set(destId, (inbound.get(destId) || 0) + f.count);
    } else {
      const target = g.nodes[destId];
      if (target && myIds.has(target.id)){
        threat.set(destId, (threat.get(destId) || 0) + f.count);
      }
    }
  }

  // ---- surplus: what each node can safely spend -----------------------
  const surplus = new Map();
  for (const n of my){
    const t = threat.get(n.id) || 0;
    let reserve = Math.max(D.keep * n.garrison, 3 + n.tier * 5);
    if (t > 0) reserve = Math.max(reserve, t + 5);   // hold to defend in place
    surplus.set(n.id, Math.max(0, Math.floor(n.garrison - reserve)));
  }

  // ---- PHASE 1: OFFENSE --------------------------------------------
  const cand = new Map();   // targetId -> { sources:Set, travel }

  for (const n of my){
    if (surplus.get(n.id) <= 0) continue;

    for (const eid of n.links){
      const e = g.edges[eid];
      const other = (e.a === n.id) ? e.b : e.a;
      if (myIds.has(other)) continue;                 // own ground handled by consolidation

      if (!cand.has(other)) cand.set(other, { sources:new Set(), travel:Infinity });
      const rec = cand.get(other);
      rec.sources.add(n.id);

      const travel = e.len / (e.hyper ? HYPER_SPEED : FLEET_SPEED);
      if (travel < rec.travel) rec.travel = travel;
    }
  }

  const plans = [];
  for (const [tid, rec] of cand){
    const t = g.nodes[tid];
    if (!t) continue;

    const defenders = Math.max(0, t.garrison - (inbound.get(tid) || 0));
    let available = 0;
    for (const sid of rec.sources) available += surplus.get(sid) || 0;

    const required = Math.max(1, Math.ceil(defenders * D.margin) + 1);
    if (available < required) continue;

    const score = nodeValue(t, D) / (1 + rec.travel * 0.9 + required * 0.015);
    plans.push({ tid, sources:[...rec.sources], required, score });
  }

  plans.sort((a, b) => b.score - a.score);

  // occasional suboptimal pick keeps the AI from being perfectly readable
  if (plans.length > 1 && Math.random() < D.jitter){
    const maxIdx = Math.min(3, plans.length - 1);
    const i = 1 + Math.floor(Math.random() * maxIdx);
    plans.unshift(plans.splice(i, 1)[0]);
  }

  let attacks = 0;
  for (const plan of plans){
    if (attacks++ >= D.maxAttacks) break;
    commitPlan(g, p, plan, surplus);
  }
  p.ai.attacks += attacks;

  // ---- PHASE 2: DEFENSE --------------------------------------------
  for (const n of my){
    const t = threat.get(n.id) || 0;
    if (t <= n.garrison) continue;

    const donors = [];
    for (const eid of n.links){
      const e = g.edges[eid];
      const other = (e.a === n.id) ? e.b : e.a;
      if (!myIds.has(other)) continue;
      const s = surplus.get(other) || 0;
      if (s > 0) donors.push({ id:other, s, d:e.len });
    }
    donors.sort((a, b) => a.d - b.d);

    let need = t - n.garrison + 4;
    for (const d of donors){
      if (need <= 0) break;
      const give = Math.min(d.s, need);
      if (give > 0 && launch(g, p.id, d.id, n.id, give)){
        surplus.set(d.id, (surplus.get(d.id) || 0) - give);
        need -= give;
      }
    }
  }

  // ---- PHASE 3: CONSOLIDATION ---------------------------------------
  if (Math.random() < D.consolidate){
    const depth = computeDepth(g, my, myIds);

    const rear = my
      .filter(n => (depth.get(n.id) ?? 99) >= 2 && (surplus.get(n.id) || 0) > 8)
      .sort((a, b) => (depth.get(b.id) ?? 0) - (depth.get(a.id) ?? 0));

    const take = Math.max(1, Math.ceil(rear.length * D.consolidate));

    for (const n of rear.slice(0, take)){
      const amt = Math.floor((surplus.get(n.id) || 0) * 0.5);
      if (amt < 4) continue;

      let best = null;
      for (const eid of n.links){
        const e = g.edges[eid];
        const other = (e.a === n.id) ? e.b : e.a;
        if (!myIds.has(other)) continue;

        const d = depth.get(other);
        if (d === undefined) continue;
        if (!best || d < best.d) best = { id:other, d, eid };
      }

      if (best && best.d < (depth.get(n.id) ?? 0)){
        if (launch(g, p.id, n.id, best.id, amt)){
          surplus.set(n.id, (surplus.get(n.id) || 0) - amt);
        }
      }
    }
  }
}

function commitPlan(g, p, plan, surplus){
  let need = plan.required;

  const srcs = plan.sources
    .map(id => ({ id, avail: surplus.get(id) || 0 }))
    .filter(s => s.avail > 0)
    .sort((a, b) => b.avail - a.avail);

  for (const s of srcs){
    if (need <= 0) break;
    const avail = surplus.get(s.id) || 0;
    if (avail <= 0) continue;

    const give = Math.min(avail, need);
    if (launch(g, p.id, s.id, plan.tid, give)){
      surplus.set(s.id, avail - give);
      need -= give;
    }
  }

  return need <= 0;
}

export const WORLD = { w: 1600, h: 900 };

/**
 * Node tiers.
 *   prod  - units generated per second while owned
 *   cost  - garrison a neutral node starts with (the "price" to capture it)
 *   radius- visual size
 */
export const TIERS = [
  { key:0, name:'OUTPOST', prod:0.65, cost:6,  radius:11, sides:6 },
  { key:1, name:'HUB',     prod:1.70, cost:18, radius:15, sides:6 },
  { key:2, name:'CORE',    prod:4.20, cost:42, radius:20, sides:8 },
];

export const FACTIONS = [
  { name:'PLAYER',  color:'#00f0ff', rgb:[  0,240,255] },
  { name:'CRIMSON', color:'#ff2d6b', rgb:[255, 45,107] },
  { name:'AMBER',   color:'#ffb020', rgb:[255,176, 32] },
  { name:'VERDANT', color:'#57ff6b', rgb:[ 87,255,107] },
];

export const NEUTRAL = { name:'NEUTRAL', color:'#4a5a78', rgb:[74,90,120] };

/** Send-amount options. -1 means ALL. */
export const SEND_OPTIONS = [25, 50, 100, 500, -1];

/**
 * AI tuning.
 *   think        ms between decisions
 *   margin       how many times the local defenders it insists on bringing
 *   aggression   bonus value applied to human-owned targets
 *   keep         fraction of a node's garrison the AI refuses to spend
 *   income       production multiplier
 *   jitter       chance of picking a non-optimal target
 *   maxAttacks   attacks per decision tick (paces expansion)
 *   consolidate  chance per tick of pulling rear nodes toward the front
 */
export const DIFFICULTY = {
  skirmish: { key:'skirmish', label:'SKIRMISH',
    think:1400, margin:1.60, aggression:0.50, keep:0.45, income:0.85,
    jitter:0.30, maxAttacks:2, consolidate:0.30 },

  veteran:  { key:'veteran',  label:'VETERAN',
    think:700,  margin:1.25, aggression:0.85, keep:0.30, income:1.00,
    jitter:0.12, maxAttacks:4, consolidate:0.60 },

  bastard:  { key:'bastard',  label:'BASTARD',
    think:320,  margin:1.05, aggression:1.20, keep:0.18, income:1.10,
    jitter:0.03, maxAttacks:8, consolidate:0.90 },
};

export const FLEET_SPEED    = 185;   // px/sec on normal lanes
export const HYPER_SPEED    = 250;   // px/sec on teleport lanes
export const HYPER_COUNT    = 4;     // teleport lanes per map
export const NEIGHBOR_LINKS = 3;     // k for the k-nearest-neighbour graph

export const SURGE_COOLDOWN = 45;    // seconds
export const SURGE_DURATION = 7;      // seconds of boosted output
export const SURGE_MULT     = 2.5;

export const HOME_GARRISON  = 30;
export const NEUTRAL_SCALE  = 1.0;   // multiply every neutral garrison
export const MIN_NODES       = 22;    // soft floor for generated maps

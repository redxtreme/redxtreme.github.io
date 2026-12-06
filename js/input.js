import { game, attack, toggleSurge } from './game.js';
import { toWorld } from './render.js';
import { TIERS } from './config.js';
import { reachFromTarget, pathFrom } from './path.js';
import { toast } from './ui.js';
import * as audio from './audio.js';

const canvas = document.getElementById('game');
let downAt = null;

function nodeAt(x, y){
  let best = null;
  let bestD = Infinity;

  for (const n of game.nodes){
    const d = Math.hypot(n.x - x, n.y - y);
    const hit = Math.max(24, TIERS[n.tier].radius + 14);
    if (d < hit && d < bestD){
      bestD = d;
      best = n;
    }
  }
  return best;
}

function clearSelection(){
  game.selection.clear();
  game.routePreview = null;
}

function updatePreview(nodeId){
  game.routePreview = null;
  if (nodeId == null || game.selection.size === 0) return;

  const reach = reachFromTarget(game, nodeId, 0);
  let best = null;

  for (const id of game.selection){
    if (id === nodeId) continue;
    if (reach.dist[id] === Infinity) continue;
    const p = pathFrom(reach, id, nodeId);
    if (p && (!best || p.length < best.length)) best = p;
  }

  game.routePreview = best;
}

function sendTo(targetId){
  const res = attack(targetId);
  toast(res.msg, res.ok ? 'var(--cy)' : 'var(--mg)');
  audio.sfx(res.ok ? 'launch' : 'error');

  if (res.ok){
    clearSelection();
  }
}

function handleClick(e){
  const p = toWorld(e.clientX, e.clientY);
  const n = nodeAt(p.x, p.y);

  if (!n){ clearSelection(); return; }

  const mine  = (n.owner === 0);
  const multi = (e.ctrlKey || e.metaKey || e.shiftKey);

  if (mine){
    // explicit multi-select always toggles
    if (multi){
      if (game.selection.has(n.id)) game.selection.delete(n.id);
      else game.selection.add(n.id);
      updatePreview(game.hover);
      return;
    }

    // clicking the sole selected node deselects it
    if (game.selection.size === 1 && game.selection.has(n.id)){
      clearSelection();
      return;
    }

    // any reachable own node is a destination -> routed transfer, then clear
    if (game.selection.size > 0){
      sendTo(n.id);
      return;
    }

    // nothing selected yet: this becomes the source
    clearSelection();
    game.selection.add(n.id);
    return;
  }

  // enemy or neutral ground is always a destination
  sendTo(n.id);
}

export function bindInput(hooks){
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    clearSelection();
  });

  canvas.addEventListener('mousemove', (e) => {
    const p = toWorld(e.clientX, e.clientY);
    const n = nodeAt(p.x, p.y);
    const nextId = n ? n.id : null;

    if (game.hover !== nextId){
      game.hover = nextId;
      updatePreview(nextId);
    }

    canvas.style.cursor = n ? 'pointer' : 'default';
    hooks.onHover?.(n);
  });

  canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    downAt = { x: e.clientX, y: e.clientY };
  });

  canvas.addEventListener('mouseup', (e) => {
    if (e.button !== 0 || !downAt) return;

    const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
    downAt = null;
    if (moved > 8) return;   // drag, not a click

    handleClick(e);
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && e.target.tagName === 'INPUT') return;

    const k = e.key.toLowerCase();

    if (k >= '1' && k <= '5'){
      game.sendIndex = parseInt(k, 10) - 1;
      updatePreview(game.hover);
      hooks.onSendChange?.();
    }
    else if (k === 'q'){ hooks.onSurge?.(toggleSurge()); }
    else if (k === ' '){ e.preventDefault(); hooks.onPause?.(); }
    else if (k === 'r'){ hooks.onRestart?.(); }
    else if (k === 'm'){ hooks.onMusicToggle?.(); }
    else if (k === 'escape'){ hooks.onEscape?.(); }
  });
}

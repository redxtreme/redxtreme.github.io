import { game, newGame, update, toggleSurge } from './game.js';
import { resize, draw } from './render.js';
import { bindInput } from './input.js';
import * as audio from './audio.js';
import * as ui from './ui.js';
import { SEND_OPTIONS } from './config.js';
import { randomSeed, seedFromString } from './rng.js';

let paused = false;
let last = performance.now();

// ---------- seed handling ----------

function readSeed(){
  const raw = document.getElementById('seedInput').value.trim();
  if (raw === '') return randomSeed();
  if (/^\d+$/.test(raw)) return (parseInt(raw, 10) >>> 0);
  return seedFromString(raw);
}

function writeSeed(seed){
  document.getElementById('seedInput').value = String(seed);
}

// ---------- actions ----------

function onSendChange(){
  ui.refreshSendButtons();
  const v = SEND_OPTIONS[game.sendIndex];
  ui.toast(`SEND: ${v === -1 ? 'ALL' : v}`);
}

function doSurge(){
  const res = toggleSurge();
  ui.toast(res.msg, res.ok ? 'var(--am)' : 'var(--mg)');
  audio.sfx(res.ok ? 'surge' : 'error');
}

function togglePause(){
  if (game.over) return;
  paused = !paused;
  game.running = !paused;
  ui.setPauseLabel(paused);
}

function toggleMusic(){
  const on = audio.toggleMusic();
  ui.setMusicLabel(on);
}

function toggleSfx(){
  const on = !audio.isSfxOn();
  audio.setSfx(on);
  ui.setSfxLabel(on);
  if (on) audio.sfx('launch');
}

function start(){
  const players = parseInt(document.querySelector('#opSeg .on').dataset.v, 10);
  const difficulty = document.querySelector('#diffSeg .on').dataset.v;
  const seed = readSeed();

  newGame({ players, difficulty, seed });

  paused = false;
  ui.setPauseLabel(false);
  ui.hideMenu();
  ui.hideEnd();
  ui.refreshSendButtons();
  ui.buildSendButtons(onSendChange);

  audio.ensure?.();
}

function openMenu(){
  ui.showMenu();
}

// ---------- event draining ----------

function drainEvents(){
  while (game.events.length){
    const e = game.events.shift();

    if (e.type === 'launch'){
      audio.sfx('launch');
    }
    else if (e.type === 'capture'){
      const mine = (e.by === 0);
      audio.sfx(mine ? 'capture' : 'lose');

      if (mine || e.prev === 0){
        const n = e.node;
        const tierName = ['OUTPOST', 'HUB', 'CORE'][n.tier];
        ui.toast(
          `${mine ? 'CAPTURED' : 'LOST'} ${tierName} @ ${Math.round(n.x)},${Math.round(n.y)}`,
          mine ? 'var(--cy)' : 'var(--mg)'
        );
      }
    }
    else if (e.type === 'surge'){
      audio.sfx('surge');
    }
    else if (e.type === 'victory'){
      audio.sfx('victory');
      ui.showEnd();
    }
    else if (e.type === 'defeat'){
      audio.sfx('defeat');
      ui.showEnd();
    }
  }
}

// ---------- main loop ----------

function loop(now){
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (game.running && !game.over) update(dt);

  draw(game, now / 1000);
  ui.updateHUD();
  drainEvents();

  requestAnimationFrame(loop);
}

// ---------- boot ----------

window.addEventListener('resize', () => {
  resize();
});

resize();

document.getElementById('startBtn').addEventListener('click', start);
document.getElementById('endBtn').addEventListener('click', start);
document.getElementById('randSeed').addEventListener('click', () => writeSeed(randomSeed()));
document.getElementById('menuBtn').addEventListener('click', openMenu);
document.getElementById('pauseBtn').addEventListener('click', togglePause);
document.getElementById('restartBtn').addEventListener('click', start);
document.getElementById('musicBtn').addEventListener('click', toggleMusic);
document.getElementById('sfxBtn').addEventListener('click', toggleSfx);

for (const id of ['opSeg', 'diffSeg']){
  document.getElementById(id).addEventListener('click', (e) => {
    if (e.target.tagName !== 'BUTTON') return;
    [...e.currentTarget.children].forEach(b => b.classList.remove('on'));
    e.target.classList.add('on');
  });
}

bindInput({
  onSendChange,
  onSurge: doSurge,
  onPause: togglePause,
  onRestart: start,
  onMusicToggle: toggleMusic,
  onEscape: () => {
    if (game.selection.size){
      game.selection.clear();
      game.routePreview = null;
    } else {
      openMenu();
    }
  },
});

audio.setSfx(true);
ui.setSfxLabel(true);
ui.setMusicLabel(false);
ui.setPauseLabel(false);

writeSeed(randomSeed());
ui.buildSendButtons(onSendChange);

// idle backdrop behind the menu
newGame({ players: 2, difficulty: 'veteran', seed: readSeed() });
game.running = false;

requestAnimationFrame(loop);

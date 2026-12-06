import { game, productionOf } from './game.js';
import { SEND_OPTIONS, TIERS } from './config.js';

const $ = (sel) => document.querySelector(sel);

const sendBtns   = $('#sendBtns');
const factionBar = $('#factionBar');
const toastsEl   = $('#toasts');
const selInfo    = $('#selInfo');
const timeLabel  = $('#timeLabel');
const statusLabel= $('#statusLabel');
const seedLabel  = $('#seedLabel');
const surgeBtn   = $('#surgeBtn');
const surgeCd    = $('#surgeCd');
const pauseBtn   = $('#pauseBtn');
const musicBtn   = $('#musicBtn');
const sfxBtn     = $('#sfxBtn');

export function buildSendButtons(onChange){
  sendBtns.innerHTML = '';

  SEND_OPTIONS.forEach((v, i) => {
    const b = document.createElement('button');
    b.className = 'btn' + (i === game.sendIndex ? ' on' : '');
    b.textContent = (v === -1) ? 'ALL' : String(v);
    b.addEventListener('click', () => {
      game.sendIndex = i;
      onChange();
    });
    sendBtns.appendChild(b);
  });
}

export function refreshSendButtons(){
  [...sendBtns.children].forEach((b, i) => {
    b.classList.toggle('on', i === game.sendIndex);
  });
}

export function toast(msg, color = 'var(--cy)'){
  const d = document.createElement('div');
  d.className = 'toast';
  d.style.borderLeftColor = color;
  d.textContent = msg;
  toastsEl.appendChild(d);

  setTimeout(() => {
    d.style.transition = 'opacity .4s';
    d.style.opacity = '0';
    setTimeout(() => d.remove(), 420);
  }, 2200);

  while (toastsEl.children.length > 6){
    toastsEl.firstChild.remove();
  }
}

export function updateHUD(){
  // ---- faction readout ----
  factionBar.innerHTML = '';

  for (const p of game.players){
    const prod = productionOf(p.id);

    const el = document.createElement('div');
    el.className = 'fac' + (p.alive ? '' : ' dead') + (p.isHuman ? ' me' : '');
    el.innerHTML =
      `<span class="dot" style="background:${p.color};box-shadow:0 0 8px ${p.color}"></span>` +
      `<span class="name">${p.name}${p.isHuman ? ' (YOU)' : ''}</span>` +
      `<span class="num">${p.nodes}</span><span class="sub">NODES</span>` +
      `<span class="num">${Math.floor(p.units)}</span><span class="sub">UNITS</span>` +
      `<span class="sub">${prod.toFixed(1)}/S</span>`;

    factionBar.appendChild(el);
  }

  // ---- clock ----
  const t = Math.max(0, game.time);
  const mm = String(Math.floor(t / 60)).padStart(2, '0');
  const ss = String(Math.floor(t % 60)).padStart(2, '0');
  timeLabel.textContent = `${mm}:${ss}`;

  if (game.over){
    statusLabel.textContent = (game.winner === 0) ? 'NETWORK SECURED' : 'NETWORK LOST';
  } else if (!game.running){
    statusLabel.textContent = 'PAUSED';
  } else if (game.surge.active > 0){
    statusLabel.textContent = `OVERDRIVE ${game.surge.active.toFixed(1)}s`;
  } else {
    statusLabel.textContent = 'COMBAT';
  }

  seedLabel.textContent = `SEED ${game.seed}`;

  // ---- selection readout ----
  if (game.selection.size){
    const ids = [...game.selection];
    let units = 0;
    let prod = 0;

    for (const id of ids){
      const n = game.nodes[id];
      if (!n) continue;
      units += n.garrison;
      prod  += TIERS[n.tier].prod;
    }

    selInfo.textContent =
      `SELECTED ${ids.length} · ${Math.floor(units)} UNITS · +${prod.toFixed(1)}/S`;
  } else {
    selInfo.textContent = 'NO NODES SELECTED — CLICK YOUR NODES';
  }

  // ---- surge button ----
  const ready = (game.surge.ready <= 0);
  surgeBtn.disabled = !ready || !game.running || game.over;
  surgeCd.textContent = ready ? '[Q]' : `${Math.ceil(game.surge.ready)}s`;
}

export function showEnd(){
  const win = (game.winner === 0);
  const p = game.players[0];

  $('#endTitle').textContent = win ? 'VICTORY' : 'DEFEAT';
  $('#endTitle').style.color = win ? 'var(--cy)' : 'var(--mg)';

  $('#endBody').textContent = p
    ? `${p.nodes} NODES HELD · ${Math.floor(p.produced)} UNITS PRODUCED · ${p.captured} CAPTURES · ${Math.floor(game.time)}s`
    : '';

  $('#endScreen').classList.remove('hidden');
}

export function hideEnd(){ $('#endScreen').classList.add('hidden'); }
export function hideMenu(){ $('#menu').classList.add('hidden'); }
export function showMenu(){ $('#menu').classList.remove('hidden'); }

export function setPauseLabel(on){
  pauseBtn.querySelector('.state').textContent = on ? 'ON' : '';
  pauseBtn.classList.toggle('on', !!on);
}

export function setMusicLabel(on){
  musicBtn.querySelector('.state').textContent = on ? 'ON' : 'OFF';
  musicBtn.classList.toggle('on', !!on);
}

export function setSfxLabel(on){
  sfxBtn.querySelector('.state').textContent = on ? 'ON' : 'OFF';
  sfxBtn.classList.toggle('on', !!on);
}

export function setSeedLabel(text){
  $('#seedLabel').textContent = text;
}

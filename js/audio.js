let ctxA = null;
let master = null;
let musicGain = null;
let sfxGain = null;

let musicOn = false;
let sfxOn = true;

let timer = null;
let step = 0;
let nextTime = 0;

const ROOT = 55;                                     // A1
const BASS = [0, 0, 7, 0, 5, 0, 3, 0];
const ARP  = [0, 7, 12, 10, 7, 12, 15, 10];

const semi = (n) => ROOT * Math.pow(2, n / 12);

function ensure(){
  if (ctxA) return;

  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;

  ctxA = new AC();

  master = ctxA.createGain();
  master.gain.value = 0.9;
  master.connect(ctxA.destination);

  musicGain = ctxA.createGain();
  musicGain.gain.value = 0.0;
  musicGain.connect(master);

  sfxGain = ctxA.createGain();
  sfxGain.gain.value = sfxOn ? 0.5 : 0.0;
  sfxGain.connect(master);
}

function tone(freq, time, dur, type, gain, dest, cutoff){
  if (!ctxA) return;

  const osc = ctxA.createOscillator();
  const g   = ctxA.createGain();
  const flt = ctxA.createBiquadFilter();

  osc.type = type;
  osc.frequency.value = freq;

  flt.type = 'lowpass';
  flt.frequency.setValueAtTime(Math.max(200, cutoff * 2), time);
  flt.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.4), time + dur);

  g.gain.setValueAtTime(0.0001, time);
  g.gain.linearRampToValueAtTime(gain, time + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

  osc.connect(flt);
  flt.connect(g);
  g.connect(dest);

  osc.start(time);
  osc.stop(time + dur + 0.06);
}

function noise(time, dur, gain, hp){
  if (!ctxA) return;

  const len = Math.max(1, Math.floor(ctxA.sampleRate * dur));
  const buf = ctxA.createBuffer(1, len, ctxA.sampleRate);
  const data = buf.getChannelData(0);

  for (let i = 0; i < len; i++){
    data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  }

  const src = ctxA.createBufferSource();
  src.buffer = buf;

  const flt = ctxA.createBiquadFilter();
  flt.type = 'highpass';
  flt.frequency.value = hp;

  const g = ctxA.createGain();
  g.gain.value = gain;

  src.connect(flt);
  flt.connect(g);
  g.connect(musicGain);

  src.start(time);
}

function kick(time){
  if (!ctxA) return;

  const osc = ctxA.createOscillator();
  const g   = ctxA.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(130, time);
  osc.frequency.exponentialRampToValueAtTime(40, time + 0.12);

  g.gain.setValueAtTime(0.5, time);
  g.gain.exponentialRampToValueAtTime(0.0001, time + 0.17);

  osc.connect(g);
  g.connect(musicGain);

  osc.start(time);
  osc.stop(time + 0.2);
}

function scheduleStep(s, time){
  const beat = s % 8;

  tone(semi(BASS[beat] - 12), time, 0.22, 'sawtooth', 0.26, musicGain, 520);

  if (beat % 2 === 0) kick(time);
  if (beat % 2 === 1) noise(time, 0.05, 0.07, 6000);

  tone(semi(ARP[beat] + 12), time, 0.18, 'square', 0.09, musicGain, 2600);

  if (s % 16 === 0){
    tone(semi(0),  time, 3.2, 'sawtooth', 0.045, musicGain, 700);
    tone(semi(7),  time, 3.2, 'sawtooth', 0.045, musicGain, 700);
  }
}

function loop(){
  if (!ctxA || !musicOn) return;

  const bpm = 104;
  const spb = 60 / bpm / 2;    // 8th notes

  while (nextTime < ctxA.currentTime + 0.2){
    scheduleStep(step, nextTime);
    step++;
    nextTime += spb;
  }
}

export function setMusic(on){
  ensure();
  if (!ctxA) return;

  if (ctxA.state === 'suspended') ctxA.resume();

  musicOn = !!on;
  musicGain.gain.setTargetAtTime(musicOn ? 0.3 : 0.0, ctxA.currentTime, 0.15);

  if (musicOn && !timer){
    step = 0;
    nextTime = ctxA.currentTime + 0.1;
    timer = setInterval(loop, 60);
  } else if (!musicOn && timer){
    clearInterval(timer);
    timer = null;
  }
}

export function toggleMusic(){
  setMusic(!musicOn);
  return musicOn;
}

export function isMusicOn(){ return musicOn; }

export function setSfx(on){
  ensure();
  sfxOn = !!on;
  if (sfxGain) sfxGain.gain.value = sfxOn ? 0.5 : 0.0;
}

export function isSfxOn(){ return sfxOn; }

export function sfx(kind){
  if (!sfxOn) return;
  ensure();
  if (!ctxA) return;

  if (ctxA.state === 'suspended') ctxA.resume();

  const t = ctxA.currentTime;

  switch (kind){
    case 'launch':
      tone(semi(12), t,        0.12, 'square',   0.11, sfxGain, 3000);
      tone(semi(19), t + 0.03, 0.10, 'square',   0.07, sfxGain, 3000);
      break;

    case 'capture':
      [0, 7, 12, 19].forEach((n, i) => {
        tone(semi(n + 12), t + i * 0.05, 0.26, 'triangle', 0.15, sfxGain, 4200);
      });
      break;

    case 'lose':
      tone(semi(0),  t,        0.5, 'sawtooth', 0.18, sfxGain, 420);
      tone(semi(-5), t + 0.08, 0.6, 'sawtooth', 0.16, sfxGain, 320);
      break;

    case 'surge':
      for (let i = 0; i < 8; i++){
        tone(semi(i * 3), t + i * 0.035, 0.3, 'sawtooth', 0.13, sfxGain, 5200);
      }
      break;

    case 'error':
      tone(semi(-12), t, 0.14, 'square', 0.11, sfxGain, 800);
      break;

    case 'victory':
      [0, 4, 7, 12, 16, 19].forEach((n, i) => {
        tone(semi(n + 12), t + i * 0.09, 0.5, 'triangle', 0.19, sfxGain, 5200);
      });
      break;

    case 'defeat':
      [0, -3, -7, -12].forEach((n, i) => {
        tone(semi(n), t + i * 0.16, 0.7, 'sawtooth', 0.19, sfxGain, 900);
      });
      break;
  }
}

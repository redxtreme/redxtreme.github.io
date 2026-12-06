import { TIERS, FACTIONS, WORLD } from './config.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha:false });

let W = 0, H = 0, scale = 1, ox = 0, oy = 0, dpr = 1;

export function resize(){
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = canvas.clientWidth  || window.innerWidth;
  H = canvas.clientHeight || window.innerHeight;

  canvas.width  = Math.max(1, Math.floor(W * dpr));
  canvas.height = Math.max(1, Math.floor(H * dpr));

  const sx = W / WORLD.w;
  const sy = H / WORLD.h;
  scale = Math.min(sx, sy);
  ox = (W - WORLD.w * scale) / 2;
  oy = (H - WORLD.h * scale) / 2;
}

export function toWorld(clientX, clientY){
  const r = canvas.getBoundingClientRect();
  return {
    x: (clientX - r.left - ox) / scale,
    y: (clientY - r.top  - oy) / scale,
  };
}

export function draw(g, t){
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // background
  const bg = ctx.createRadialGradient(W/2, H/2, 0, W/2, H/2, Math.max(W, H) * 0.75);
  bg.addColorStop(0, '#071322');
  bg.addColorStop(1, '#02040a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);

  drawGrid(t);
  drawEdges(g, t);
  drawRoutePreview(g, t);
  drawRings(g);
  drawFleets(g, t);
  drawNodes(g, t);
  drawParticles(g);
  drawScanSweep(t);

  ctx.restore();
}

function drawGrid(t){
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(0,240,255,0.05)';
  ctx.beginPath();

  const step = 40;
  for (let x = 0; x <= WORLD.w; x += step){
    ctx.moveTo(x, 0);
    ctx.lineTo(x, WORLD.h);
  }
  for (let y = 0; y <= WORLD.h; y += step){
    ctx.moveTo(0, y);
    ctx.lineTo(WORLD.w, y);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(0,240,255,0.07)';
  const cx = WORLD.w / 2, cy = WORLD.h / 2;
  for (let r = 90; r < 480; r += 90){
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawEdges(g, t){
  for (const e of g.edges){
    const a = g.nodes[e.a];
    const b = g.nodes[e.b];

    if (e.hyper){
      ctx.save();
      ctx.setLineDash([6, 10]);
      ctx.lineDashOffset = -t * 40;
      ctx.strokeStyle = 'rgba(180,90,255,0.42)';
      ctx.lineWidth = 1.4;
      ctx.shadowColor = 'rgba(180,90,255,0.55)';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
      continue;
    }

    const sameOwner = (a.owner === b.owner && a.owner >= 0);
    if (sameOwner){
      const c = FACTIONS[a.owner].rgb;
      ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},0.34)`;
      ctx.lineWidth = 1.6;
    } else {
      ctx.strokeStyle = 'rgba(60,80,110,0.28)';
      ctx.lineWidth = 1;
    }

    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}

function drawRoutePreview(g, t){
  const rp = g.routePreview;
  if (!rp || rp.length < 2) return;

  ctx.save();
  ctx.strokeStyle = 'rgba(0,240,255,0.6)';
  ctx.lineWidth = 2;
  ctx.setLineDash([9, 7]);
  ctx.lineDashOffset = -t * 70;
  ctx.shadowColor = 'rgba(0,240,255,0.9)';
  ctx.shadowBlur = 12;

  ctx.beginPath();
  for (let i = 0; i < rp.length; i++){
    const n = g.nodes[rp[i]];
    if (!n) continue;
    if (i === 0) ctx.moveTo(n.x, n.y);
    else ctx.lineTo(n.x, n.y);
  }
  ctx.stroke();
  ctx.restore();
}

function drawFleets(g, t){
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (const f of g.fleets){
    const fac = FACTIONS[f.owner];
    const c = fac ? fac.rgb : [255, 255, 255];
    const size = 2.5 + Math.min(6, Math.log2(1 + f.count) * 1.1);

    ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},0.5)`;
    ctx.lineWidth = size * 0.7;
    ctx.beginPath();
    ctx.moveTo(f.px, f.py);
    ctx.lineTo(f.x, f.y);
    ctx.stroke();

    ctx.shadowColor = `rgb(${c[0]},${c[1]},${c[2]})`;
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(f.x, f.y, size, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawNodes(g, t){
  for (const n of g.nodes){
    const T = TIERS[n.tier];
    const selected = g.selection.has(n.id);
    const hovered  = (g.hover === n.id);
    const owned    = (n.owner >= 0);
    const c        = owned ? FACTIONS[n.owner].rgb : [74, 90, 120];
    const pulse    = 0.5 + 0.5 * Math.sin(t * 2 + n.pulse);
    const r        = T.radius;
    const spin     = t * 0.12 * (n.tier === 2 ? 1 : 0.4) + n.pulse;

    ctx.save();
    ctx.translate(n.x, n.y);

    // halo
    if (owned){
      const gr = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 3.2);
      gr.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${0.28 + n.flash * 0.4})`);
      gr.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(0, 0, r * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // selection ring
    if (selected){
      ctx.save();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.lineDashOffset = -t * 30;
      ctx.beginPath();
      ctx.arc(0, 0, r + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // hover ring
    if (hovered){
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // body polygon
    ctx.save();
    ctx.rotate(spin);
    ctx.beginPath();
    for (let i = 0; i < T.sides; i++){
      const a = (i / T.sides) * Math.PI * 2 - Math.PI / 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();

    ctx.fillStyle = owned
      ? `rgba(${c[0]},${c[1]},${c[2]},0.20)`
      : 'rgba(20,28,42,0.85)';
    ctx.fill();

    ctx.strokeStyle = owned
      ? `rgb(${c[0]},${c[1]},${c[2]})`
      : 'rgba(90,110,140,0.7)';
    ctx.lineWidth = (n.tier === 2) ? 2.2 : 1.6;
    ctx.shadowColor = owned ? `rgb(${c[0]},${c[1]},${c[2]})` : 'transparent';
    ctx.shadowBlur = owned ? (12 + pulse * 8) : 0;
    ctx.stroke();
    ctx.restore();

    // tier pips
    if (n.tier > 0){
      ctx.fillStyle = owned
        ? `rgba(${c[0]},${c[1]},${c[2]},0.9)`
        : 'rgba(120,140,170,0.75)';
      for (let i = 0; i < n.tier; i++){
        const a = -Math.PI / 2 + (i - (n.tier - 1) / 2) * 0.36;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * (r + 13), Math.sin(a) * (r + 13), 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // garrison count
    ctx.font = `${(n.tier === 2) ? 15 : 13}px ui-monospace, Menlo, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = owned ? '#eaffff' : 'rgba(180,200,225,0.9)';
    ctx.shadowColor = owned ? `rgb(${c[0]},${c[1]},${c[2]})` : 'transparent';
    ctx.shadowBlur = 8;
    ctx.fillText(Math.floor(n.garrison), 0, 0);
    ctx.shadowBlur = 0;

    // home marker
    if (n.isHome && owned){
      ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${0.32 + pulse * 0.35})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, r + 18, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }
}

function drawRings(g){
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (const r of g.rings){
    const k = r.t / r.life;
    const rad = 10 + k * 90 * r.strength;
    ctx.strokeStyle = r.color;
    ctx.globalAlpha = (1 - k) * 0.8;
    ctx.lineWidth = 2 * (1 - k) + 0.5;
    ctx.beginPath();
    ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawParticles(g){
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (const p of g.particles){
    const k = 1 - p.t / p.life;
    ctx.globalAlpha = Math.max(0, k);
    ctx.fillStyle = p.color;
    const s = 1 + k * 2.5;
    ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
  }

  ctx.restore();
}

function drawScanSweep(t){
  const y = ((t * 60) % (WORLD.h + 200)) - 100;
  const gr = ctx.createLinearGradient(0, y - 60, 0, y + 60);
  gr.addColorStop(0,   'rgba(0,240,255,0)');
  gr.addColorStop(0.5, 'rgba(0,240,255,0.045)');
  gr.addColorStop(1,   'rgba(0,240,255,0)');
  ctx.fillStyle = gr;
  ctx.fillRect(0, y - 60, WORLD.w, 120);
}

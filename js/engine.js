// «حكايتي» — the card engine. One renderer drives the live preview,
// the share page, and the video export, so what you see is what you send.

import { OCCASIONS, MOODS, getOccasion, getMood } from './themes.js';

export const FORMATS = {
  story: { w: 1080, h: 1920, label: 'ستوري' },
  post: { w: 1080, h: 1350, label: 'منشور' },
};
export const DURATION = 14;

const TAU = Math.PI * 2;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeOutBack = (x) => {
  const c1 = 1.35, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const lerp = (a, b, t) => a + (b - a) * t;

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexA(hex, a) {
  const h = String(hex).replace('#', '');
  const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(f, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

let grainTile = null;
function getGrain() {
  if (grainTile) return grainTile;
  const c = document.createElement('canvas');
  c.width = c.height = 160;
  const g = c.getContext('2d');
  const d = g.createImageData(160, 160);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = 110 + Math.random() * 145;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
    d.data[i + 3] = 20;
  }
  g.putImageData(d, 0, 0);
  grainTile = c;
  return c;
}

function textWidth(ctx, text) {
  const m = ctx.measureText(text);
  const l = m.actualBoundingBoxLeft || 0;
  const r = m.actualBoundingBoxRight || 0;
  return Math.max(m.width, l + r);
}

function wrapText(ctx, text, maxW) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? cur + ' ' + w : w;
    if (!cur || textWidth(ctx, test) <= maxW) cur = test;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

function drawCover(ctx, img, x, y, w, h) {
  const ir = img.width / img.height;
  const br = w / h;
  let sw = img.width, sh = img.height, sx = 0, sy = 0;
  if (ir > br) { sw = img.height * br; sx = (img.width - sw) / 2; }
  else { sh = img.width / br; sy = (img.height - sh) / 2; }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function archPath(ctx, x, y, w, h) {
  const cx = x + w / 2;
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + h * 0.44);
  ctx.bezierCurveTo(x, y + h * 0.09, cx - w * 0.34, y, cx, y);
  ctx.bezierCurveTo(cx + w * 0.34, y, x + w, y + h * 0.09, x + w, y + h * 0.44);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}

function sparkle(ctx, cx, cy, r, color, alpha, rot = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(r * 0.16, -r * 0.16, r, 0);
  ctx.quadraticCurveTo(r * 0.16, r * 0.16, 0, r);
  ctx.quadraticCurveTo(-r * 0.16, r * 0.16, -r, 0);
  ctx.quadraticCurveTo(-r * 0.16, -r * 0.16, 0, -r);
  ctx.closePath();
  ctx.fillStyle = hexA(color, alpha);
  ctx.shadowColor = hexA(color, alpha * 0.8);
  ctx.shadowBlur = r * 2.2;
  ctx.fill();
  ctx.restore();
}

function rosette(ctx, cx, cy, r, gold, alpha) {
  ctx.save();
  ctx.translate(cx, cy);
  for (let layer = 0; layer < 3; layer++) {
    const n = 5 + layer * 2;
    const rr = r * (1 - layer * 0.26);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + layer * 0.7;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * rr * 0.55, Math.sin(a) * rr * 0.55, rr * 0.44, rr * 0.24, a, 0, TAU);
      ctx.fillStyle = hexA(gold[(layer + 1) % gold.length], alpha * (0.35 + layer * 0.2));
      ctx.fill();
    }
  }
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.16, 0, TAU);
  ctx.fillStyle = hexA(gold[0], alpha * 0.7);
  ctx.fill();
  ctx.restore();
}

function drawCrescent(ctx, cx, cy, r, color, alpha) {
  ctx.save();
  ctx.shadowColor = hexA(color, alpha * 0.9);
  ctx.shadowBlur = r * 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.arc(cx + r * 0.38, cy - r * 0.08, r * 0.86, 0, TAU);
  ctx.fillStyle = hexA(color, alpha);
  ctx.fill('evenodd');
  ctx.restore();
}

/* ---------------------------------------------------------------- motifs */

function motifArch(ctx, s, W, H, th, t, a, plate) {
  const w = W * 0.66, h = w * 1.35, x = (W - w) / 2, y = H * 0.075;
  ctx.save();
  ctx.globalAlpha = a;
  if (plate) {
    // the framed plate already carries the arch; keep only the ornament above it
    rosette(ctx, W / 2, H * 0.072, 15 * s, th.gold, 0.7 * a);
    ctx.strokeStyle = hexA(th.gold[1], 0.22 * a);
    ctx.lineWidth = 1 * s;
    const aw = W * 0.16;
    ctx.beginPath();
    ctx.moveTo(W / 2 - aw, H * 0.072); ctx.lineTo(W / 2 - aw - W * 0.1, H * 0.072);
    ctx.moveTo(W / 2 + aw, H * 0.072); ctx.lineTo(W / 2 + aw + W * 0.1, H * 0.072);
    ctx.stroke();
    ctx.restore();
    return;
  }
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  th.gold.forEach((c, i) => g.addColorStop(i / (th.gold.length - 1), hexA(c, 0.55)));
  ctx.strokeStyle = g;
  ctx.lineWidth = 1.6 * s;
  archPath(ctx, x, y, w, h);
  ctx.stroke();
  ctx.globalAlpha = a * 0.5;
  ctx.lineWidth = 1 * s;
  archPath(ctx, x + 16 * s, y + 16 * s, w - 32 * s, h - 26 * s);
  ctx.stroke();
  ctx.globalAlpha = a;
  rosette(ctx, W / 2, y, 17 * s, th.gold, 0.75 * a);
  rosette(ctx, x + w * 0.06, y + h * 0.42, 9 * s, th.gold, 0.55 * a);
  rosette(ctx, x + w * 0.94, y + h * 0.42, 9 * s, th.gold, 0.55 * a);
  ctx.restore();
}

function motifRings(ctx, s, W, H, th, t, a) {
  const cy = H * 0.235, r = W * 0.115;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.strokeStyle = hexA(th.gold[1], 0.6);
  ctx.lineWidth = 2.4 * s;
  ctx.shadowColor = hexA(th.glow, 0.5);
  ctx.shadowBlur = 40 * s;
  ctx.beginPath();
  ctx.arc(W / 2 - r * 0.62, cy, r, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W / 2 + r * 0.62, cy + r * 0.1, r, 0, TAU);
  ctx.stroke();
  ctx.restore();
  sparkle(ctx, W / 2, cy + r * 0.05, 13 * s, th.gold[0], 0.75 * a, t * 0.4);
}

function motifMoon(ctx, s, W, H, th, t, a) {
  drawCrescent(ctx, W / 2, H * 0.225, W * 0.10, th.glow, 0.30 * a);
  const rnd = mulberry32(7);
  for (let i = 0; i < 9; i++) {
    const x = W * (0.12 + rnd() * 0.76);
    const y = H * (0.10 + rnd() * 0.22);
    const tw = 0.35 + 0.35 * Math.sin(t * 1.1 + i * 1.7);
    sparkle(ctx, x, y, (5 + rnd() * 9) * s, th.gold[0], tw * a * 0.9, 0);
  }
}

function motifBokeh(ctx, s, W, H, th, t, a) {
  const rnd = mulberry32(21);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 7; i++) {
    const bx = W * (0.1 + rnd() * 0.8);
    const by = H * (0.08 + rnd() * 0.26);
    const br = W * (0.05 + rnd() * 0.09);
    const dx = Math.sin(t * 0.35 + i) * 14 * s;
    const g = ctx.createRadialGradient(bx + dx, by, 0, bx + dx, by, br);
    g.addColorStop(0, hexA(th.glow, 0.30 * a));
    g.addColorStop(0.6, hexA(th.glow, 0.10 * a));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx + dx, by, br, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function motifLantern(ctx, s, W, H, th, t, a) {
  const cx = W / 2, topY = -10;
  const lw = W * 0.115, lh = lw * 1.5;
  const ly = H * 0.075;
  const sway = Math.sin(t * 0.6) * 6 * s;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.strokeStyle = hexA(th.gold[1], 0.5);
  ctx.lineWidth = 1.4 * s;
  ctx.beginPath();
  ctx.moveTo(cx, topY);
  ctx.lineTo(cx + sway, ly);
  ctx.stroke();
  ctx.translate(cx + sway, ly);
  // glow inside
  const g = ctx.createRadialGradient(0, lh * 0.5, 0, 0, lh * 0.5, lw * 1.9);
  g.addColorStop(0, hexA(th.glow, 0.5 * a));
  g.addColorStop(0.5, hexA(th.glow, 0.16 * a));
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, lh * 0.5, lw * 1.9, 0, TAU);
  ctx.fill();
  // body
  ctx.beginPath();
  ctx.moveTo(-lw * 0.5, lh * 0.22);
  ctx.lineTo(lw * 0.5, lh * 0.22);
  ctx.lineTo(lw * 0.72, lh * 0.86);
  ctx.quadraticCurveTo(0, lh * 1.02, -lw * 0.72, lh * 0.86);
  ctx.closePath();
  ctx.fillStyle = hexA(th.gold[1], 0.16);
  ctx.fill();
  ctx.strokeStyle = hexA(th.gold[0], 0.75);
  ctx.lineWidth = 1.8 * s;
  ctx.stroke();
  // dome + base
  ctx.beginPath();
  ctx.moveTo(-lw * 0.5, lh * 0.22);
  ctx.quadraticCurveTo(0, -lh * 0.12, lw * 0.5, lh * 0.22);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-lw * 0.2, lh * 1.0);
  ctx.lineTo(lw * 0.2, lh * 1.0);
  ctx.stroke();
  ctx.restore();
  drawCrescent(ctx, W * 0.19, H * 0.16, W * 0.045, th.glow, 0.22 * a);
}

function motifRose(ctx, s, W, H, th, t, a) {
  const rnd = mulberry32(33);
  ctx.save();
  ctx.globalAlpha = a;
  for (let k = 0; k < 2; k++) {
    const cx = k === 0 ? W * 0.16 : W * 0.84;
    const cy = k === 0 ? H * 0.145 : H * 0.185;
    const r = (k === 0 ? 46 : 34) * s;
    rosette(ctx, cx, cy, r, th.gold, 0.5);
  }
  // constellation
  const pts = [];
  for (let i = 0; i < 6; i++) pts.push([W * (0.2 + rnd() * 0.6), H * (0.08 + rnd() * 0.2)]);
  ctx.strokeStyle = hexA(th.gold[0], 0.18);
  ctx.lineWidth = 0.9 * s;
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.stroke();
  pts.forEach((p, i) => sparkle(ctx, p[0], p[1], 4.5 * s, th.gold[0], (0.4 + 0.3 * Math.sin(t + i)) * 0.9, 0));
  ctx.restore();
}

function motifLaurel(ctx, s, W, H, th, t, a) {
  const cx = W / 2, cy = H * 0.215, R = W * 0.19;
  ctx.save();
  ctx.globalAlpha = a;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(side, 1);
    ctx.strokeStyle = hexA(th.gold[1], 0.45);
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.arc(-R * 0.55, R * 0.55, R * 1.15, -1.35, 0.55);
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const ang = -1.25 + i * 0.28;
      const px = -R * 0.55 + Math.cos(ang) * R * 1.15;
      const py = R * 0.55 + Math.sin(ang) * R * 1.15;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang + Math.PI / 2);
      ctx.beginPath();
      ctx.ellipse(0, 0, 13 * s, 6.5 * s, 0, 0, TAU);
      ctx.fillStyle = hexA(th.gold[1], 0.30);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
  // cap
  ctx.save();
  ctx.translate(cx, cy - R * 0.15);
  ctx.fillStyle = hexA(th.gold[1], 0.32);
  ctx.beginPath();
  ctx.moveTo(0, -26 * s); ctx.lineTo(46 * s, 0); ctx.lineTo(0, 26 * s); ctx.lineTo(-46 * s, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = hexA(th.gold[0], 0.6);
  ctx.lineWidth = 1.4 * s;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 26 * s);
  ctx.quadraticCurveTo(4 * s, 54 * s, -2 * s, 66 * s);
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

const MOTIFS = {
  arch: motifArch, rings: motifRings, moon: motifMoon,
  bokeh: motifBokeh, lantern: motifLantern, rose: motifRose, laurel: motifLaurel,
};

/* -------------------------------------------------------------- particles */

function drawParticles(ctx, parts, th, t, s, W, H, mo, a) {
  const fall = th.particle === 'petals' || th.particle === 'confetti';
  const dir = fall ? 1 : -1;
  const speed = 0.055 * mo.motion;
  for (const p of parts) {
    const yy = ((p.y + dir * t * p.sp * speed) % 1 + 1) % 1;
    const y = yy * H;
    const x = p.x * W + Math.sin(t * p.sp * 1.1 + p.ph) * (14 + 34 * p.dep) * s;
    const fade = 0.55 + 0.45 * Math.sin(t * 0.9 + p.ph);
    const alpha = (0.16 + 0.5 * p.dep) * fade * a;
    if (th.particle === 'petals') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(t * 0.7 + p.ph) * 1.4 + p.ph);
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r * 3.1 * s, p.r * 1.5 * s, 0, 0, TAU);
      ctx.fillStyle = hexA(th.accent, alpha * 0.75);
      ctx.fill();
      ctx.restore();
    } else if (th.particle === 'stars') {
      sparkle(ctx, x, y, p.r * 2.6 * s, th.gold[0], alpha, 0);
    } else if (th.particle === 'confetti') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * p.sp * 2 + p.ph);
      ctx.fillStyle = hexA(p.kind > 0.6 ? th.gold[1] : th.accent, alpha * 0.85);
      ctx.fillRect(-p.r * 1.4 * s, -p.r * 0.7 * s, p.r * 2.8 * s, p.r * 1.4 * s);
      ctx.restore();
    } else if (th.particle === 'embers') {
      const g = ctx.createRadialGradient(x, y, 0, x, y, p.r * 4 * s);
      g.addColorStop(0, hexA(th.glow, alpha));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, p.r * 4 * s, 0, TAU);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, p.r * 1.5 * s, 0, TAU);
      ctx.fillStyle = hexA(th.gold[1], alpha * 0.8);
      ctx.shadowColor = hexA(th.glow, alpha);
      ctx.shadowBlur = 12 * s;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }
}

/* ----------------------------------------------------------------- frames */

function goldStroke(ctx, x1, y1, x2, y2, th, alpha) {
  const g = ctx.createLinearGradient(x1, y1, x2, y2);
  th.gold.forEach((c, i) => g.addColorStop(i / (th.gold.length - 1), hexA(c, alpha)));
  return g;
}

function drawFrame(ctx, s, W, H, th, t, a) {
  const pad = 44 * s;
  ctx.save();
  ctx.globalAlpha = a;
  roundRect(ctx, pad, pad, W - pad * 2, H - pad * 2, 22 * s);
  ctx.strokeStyle = goldStroke(ctx, pad, pad, W - pad, H - pad, th, 0.62);
  ctx.lineWidth = 1.7 * s;
  ctx.stroke();
  roundRect(ctx, pad + 9 * s, pad + 9 * s, W - (pad + 9 * s) * 2, H - (pad + 9 * s) * 2, 16 * s);
  ctx.strokeStyle = goldStroke(ctx, pad, H - pad, W - pad, pad, th, 0.22);
  ctx.lineWidth = 0.9 * s;
  ctx.stroke();
  // corner flourishes
  const cl = 62 * s;
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate(i % 2 ? W - pad : pad, i < 2 ? pad : H - pad);
    ctx.scale(i % 2 ? -1 : 1, i < 2 ? 1 : -1);
    ctx.strokeStyle = hexA(th.gold[1], 0.5);
    ctx.lineWidth = 1.3 * s;
    ctx.beginPath();
    ctx.moveTo(cl, 0);
    ctx.lineTo(cl * 0.28, 0);
    ctx.quadraticCurveTo(0, 0, 0, cl * 0.28);
    ctx.lineTo(0, cl);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cl * 0.42, cl * 0.42, 3.4 * s, 0, TAU);
    ctx.fillStyle = hexA(th.gold[0], 0.55);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ photos */

function artPanel(ctx, s, x, y, w, h, th, t, a) {
  const cx = x + w / 2;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.save();
  archPath(ctx, x, y, w, h);
  ctx.clip();
  // silk ground
  const g = ctx.createLinearGradient(x, y, x + w * 0.35, y + h);
  g.addColorStop(0, th.bg[2]);
  g.addColorStop(0.5, th.bg[1]);
  g.addColorStop(1, th.bg[0]);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  // light pouring in from above
  const lg = ctx.createRadialGradient(cx, y + h * 0.02, 0, cx, y + h * 0.02, h * 1.05);
  lg.addColorStop(0, hexA(th.glow, 0.58 * a));
  lg.addColorStop(0.35, hexA(th.glow, 0.22 * a));
  lg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = lg;
  ctx.fillRect(x, y, w, h);
  // mashrabiya lattice
  ctx.save();
  ctx.strokeStyle = hexA(th.gold[1], 0.16 * a);
  ctx.lineWidth = 0.9 * s;
  const step = w * 0.11;
  for (let i = -h; i < w + h; i += step) {
    ctx.beginPath();
    ctx.moveTo(x + i, y);
    ctx.lineTo(x + i + h * 0.55, y + h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + i, y);
    ctx.lineTo(x + i - h * 0.55, y + h);
    ctx.stroke();
  }
  ctx.restore();
  // inner double hairline, following the arch
  ctx.strokeStyle = hexA(th.gold[1], 0.3 * a);
  ctx.lineWidth = 1.1 * s;
  archPath(ctx, x + w * 0.055, y + h * 0.03, w * 0.89, h * 0.94);
  ctx.stroke();
  ctx.strokeStyle = hexA(th.gold[0], 0.16 * a);
  ctx.lineWidth = 0.8 * s;
  archPath(ctx, x + w * 0.085, y + h * 0.045, w * 0.83, h * 0.925);
  ctx.stroke();
  // medallion
  const my = y + h * 0.48;
  rosette(ctx, cx, my, w * 0.22, th.gold, 0.55 * a);
  ctx.strokeStyle = hexA(th.gold[1], 0.34 * a);
  ctx.lineWidth = 1.2 * s;
  ctx.beginPath(); ctx.arc(cx, my, w * 0.33, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, my, w * 0.41, 0, TAU); ctx.stroke();
  // rays around the medallion
  ctx.strokeStyle = hexA(th.gold[0], 0.14 * a);
  ctx.lineWidth = 0.8 * s;
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * TAU;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * w * 0.44, my + Math.sin(ang) * w * 0.44);
    ctx.lineTo(cx + Math.cos(ang) * w * 0.5, my + Math.sin(ang) * w * 0.5);
    ctx.stroke();
  }
  // pendant hanging from the apex
  const py = y + h * 0.055;
  ctx.strokeStyle = hexA(th.gold[1], 0.45 * a);
  ctx.lineWidth = 1 * s;
  ctx.beginPath();
  ctx.moveTo(cx, y + h * 0.005);
  ctx.lineTo(cx, py);
  ctx.stroke();
  rosette(ctx, cx, py + 13 * s, 13 * s, th.gold, 0.5 * a);
  // bottom veil
  const veil = ctx.createLinearGradient(0, y + h * 0.66, 0, y + h);
  veil.addColorStop(0, 'rgba(0,0,0,0)');
  veil.addColorStop(1, hexA(th.bg[0], 0.45));
  ctx.fillStyle = veil;
  ctx.fillRect(x, y, w, h);
  // top veil so the arch edge reads
  const tv = ctx.createLinearGradient(0, y, 0, y + h * 0.25);
  tv.addColorStop(0, hexA(th.bg[0], 0.3));
  tv.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = tv;
  ctx.fillRect(x, y, w, h * 0.25);
  ctx.restore();
  // gold border
  ctx.strokeStyle = goldStroke(ctx, x, y, x + w, y + h, th, 0.9);
  ctx.lineWidth = 2.6 * s;
  archPath(ctx, x, y, w, h);
  ctx.stroke();
  ctx.strokeStyle = hexA(th.gold[0], 0.32);
  ctx.lineWidth = 1 * s;
  archPath(ctx, x - 7 * s, y - 7 * s, w + 14 * s, h + 14 * s);
  ctx.stroke();
  ctx.restore();
}

function photoFrame(ctx, s, x, y, w, h, img, th, t, a, phase) {
  if (!img) return;
  const float = Math.sin(t * 0.7 + phase) * 5 * s;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.translate(0, float);
  // halo
  const halo = ctx.createRadialGradient(x + w / 2, y + h * 0.45, w * 0.1, x + w / 2, y + h * 0.45, w * 0.95);
  halo.addColorStop(0, hexA(th.glow, 0.20 * a));
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(x - w * 0.4, y - h * 0.2, w * 1.8, h * 1.4);
  // image
  ctx.save();
  archPath(ctx, x, y, w, h);
  ctx.clip();
  const zoom = 1.03 + 0.015 * Math.sin(t * 0.5 + phase);
  const cx = x + w / 2, cy = y + h / 2;
  ctx.translate(cx, cy);
  ctx.scale(zoom, zoom);
  ctx.translate(-cx, -cy);
  drawCover(ctx, img, x, y, w, h);
  const veil = ctx.createLinearGradient(0, y + h * 0.45, 0, y + h);
  veil.addColorStop(0, 'rgba(0,0,0,0)');
  veil.addColorStop(1, hexA(th.bg[1], 0.55));
  ctx.fillStyle = veil;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  // gold border
  ctx.strokeStyle = goldStroke(ctx, x, y, x + w, y + h, th, 0.85);
  ctx.lineWidth = 2.6 * s;
  archPath(ctx, x, y, w, h);
  ctx.stroke();
  ctx.strokeStyle = hexA(th.gold[0], 0.35);
  ctx.lineWidth = 1 * s;
  archPath(ctx, x - 7 * s, y - 7 * s, w + 14 * s, h + 14 * s);
  ctx.stroke();
  ctx.restore();
}

/* -------------------------------------------------------------------- text */

function fitTitle(ctx, text, maxW, startSize, minSize) {
  let size = startSize;
  let lines = [];
  while (size > minSize) {
    ctx.font = `700 ${size}px "Aref Ruqaa", "Amiri", serif`;
    lines = wrapText(ctx, text, maxW);
    if (lines.length <= 2 && lines.every((l) => textWidth(ctx, l) <= maxW)) break;
    size *= 0.94;
  }
  ctx.font = `700 ${size}px "Aref Ruqaa", "Amiri", serif`;
  return { size, lines: wrapText(ctx, text, maxW) };
}

function drawTextBlock(ctx, st, th, mo, s, W, H, t, a) {
  const maxW = W * 0.80;
  const kicker = (st.kicker || '').trim();
  const title = (st.title || '').trim() || 'حكايتك';
  const line = (st.line || '').trim();
  const date = (st.date || '').trim();

  const anchors = {
    story: { kicker: 0.635, title: 0.724, line: 0.786, date: 0.836 },
    post: { kicker: 0.625, title: 0.716, line: 0.778, date: 0.832 },
  };
  const base = anchors[st.format] || anchors.story;
  const shift = 0;

  // kicker
  const pk = clamp01((t - 2.15) / 0.9);
  if (kicker && pk > 0) {
    ctx.save();
    ctx.globalAlpha = a * easeOut(pk);
    const fs = 33 * s;
    ctx.font = `600 ${fs}px "Reem Kufi", "Almarai", sans-serif`;
    ctx.textAlign = 'center';
    ctx.direction = 'rtl';
    ctx.fillStyle = hexA(th.gold[1], 0.9);
    const ky = H * (base.kicker + shift) - (1 - easeOut(pk)) * 12 * s;
    ctx.fillText(kicker, W / 2, ky);
    // side rules
    const km = ctx.measureText(kicker);
    const kw = Math.max(km.width, (km.actualBoundingBoxLeft || 0) + (km.actualBoundingBoxRight || 0));
    const ry = ky - fs * 0.34;
    ctx.strokeStyle = hexA(th.gold[1], 0.45);
    ctx.lineWidth = 0.9 * s;
    const gap = kw / 2 + 34 * s;
    const len = Math.min(90 * s, W / 2 - gap - 60 * s);
    if (len > 4) {
      ctx.beginPath(); ctx.moveTo(W / 2 - gap, ry); ctx.lineTo(W / 2 - gap - len, ry); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(W / 2 + gap, ry); ctx.lineTo(W / 2 + gap + len, ry); ctx.stroke();
    }
    ctx.restore();
  }

  // title — calligraphic reveal, right to left
  const pt = clamp01((t - 2.5) / 1.7);
  if (pt > 0) {
    const e = easeOut(pt);
    const fit = fitTitle(ctx, title, maxW, 118 * s, 56 * s);
    const lh = fit.size * 1.24;
    const centerY = H * (base.title + shift);
    const firstY = centerY - ((fit.lines.length - 1) * lh) / 2;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.direction = 'rtl';
    ctx.textBaseline = 'alphabetic';

    // real ink bounds: calligraphic faces overshoot their advance width
    let halfW = 0, asc = fit.size * 0.8, desc = fit.size * 0.35;
    for (const ln of fit.lines) {
      const m = ctx.measureText(ln);
      halfW = Math.max(halfW, m.width / 2, m.actualBoundingBoxLeft || 0, m.actualBoundingBoxRight || 0);
      asc = Math.max(asc, m.actualBoundingBoxAscent || 0);
      desc = Math.max(desc, m.actualBoundingBoxDescent || 0);
    }
    halfW += Math.max(20 * s, fit.size * 0.32);

    // soft halo behind the words
    ctx.save();
    ctx.fillStyle = hexA(th.glow, 0.11 * e);
    ctx.shadowColor = hexA(th.glow, 0.55 * e);
    ctx.shadowBlur = 70 * s;
    fit.lines.forEach((ln, i) => ctx.fillText(ln, W / 2, firstY + i * lh));
    ctx.shadowBlur = 0;
    ctx.restore();

    const rightEdge = W / 2 + halfW * 1.08;
    const leftEdge = W / 2 - halfW * 1.08;
    const revealW = (rightEdge - leftEdge) * e;
    const clipY = firstY - asc - 14 * s;
    const clipH = asc + desc + (fit.lines.length - 1) * lh + 28 * s;

    ctx.save();
    ctx.beginPath();
    ctx.rect(rightEdge - revealW, clipY, revealW, clipH);
    ctx.clip();
    const g = ctx.createLinearGradient(0, firstY - asc, 0, firstY + (fit.lines.length - 1) * lh + desc * 0.5);
    th.gold.forEach((c, i) => g.addColorStop(i / (th.gold.length - 1), c));
    ctx.fillStyle = g;
    ctx.shadowColor = hexA(th.glow, 0.5);
    ctx.shadowBlur = 26 * s;
    fit.lines.forEach((ln, i) => ctx.fillText(ln, W / 2, firstY + i * lh));
    ctx.shadowBlur = 0;
    // leading nib light
    if (e < 0.995) {
      const edgeX = rightEdge - revealW;
      const gg = ctx.createLinearGradient(edgeX - 50 * s, 0, edgeX + 8 * s, 0);
      gg.addColorStop(0, 'rgba(255,246,214,0)');
      gg.addColorStop(0.75, hexA('#fff6d6', 0.6));
      gg.addColorStop(1, 'rgba(255,246,214,0)');
      ctx.fillStyle = gg;
      ctx.fillRect(edgeX - 50 * s, clipY, 58 * s, clipH);
    }
    ctx.restore();

    // slow shimmer across the finished title
    if (e > 0.98) {
      const sweep = ((t - 4.2) % 6) / 6;
      const sx = W / 2 + halfW - sweep * halfW * 2;
      const sg = ctx.createLinearGradient(sx - halfW * 0.3, 0, sx + halfW * 0.3, 0);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, 'rgba(255,252,236,0.28)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = sg;
      fit.lines.forEach((ln, i) => ctx.fillText(ln, W / 2, firstY + i * lh));
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }

  // line
  const pl = clamp01((t - 4.0) / 1.0);
  if (line && pl > 0) {
    ctx.save();
    ctx.globalAlpha = a * easeOut(pl);
    const fs = 40 * s;
    ctx.font = `400 ${fs}px "Amiri", serif`;
    ctx.textAlign = 'center';
    ctx.direction = 'rtl';
    ctx.fillStyle = hexA('#f6ecdb', 0.86);
    const ly = H * (base.line + shift) + (1 - easeOut(pl)) * 14 * s;
    const wrapped = wrapText(ctx, line, W * 0.74);
    wrapped.forEach((ln, i) => ctx.fillText(ln, W / 2, ly + i * fs * 1.35));
    ctx.restore();
  }

  // date
  const pd = clamp01((t - 4.6) / 1.0);
  if (date && pd > 0) {
    ctx.save();
    ctx.globalAlpha = a * easeOut(pd) * 0.95;
    const fs = 33 * s;
    ctx.font = `400 ${fs}px "Amiri", serif`;
    ctx.textAlign = 'center';
    ctx.direction = 'rtl';
    ctx.fillStyle = hexA(th.gold[1], 0.88);
    const dw = ctx.measureText(date);
    ctx.fillText(date, W / 2, H * (base.date + shift) + (1 - easeOut(pd)) * 10 * s);
    // thin rules either side of the date, clear of the ink
    const dgap = Math.max(dw.width, (dw.actualBoundingBoxLeft || 0) + (dw.actualBoundingBoxRight || 0)) / 2 + 26 * s;
    const dy = H * (base.date + shift) - fs * 0.3;
    ctx.strokeStyle = hexA(th.gold[1], 0.3);
    ctx.lineWidth = 0.8 * s;
    const dlen = Math.min(70 * s, W / 2 - dgap - 56 * s);
    if (dlen > 4) {
      ctx.beginPath(); ctx.moveTo(W / 2 - dgap, dy); ctx.lineTo(W / 2 - dgap - dlen, dy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(W / 2 + dgap, dy); ctx.lineTo(W / 2 + dgap + dlen, dy); ctx.stroke();
    }
    ctx.restore();
  }

}

/* ------------------------------------------------------------------ render */

export class CardRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.state = null;
    this.images = [];
    this.parts = [];
    this.W = 540;
    this.H = 960;
  }

  setSize(w, h) {
    this.canvas.width = w;
    this.canvas.height = h;
    this.W = w;
    this.H = h;
  }

  setState(st) {
    this.state = st;
    const th = getOccasion(st.occasion);
    const mo = getMood(st.mood);
    const rnd = mulberry32(st.seed || 1);
    const n = Math.round(th.particleCount * mo.particles);
    this.parts = [];
    for (let i = 0; i < n; i++) {
      this.parts.push({
        x: rnd(), y: rnd(),
        r: 0.55 + rnd() * 2.4,
        sp: 0.18 + rnd() * 0.62,
        ph: rnd() * TAU,
        dep: 0.25 + rnd() * 0.75,
        kind: rnd(),
      });
    }
  }

  async loadPhotos(list) {
    const out = [];
    for (const item of list || []) {
      const src = typeof item === 'string' ? item : item && item.src;
      if (!src) continue;
      try {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.decoding = 'async';
        await new Promise((res, rej) => {
          img.onload = res;
          img.onerror = rej;
          img.src = src;
        });
        out.push(img);
      } catch (e) { /* skip unloadable photo */ }
    }
    this.images = out;
  }

  draw(t) {
    const st = this.state;
    if (!st) return;
    const { ctx, W, H } = this;
    const s = W / 1080;
    const th = getOccasion(st.occasion);
    const mo = getMood(st.mood);
    const time = t * mo.motion;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const intro = easeOut(clamp01(t / 0.9));
    const outro = 1 - clamp01((t - (DURATION - 0.9)) / 0.9) * 0.0;

    // --- background
    const bg = ctx.createLinearGradient(W * 0.15, 0, W * 0.85, H);
    th.bg.forEach((c, i) => bg.addColorStop(i / (th.bg.length - 1), c));
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // --- light
    const breathe = 1 + Math.sin(time * 0.5) * 0.035;
    const glow = ctx.createRadialGradient(W * 0.5, H * 0.3, 0, W * 0.5, H * 0.3, W * 1.0 * breathe);
    glow.addColorStop(0, hexA(th.glow, 0.34 * mo.light * intro));
    glow.addColorStop(0.42, hexA(th.glow, 0.10 * mo.light * intro));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // second light, low and warm
    const g2 = ctx.createRadialGradient(W * 0.5, H * 0.92, 0, W * 0.5, H * 0.92, W * 0.8);
    g2.addColorStop(0, hexA(th.accent, 0.14 * mo.light * intro));
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);

    // --- shafts
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 3; i++) {
      const ang = -0.62 + i * 0.4 + Math.sin(time * 0.1 + i) * 0.02;
      ctx.save();
      ctx.translate(W * 0.5, H * 0.02);
      ctx.rotate(ang);
      const sg = ctx.createLinearGradient(0, 0, 0, H * 1.15);
      sg.addColorStop(0, hexA(th.glow, 0.065 * intro * mo.light));
      sg.addColorStop(0.45, hexA(th.glow, 0.03 * intro * mo.light));
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(-W * 0.06, 0);
      ctx.lineTo(W * 0.13, 0);
      ctx.lineTo(W * 0.42, H * 1.15);
      ctx.lineTo(W * 0.0, H * 1.15);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // --- motif
    const motifA = intro * 0.95;
    const fn = MOTIFS[th.motif] || MOTIFS.arch;
    const hasPlate = true;
    fn(ctx, s, W, H, th, time, motifA, hasPlate);

    // --- photos
    const photos = this.images;
    const pp = easeOut(clamp01((t - 0.95) / 1.6));
    if (!photos.length && pp > 0) {
      const h = H * 0.405;
      const w = h * 0.78;
      artPanel(ctx, s, (W - w) / 2, H * 0.122, w, h, th, t, pp);
    }
    if (photos.length) {
      {
        const n = Math.min(photos.length, 3);
        if (n === 1) {
          const h = H * 0.40;
          const w = h * 0.78;
          photoFrame(ctx, s, (W - w) / 2, H * 0.122, w, h, photos[0], th, t, pp, 0);
        } else if (n === 2) {
          const h = H * 0.34;
          const w = h * 0.78;
          const gap = W * 0.035;
          const total = w * 2 + gap;
          photoFrame(ctx, s, (W - total) / 2, H * 0.135, w, h, photos[0], th, t, pp, 0);
          photoFrame(ctx, s, (W - total) / 2 + w + gap, H * 0.165, w, h, photos[1], th, t, pp, 1.6);
        } else {
          const h = H * 0.27;
          const w = h * 0.78;
          const gap = W * 0.03;
          const total = w * 3 + gap * 2;
          photos.slice(0, 3).forEach((img, i) => {
            photoFrame(ctx, s, (W - total) / 2 + i * (w + gap), H * 0.14 + (i % 2) * H * 0.03, w, h, img, th, t, pp, i * 1.4);
          });
        }
      }
    }

    // --- particles
    drawParticles(ctx, this.parts, th, time, s, W, H, mo, intro * outro);

    // --- frame
    drawFrame(ctx, s, W, H, th, t, easeOut(clamp01((t - 0.35) / 1.2)));

    // --- text
    drawTextBlock(ctx, st, th, mo, s, W, H, t, 1);

    // --- glass sheen
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const sheen = ctx.createLinearGradient(0, 0, W * 0.9, H * 0.7);
    sheen.addColorStop(0, 'rgba(255,255,255,0.045)');
    sheen.addColorStop(0.35, 'rgba(255,255,255,0.0)');
    sheen.addColorStop(0.75, 'rgba(255,246,226,0.022)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    // --- vignette
    const vig = ctx.createRadialGradient(W / 2, H * 0.48, W * 0.28, W / 2, H * 0.48, W * 0.95);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.62)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    // --- grain
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.globalCompositeOperation = 'overlay';
    const pat = ctx.createPattern(getGrain(), 'repeat');
    ctx.fillStyle = pat;
    ctx.translate((t * 37) % 160, (t * 61) % 160);
    ctx.fillRect(-160, -160, W + 320, H + 320);
    ctx.restore();

    // --- intro veil
    if (intro < 1) {
      ctx.fillStyle = `rgba(0,0,0,${(1 - intro) * 0.38})`;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.restore();
  }
}

export { hexA, mulberry32 as rng };

// The shared card page: one link, opens straight into the story.

import { CardRenderer, FORMATS, DURATION } from './engine.js';
import { unpackState } from './payload.js';
import { Ambience } from './audio.js';

const ambience = new Ambience();
let renderer = null;
let state = null;
let clock = 0;
let last = 0;
let ticks = 0;

function readHash() {
  const h = location.hash || '';
  const m = h.match(/[#&]c=([^&]+)/);
  return m ? decodeURIComponent(m[1]) : '';
}

function fit() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  const target = Math.min(1080, Math.round(w * dpr));
  const scale = target / w;
  renderer.setSize(Math.round(w * scale), Math.round(h * scale));
}

async function boot() {
  const canvas = document.getElementById('card');
  renderer = new CardRenderer(canvas);
  const code = readHash();
  const decoded = code ? await unpackState(code) : null;

  if (!decoded) {
    document.getElementById('missing').classList.add('on');
    return;
  }
  state = decoded;

  // keep the composition honest for the format the card was built in
  const fmt = FORMATS[state.format] || FORMATS.story;
  document.documentElement.style.setProperty('--card-ratio', `${fmt.w} / ${fmt.h}`);

  fit();
  renderer.setState(state);
  renderer.draw(0.5);
  await renderer.loadPhotos(state.photos || []);
  await new Promise((r) => requestAnimationFrame(r));
  renderer.draw(0.5);
  document.getElementById('loading').classList.remove('on');
  last = performance.now();
  requestAnimationFrame(loop);
  setTimeout(() => {
    if (ticks > 2) return;
    const gate = document.getElementById('playgate');
    if (!gate) return;
    gate.classList.add('on');
    gate.addEventListener('click', () => {
      gate.classList.remove('on');
      last = performance.now();
      ticks = 0;
      requestAnimationFrame(loop);
    }, { once: true });
  }, 1800);

  window.addEventListener('resize', () => { fit(); });

  document.getElementById('card').addEventListener('click', () => { last = performance.now(); clock = 0; });

  const musicBtn = document.getElementById('music');
  musicBtn.addEventListener('click', async () => {
    if (ambience.playing) {
      ambience.stop();
      musicBtn.classList.remove('on');
    } else {
      await ambience.start(state.mood || 'warm');
      musicBtn.classList.add('on');
    }
  });
}

function loop(now) {
  ticks++;
  if (!last) last = now;
  clock = ((now - last) / 1000) % DURATION;
  renderer.draw(clock);
  requestAnimationFrame(loop);
}

boot();

// «حكايتي» studio — pick an occasion, write your words, watch it become a card.

import { FORMATS, DURATION, CardRenderer } from './engine.js';
import { OCCASIONS, MOODS, getOccasion, getMood } from './themes.js';
import { Ambience } from './audio.js';
import { packState } from './payload.js';

const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, cls, html) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  return n;
};

const UA = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
const IS_ANDROID = /Android/i.test(UA);
const IS_IOS = /iPhone|iPad|iPod/i.test(UA) || (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const WA_LINES = {
  wedding: 'فرحنا بقى كارت بيتحرك 🤍 افتحوه من هنا:',
  engagement: 'خطوبتنا بقى كارت بيتحرك 🤍 افتحوه من هنا:',
  newborn: 'وصل نور جديد 🤍 ده كارت مولودنا:',
  birthday: 'عيد ميلاد سعيد 🤍 الكارت السنة دي بيتحرك:',
  ramadan: 'كل سنة وأنتم طيبين 🤍 الكارت بيتحرك:',
  anniversary: 'سنين عدّت والحكاية لسه بتكبر 🤍',
  graduation: 'أخيرًا اتخرّجنا 🤍 شوفوا الحكاية:',
};

let waMessage = '';

const PREVIEW_H = 960;

const state = {
  occasion: 'wedding',
  mood: 'warm',
  format: 'story',
  kicker: '',
  title: '',
  line: '',
  date: '',
  seed: Math.floor(Math.random() * 90000) + 1000,
  photos: [],
  music: true,
};

const touched = { kicker: false, title: false, line: false, date: false };

const ambience = new Ambience();
let renderer = null;
let clock = 0;
let lastFrame = 0;
let exporting = false;
let busy = false;
let ticks = 0;
let introRenderer = null;
let introAlive = false;

/* ---------------------------------------------------------------- presets */

const DEMOS = [
  {
    key: 'wedding', occasion: 'wedding', mood: 'warm', format: 'story',
    kicker: 'بمناسبة', title: 'محمد & سلمى', line: 'وبدأت الحكاية',
    date: 'الجمعة ١٢ يونيو ٢٠٢٦', seed: 4021,
    photos: [{ src: 'assets/demo-wedding.jpg' }], label: 'فرح',
  },
  {
    key: 'newborn', occasion: 'newborn', mood: 'dreamy', format: 'story',
    kicker: 'وصل النور', title: 'يوسف', line: 'حكاية جديدة بدأت',
    date: '٣ فبراير ٢٠٢٧', seed: 7712,
    photos: [{ src: 'assets/demo-newborn.jpg' }], label: 'مولود جديد',
  },
  {
    key: 'graduation', occasion: 'graduation', mood: 'calm', format: 'story',
    kicker: 'مبروك التخرج', title: 'نور', line: 'وأخيرًا.. الحلم صار حقيقة',
    date: '٢٠٢٧', seed: 2288,
    photos: [{ src: 'assets/demo-graduation.jpg' }], label: 'تخرج',
  },
];

/* ------------------------------------------------------------------- init */

async function loadFonts() {
  const list = [
    '700 100px "Aref Ruqaa"', '400 100px "Aref Ruqaa"',
    '400 100px "Amiri"', '700 100px "Amiri"',
    '400 100px "Reem Kufi"', '600 100px "Reem Kufi"',
    '400 100px "Almarai"', '700 100px "Almarai"',
  ];
  try { await Promise.all(list.map((f) => document.fonts.load(f, 'حكايتي أبجد'))); } catch (e) {}
  try { await document.fonts.ready; } catch (e) {}
}

function previewSize(format) {
  const f = FORMATS[format] || FORMATS.story;
  return { w: Math.round(PREVIEW_H * (f.w / f.h)), h: PREVIEW_H };
}

function applyDefaults(force = false) {
  const th = getOccasion(state.occasion);
  for (const k of ['kicker', 'title', 'line', 'date']) {
    if (force || !touched[k]) {
      state[k] = th[k] || '';
      const input = $('#f-' + k);
      if (input) input.value = state[k];
    }
  }
}

function sync() {
  renderer.setState(state);
}

/* ------------------------------------------------------------------- loop */

function loop(now) {
  ticks++;
  if (!lastFrame) lastFrame = now;
  if (!exporting) {
    clock = ((now - lastFrame) / 1000) % DURATION;
    renderer.draw(clock);
  }
  requestAnimationFrame(loop);
}

/* -------------------------------------------------------------------- UI */

function buildOccasions() {
  const wrap = $('#occasions');
  wrap.innerHTML = '';
  OCCASIONS.forEach((o) => {
    const b = el('button', 'chip' + (o.id === state.occasion ? ' on' : ''));
    b.type = 'button';
    b.dataset.id = o.id;
    const dot = el('span', 'chip-dot');
    dot.style.background = `radial-gradient(circle at 32% 26%, ${o.glow}, ${o.bg[2]} 62%, ${o.bg[0]})`;
    dot.style.boxShadow = `0 0 18px ${o.glow}66, inset 0 0 10px rgba(0,0,0,.5)`;
    b.appendChild(dot);
    b.appendChild(el('span', 'chip-name', o.name));
    b.addEventListener('click', () => {
      state.occasion = o.id;
      state.seed = Math.floor(Math.random() * 90000) + 1000;
      applyDefaults(false);
      buildOccasions();
      sync();
    });
    wrap.appendChild(b);
  });
}

function buildMoods() {
  const wrap = $('#moods');
  wrap.innerHTML = '';
  const th = getOccasion(state.occasion);
  MOODS.forEach((m) => {
    const b = el('button', 'mood' + (m.id === state.mood ? ' on' : ''));
    b.type = 'button';
    const dot = el('span', 'mood-dot');
    dot.style.background = `radial-gradient(circle at 30% 25%, ${th.gold[0]}, ${th.accent} 55%, ${th.bg[2]})`;
    dot.style.opacity = m.id === 'dreamy' ? '.82' : m.id === 'calm' ? '.7' : '1';
    b.appendChild(dot);
    b.appendChild(el('span', 'mood-name', m.name));
    b.addEventListener('click', () => {
      state.mood = m.id;
      buildMoods();
      sync();
      if (ambience.playing) ambience.setMood(m.id);
    });
    wrap.appendChild(b);
  });
}

function buildFormats() {
  const wrap = $('#formats');
  wrap.innerHTML = '';
  ['story', 'post'].forEach((f) => {
    const b = el('button', 'pill' + (state.format === f ? ' on' : ''), FORMATS[f].label);
    b.type = 'button';
    b.addEventListener('click', () => {
      state.format = f;
      const size = previewSize(f);
      renderer.setSize(size.w, size.h);
      buildFormats();
      sync();
    });
    wrap.appendChild(b);
  });
}

function buildPhotos() {
  const wrap = $('#photos');
  wrap.innerHTML = '';
  state.photos.forEach((p, i) => {
    const box = el('div', 'thumb');
    const img = el('img');
    img.src = p.src;
    img.alt = '';
    box.appendChild(img);
    const x = el('button', 'thumb-x', '×');
    x.type = 'button';
    x.setAttribute('aria-label', 'شيل الصورة');
    x.addEventListener('click', () => {
      state.photos.splice(i, 1);
      buildPhotos();
      refreshPhotos();
    });
    box.appendChild(x);
    wrap.appendChild(box);
  });
  if (state.photos.length < 3) {
    const add = el('button', 'thumb add', '<span>+</span><small>صورة</small>');
    add.type = 'button';
    add.addEventListener('click', () => $('#file').click());
    wrap.appendChild(add);
  }
}

function refreshPhotos() {
  renderer.loadPhotos(state.photos.map((p) => ({ src: p.src }))).then(() => sync());
}

async function onFiles(files) {
  for (const f of Array.from(files).slice(0, 3 - state.photos.length)) {
    if (!f.type.startsWith('image/')) continue;
    const url = await new Promise((res) => {
      const fr = new FileReader();
      fr.onload = () => res(fr.result);
      fr.readAsDataURL(f);
    });
    const img = await new Promise((res) => {
      const im = new Image();
      im.onload = () => res(im);
      im.src = url;
    });
    // keep a generous version for the video, a small one for the link
    const big = shrink(img, 1440, 0.9);
    state.photos.push({ src: big, img, raw: img });
  }
  buildPhotos();
  refreshPhotos();
}

function shrink(img, maxSide, q) {
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(img, 0, 0, w, h);
  let url = c.toDataURL('image/webp', q);
  if (!url.startsWith('data:image/webp')) url = c.toDataURL('image/jpeg', q);
  return url;
}

// if the browser throttles or refuses to animate, offer an obvious way in
function watchFreeze() {
  setTimeout(() => {
    if (ticks > 2) return;
    const gate = $('#playgate');
    if (!gate) return;
    gate.classList.add('on');
    gate.addEventListener('click', () => {
      gate.classList.remove('on');
      lastFrame = performance.now();
      ticks = 0;
      requestAnimationFrame(loop);
    }, { once: true });
  }, 1800);
}

function initIntro() {
  const intro = $('#intro');
  if (!intro) return;
  let seen = false;
  try { seen = localStorage.getItem('hikayati.seen') === '1'; } catch (e) {}
  if (seen) { intro.classList.add('gone'); return; }

  const canvas = $('#intro-card');
  introRenderer = new CardRenderer(canvas);
  introRenderer.setSize(380, 676);
  const d = DEMOS[0];
  introRenderer.setState({ ...d, photos: d.photos });
  introRenderer.loadPhotos(d.photos).then(() => {});
  introAlive = true;
  const t0 = performance.now();
  (function tick(now) {
    if (!introAlive) return;
    introRenderer.draw(((now - t0) / 1000) % DURATION);
    requestAnimationFrame(tick);
  })(performance.now());

  const close = () => {
    try { localStorage.setItem('hikayati.seen', '1'); } catch (e) {}
    introAlive = false;
    intro.classList.add('gone');
    lastFrame = performance.now();
    ticks = 0;
  };
  $('#intro-go').addEventListener('click', () => {
    close();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

function buildDemos() {
  const wrap = $('#demos');
  wrap.innerHTML = '';
  DEMOS.forEach(async (d) => {
    const a = el('a', 'demo');
    const card = el('div', 'demo-card');
    const img = el('img');
    img.alt = d.label;
    card.appendChild(img);
    a.appendChild(card);
    a.appendChild(el('span', 'demo-name', d.label));
    wrap.appendChild(a);

    // thumbnail: one rendered frame, so what you see is the real card
    const code = await packState({ ...d, photos: d.photos });
    a.href = `card.html#c=${code}`;

    const c = document.createElement('canvas');
    c.width = 300; c.height = 534;
    const r = new CardRenderer(c);
    r.setSize(300, 534);
    r.setState({ ...d, photos: d.photos });
    await r.loadPhotos(d.photos);
    r.draw(6.6);
    img.src = c.toDataURL('image/jpeg', 0.9);
  });
}

/* ------------------------------------------------------------------ toast */

let toastTimer = null;
function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), ms);
}

/* ------------------------------------------------------------ share / save */

async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) { /* fall through to the legacy path */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (e) {
    return false;
  }
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = el('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function audioCodecOf(blob) {
  try {
    const buf = new Uint8Array(await blob.slice(0, 262144).arrayBuffer());
    let s = '';
    for (let i = 0; i < buf.length; i++) s += String.fromCharCode(buf[i]);
    if (s.indexOf('Opus') >= 0) return 'opus';
    if (s.indexOf('mp4a') >= 0) return 'aac';
    if (s.indexOf('vorbis') >= 0 || s.indexOf('Vorbis') >= 0) return 'vorbis';
    return 'unknown';
  } catch (e) { return 'unknown'; }
}

function showAudioHint(ext, audio) {
  const hint = $('#video-hint');
  if (!hint) return;
  if (IS_ANDROID) {
    hint.innerHTML = 'الفيديو اتنزّل على موبايلك، بس واتساب على أندرويد بيرفض النوع ده من الملفات. ابعتيلهم لينك الكارت — بيفتح على طول.';
    hint.classList.add('on');
    return;
  }
  if (audio === 'none') {
    hint.innerHTML = 'الفيديو نزل من غير صوت — واتساب بيقبله على طول. الموسيقى شغالة جوّه لينك الكارت.';
    hint.classList.add('on');
    return;
  }
  if (ext === 'mp4' && audio === 'aac') {
    hint.innerHTML = '';
    hint.classList.remove('on');
    return;
  }
  if (ext === 'mp4') {
    hint.innerHTML = 'الفيديو جاهز، بس صوته <b>Opus</b> — واتساب بيرفض النوع ده من الفيديوهات أحيانًا. لو رفضه: ابعتيله لينك الكارت بدل الفيديو، أو سجّلي الفيديو من سفاري على الآيفون (بيطلع mp4 بصوت AAC).';
  } else {
    hint.innerHTML = 'المتصفح ده بيسجّل <b>webm</b> مش mp4 — بيشتغل على واتساب ويب وأغلب الموبايلات الحديثة، ومش كلها. لو محتاجة mp4 مضمون، سجّلي الفيديو من كروم على الكمبيوتر.';
  }
  hint.classList.add('on');
}

function pickMime() {
  const list = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1.640028,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4;codecs=avc1.640028',
    'video/mp4;codecs=avc1.4d002a',
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4;codecs=avc1',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const m of list) {
    try { if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m; } catch (e) {}
  }
  return '';
}

function setBusy(on, label) {
  const b = $('#busy');
  busy = on;
  if (on) {
    $('#busy-label').textContent = label || 'بنجهّز…';
    b.classList.add('on');
    $('#busy-bar').style.width = '0%';
  } else {
    b.classList.remove('on');
  }
}
function setProgress(p) {
  $('#busy-bar').style.width = Math.round(p * 100) + '%';
}

async function exportVideo(withAudio = true) {
  if (busy) return;
  const fmt = FORMATS[state.format];
  const mime = pickMime();
  if (!mime) { toast('المتصفح ده مش بيسجل فيديو — جرّب من كروم'); return; }
  setBusy(true, withAudio ? 'بنسجّل الفيديو… ثانية واحدة' : 'بنسجّل الفيديو من غير صوت…');
  exporting = true;
  const prev = previewSize(state.format);
  renderer.setSize(fmt.w, fmt.h);
  const wantAudio = withAudio && !!state.music;
  try {
    if (wantAudio) {
      await ambience.start(state.mood);
      await ambience.resume();
    }
    const stream = renderer.canvas.captureStream(30);
    if (wantAudio) {
      const as = ambience.getStream();
      if (as) as.getAudioTracks().forEach((t) => stream.addTrack(t));
    }
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 9000000 });
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const stopped = new Promise((res) => { rec.onstop = res; });
    rec.start(200);
    const t0 = performance.now();
    await new Promise((res) => {
      const step = () => {
        const t = (performance.now() - t0) / 1000;
        renderer.draw(Math.min(t, DURATION));
        setProgress(Math.min(1, t / DURATION));
        if (t < DURATION) requestAnimationFrame(step);
        else res();
      };
      requestAnimationFrame(step);
    });
    rec.stop();
    await stopped;
    const blob = new Blob(chunks, { type: mime.split(';')[0] });
    const ext = mime.includes('mp4') ? 'mp4' : 'webm';
    download(blob, `حكايتي-${getOccasion(state.occasion).name}.${ext}`);
    const audio = wantAudio ? await audioCodecOf(blob) : 'none';
    showAudioHint(ext, audio);
    toast(!wantAudio ? 'الفيديو نزل من غير صوت 🤍' : ext === 'mp4' ? 'الفيديو جاهز mp4 🤍' : 'الفيديو جاهز webm 🤍');
  } catch (e) {
    toast('حصلت مشكلة في التسجيل، جرّب تاني');
  } finally {
    exporting = false;
    renderer.setSize(prev.w, prev.h);
    sync();
    setBusy(false);
  }
}

/* print: A5 at 300dpi — 1748x2480 px is exactly 148x210mm */
const PRINT = { w: 1748, h: 2480, wPt: 419.53, hPt: 595.28 };

async function renderPrint() {
  const prev = previewSize(state.format);
  renderer.setSize(PRINT.w, PRINT.h);
  renderer.draw(7.2);
  return prev;
}

async function exportPrintImage() {
  if (busy) return;
  setBusy(true, 'بنجهّز صورة الطباعة…');
  exporting = true;
  try {
    const prev = await renderPrint();
    const blob = await new Promise((res) => renderer.canvas.toBlob(res, 'image/png'));
    download(blob, `حكايتي-${getOccasion(state.occasion).name}-للطباعة.png`);
    renderer.setSize(prev.w, prev.h);
    toast('الصورة نزلت بجودة الطباعة 🤍');
  } catch (e) {
    toast('مش عارف أجهّز الصورة، جرّب تاني');
  } finally {
    exporting = false;
    sync();
    setBusy(false);
  }
}

function buildPdf(jpegDataUrl, wPt, hPt, pw, ph) {
  const bin = atob(jpegDataUrl.split(',')[1]);
  const img = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) img[i] = bin.charCodeAt(i);
  const enc = new TextEncoder();
  const parts = [];
  let len = 0;
  const put = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const off = [];
  const objStart = (n) => { off[n] = len; put(n + ' 0 obj\n'); };
  put('%PDF-1.4\n');
  objStart(1); put('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objStart(2); put('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  objStart(3); put(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] /Resources << /XObject << /Im0 4 0 R >> /ProcSet [/PDF /ImageC] >> /Contents 5 0 R >>\nendobj\n`);
  objStart(4);
  put(`<< /Type /XObject /Subtype /Image /Width ${pw} /Height ${ph} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>\nstream\n`);
  put(img);
  put('\nendstream\nendobj\n');
  const content = `q ${wPt} 0 0 ${hPt} 0 0 cm /Im0 Do Q\n`;
  objStart(5);
  put(`<< /Length ${enc.encode(content).length} >>\nstream\n${content}endstream\nendobj\n`);
  const xref = len;
  let table = 'xref\n0 6\n0000000000 65535 f \n';
  for (let n = 1; n <= 5; n++) table += String(off[n]).padStart(10, '0') + ' 00000 n \n';
  put(table);
  put(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

async function exportPdf() {
  if (busy) return;
  setBusy(true, 'بنجهّز ملف الطباعة…');
  exporting = true;
  try {
    const prev = await renderPrint();
    const jpeg = renderer.canvas.toDataURL('image/jpeg', 0.95);
    const pdf = buildPdf(jpeg, PRINT.wPt, PRINT.hPt, PRINT.w, PRINT.h);
    download(pdf, `حكايتي-${getOccasion(state.occasion).name}-A5.pdf`);
    renderer.setSize(prev.w, prev.h);
    toast('ملف الطباعة جاهز A5 🤍');
  } catch (e) {
    toast('مش عارف أجهّز الملف، جرّب تاني');
  } finally {
    exporting = false;
    sync();
    setBusy(false);
  }
}

async function shareLink() {
  if (busy) return;
  setBusy(true, 'بنجهّز الرابط…');
  try {
    const levels = [[760, 0.6], [600, 0.5], [480, 0.44], [380, 0.38], [300, 0.34]];
    let code = '';
    let photosInLink = state.photos.length;
    for (const [side, q] of levels) {
      const photos = state.photos.map((p) => ({ src: shrink(p.img, side, q) }));
      code = await packState({ ...state, photos });
      if (code.length <= 26000) break;
    }
    if (code.length > 26000) {
      code = await packState({ ...state, photos: [] });
      photosInLink = 0;
    }
    const url = `${location.origin}${location.pathname.replace(/[^/]*$/, '')}card.html#c=${code}`;
    showSheet(url, photosInLink);
  } catch (e) {
    toast('مش عارف أعمل الرابط، جرّب تاني');
  } finally {
    setBusy(false);
  }
}

function showSheet(url, photosInLink) {
  const sheet = $('#sheet');
  $('#sheet-link').value = url;
  const note = $('#sheet-note');
  if (photosInLink === 0 && state.photos.length) {
    note.textContent = 'الرابط ده من غير الصور عشان يفتح بسرعة على أي موبايل — الصور بتبان في الفيديو والصورة.';
  } else if (url.length > 4000) {
    note.textContent = 'الرابط طويل شوية؛ بيشتغل عادي على واتساب، والفيديو أضمن لو بعتيه كملف.';
  } else {
    note.textContent = 'الرابط بيفتح الصفحة المتحركة على طول على أي موبايل.';
  }
  $('#sheet-open').href = url;
  waMessage = readyMessage(url);
  const short = shortLink(url);
  const box = $('#wamsg-text');
  if (box) box.textContent = waMessage.split(url).join('\u2066' + short + '\u2069');
  const longNote = $('#wamsg-note');
  if (longNote) longNote.hidden = short === url;
  const wa = $('#wamsg-wa');
  if (wa) wa.href = 'https://wa.me/?text=' + encodeURIComponent(waMessage);
  const out = $('#linkout');
  if (out) out.hidden = false;
  if (out && out.scrollIntoView) out.scrollIntoView({ block: 'nearest' });
  sheet.classList.add('on');
}

/* ------------------------------------------------------------------- wire */

function wireFields() {
  ['kicker', 'title', 'line', 'date'].forEach((k) => {
    const input = $('#f-' + k);
    input.value = state[k];
    input.addEventListener('input', () => {
      state[k] = input.value;
      touched[k] = true;
      sync();
    });
  });
}

function shortLink(url) {
  try {
    const u = new URL(url);
    const parts = u.pathname.split('/').filter(Boolean);
    const dir = parts.length > 1 ? parts.slice(0, -1).join('/') + '/' : '';
    return u.host + '/' + dir + '…';
  } catch (e) {
    return url.length > 44 ? url.slice(0, 44) + '…' : url;
  }
}

function readyMessage(url) {
  const title = (state.title || '').trim();
  const line = WA_LINES[state.occasion] || 'حكايتنا بقت كارت بيتحرك 🤍';
  return (title ? title + '\n' : '') + line + '\n' + url;
}

function wireVideoCard() {
  if (!IS_ANDROID) return;
  const p = $('#video-card-p');
  if (!p) return;
  p.innerHTML = 'الفيديو بينزل على موبايلك، بس واتساب على أندرويد بيرفض يبعته. الطريق الآمن هو لينك الكارت — بيفتح على طول على أي موبايل.';
}

function wireVideoHint() {
  const mime = pickMime();
  const hint = $('#video-hint');
  if (!mime) {
    hint.innerHTML = 'المتصفح ده مش بيسجّل فيديو خالص. الفيديو بيشتغل من كروم أو سفاري على الموبايل.';
    hint.classList.add('on');
    return;
  }
  if (!mime.includes('mp4')) {
    hint.innerHTML = 'المتصفح ده بيسجّل <b>webm</b> مش mp4 — بيشتغل على واتساب ويب وأغلب الموبايلات الحديثة، ومش كلها. لو محتاجة mp4 مضمون، سجّلي الفيديو من كروم على الكمبيوتر.';
    hint.classList.add('on');
  }
}

function wireMusic() {
  const btn = $('#music');
  const paint = () => btn.classList.toggle('on', state.music);
  paint();
  btn.addEventListener('click', async () => {
    state.music = !state.music;
    paint();
    if (state.music) {
      await ambience.start(state.mood);
      toast('الموسيقى بتتولّد هنا في المتصفح — مفيش حقوق على حد');
    } else {
      ambience.stop();
    }
  });
}

async function boot() {
  initIntro();
  const canvas = $('#preview');
  renderer = new CardRenderer(canvas);
  const size = previewSize(state.format);
  renderer.setSize(size.w, size.h);
  applyDefaults(true);
  buildOccasions();
  buildMoods();
  buildFormats();
  buildPhotos();
  wireFields();
  wireMusic();
  wireVideoHint();
  wireVideoCard();
  sync();
  renderer.draw(0.5);
  await loadFonts();
  renderer.draw(0.5);
  lastFrame = performance.now();
  requestAnimationFrame(loop);
  watchFreeze();
  buildDemos();

  $('#file').addEventListener('change', (e) => {
    onFiles(e.target.files);
    e.target.value = '';
  });
  $('#btn-send').addEventListener('click', () => {
    const out = $('#linkout');
    if (out) out.hidden = true;
    $('#sheet').classList.add('on');
  });
  $('#btn-video').addEventListener('click', () => exportVideo(true));
  $('#btn-video-silent').addEventListener('click', () => exportVideo(false));
  $('#btn-link').addEventListener('click', shareLink);
  $('#btn-image').addEventListener('click', exportPrintImage);
  $('#btn-pdf').addEventListener('click', exportPdf);
  $('#btn-copy-msg').addEventListener('click', async () => {
    const text = waMessage || $('#wamsg-text').textContent || '';
    if (await copyToClipboard(text)) {
      toast('الرسالة اتنسخت — الصقيها في واتساب 🤍');
      return;
    }
    const r = document.createRange();
    r.selectNodeContents($('#wamsg-text'));
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
    toast('الرسالة متحددة — انسخيها من هنا');
  });
  $('#sheet-close').addEventListener('click', () => $('#sheet').classList.remove('on'));
  $('#sheet-copy').addEventListener('click', async () => {
    const v = $('#sheet-link').value;
    if (await copyToClipboard(v)) toast('الرابط اتنسخ 🤍');
    else { $('#sheet-link').select(); toast('الرابط متحدد — انسخيه من هنا'); }
  });
  $('#sheet').addEventListener('click', (e) => {
    if (e.target.id === 'sheet') $('#sheet').classList.remove('on');
  });
}

boot();

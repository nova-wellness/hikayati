// Pack a card's whole state into the URL hash so a shared page opens instantly.

const b64url = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const unb64url = (str) => {
  let s = str.replace(/-/g, '+').replace(/_/g, '/');
  const pad = s.length % 4 ? '='.repeat(4 - (s.length % 4)) : '';
  const bin = atob(s + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

async function deflate(bytes) {
  if (!('CompressionStream' in window)) return null;
  try {
    const cs = new CompressionStream('deflate-raw');
    const stream = new Blob([bytes]).stream().pipeThrough(cs);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch (e) { return null; }
}

async function inflate(bytes) {
  if (!('DecompressionStream' in window)) return null;
  try {
    const ds = new DecompressionStream('deflate-raw');
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch (e) { return null; }
}

export async function packState(st) {
  const payload = {
    v: 1,
    o: st.occasion,
    m: st.mood,
    f: st.format,
    k: st.kicker || '',
    t: st.title || '',
    l: st.line || '',
    d: st.date || '',
    s: st.seed || 1,
    p: (st.photos || []).map((p) => (typeof p === 'string' ? p : p.share || p.src)).filter(Boolean),
  };
  const raw = new TextEncoder().encode(JSON.stringify(payload));
  const z = await deflate(raw);
  return z ? '1' + b64url(z) : '0' + b64url(raw);
}

export async function unpackState(code) {
  if (!code) return null;
  const flag = code[0];
  const body = code.slice(1);
  let bytes = unb64url(body);
  if (flag === '1') {
    const out = await inflate(bytes);
    if (!out) return null;
    bytes = out;
  }
  try {
    const obj = JSON.parse(new TextDecoder().decode(bytes));
    return {
      occasion: obj.o,
      mood: obj.m,
      format: obj.f || 'story',
      kicker: obj.k || '',
      title: obj.t || '',
      line: obj.l || '',
      date: obj.d || '',
      seed: obj.s || 1,
      photos: (obj.p || []).map((src) => ({ src })),
    };
  } catch (e) {
    return null;
  }
}

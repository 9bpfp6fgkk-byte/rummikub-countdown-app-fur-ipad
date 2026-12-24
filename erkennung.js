// Steinerkennung, läuft als Worker ganz auf dem Gerät. Kein Foto wird verschickt.
// Kleines Faltungsnetz (Gewichte in steine.bin), sucht auf drei Bildgrößen und in vier Drehungen.
'use strict';
let layers;
async function load() {
  const buf = await (await fetch('steine.bin')).arrayBuffer(), v = new DataView(buf);
  let o = 8; const n = v.getUint32(4, true); layers = [];
  for (let l = 0; l < n; l++) {
    const [k, inC, outC, stride, dil] = [0, 1, 2, 3, 4].map(i => v.getUint32(o + i * 4, true)); o += 20;
    const scale = new Float32Array(buf.slice(o, o += outC * 4)), bias = new Float32Array(buf.slice(o, o += outC * 4));
    const q = new Int8Array(buf, o, k * k * inC * outC), w = new Float32Array(q.length), per = k * k * inC; o += Math.ceil(q.length / 4) * 4;
    for (let i = 0; i < q.length; i++) w[i] = q[i] * scale[i / per | 0];
    layers.push({ k, inC, outC, stride, dil, bias, w });
  }
}
// x: Ebenen hintereinander, Gewichte: [aus][ein][y][x]
function conv(L, x, W, H) {
  const { k, inC, outC, stride: s, dil: d, w, bias } = L;
  if (k === 1) {
    const N = W * H, y = new Float32Array(N * outC);
    for (let o = 0; o < outC; o++) {
      const t = y.subarray(o * N, o * N + N).fill(bias[o]);
      for (let i = 0; i < inC; i++) { const c = w[o * inC + i], b = i * N; for (let j = 0; j < N; j++) t[j] += c * x[b + j]; }
    }
    return { x: y, W, H };
  }
  const pw = W + 2 * d, ph = H + 2 * d, P = new Float32Array(pw * ph * inC);
  for (let i = 0; i < inC; i++) for (let r = 0; r < H; r++) P.set(x.subarray((i * H + r) * W, (i * H + r) * W + W), (i * ph + r + d) * pw + d);
  const ow = Math.floor((W - 1) / s) + 1, oh = Math.floor((H - 1) / s) + 1, N = ow * oh, y = new Float32Array(N * outC), D = d * pw;
  for (let o = 0; o < outC; o++) {
    const base = o * N; y.fill(bias[o], base, base + N);
    for (let i = 0; i < inC; i++) {
      const q = (o * inC + i) * 9, a = w[q], b = w[q + 1], c = w[q + 2], e = w[q + 3], f = w[q + 4], g = w[q + 5], h = w[q + 6], m = w[q + 7], n = w[q + 8];
      for (let r = 0; r < oh; r++) {
        let p0 = (i * ph + r * s) * pw, p1 = p0 + D, p2 = p1 + D, t = base + r * ow;
        for (let z = 0; z < ow; z++, p0 += s, p1 += s, p2 += s, t++)
          y[t] += a * P[p0] + b * P[p0 + d] + c * P[p0 + 2 * d] + e * P[p1] + f * P[p1 + d] + g * P[p1 + 2 * d] + h * P[p2] + m * P[p2 + d] + n * P[p2 + 2 * d];
      }
    }
    for (let j = base; j < base + N; j++) if (y[j] < 0) y[j] = 0;
  }
  if (s === 1 && inC === outC) for (let j = 0; j < y.length; j++) y[j] += x[j];
  return { x: y, W: ow, H: oh };
}
// Bild -> [{k: 1..13 oder 14 = Joker, p, x, y, t: Steinbreite}], alles als Anteil der Bildbreite
function detect(img) {
  const { data, width: W, height: H } = img, N = W * H; let c = { x: new Float32Array(N * 3), W, H };
  for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) c.x[j * N + i] = data[i * 4 + j] / 255 - .5;
  for (const L of layers) c = conv(L, c.x, c.W, c.H);
  const w = c.W, h = c.H, n = w * h, best = new Float32Array(n).fill(-99), cls = new Uint8Array(n), out = [];
  for (let k = 0; k < 14; k++) for (let i = 0; i < n; i++) { const v = c.x[k * n + i]; if (v > best[i]) { best[i] = v; cls[i] = k + 1; } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, v = best[i]; if (v < -.85) continue; // p > 0,3
    let top = true, sx = 0, sy = 0, sw = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
      const u = best[Y * w + X]; if (u > v || (u === v && (b < 0 || (b === 0 && a < 0)))) top = false;
      const q = 1 / (1 + Math.exp(-u)); sx += q * X; sy += q * Y; sw += q;
    }
    if (top) out.push({ k: cls[i], p: 1 / (1 + Math.exp(-v)), x: (sx / sw + .5) * 8 / W, y: (sy / sw + .5) * 8 / W, t: 50 * Math.exp(c.x[14 * n + i]) / W });
  }
  return out;
}
function merge(all) {
  const keep = [];
  for (const a of all.sort((a, b) => b.p - a.p)) if (!keep.some(b => Math.hypot(a.x - b.x, a.y - b.y) < .55 * Math.max(a.t, b.t))) keep.push(a);
  return keep;
}
function pick(tiles) { // Ausreißer in der Größe sind meist Fehlalarme
  if (tiles.length < 3) return tiles;
  const m = tiles.map(t => t.t).sort((a, b) => a - b)[tiles.length >> 1];
  return tiles.filter(t => t.t > m * .5 && t.t < m * 2);
}
self.onmessage = async e => {
  try {
    if (!layers) await load();
    const bmp = e.data.image, sizes = e.data.sizes || [704, 352, 176]; let best = null;
    for (const turn of [0, 1, 2, 3]) {
      const bw = turn % 2 ? bmp.height : bmp.width, bh = turn % 2 ? bmp.width : bmp.height, all = [];
      let src = null;
      for (const L of sizes) { // stufenweise verkleinern, damit nichts flimmert
        const f = L / Math.max(bw, bh), w = Math.max(32, Math.round(bw * f / 8) * 8), h = Math.max(32, Math.round(bh * f / 8) * 8);
        const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true });
        g.imageSmoothingQuality = 'high';
        if (src) g.drawImage(src, 0, 0, w, h);
        else { g.translate(w / 2, h / 2); g.rotate(turn * Math.PI / 2); const [a, b] = turn % 2 ? [h, w] : [w, h]; g.drawImage(bmp, -a / 2, -b / 2, a, b); }
        src = c; all.push(...detect(g.getImageData(0, 0, w, h)));
      }
      const tiles = pick(merge(all)).filter(t => t.p > .4), score = tiles.reduce((s, t) => s + t.p * t.p, 0) * (turn ? 1 : 1.15);
      if (!best || score > best.score) best = { score, turn, tiles, ratio: bh / bw };
    }
    self.postMessage(best);
  } catch (err) { self.postMessage({ error: String(err) }); }
};

// Turns photo.jpg into two 720x780 grayscale cut-outs: eyes closed and eyes open.
// Runs entirely in the browser with the MediaPipe files in lib/. The photo is never uploaded.
import { CFG } from '../config.js';
import { clamp, lerp } from './util.js';
import { PW, PH } from './portrait.js';

const LIB = new URL('../lib/mediapipe/', import.meta.url).href;

// MediaPipe landmark numbers
const OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58,
  132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];
const EYES = [
  { upper: [33, 246, 161, 160, 159, 158, 157, 173, 133], lower: [33, 7, 163, 144, 145, 153, 154, 155, 133] },
  { upper: [263, 466, 388, 387, 386, 385, 384, 398, 362], lower: [263, 249, 390, 373, 374, 380, 381, 382, 362] },
];

const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })];
};

const loadScript = (src) =>
  new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = ok;
    s.onerror = () => fail(new Error('Could not load ' + src));
    document.head.append(s);
  });

// The big model files are stored gzipped. Unpack them here and hand MediaPipe a local link.
async function unpack(name) {
  const res = await fetch(LIB + name + '.gz');
  if (!res.ok) throw new Error('Could not load ' + name);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const type = name.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream';
  const zipped = bytes[0] === 0x1f && bytes[1] === 0x8b; // some servers unpack it on the way
  const body = zipped ? new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')) : bytes;
  return URL.createObjectURL(new Blob([await new Response(body).arrayBuffer()], { type }));
}

// Run one MediaPipe model on one image and return its result.
async function runModel(file, name, options, image, packed) {
  const links = Object.fromEntries(await Promise.all(packed.map(async (f) => [f, await unpack(f)])));
  await loadScript(LIB + file);
  const model = new window[name]({ locateFile: (f) => links[f] || LIB + f });
  model.setOptions(options);
  const result = new Promise((ok) => model.onResults(ok));
  await model.initialize();
  await model.send({ image });
  return result;
}

// Returns null when there is no photo, so the drawn sample face is used instead.
export async function loadPhoto() {
  if (!CFG.photo) return null;
  const res = await fetch(CFG.photo, { cache: 'no-cache' }).catch(() => null);
  if (!res || !res.ok) return null;
  let bitmap;
  try {
    bitmap = await createImageBitmap(await res.blob(), { imageOrientation: 'from-image' });
  } catch {
    throw new Error(`${CFG.photo} could not be read. Save it as a JPG or PNG and try again.`);
  }

  // Work on a copy no larger than 1280 px
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const W = Math.round(bitmap.width * scale),
    H = Math.round(bitmap.height * scale);
  const [src, sg] = canvas(W, H);
  sg.drawImage(bitmap, 0, 0, W, H);

  // 1. Find faces (up to 4, so couples and families work) and cut out the background
  const mesh = await runModel(
    'face_mesh.js',
    'FaceMesh',
    { maxNumFaces: 4, refineLandmarks: false, minDetectionConfidence: 0.4, selfieMode: false },
    src,
    ['face_mesh_solution_packed_assets.data', 'face_mesh_solution_simd_wasm_bin.wasm'],
  );
  const seg = await runModel('selfie_segmentation.js', 'SelfieSegmentation', { modelSelection: 0, selfieMode: false }, src, [
    'selfie_segmentation_solution_simd_wasm_bin.wasm',
  ]);
  const faces = (mesh.multiFaceLandmarks || []).map((f) => f.map((p) => [p.x * W, p.y * H]));
  if (!faces.length) console.warn('No face found: using the middle of the photo, and the eyes will not blink.');

  // 2. Frame it: put the face(s) in the upper middle, leaving room for hair and shoulders
  let cx = W / 2,
    cy = H / 2,
    k = Math.max(PW / W, PH / H);
  if (faces.length) {
    const pts = faces.flatMap((f) => OVAL.map((i) => f[i]));
    const xs = pts.map((p) => p[0]),
      ys = pts.map((p) => p[1]);
    const x0 = Math.min(...xs),
      x1 = Math.max(...xs),
      y0 = Math.min(...ys),
      y1 = Math.max(...ys);
    cx = (x0 + x1) / 2;
    cy = (y0 + y1) / 2;
    k = Math.min(350 / (y1 - y0), (faces.length > 1 ? 520 : 350) / (x1 - x0));
  }
  k *= CFG.zoom;
  const ox = PW / 2 - cx * k,
    oy = (faces.length ? 365 : PH / 2) - cy * k - CFG.moveUp;
  const place = ([x, y]) => [x * k + ox, y * k + oy];

  const [mask, mg] = canvas(PW, PH);
  mg.filter = 'blur(4px)';
  mg.drawImage(seg.segmentationMask, ox, oy, W * k, H * k);
  mg.filter = 'none';
  // pull the edge inwards a little, so no background shows around the hair
  const edge = mg.getImageData(0, 0, PW, PH);
  for (let i = 3; i < edge.data.length; i += 4) edge.data[i] = clamp((edge.data[i] / 255 - 0.6) / 0.35) * 255;
  let covered = 0;
  for (let i = 3; i < edge.data.length; i += 4) covered += edge.data[i] > 128;
  mg.putImageData(edge, 0, 0);
  if (covered < PW * PH * 0.04) {
    // no person found (a pet, for example): keep a soft oval from the middle of the photo
    mg.clearRect(0, 0, PW, PH);
    mg.filter = 'blur(14px)';
    mg.beginPath();
    mg.ellipse(PW / 2, PH / 2 - 10, 290, 345, 0, 0, Math.PI * 2);
    mg.fill();
    mg.filter = 'none';
  }
  // fade out where the photo itself ends, so there is no hard straight edge
  mg.globalCompositeOperation = 'destination-in';
  for (const [a, b, vertical] of [
    [ox, ox + W * k, false],
    [oy, oy + H * k, true],
  ]) {
    const size = vertical ? PH : PW;
    const g = vertical ? mg.createLinearGradient(0, 0, 0, PH) : mg.createLinearGradient(0, 0, PW, 0);
    const lo = Math.max(a, 0),
      hi = Math.min(b, size),
      f = 45;
    g.addColorStop(clamp(lo / size), a > -f ? 'rgba(0,0,0,0)' : '#000');
    g.addColorStop(clamp((lo + f) / size), '#000');
    g.addColorStop(clamp((hi - f) / size), '#000');
    g.addColorStop(clamp(hi / size), b < size + f ? 'rgba(0,0,0,0)' : '#000');
    mg.fillStyle = g;
    mg.fillRect(0, 0, PW, PH);
  }

  const [open, og] = canvas(PW, PH);
  og.imageSmoothingQuality = 'high';
  og.drawImage(src, ox, oy, W * k, H * k);

  // 3. Even out the light so any skin tone and any lighting uses the full range of petal colours
  const placed = faces.map((f) => f.map(place));
  balanceLight(open, og, mask, placed);

  // 4. Copy with the eyes closed
  const [closed, cg] = canvas(PW, PH);
  cg.drawImage(open, 0, 0);
  if (CFG.blink) for (const f of placed) for (const eye of EYES) closeEye(cg, f, eye);

  for (const g of [og, cg]) {
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(mask, 0, 0);
    g.globalCompositeOperation = 'source-over';
  }
  return { closed, open };
}

function balanceLight(c, g, mask, faces) {
  const img = g.getImageData(0, 0, PW, PH),
    d = img.data,
    n = PW * PH;
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) lum[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;

  // blurred copy: subtracting it brings out features (local contrast)
  const [small, bg] = canvas(PW, PH);
  bg.filter = 'blur(26px) grayscale(1)';
  bg.drawImage(c, 0, 0);
  const soft = bg.getImageData(0, 0, PW, PH).data;

  // brightness range is measured inside the face, or the whole cut-out if no face was found
  const [area, ag] = canvas(PW, PH);
  if (faces.length) {
    for (const f of faces) {
      ag.beginPath();
      OVAL.forEach((i) => ag.lineTo(...f[i]));
      ag.fill();
    }
  } else ag.drawImage(mask, 0, 0);
  const inside = ag.getImageData(0, 0, PW, PH).data;

  const vals = [];
  for (let i = 0; i < n; i++) {
    lum[i] += 0.55 * (lum[i] - soft[i * 4] / 255);
    if (inside[i * 4 + 3] > 128) vals.push(lum[i]);
  }
  vals.sort((a, b) => a - b);
  const at = (q) => vals[Math.floor(q * (vals.length - 1))] ?? q;
  const from = [Math.min(0, at(0) - 0.05), at(0.03), at(0.25), at(0.6), at(0.97), Math.max(1.05, at(1) + 0.05)];
  const to = [0, 0.13, 0.52, 0.76, 0.95, 1];
  for (let i = 0; i < n; i++) {
    let j = 0;
    while (j < 4 && lum[i] > from[j + 1]) j++;
    const v = lerp(to[j], to[j + 1], clamp((lum[i] - from[j]) / Math.max(1e-4, from[j + 1] - from[j]))) + CFG.brightness;
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = clamp(v) * 255;
    d[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

// Paint an eyelid over the eye, then a lash line along its lower edge.
function closeEye(g, face, { upper, lower }) {
  const up = upper.map((i) => face[i]),
    lo = lower.map((i) => face[i]);
  const outer = up[0],
    inner = up[up.length - 1];
  const w = Math.hypot(inner[0] - outer[0], inner[1] - outer[1]);
  const mid = [(outer[0] + inner[0]) / 2, (outer[1] + inner[1]) / 2];
  // "down" is at right angles to the eye, so tilted heads work
  let down = [-(inner[1] - outer[1]) / w, (inner[0] - outer[0]) / w];
  const chin = face[152],
    brow = face[10];
  if (down[0] * (chin[0] - brow[0]) + down[1] * (chin[1] - brow[1]) < 0) down = down.map((v) => -v);
  const along = [(outer[0] - inner[0]) / w, (outer[1] - inner[1]) / w];
  const at = (a, b) => [mid[0] + along[0] * a * w + down[0] * b * w, mid[1] + along[1] * a * w + down[1] * b * w];

  // skin tone comes from the cheek just below the eye
  const [px, py] = at(0, 0.62),
    r = Math.max(2, Math.round(w * 0.1));
  const s = g.getImageData(clamp(px - r, 0, PW - 2 * r - 1) | 0, clamp(py - r, 0, PH - 2 * r - 1) | 0, 2 * r, 2 * r).data;
  let tone = 0;
  for (let i = 0; i < s.length; i += 4) tone += s[i];
  tone = Math.max(110, tone / (s.length / 4)) * 0.97;

  g.save();
  g.filter = `blur(${w * 0.05}px)`;
  g.fillStyle = `rgb(${tone},${tone},${tone})`;
  g.beginPath();
  for (const p of [...up, ...lo.slice().reverse()])
    g.lineTo(mid[0] + (p[0] - mid[0]) * 1.3 - down[0] * w * 0.03, mid[1] + (p[1] - mid[1]) * 1.75 - down[1] * w * 0.03);
  g.fill();
  g.filter = 'none';

  g.strokeStyle = 'rgb(6,6,6)';
  g.lineCap = 'round';
  g.lineWidth = Math.max(4.5, w * 0.1);
  g.beginPath();
  g.moveTo(...at(0.56, 0.03));
  g.quadraticCurveTo(...at(0.05, 0.36), ...at(-0.48, 0.05));
  g.stroke();
  g.lineWidth = Math.max(3, w * 0.045);
  for (let i = 0; i < 5; i++) {
    const a = 0.08 + i * 0.11;
    g.beginPath();
    g.moveTo(...at(a, 0.19 - a * 0.22));
    g.lineTo(...at(a + 0.05 + i * 0.018, 0.34 - a * 0.28));
    g.stroke();
  }
  g.restore();
}

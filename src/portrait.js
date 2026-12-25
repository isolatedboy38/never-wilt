// 1) a luminance painting of the face (or your photo)  2) Poisson-disk samples of it, finer where there is detail
import { rng, clamp, lerp } from './util.js';
export const PW = 720,
  PH = 780;
export function drawFace(open) {
  const c = document.createElement('canvas');
  c.width = PW;
  c.height = PH;
  const g = c.getContext('2d', { willReadFrequently: true });
  const L = (v, a = 1) => `rgba(${(v * 255) | 0},${(v * 255) | 0},${(v * 255) | 0},${a})`;
  const blob = (x, y, rx, ry, v, a, blur, rot = 0) => {
    g.save();
    g.filter = `blur(${blur}px)`;
    g.fillStyle = L(v, a);
    g.beginPath();
    g.ellipse(x, y, rx, ry, rot, 0, 7);
    g.fill();
    g.restore();
  };
  const shape = (d, v, a = 1, blur = 0) => {
    g.save();
    if (blur) g.filter = `blur(${blur}px)`;
    g.fillStyle = L(v, a);
    g.fill(new Path2D(d));
    g.restore();
  };
  const line = (d, w, v, a = 1, blur = 0) => {
    g.save();
    if (blur) g.filter = `blur(${blur}px)`;
    g.lineCap = 'round';
    g.lineWidth = w;
    g.strokeStyle = L(v, a);
    g.stroke(new Path2D(d));
    g.restore();
  };
  g.translate(360, 330);
  g.rotate(-0.13);
  g.translate(-360, -330);
  const HAIR =
    'M392 46 C300 6 172 60 148 190 C132 280 158 330 120 410 C84 486 60 540 88 620 C104 680 84 730 92 800 L650 800 C680 720 640 690 656 610 C672 530 610 480 604 400 C600 330 622 260 584 170 C548 84 470 40 392 46 Z';
  shape(HAIR, 0.2);
  g.save();
  g.clip(new Path2D(HAIR));
  const R = rng(5);
  // locks: broad dark/light clumps, then fine strands, all falling from a side parting
  for (let i = 0; i < 150; i++) {
    const fine = i > 46,
      left = R() < 0.5,
      k = R(),
      v = R() < 0.45 ? 0.03 + R() * 0.08 : 0.26 + R() * R() * 0.42,
      wv = (R() - 0.5) * 26,
      w = fine ? 3 + R() * 5 : 12 + R() * 16;
    const d = left
      ? `M${412 - k * 10} ${50 + k * 46} C${300 - (1 - k) * 90} ${50 + k * 70} ${214 - (1 - k) * 70} ${170 + k * 50} ${206 - (1 - k) * 66} 320 S${120 + k * 96 + wv} 470 ${150 + k * 76 - (1 - k) * 62} 590 S${130 + k * 90 + wv} 720 ${116 + k * 110} 830`
      : `M${412 + k * 12} ${52 + k * 40} C${480 + (1 - k) * 50} ${60 + k * 60} ${516 + (1 - k) * 66} ${180 + k * 40} ${520 + (1 - k) * 76} 320 S${590 - k * 60 + wv} 480 ${560 + (1 - k) * 92 - k * 20} 600 S${590 - k * 90 + wv} 720 ${620 - k * 110} 830`;
    line(d, w, v, fine ? 0.7 : 0.55, fine ? 1 : 6);
  }
  g.restore();
  // neck, shoulders
  shape(
    'M286 520 C290 600 280 640 200 676 C150 700 120 740 112 800 L610 800 C600 740 566 700 520 676 C446 640 436 600 440 520 Z',
    0.62,
  );
  blob(362, 590, 92, 44, 0.26, 0.85, 16);
  blob(250, 730, 70, 34, 0.8, 0.6, 20);
  blob(480, 730, 60, 30, 0.7, 0.5, 20);
  line('M300 700 Q345 716 356 744', 5, 0.4, 0.6, 3);
  line('M424 700 Q380 716 368 744', 5, 0.4, 0.6, 3);
  shape('M112 800 C130 750 170 726 214 742 Q360 800 506 742 C560 726 592 760 610 800 Z', 0.3, 1, 2);
  // face
  const FACE =
    'M360 128 C462 128 522 200 520 318 C518 420 470 500 418 548 C388 574 334 574 304 548 C250 500 202 420 200 318 C198 200 258 128 360 128 Z';
  shape(FACE, 0.7);
  g.save();
  g.clip(new Path2D(FACE));
  blob(512, 370, 62, 210, 0.3, 0.9, 24);
  blob(478, 470, 40, 60, 0.42, 0.7, 20);
  blob(212, 370, 26, 170, 0.5, 0.7, 18);
  blob(360, 128, 170, 44, 0.42, 0.75, 20);
  blob(350, 214, 86, 38, 0.93, 0.75, 20);
  blob(262, 396, 44, 34, 0.92, 0.85, 16);
  blob(446, 396, 36, 30, 0.84, 0.75, 16);
  blob(276, 424, 40, 20, 0.6, 0.35, 14);
  blob(360, 532, 34, 16, 0.88, 0.7, 10);
  blob(360, 566, 90, 18, 0.4, 0.6, 14);
  blob(286, 304, 48, 24, 0.5, 0.5, 12);
  blob(436, 304, 46, 24, 0.46, 0.55, 12);
  g.restore();
  // hair framing the forehead
  shape('M424 92 C392 150 300 170 238 236 C214 268 214 340 204 410 C178 350 160 230 214 150 C266 84 360 70 424 92 Z', 0.15, 1, 3);
  shape('M404 88 C430 150 484 180 506 254 C516 300 514 350 520 412 C556 330 552 214 500 146 C468 100 430 84 404 88 Z', 0.1, 1, 3);
  for (const [d, v] of [
    ['M418 92 C380 158 290 176 236 246 C214 290 216 350 206 420', 0.5],
    ['M418 90 C350 130 250 160 212 250', 0.38],
    ['M410 92 C440 156 494 190 512 270 C520 320 516 370 524 420', 0.36],
  ])
    line(d, 7, v, 0.8, 2);
  // locks falling in front of the shoulders
  for (let i = 0; i < 16; i++) {
    const k = R(),
      v = R() < 0.6 ? 0.04 + R() * 0.13 : 0.28 + R() * 0.16;
    line(
      `M${508 + k * 20} 390 C${496 + k * 50} 480 ${440 + k * 110} 560 ${470 + k * 110} 660 S${440 + k * 110} 760 ${470 + k * 90} 830`,
      5 + R() * 12,
      v,
      0.85,
      2,
    );
    line(
      `M${206 - k * 16} 400 C${214 - k * 50} 480 ${236 - k * 100} 540 ${206 - k * 90} 640 S${220 - k * 100} 740 ${180 - k * 80} 830`,
      5 + R() * 12,
      v,
      0.85,
      2,
    );
  }
  // nose
  line('M386 296 C392 340 400 384 402 412', 17, 0.42, 0.75, 7);
  blob(384, 436, 34, 9, 0.45, 0.7, 6);
  blob(362, 352, 9, 50, 0.96, 0.7, 7);
  blob(361, 412, 17, 12, 0.97, 0.8, 6);
  line('M330 420 C334 434 346 434 352 430 Q362 438 372 430 C380 434 390 432 394 420', 5, 0.32, 0.85, 1.5);
  blob(343, 429, 7, 3.5, 0.1, 0.9, 1);
  blob(381, 429, 7, 3.5, 0.1, 0.9, 1);
  // brows
  shape('M230 268 C252 242 290 238 328 254 L327 264 C292 254 258 256 230 268 Z', 0.03);
  shape('M492 268 C470 242 432 238 396 254 L397 264 C430 254 464 256 492 268 Z', 0.03);
  // lips
  shape('M294 480 C318 468 344 460 361 467 C378 460 404 468 430 478 C408 520 384 530 361 530 C338 530 314 520 294 480 Z', 0.4);
  shape('M308 482 C334 477 390 477 416 481 C396 503 330 503 308 482 Z', 0.98);
  line('M292 478 C330 480 392 480 432 476', 3.5, 0.1, 0.9);
  line('M314 488 C338 507 386 507 410 487', 3, 0.2, 0.8);
  blob(360, 517, 26, 5, 0.62, 0.8, 3);
  line('M284 468 Q280 478 288 488', 5, 0.42, 0.7, 3);
  line('M440 466 Q444 476 436 486', 5, 0.38, 0.7, 3);
  // eyes
  for (const [x, s] of [
    [283, -1],
    [439, 1],
  ]) {
    const X = (d) => x + s * d;
    if (open) {
      const E = `M${X(-36)} 324 C${X(-18)} 303 ${X(16)} 299 ${X(40)} 314 C${X(22)} 336 ${X(-14)} 338 ${X(-36)} 324 Z`;
      shape(E, 0.97);
      g.save();
      g.clip(new Path2D(E));
      blob(x + 3, 318, 17.5, 17.5, 0.16, 1, 0.6);
      blob(x + 3, 318, 9.5, 9.5, 0.01, 1, 0.5);
      g.restore();
      blob(x - 3, 312, 4.6, 4.6, 1, 1, 0.5);
      line(`M${X(-37)} 325 C${X(-18)} 300 ${X(16)} 296 ${X(42)} 313 L${X(56)} 302`, 9, 0.02);
      line(`M${X(-26)} 334 C${X(-8)} 343 ${X(20)} 341 ${X(38)} 319`, 2.5, 0.25, 0.8);
      line(`M${X(-30)} 302 C${X(-10)} 286 ${X(20)} 283 ${X(46)} 297`, 4.5, 0.36, 0.8, 1.5);
    } else {
      blob(x, 308, 36, 15, 0.74, 0.8, 7);
      line(`M${X(-36)} 320 C${X(-18)} 338 ${X(20)} 338 ${X(42)} 318`, 8, 0.02);
      for (let i = 0; i < 6; i++) {
        const u = -6 + i * 10;
        line(`M${X(u)} ${334 - Math.max(0, u - 14) * 0.45} l${s * (3 + i * 2.1)} ${12 - i * 1.1}`, 3.2, 0.04);
      }
      line(`M${X(-28)} 296 C${X(-8)} 284 ${X(20)} 284 ${X(40)} 298`, 4, 0.42, 0.6, 2);
    }
  }
  return c;
}
// luminance -> flower colours. Works the same on a painted face or a photo.
const RAMP = [
  [0, '#1a1040'],
  [0.09, '#2536a0'],
  [0.2, '#5230b4'],
  [0.3, '#8c2a9c'],
  [0.4, '#c62463'],
  [0.52, '#ee4c7c'],
  [0.64, '#f98a86'],
  [0.74, '#f8ac5e'],
  [0.85, '#ffc3ac'],
  [1, '#fff3e2'],
].map(([t, h]) => [t, [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)]);
export function ramp(v) {
  v = clamp(v);
  let i = 0;
  while (i < RAMP.length - 2 && v > RAMP[i + 1][0]) i++;
  const [a, A] = RAMP[i],
    [b, B] = RAMP[i + 1],
    k = clamp((v - a) / (b - a));
  return [0, 1, 2].map((j) => lerp(A[j], B[j], k));
}
export function samplePetals(cvA, cvB) {
  const read = (c) => c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, PW, PH).data;
  const A = read(cvA),
    B = read(cvB),
    R = rng(21);
  const lum = (D, x, y) => {
    const i = (clamp(y | 0, 0, PH - 1) * PW + clamp(x | 0, 0, PW - 1)) * 4;
    return (D[i] * 0.3 + D[i + 1] * 0.59 + D[i + 2] * 0.11) / 255;
  };
  const al = (x, y) => A[((y | 0) * PW + (x | 0)) * 4 + 3] / 255;
  const detail = new Float32Array(PW * PH); // strongest local contrast in either image
  for (let y = 4; y < PH - 4; y += 2)
    for (let x = 4; x < PW - 4; x += 2) {
      let e = 0;
      for (const D of [A, B])
        e = Math.max(e, Math.abs(lum(D, x + 4, y) - lum(D, x - 4, y)) + Math.abs(lum(D, x, y + 4) - lum(D, x, y - 4)));
      detail[y * PW + x] = detail[y * PW + x + 1] = detail[(y + 1) * PW + x] = detail[(y + 1) * PW + x + 1] = e;
    }
  const G = 4,
    gw = Math.ceil(PW / G),
    grid = Array.from({ length: gw * Math.ceil(PH / G) }, () => null),
    out = [];
  for (let n = 0; n < 420000; n++) {
    const x = R() * PW,
      y = R() * PH;
    if (al(x, y) < 0.15 + R() * 0.7) continue; // soft edges fray into loose petals
    if (y > 690 && R() < (y - 690) / 85) continue; // frays into loose petals at the bottom
    const r = lerp(6.2, 3.2, clamp(detail[(y | 0) * PW + (x | 0)] * 2.6)),
      cx = (x / G) | 0,
      cy = (y / G) | 0;
    let ok = true;
    for (let j = -2; j <= 2 && ok; j++)
      for (let i = -2; i <= 2; i++) {
        const q = grid[(cy + j) * gw + cx + i];
        if (q && (q.x - x) ** 2 + (q.y - y) ** 2 < ((r + q.r) / 2) ** 2) {
          ok = false;
          break;
        }
      }
    if (!ok) continue;
    const j = (R() - 0.5) * 0.13,
      p = { x, y, r, a: ramp(lum(A, x, y) + j), b: ramp(lum(B, x, y) + j) };
    grid[cy * gw + cx] = p;
    out.push(p);
  }
  return out;
}

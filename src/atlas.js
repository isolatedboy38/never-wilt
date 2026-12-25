// Every sprite in the film, painted once with Canvas 2D into a 4x4 atlas.
import { rng } from './util.js';
export const CELL = {
  daisy: 0,
  rose: 1,
  tulip: 2,
  lily: 3,
  cosmos: 4,
  blue: 5,
  cluster: 6,
  redrose: 7,
  grass: 8,
  wingBlue: 9,
  wingPink: 10,
  wingGold: 11,
  wingMint: 12,
  wingWhite: 13,
  dot: 14,
  peony: 15,
};
export function buildAtlas(C = 1024) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = C * 4;
  const g = cv.getContext('2d');
  const R = rng(7);
  const cell = (i, fn) => {
    g.save();
    g.beginPath();
    g.rect((i % 4) * C, (i >> 2) * C, C, C);
    g.clip();
    g.translate((i % 4) * C + C / 2, (i >> 2) * C + C / 2);
    g.scale(C / 200, C / 200);
    fn();
    g.restore();
  };
  // one petal pointing up from the origin: length L, half-width W, notch at the tip
  const path = (L, W, tip = 0, wob = 0) => {
    const p = new Path2D();
    p.moveTo(0, 0);
    p.bezierCurveTo(-W * 0.5, -L * 0.12, -W * 1.25, -L * 0.55, -W * (0.72 + wob), -L * 0.86);
    p.bezierCurveTo(-W * 0.5, -L * 1.03, -W * 0.18, -L * 1.03, 0, -L * (1 - tip));
    p.bezierCurveTo(W * 0.18, -L * 1.03, W * 0.5, -L * 1.03, W * (0.72 - wob), -L * 0.86);
    p.bezierCurveTo(W * 1.25, -L * 0.55, W * 0.5, -L * 0.12, 0, 0);
    return p;
  };
  const petal = (rot, L, W, [base, mid, edge, vein], o = {}) => {
    g.save();
    g.translate(o.x || 0, o.y || 0);
    g.rotate(rot);
    const p = o.path || path(L, W, o.tip ?? 0.04, (R() - 0.5) * 0.18);
    g.shadowColor = o.shadow || 'rgba(20,0,30,.55)';
    g.shadowBlur = C * 0.02;
    const gr = g.createLinearGradient(0, 0, 0, -L);
    gr.addColorStop(0, base);
    gr.addColorStop(0.45, mid);
    gr.addColorStop(1, edge);
    g.fillStyle = gr;
    g.fill(p);
    g.shadowBlur = 0;
    g.clip(p);
    // veins fan from the base
    g.strokeStyle = vein;
    g.lineWidth = 0.55;
    for (let i = -5; i <= 5; i++) {
      g.globalAlpha = 0.28 + R() * 0.2;
      g.beginPath();
      g.moveTo(i * W * 0.03, -2);
      g.quadraticCurveTo(i * W * 0.2, -L * 0.5, i * W * 0.17, -L * (1 - Math.abs(i) * 0.03));
      g.stroke();
    }
    // soft fold down one side, light on the other
    const s = g.createLinearGradient(-W, 0, W, 0);
    s.addColorStop(0, 'rgba(255,255,255,.34)');
    s.addColorStop(0.42, 'rgba(255,255,255,0)');
    s.addColorStop(0.6, 'rgba(40,0,50,0)');
    s.addColorStop(1, 'rgba(40,0,50,.32)');
    g.globalAlpha = 1;
    g.fillStyle = s;
    g.fillRect(-W * 2, -L * 1.2, W * 4, L * 1.4);
    g.save();
    g.filter = `blur(${C * 0.012}px)`;
    g.strokeStyle = edge;
    g.globalAlpha = 0.95;
    g.lineWidth = 7;
    g.stroke(p);
    g.restore();
    g.strokeStyle = 'rgba(255,250,240,.5)';
    g.lineWidth = 0.9;
    g.stroke(p);
    g.restore();
  };
  const center = (r, a, b, n = 90) => {
    const gr = g.createRadialGradient(-r * 0.2, -r * 0.2, 0, 0, 0, r);
    gr.addColorStop(0, a);
    gr.addColorStop(1, b);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, r, 0, 7);
    g.fill();
    for (let i = 0; i < n; i++) {
      const q = r * Math.sqrt(i / n),
        th = i * 2.39996;
      g.fillStyle = i % 3 ? 'rgba(255,236,150,.85)' : 'rgba(150,70,0,.55)';
      g.beginPath();
      g.arc(q * Math.cos(th), q * Math.sin(th), r * 0.055, 0, 7);
      g.fill();
    }
  };
  const ring = (n, L, W, c, o = {}) => {
    for (let i = 0; i < n; i++)
      petal((i / n) * Math.PI * 2 + (o.off || 0) + (R() - 0.5) * (o.jit ?? 0.1), L * (0.94 + R() * 0.1), W, c, o);
  };
  const rose = (pal) => {
    // big soft outer petals, then tighter and darker toward a spiral heart
    const cup = (rot, r, w, k) => {
      g.save();
      g.rotate(rot);
      const p = new Path2D();
      r *= 0.93 + R() * 0.12;
      w *= 0.92 + R() * 0.2;
      p.moveTo(-w * 0.55, r * 0.25);
      p.bezierCurveTo(-w * 1.25, -r * 0.25, -w * 0.95, -r * 1.02, -w * 0.25, -r * 0.98);
      p.bezierCurveTo(0, -r * 0.93, w * 0.1, -r * 1.06, w * 0.45, -r * 0.96);
      p.bezierCurveTo(w * 1.1, -r * 0.8, w * 1.15, -r * 0.2, w * 0.55, r * 0.25);
      p.closePath();
      g.shadowColor = pal[4];
      g.shadowBlur = C * 0.026;
      g.shadowOffsetY = -C * 0.004;
      const gr = g.createRadialGradient(0, r * 0.1, r * 0.12, 0, 0, r * 1.08);
      gr.addColorStop(0, pal[0]);
      gr.addColorStop(0.5, pal[1]);
      gr.addColorStop(0.86, pal[2]);
      gr.addColorStop(1, pal[3]);
      g.fillStyle = gr;
      g.fill(p);
      g.shadowBlur = 0;
      g.shadowOffsetY = 0;
      g.clip(p);
      g.strokeStyle = pal[3];
      g.lineWidth = 0.4;
      for (let i = -6; i <= 6; i++) {
        g.globalAlpha = 0.22;
        g.beginPath();
        g.moveTo(i * w * 0.05, 0);
        g.quadraticCurveTo(i * w * 0.16, -r * 0.5, i * w * 0.15, -r);
        g.stroke();
      }
      g.save();
      g.filter = `blur(${C * 0.014}px)`;
      g.globalAlpha = 0.9;
      g.lineWidth = 8;
      g.stroke(p);
      g.restore();
      g.globalAlpha = 0.6;
      g.lineWidth = 0.9;
      g.stroke(p);
      g.restore();
    };
    let a = 0.3;
    for (let i = 0; i < 6; i++, a += Math.PI / 3) cup(a, 92, 50, 0);
    a += 0.5;
    for (let i = 0; i < 5; i++, a += Math.PI * 0.4) cup(a, 74, 43, 0);
    a += 0.5;
    for (let i = 0; i < 5; i++, a += Math.PI * 0.4) cup(a, 57, 35, 0);
    a += 0.6;
    for (let i = 0; i < 4; i++, a += Math.PI * 0.5) cup(a, 41, 28, 0);
    a += 0.5;
    for (let i = 0; i < 3; i++, a += Math.PI * 0.667) cup(a, 27, 20, 0);
    g.lineCap = 'round';
    for (let k = 0; k < 2; k++) {
      g.strokeStyle = k ? pal[3] : pal[4];
      g.lineWidth = k ? 1.3 : 4.5;
      g.beginPath();
      for (let i = 0; i < 90; i++) {
        const th = i * 0.13,
          r = 1.5 + i * 0.155;
        g.lineTo(r * Math.cos(th), r * Math.sin(th) * 0.92);
      }
      g.stroke();
    }
  };
  cell(CELL.daisy, () => {
    const c = ['#d9a0c4', '#ffeef0', '#ffffff', '#e0b8d0'];
    ring(17, 92, 12.5, c, { tip: 0.03 });
    ring(15, 82, 11.5, c, { off: 0.2 });
    center(21, '#ffd84d', '#e07a10', 150);
  });
  cell(CELL.rose, () => rose(['#c4500a', '#f2931f', '#ffc061', '#fff0c0', 'rgba(130,40,0,.75)']));
  cell(CELL.redrose, () => rose(['#6d0424', '#c91548', '#f34a78', '#ffc0d0', 'rgba(60,0,25,.8)']));
  cell(CELL.peony, () => rose(['#b03a78', '#f07fb0', '#ffb6d2', '#fff0f6', 'rgba(120,20,80,.65)']));
  cell(CELL.tulip, () => {
    const c = ['#8f0d45', '#ee2f70', '#ff9fb8', '#ffd4de'];
    for (const [r, x, L, W] of [
      [-0.42, -8, 118, 30],
      [0.42, 8, 118, 30],
      [-0.16, -6, 126, 31],
      [0.2, 7, 122, 31],
      [0, 0, 112, 35],
    ])
      petal(r, L, W, c, { x, y: 62, tip: -0.03 });
  });
  cell(CELL.lily, () => {
    const c = ['#ffd9a0', '#ff79b4', '#ffe3ee', '#d53a86'];
    ring(3, 96, 27, c, { tip: -0.06, jit: 0.05 });
    ring(3, 94, 25, c, { tip: -0.06, off: Math.PI / 3, jit: 0.05 });
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + 0.4;
      g.strokeStyle = '#ffe9b8';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(12 * Math.cos(a + 0.4), 12 * Math.sin(a + 0.4), 33 * Math.cos(a), 33 * Math.sin(a));
      g.stroke();
      g.fillStyle = '#a1420a';
      g.beginPath();
      g.ellipse(33 * Math.cos(a), 33 * Math.sin(a), 5, 2.4, a + 1.5, 0, 7);
      g.fill();
    }
  });
  cell(CELL.cosmos, () => {
    ring(8, 93, 30, ['#4b0c8a', '#9a35e0', '#dca2ff', '#f0d0ff'], { tip: 0.09 });
    center(17, '#ffe066', '#e58a00', 90);
  });
  cell(CELL.blue, () => {
    ring(5, 90, 41, ['#1b2fb8', '#2f6cf2', '#8fc4ff', '#cfe6ff'], { tip: 0.07, jit: 0.03 });
    for (let i = 0; i < 10; i++) {
      g.save();
      g.rotate((i * Math.PI) / 5);
      g.fillStyle = 'rgba(255,255,255,.9)';
      g.beginPath();
      g.ellipse(0, -20, 2.2, 9, 0, 0, 7);
      g.fill();
      g.restore();
    }
    center(12, '#ffe98a', '#f0a000', 40);
  });
  cell(CELL.cluster, () => {
    for (let i = 0; i < 46; i++) {
      const q = 80 * Math.sqrt(1 - i / 46),
        th = i * 2.39996;
      g.save();
      g.translate(q * Math.cos(th), q * Math.sin(th) * 0.9);
      g.scale(0.21, 0.21);
      g.rotate(R() * 6);
      ring(5, 92, 42, ['#dcc6d8', '#fff2ea', '#ffffff', '#d8c0d0'], { tip: 0.05 });
      g.fillStyle = '#ffd766';
      g.beginPath();
      g.arc(0, 0, 13, 0, 7);
      g.fill();
      g.restore();
    }
  });
  cell(CELL.grass, () => {
    for (let i = 0; i < 30; i++) {
      const x = (R() - 0.5) * 150,
        h = 90 + R() * 95,
        b = (R() - 0.5) * 70;
      const gr = g.createLinearGradient(0, 98, 0, 98 - h);
      gr.addColorStop(0, 'rgba(2,14,8,1)');
      gr.addColorStop(0.6, '#0d4a2a');
      gr.addColorStop(1, '#3fa765');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(x - 3.2, 98);
      g.quadraticCurveTo(x + b * 0.2, 98 - h * 0.6, x + b, 98 - h);
      g.quadraticCurveTo(x + b * 0.2 + 4, 98 - h * 0.55, x + 3.2, 98);
      g.fill();
    }
  });
  // right wing only: the body edge sits on the cell's left side, so it can hinge
  const wing = (cIn, cMid, rim, dark) => {
    g.translate(-97, 0);
    const up = new Path2D();
    up.moveTo(3, 4);
    up.bezierCurveTo(18, -52, 82, -98, 158, -86);
    up.bezierCurveTo(190, -80, 176, -50, 166, -34);
    up.bezierCurveTo(156, -14, 122, 10, 74, 14);
    up.bezierCurveTo(40, 16, 14, 12, 3, 4);
    const lo = new Path2D();
    lo.moveTo(3, 6);
    lo.bezierCurveTo(44, 8, 104, 6, 128, 30);
    lo.bezierCurveTo(142, 48, 124, 62, 112, 68);
    lo.bezierCurveTo(108, 84, 92, 97, 78, 84);
    lo.bezierCurveTo(48, 84, 18, 52, 3, 6);
    for (const [p, tips, m] of [
      [
        lo,
        [
          [122, 34],
          [116, 64],
          [92, 86],
          [72, 78],
          [46, 66],
        ],
        [44, 34],
      ],
      [
        up,
        [
          [158, -82],
          [172, -56],
          [160, -28],
          [126, -4],
          [92, 8],
          [112, -82],
        ],
        [66, -28],
      ],
    ]) {
      g.save();
      g.shadowColor = rim;
      g.shadowBlur = C * 0.035;
      g.fillStyle = dark;
      g.fill(p);
      g.shadowBlur = 0;
      g.save();
      g.clip(p);
      const gr = g.createRadialGradient(8, 0, 4, 20, 0, 165);
      gr.addColorStop(0, cIn);
      gr.addColorStop(0.5, cMid);
      gr.addColorStop(0.92, dark);
      g.fillStyle = gr;
      g.fillRect(-10, -110, 220, 220);
      g.strokeStyle = rim;
      for (const [x, y] of tips) {
        g.lineWidth = 1.7;
        g.globalAlpha = 0.85;
        g.beginPath();
        g.moveTo(4, 3);
        g.quadraticCurveTo(m[0], m[1], x, y);
        g.stroke();
        g.lineWidth = 0.8;
        for (const s of [-1, 1]) {
          g.beginPath();
          g.moveTo(m[0] * 0.6 + x * 0.4, m[1] * 0.6 + y * 0.4);
          g.lineTo(x + s * 9, y + s * 13);
          g.stroke();
        }
      }
      g.globalAlpha = 0.9;
      g.fillStyle = '#fff';
      for (const [x, y] of tips) {
        g.beginPath();
        g.arc(x * 0.94, y * 0.94, 2.1, 0, 7);
        g.fill();
      }
      g.restore();
      g.strokeStyle = rim;
      g.lineWidth = 3;
      g.stroke(p);
      g.restore();
    }
    g.fillStyle = rim;
    g.beginPath();
    g.ellipse(0, 8, 5, 30, 0, 0, 7);
    g.fill();
    g.strokeStyle = rim;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(1, -20);
    g.quadraticCurveTo(8, -46, 24, -56);
    g.stroke();
  };
  cell(CELL.wingBlue, () => wing('#59b8ff', '#1668ff', '#ffd257', '#0a1c78'));
  cell(CELL.wingPink, () => wing('#ff8fbb', '#f42c80', '#ffb0d0', '#7a0640'));
  cell(CELL.wingGold, () => wing('#ffd25e', '#ff9e10', '#ffe98c', '#8a3c00'));
  cell(CELL.wingMint, () => wing('#7df5cf', '#12b98e', '#a6ffe4', '#04584c'));
  cell(CELL.wingWhite, () => wing('#efe8ff', '#cfc2f5', '#ffffff', '#8f86c0'));
  cell(CELL.dot, () => {
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 96);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.12, 'rgba(255,255,255,.8)');
    gr.addColorStop(0.35, 'rgba(255,255,255,.18)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(-100, -100, 200, 200);
  });
  return cv;
}

// Caption, code editor and end line, drawn over the 3D frame with Canvas 2D.
import { clamp, smooth, outCubic } from './util.js';
const TOK = /(\/\/.*)|("[^"]*")|\b(const|new|let)\b|\b(\d+\.?\d*)\b|([A-Za-z_]\w*)(?=\()|([\s\S])/g;
const tokens = (s) => {
  const o = [];
  for (const m of s.matchAll(TOK))
    for (const ch of m[0])
      o.push([
        ch,
        m[1] ? '#7d8094' : m[2] ? '#ffd58a' : m[3] ? '#ff8fbe' : m[4] ? '#ffc58f' : m[5] ? '#9fd0ff' : '#e9e6f5',
        !!m[1],
      ]);
  return o;
};
// split by whole letters, so Hindi, emoji etc. animate correctly
const letters = (s) => (Intl.Segmenter ? [...new Intl.Segmenter().segment(s)].map((x) => x.segment) : [...s]);
// shrink long text until it fits the frame
const fit = (size, width) => Math.min(size, (size * 650) / width);
export function makeOverlay(CFG) {
  const caption = [
    [
      [CFG.line1, 0],
      [CFG.boldText, 1],
    ],
    [[CFG.line2, 0]],
  ];
  const lines = CFG.code.map(tokens),
    total = lines.reduce((a, l) => a + l.length, 0),
    X = 20,
    Y = 914,
    W = 680,
    H = 326;
  return (g, t) => {
    // gradient so text always reads
    let gr = g.createLinearGradient(0, 660, 0, 910);
    gr.addColorStop(0, 'rgba(5,3,16,0)');
    gr.addColorStop(0.62, 'rgba(5,3,16,.62)');
    gr.addColorStop(1, 'rgba(5,3,16,1)');
    g.fillStyle = gr;
    g.fillRect(0, 660, 720, 250);
    g.fillStyle = '#050310';
    g.fillRect(0, 909, 720, 371);
    g.textBaseline = 'alphabetic';
    g.shadowColor = 'rgba(0,0,0,.8)';
    g.shadowBlur = 12;
    const out = 1 - smooth((t - CFG.endText + 0.7) / 0.5);
    if (out > 0)
      caption.forEach((parts, i) => {
        g.globalAlpha = out;
        let size = 27;
        const f = (b) => `${b ? 700 : 500} ${size}px Poppins, sans-serif`;
        const measure = () =>
          parts.reduce((w, [s, b]) => {
            g.font = f(b);
            return w + g.measureText(s).width;
          }, 0);
        size = fit(size, measure());
        const w = measure();
        let x = 360 - w / 2;
        for (const [s, b] of parts) {
          g.font = f(b);
          g.fillStyle = b ? '#ffd9e8' : '#fff';
          g.fillText(s, x, 824 + i * 39);
          x += g.measureText(s).width;
        }
      });
    if (t > CFG.endText) {
      const font = (px) => `italic 600 ${px}px "Cormorant Garamond", serif`;
      g.font = font(46);
      g.font = font(fit(46, g.measureText(CFG.endLine).width));
      let x = 360 - g.measureText(CFG.endLine).width / 2;
      g.shadowColor = 'rgba(255,170,200,.9)';
      g.shadowBlur = 16;
      letters(CFG.endLine).forEach((ch, i) => {
        const k = outCubic((t - CFG.endText - i * 0.045) / 0.55);
        g.globalAlpha = k;
        g.fillStyle = '#fff3ea';
        g.fillText(ch, x, 846 + (1 - k) * 12);
        x += g.measureText(ch).width;
      });
    }
    g.globalAlpha = 1;
    g.shadowBlur = 0;
    // editor
    g.fillStyle = '#0c0b1c';
    g.strokeStyle = 'rgba(255,190,220,.16)';
    g.lineWidth = 1;
    g.beginPath();
    g.roundRect(X, Y, W, H, 14);
    g.fill();
    g.stroke();
    ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(X + 20 + i * 18, Y + 20, 5.5, 0, 7);
      g.fill();
    });
    g.font = '400 16px "JetBrains Mono"';
    g.fillStyle = '#a9a6bd';
    g.fillText(CFG.fileName, X + 78, Y + 26);
    if (CFG.handle) {
      g.textAlign = 'right';
      g.fillStyle = '#ffb3d1';
      g.fillText(CFG.handle, X + W - 16, Y + 26);
      g.textAlign = 'left';
    }
    g.fillStyle = 'rgba(255,255,255,.07)';
    g.fillRect(X, Y + 40, W, 1);
    // typing: finishes just before the last beat; scroll is a pure function of t
    const n = Math.floor(clamp((t + 0.25) / (CFG.duration - 1.6)) * total),
      LH = 28,
      vis = 8;
    let left = n,
      cl = 0;
    while (cl < lines.length - 1 && left > lines[cl].length) left -= lines[cl++].length;
    const speed = total / (CFG.duration - 1.6);
    const into = left / speed;
    const scr = Math.max(0, cl - vis) + (cl >= vis ? smooth(into / 0.25) : 0);
    g.save();
    g.beginPath();
    g.rect(X, Y + 42, W, H - 74);
    g.clip();
    const cw = ((g.font = '400 17.5px "JetBrains Mono"'), g.measureText('m').width);
    let rem = n;
    lines.forEach((l, i) => {
      const y = Y + 68 + (i - scr) * LH,
        show = Math.min(l.length, rem);
      rem -= show;
      if (i > cl || y < Y + 20) return;
      g.font = '400 14px "JetBrains Mono"';
      g.fillStyle = '#5a5873';
      g.textAlign = 'right';
      g.fillText(i + 1, X + 38, y);
      g.textAlign = 'left';
      for (let j = 0; j < show; j++) {
        const [ch, c, it] = l[j];
        g.font = `${it ? 'italic ' : ''}400 17.5px "JetBrains Mono"`;
        g.fillStyle = c;
        g.fillText(ch, X + 54 + j * cw, y);
      }
      if (i === cl && (n < total || (t * 1.6) % 1 < 0.55)) {
        g.fillStyle = '#ffa8cb';
        g.fillRect(X + 55 + show * cw, y - 15, cw, 20);
      }
    });
    g.restore();
    g.font = '400 13px "JetBrains Mono"';
    g.fillStyle = '#4fe0a0';
    g.beginPath();
    g.arc(X + 20, Y + H - 18, 4, 0, 7);
    g.fill();
    g.fillStyle = '#77748d';
    g.fillText(`live   JavaScript   Ln ${cl + 1}, Col ${left + 1}`, X + 32, Y + H - 13);
    if (CFG.handle) {
      g.font = 'italic 600 20px "Cormorant Garamond"';
      g.fillStyle = 'rgba(255,240,230,.6)';
      g.textAlign = 'right';
      g.fillText(CFG.handle, 700, 40);
      g.textAlign = 'left';
    }
  };
}

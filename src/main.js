import * as THREE from '../lib/three.module.min.js';
import { CFG } from '../config.js';
import { clamp, lerp, smooth, outCubic, rng, keys } from './util.js';
import { buildAtlas, CELL } from './atlas.js';
import { drawFace, samplePetals, PW, PH } from './portrait.js';
import { makeOverlay } from './overlay.js';
import { loadPhoto } from './photo.js';

const FONTS = [
  ['Poppins', 'poppins-latin-500-normal', { weight: 500 }],
  ['Poppins', 'poppins-latin-700-normal', { weight: 700 }],
  ['Cormorant Garamond', 'cormorant-garamond-latin-600-italic', { weight: 600, style: 'italic' }],
  ['JetBrains Mono', 'jetbrains-mono-latin-400-normal', { weight: 400 }],
  ['JetBrains Mono', 'jetbrains-mono-latin-400-italic', { weight: 400, style: 'italic' }],
];

const S = CFG.width / 720,
  VW = CFG.width,
  VH = Math.round((934 * S) / 2) * 2,
  FOV = 50,
  TAN = Math.tan((FOV * Math.PI) / 360),
  D = 10,
  PX = (2 * D * TAN) / 934; // PX: world units per layout pixel at portrait depth
const T = CFG,
  BEAT = 60 / CFG.bpm;

export async function init(out) {
  await Promise.all(
    FONTS.map(async ([name, file, style]) => {
      const font = new FontFace(name, `url(assets/${file}.woff2)`, style);
      await font.load();
      document.fonts.add(font);
    }),
  );
  out.width = CFG.width;
  out.height = CFG.height;
  const ctx = out.getContext('2d', { alpha: false });
  const gl = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  gl.setSize(VW, VH, false);
  gl.autoClear = false;
  gl.outputColorSpace = THREE.LinearSRGBColorSpace;
  const cam = new THREE.PerspectiveCamera(FOV, VW / VH, 0.1, 200);
  cam.rotation.order = 'YXZ';
  const scene = new THREE.Scene(),
    R = rng(99);

  // ---------- sky + ground ----------
  const uT = { value: 0 },
    uPort = { value: 0 };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(150, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uPort },
      vertexShader:
        'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader:
        'varying vec3 d; uniform float uPort; void main(){ float h = normalize(d).y; vec3 c = mix(vec3(.10,.05,.17), vec3(.012,.012,.06), smoothstep(-.02,.45,h)); c = mix(c, vec3(.014,.01,.055), uPort); gl_FragColor = vec4(c,1.); }',
    }),
  );
  sky.renderOrder = 0;
  scene.add(sky);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 260).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uPort },
      vertexShader:
        'varying vec3 w; void main(){ w = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 w; uniform float uPort; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ float d = length(w-cameraPosition); float k = n(w.xz*vec2(9.,3.))*.6 + n(w.xz*1.3)*.4; vec3 c = mix(vec3(.006,.03,.018), vec3(.025,.10,.05), k); c = mix(c, vec3(.10,.05,.17), smoothstep(18.,48.,d));
      gl_FragColor = vec4(c, 1.-uPort); }`,
    }),
  );
  ground.renderOrder = 1;
  scene.add(ground);

  // ---------- one instanced quad draws every flower, wing, star and grass tuft ----------
  const atlas = new THREE.CanvasTexture(buildAtlas(CFG.width >= 1080 ? 1024 : 512));
  atlas.premultiplyAlpha = true;
  atlas.colorSpace = THREE.NoColorSpace;
  atlas.generateMipmaps = true;
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.anisotropy = 4;
  const MAX = 26000,
    geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const STR = 17,
    raw = new Float32Array(MAX * STR),
    buf = new THREE.InstancedInterleavedBuffer(new Float32Array(MAX * STR), STR).setUsage(THREE.DynamicDrawUsage);
  [
    ['iP', 3, 0],
    ['iR', 3, 3],
    ['iU', 3, 6],
    ['iC', 4, 9],
    ['iF', 4, 13],
  ].forEach(([n, s, o]) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, s, o)));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { map: { value: atlas }, uPort },
    vertexShader: `attribute vec3 iP,iR,iU; attribute vec4 iC,iF; varying vec2 u; varying vec4 c,f; varying float fog,up;
      void main(){ vec2 q = position.xy; vec4 v = viewMatrix*vec4(iP + iR*q.x + iU*q.y, 1.); float cell = iF.x; vec2 o = vec2(mod(cell,4.), 3.-floor(cell/4.)); u = (o + .5 + q*.492)/4.; c = iC; f = iF; fog = smoothstep(5.,34.,-v.z); up = q.y; gl_Position = projectionMatrix*v; }`,
    // iC = tint rgb + tint amount, iF = cell, brightness, alpha, additive
    fragmentShader: `uniform sampler2D map; uniform float uPort; varying vec2 u; varying vec4 c,f; varying float fog,up;
      void main(){ vec4 t = texture2D(map,u,-.4); if(t.a<.01) discard; float l = dot(t.rgb,vec3(.35,.5,.15)); vec3 bs = t.rgb/t.a; float dim = max(0.,1.-f.y)*(1.-c.a); bs = pow(bs, vec3(1.+dim*2.4))*(1.-dim*.35); bs = mix(bs, bs*bs*(3.-2.*bs), .55*(1.-c.a)); vec2 lc = fract(u*4.)*2.-1.; if(f.w<.05) bs *= mix(1., .88+.34*exp(-dot(lc,lc)*3.0), 1.-c.a);
        vec3 k = mix(bs*t.a, c.rgb*(l*.95+.28*t.a), c.a)*max(f.y, 1.-c.a); if(f.w<.05){ float g = 1.-uPort; k *= mix(vec3(1.), mix(vec3(.42,.30,.55), vec3(1.12,1.08,1.04), smoothstep(-1.,.55,up)), g*(1.-c.a)); k *= mix(vec3(1.), vec3(.52,.38,.60), fog*g); } gl_FragColor = vec4(k, t.a*(1.-f.w))*f.z; }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  scene.add(mesh);

  // ---------- layout: heart garden ----------
  const HS = 0.455,
    heart = (a) => [
      16 * Math.sin(a) ** 3 * HS,
      -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * HS,
    ];
  const poly = Array.from({ length: 160 }, (_, i) => heart((i / 160) * Math.PI * 2));
  const inside = (x, z) => {
    let c = false;
    for (let i = 0, j = 159; i < 160; j = i++) {
      const [a, b] = poly[i],
        [p, q] = poly[j];
      if (b > z !== q > z && x < ((p - a) * (z - b)) / (q - b) + a) c = !c;
    }
    return c;
  };
  const KIND = [
    CELL.rose,
    CELL.tulip,
    CELL.lily,
    CELL.cosmos,
    CELL.blue,
    CELL.redrose,
    CELL.peony,
    CELL.daisy,
    CELL.lily,
    CELL.rose,
  ];
  const flowers = [];
  const peri = [];
  {
    let L = 0;
    for (let i = 0; i < 160; i++) {
      const a = poly[i],
        b = poly[(i + 1) % 160],
        l = Math.hypot(a[0] - b[0], a[1] - b[1]);
      peri.push([L, l, a, b]);
      L += l;
    }
    for (let i = 0; i < 1150; i++) {
      const s = R() * L,
        e = peri.find((p) => s <= p[0] + p[1]),
        k = (s - e[0]) / e[1],
        a = R() * 7,
        r = Math.sqrt(R()) * 0.36;
      flowers.push({
        x: lerp(e[2][0], e[3][0], k) + r * Math.cos(a),
        z: lerp(e[2][1], e[3][1], k) + r * Math.sin(a),
        y: 0.3 + R() * 0.32,
        s: 0.15 + R() * 0.09,
        c: R() < 0.8 ? CELL.daisy : CELL.cluster,
        rim: 1,
      });
    }
  }
  while (flowers.length < 2350) {
    const x = (R() - 0.5) * 15.5,
      z = (R() - 0.5) * 15.5;
    if (inside(x * 1.09, z * 1.09 + 0.1))
      flowers.push({ x, z, y: 0.2 + R() * R() * 0.62, s: 0.13 + R() * 0.15, c: KIND[(R() * KIND.length) | 0] });
  }
  while (flowers.length < 4200) {
    const a = R() * 7,
      r = 6 + 30 * Math.pow(R(), 0.8),
      x = r * Math.cos(a),
      z = r * Math.sin(a);
    if (!inside(x * 0.92, z * 0.92))
      flowers.push({ x, z, y: 0.22 + R() * 0.3, s: 0.15 + R() * 0.15, c: KIND[(R() * KIND.length) | 0], out: 1 });
  }
  const grass = [];
  for (let i = 0; i < 3600; i++) {
    const a = R() * 7,
      r = 24 * Math.sqrt(R()),
      s = 0.22 + R() * 0.2;
    grass.push({ x: r * Math.cos(a), z: r * Math.sin(a), s, f: R() });
  }

  // ---------- portrait targets, matched to flowers ----------
  const photo = await loadPhoto();
  const A = photo ? photo.closed : drawFace(false),
    B = photo ? photo.open : drawFace(true);
  const pts = samplePetals(A, B);
  for (let i = pts.length - 1; i > 0; i--) {
    const j = (R() * (i + 1)) | 0;
    [pts[i], pts[j]] = [pts[j], pts[i]];
  }
  while (flowers.length < pts.length) {
    const a = R() * 7,
      r = 9 * Math.sqrt(R());
    flowers.push({ x: r * Math.cos(a), z: r * Math.sin(a), y: 0.2, s: 0.16 + R() * 0.08, c: KIND[(R() * 7) | 0], late: 1 });
  }
  const SMALL = [CELL.daisy, CELL.cosmos, CELL.blue, CELL.peony, CELL.redrose];
  flowers.forEach((f, i) => {
    const p = pts[i];
    f.seed = R();
    f.rot = R() * 6.28;
    f.sw = [R() * 6.28, 0.5 + 5.2 * Math.pow(R(), 0.6), 4.5 + R() * 15, (R() - 0.5) * 9];
    f.d1 = R() * 0.9 + Math.hypot(f.x, f.z) * 0.03;
    f.d2 = R() * 0.45;
    if (p) {
      f.p = [(p.x - PW / 2) * PX, (467 - 8 - p.y) * PX, p.r * PX * 0.92];
      f.a = p.a;
      f.b = p.b;
      f.d2 += (Math.hypot(p.x - 360, p.y - 340) / 720) * 0.75;
      f.pc = SMALL[(R() * SMALL.length) | 0];
      const e = Math.abs(p.a[0] - p.b[0]) + Math.abs(p.a[1] - p.b[1]) + Math.abs(p.a[2] - p.b[2]);
      f.eye = e > 0.12;
    }
  });

  // ---------- butterflies, stars, dust ----------
  const W = [CELL.wingBlue, CELL.wingPink, CELL.wingGold, CELL.wingMint, CELL.wingBlue, CELL.wingWhite];
  const flies = Array.from({ length: 520 }, (_, i) => {
    const near = i < 46,
      a = R() * 6.28,
      r = near ? 1.5 + R() * 3.6 : 1 + 13 * Math.sqrt(R());
    return {
      a,
      r,
      y: near ? 1 + R() * 1.1 : 0.8 + R() * R() * 3,
      s: near ? 0.1 + R() * 0.06 : 0.1 + R() * 0.08,
      c: W[(R() * W.length) | 0],
      w: (R() - 0.5) * 0.6,
      seed: R() * 50,
      fl: 13 + R() * 8,
      sw: [R() * 6.28, 1 + R() * 5.5, 3.2 + R() * 12, 1.5 + R() * 2.5],
      keep: i < 60,
      d: R() * 0.8,
    };
  });
  flies.forEach((b, i) => {
    if (b.keep) {
      const side = i % 2 ? 1 : -1;
      b.k = [side * (238 + R() * 125), 40 + R() * 760, 0.5 + R() * 0.45];
      b.c = i % 7 === 0 ? CELL.wingGold : i % 9 === 0 ? CELL.wingWhite : CELL.wingPink;
    }
  });
  const stars = Array.from({ length: 900 }, () => {
    const a = R() * 6.28,
      h = R();
    return [Math.cos(a) * Math.sqrt(1 - h * h), h * 1.0, Math.sin(a) * Math.sqrt(1 - h * h), 0.1 + R() * R() * 0.32, R() * 20];
  });
  const dust = Array.from({ length: 700 }, () => [
    (R() - 0.5) * 860,
    730 + Math.pow(R(), 0.7) * 220,
    R() * 6,
    0.5 + R(),
    R() * 20,
  ]);
  const fire = Array.from({ length: 260 }, () => [(R() - 0.5) * 18, 0.4 + R() * 2.4, (R() - 0.5) * 18, R() * 20]);

  // ---------- camera ----------
  const kH = keys([
    [0, 21.5],
    [1.3, 13.5],
    [2.6, 5],
    [3.8, 2.0],
    [5.2, 1.28],
    [6.6, 1.3],
    [7.6, 1.6],
    [8.8, 3],
    [10, 4.6],
    [18, 4.9],
  ]);
  const kP = keys(
    [
      [0, -89.9],
      [1.3, -80],
      [2.6, -46],
      [3.8, -23],
      [5.2, -11],
      [6.6, -3],
      [7.6, 6],
      [8.8, 8],
      [10, 4],
      [18, 4],
    ].map(([t, v]) => [t, (v * Math.PI) / 180]),
  );
  const kR = keys([
    [0, 1.7],
    [1.3, 2.2],
    [2.6, 5],
    [3.8, 6.6],
    [5.2, 5.2],
    [6.6, 3.4],
    [7.6, 2.8],
    [10, 3],
    [18, 3],
  ]);
  const kY = keys([
    [0, 0],
    [1.3, 0.5],
    [2.6, 1.7],
    [3.8, 3.1],
    [5.2, 4.5],
    [6.6, 5.5],
    [7.6, 5.95],
    [10, 6.283],
    [18, 6.283],
  ]);

  // ---------- post: bloom + grade ----------
  const rt = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
  const main = rt(VW, VH),
    q1 = rt(VW >> 2, VH >> 2),
    q2 = rt(VW >> 2, VH >> 2),
    e1 = rt(VW >> 4, VH >> 4),
    e2 = rt(VW >> 4, VH >> 4);
  const fsq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)),
    fs = new THREE.Scene(),
    fc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  fsq.frustumCulled = false;
  fs.add(fsq);
  const pass = (frag, uni) =>
    new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: uni,
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy,0.,1.); }',
      fragmentShader: 'varying vec2 u; ' + frag,
    });
  const bright = pass(
    'uniform sampler2D m; uniform vec2 p; void main(){ vec3 c = vec3(0.); for(int i=0;i<4;i++) c += min(texture2D(m, u + p*(vec2(float(i%2), float(i/2))*2.-1.)).rgb, 3.); c *= .25; float l = max(c.r,max(c.g,c.b)); gl_FragColor = vec4(c*smoothstep(.66,1.2,l),1.); }',
    { m: { value: main.texture }, p: { value: new THREE.Vector2(1 / VW, 1 / VH) } },
  );
  const blur = pass(
    'uniform sampler2D m; uniform vec2 d; void main(){ vec3 c = texture2D(m,u).rgb*.16; float w=.16; for(int i=1;i<8;i++){ float k = exp(-float(i*i)/22.)*.16; c += (texture2D(m,u+d*float(i)).rgb + texture2D(m,u-d*float(i)).rgb)*k; w += 2.*k; } gl_FragColor = vec4(c/w,1.); }',
    { m: { value: null }, d: { value: new THREE.Vector2() } },
  );
  const copy = pass('uniform sampler2D m; void main(){ gl_FragColor = texture2D(m,u); }', { m: { value: null } });
  const grade = pass(
    `uniform sampler2D m,a,b; uniform float g,fl,t; void main(){ vec3 c = texture2D(m,u).rgb + texture2D(a,u).rgb*.42*g + texture2D(b,u).rgb*.5*g; c += vec3(1.,.72,.82)*fl; vec3 hi = .78+.22*(1.-exp(-(max(c,.78)-.78)/.34)); c = mix(c, hi, step(.78,c)); c = pow(c, vec3(.94,.98,.92)); vec2 q = u-.5; c *= 1.-dot(q,q)*.55;
    c += (fract(sin(dot(gl_FragCoord.xy+t*61.,vec2(12.98,78.23)))*43758.5)-.5)*.018; gl_FragColor = vec4(c,1.); }`,
    {
      m: { value: main.texture },
      a: { value: q1.texture },
      b: { value: e1.texture },
      g: { value: 1 },
      fl: { value: 0 },
      t: { value: 0 },
    },
  );
  const run = (mt, target) => {
    fsq.material = mt;
    gl.setRenderTarget(target);
    gl.render(fs, fc);
  };
  const blurPair = (x, y) => {
    for (const [s, d, v] of [
      [x, y, [1 / x.width, 0]],
      [y, x, [0, 1 / x.height]],
    ]) {
      blur.uniforms.m.value = s.texture;
      blur.uniforms.d.value.set(...v);
      run(blur, d);
    }
  };

  // ---------- frame ----------
  const overlay = makeOverlay(CFG);
  const order = new Uint32Array(MAX),
    depth = new Float32Array(MAX);
  const vR = new THREE.Vector3(),
    vU = new THREE.Vector3(),
    vF = new THREE.Vector3();
  let n = 0,
    cx,
    cy,
    cz;
  const WHITE = [1, 1, 1];
  const put = (x, y, z, rx, ry, rz, ux, uy, uz, tint, ta, cell, br, al, add, bias = 0) => {
    const dz = (x - cx) * vF.x + (y - cy) * vF.y + (z - cz) * vF.z;
    if (dz < 0.16 || al < 0.004 || n >= MAX) return;
    const ext = Math.abs(rx) + Math.abs(ry) + Math.abs(rz) + Math.abs(ux) + Math.abs(uy) + Math.abs(uz),
      dx = Math.abs((x - cx) * vR.x + (y - cy) * vR.y + (z - cz) * vR.z);
    if (dx > (dz * TAN * VW) / VH + ext) return;
    const o = n * STR;
    raw[o] = x;
    raw[o + 1] = y;
    raw[o + 2] = z;
    raw[o + 3] = rx;
    raw[o + 4] = ry;
    raw[o + 5] = rz;
    raw[o + 6] = ux;
    raw[o + 7] = uy;
    raw[o + 8] = uz;
    raw[o + 9] = tint[0];
    raw[o + 10] = tint[1];
    raw[o + 11] = tint[2];
    raw[o + 12] = ta;
    raw[o + 13] = cell;
    raw[o + 14] = br;
    raw[o + 15] = al * smooth((dz - 0.16) / 0.4);
    raw[o + 16] = add;
    depth[n] = dz + bias;
    order[n] = n;
    n++;
  };
  const bill = (x, y, z, s, rot, tint, ta, cell, br, al, add, bias) => {
    const c = Math.cos(rot) * s,
      q = Math.sin(rot) * s;
    put(
      x,
      y,
      z,
      vR.x * c + vU.x * q,
      vR.y * c + vU.y * q,
      vR.z * c + vU.z * q,
      vU.x * c - vR.x * q,
      vU.y * c - vR.y * q,
      vU.z * c - vR.z * q,
      tint,
      ta,
      cell,
      br,
      al,
      add,
      bias,
    );
  };
  const w3 = [0, 0, 0],
    toWorld = (x, y, d) => {
      w3[0] = cx + vR.x * x + vU.x * y + vF.x * d;
      w3[1] = cy + vR.y * x + vU.y * y + vF.y * d;
      w3[2] = cz + vR.z * x + vU.z * y + vF.z * d;
      return w3;
    };
  const col = [0, 0, 0];

  function render(t) {
    n = 0;
    const yaw = kY(t),
      r = kR(t);
    cam.position.set(Math.sin(yaw) * r, kH(t), Math.cos(yaw) * r);
    cam.rotation.set(kP(t), yaw, Math.sin(t * 0.7) * 0.012 * (t > 3 ? 1 : 0));
    cam.updateMatrixWorld();
    cam.matrixWorld.extractBasis(vR, vU, vF);
    vF.negate();
    cx = cam.position.x;
    cy = cam.position.y;
    cz = cam.position.z;
    const port = smooth((t - T.gather) / 1.6),
      bt = Math.floor(t / BEAT) * BEAT,
      sinceBeat = t - bt,
      pulse = Math.exp(-sinceBeat * 5);
    uPort.value = port;
    uT.value = t;
    // stars + moon
    const sa = clamp((t - 2.6) / 1.5);
    for (const s of stars)
      bill(
        cx + s[0] * 90,
        cy + s[1] * 90 - 3,
        cz + s[2] * 90,
        s[3] * 1.15,
        0,
        WHITE,
        1,
        CELL.dot,
        0.9,
        sa * (0.55 + 0.45 * Math.sin(t * 2.4 + s[4])),
        1,
      );
    if (port > 0)
      for (let i = 0; i < 240; i++) {
        const s = stars[i];
        toWorld(s[0] * 11, (s[1] - 0.45) * 13, 16);
        bill(w3[0], w3[1], w3[2], s[3] * 0.22, 0, WHITE, 1, CELL.dot, 1, port * (0.5 + 0.5 * Math.sin(t * 2 + s[4])), 1);
      }
    const ma = smooth((t - 5.2) / 1.2) * (1 - smooth((t - 9.3) / 0.9));
    if (ma > 0) {
      const mx = cx + 21,
        my = cy + 27 - (t - 5) * 1.1,
        mz = cz - 62;
      bill(mx, my, mz, 26, 0, [0.62, 0.7, 1], 1, CELL.dot, 0.85, ma * 0.8, 1);
      bill(mx, my, mz, 6.5, 0, [0.95, 0.96, 1], 1, CELL.dot, 1.3, ma, 1, -1);
      bill(mx, my, mz, 6.5, 0, [0.95, 0.96, 1], 1, CELL.dot, 1.3, ma, 1, -2);
    }
    // grass
    if (port < 1)
      for (const g of grass) {
        const sw = Math.sin(t * 1.7 + g.x + g.z * 0.7) * 0.05;
        put(
          g.x,
          g.s * 0.92,
          g.z,
          vR.x * g.s * 1.25,
          0,
          vR.z * g.s * 1.25,
          sw,
          g.s,
          sw,
          WHITE,
          0,
          CELL.grass,
          0.62 + 0.3 * g.f,
          (1 - port) * clamp((10 - cy) / 5),
          0,
        );
      }
    // flowers: garden -> vortex -> petal of the portrait
    const sway = Math.sin(t * 0.95) * 0.055 * port,
      cs = Math.cos(sway),
      sn = Math.sin(sway),
      eyeT = (t - T.eyes) / 0.7;
    for (let i = 0; i < flowers.length; i++) {
      const f = flowers[i];
      const a = f.out && !f.p ? 0 : smooth((t - T.drop - f.d1) / 1.7),
        b = f.p ? smooth((t - T.gather - f.d2) / 1.75) : 0;
      let x = f.x,
        z = f.z,
        y = f.y + Math.sin(t * 1.5 + f.x * 1.3 + f.z) * 0.02,
        s = f.late ? f.s * a : f.s,
        tw = 0.74 + 0.3 * Math.pow(0.5 + 0.5 * Math.sin(t * (4 + f.seed * 7) + f.seed * 40), 2),
        rot = f.rot * 0.15 + Math.sin(t * 1.2 + f.seed * 30) * 0.08;
      const dist = Math.hypot(f.x, f.z);
      for (let k = 0; k < 3; k++) {
        const q = (sinceBeat + k * BEAT) * 9 - dist;
        tw += 0.5 * Math.exp(-q * q * 1.6) * Math.exp(-k * 0.6) * (1 - a);
      }
      tw *= f.rim
        ? lerp(0.92, 1.55, clamp((cy - 4) / 10))
        : lerp(0.5 + f.seed * f.seed * 0.85, 1, Math.max(b, clamp((4 - cy) / 3) * 0.45));
      if (a > 0) tw *= lerp(1, clamp(1.35 - (f.sw[2] - 4) * 0.055, 0.3, 1.2), a * (1 - b));
      let al = f.p ? 1 : 1 - port,
        ta = 0,
        cell = f.c;
      col[0] = col[1] = col[2] = 1;
      if ((a > 0 && a < 1) || (a >= 1 && b < 1)) {
        const ang = f.sw[0] + (t - T.drop) * (0.55 + 2.2 / f.sw[1]),
          rad = f.sw[1] * (1 - 0.25 * smooth((t - 8.5) / 2));
        toWorld(Math.cos(ang) * rad * 0.8, Math.sin(ang) * rad + f.sw[3] * 0.12, f.sw[2] * (1 - 0.12 * (t - T.drop) * 0.5));
        x = lerp(x, w3[0], a);
        y = lerp(y, w3[1], a) + Math.sin(a * Math.PI) * 0.5;
        z = lerp(z, w3[2], a);
        rot += a * (t - T.drop) * (f.seed - 0.5) * 3;
        s *= 1 - a * 0.3;
      }
      if (b > 0) {
        const [px, py, ps] = f.p,
          e = f.eye ? smooth(eyeT - f.seed * 0.35) : eyeT > 0 ? smooth(eyeT) : 0; // whole-face crossfade, features shimmer
        const wave = Math.sin(px * 1.5 + t * 1.6) * 0.12 + Math.sin(py * 1.1 - t * 1.2) * 0.09,
          br = Math.hypot(px, py + 0.2),
          rip = Math.exp(-Math.pow(sinceBeat * 7 - br, 2) * 1.5);
        toWorld(px * cs, py + Math.sin(t * 1.1) * 0.05, D + wave + px * sn);
        const o = Math.sin(b * Math.PI) * 1.1;
        x = lerp(x, w3[0], b) + vR.x * o * Math.cos(f.rot);
        y = lerp(y, w3[1], b) + o * Math.sin(f.rot);
        z = lerp(z, w3[2], b) + vR.z * o * Math.cos(f.rot);
        s = lerp(s, ps * (1 + rip * 0.1), smooth(b * 1.05));
        for (let j = 0; j < 3; j++) col[j] = lerp(f.a[j], f.b[j], e);
        ta = smooth((b - 0.25) / 0.6) * 0.93;
        const flash = f.eye ? Math.exp(-Math.pow((eyeT - 0.5) * 2.6, 2)) * 0.9 : 0;
        tw = lerp(tw, 1.08 + 0.12 * Math.sin(t * (2 + f.seed * 4) + f.seed * 40) + rip * 0.07 + flash, b);
        if (b > 0.55) cell = f.pc;
        rot += b * Math.sin(t * 0.8 + f.seed * 9) * 0.3;
      }
      if (a > 0 && b < 0.5) al *= smooth(((x - cx) * vF.x + (y - cy) * vF.y + (z - cz) * vF.z - 0.5 - s) / 1.1);
      bill(x, y, z, s, rot, col, ta, cell, tw, al, 0);
    }
    // butterflies
    for (const f of flies) {
      const up = smooth((t - T.drop + 0.5 - f.d) / 1.6);
      const ang = f.a + t * f.w + Math.sin(t * 0.6 + f.seed) * 0.5;
      let x = Math.cos(ang) * f.r,
        z = Math.sin(ang) * f.r,
        y = f.y + Math.sin(t * 1.9 + f.seed) * 0.18,
        s = f.s * 1.2,
        al = 1;
      if (up > 0) {
        const g2 = f.sw[0] + (t - T.drop) * (0.5 + 1.5 / f.sw[1]);
        toWorld(Math.cos(g2) * f.sw[1] * 0.85, Math.sin(g2) * f.sw[1] + 0.3, f.sw[2]);
        x = lerp(x, w3[0], up);
        y = lerp(y, w3[1], up);
        z = lerp(z, w3[2], up);
        s *= 1 + up * 0.25;
      }
      if (port > 0) {
        if (f.keep) {
          toWorld(
            (f.k[0] + Math.sin(t * 0.7 + f.seed) * 26) * PX,
            (467 - f.k[1] + Math.sin(t * 0.45 + f.seed * 2) * 20 + Math.sin(t * 1.3 + f.seed) * 22) * PX,
            D - f.k[2],
          );
          x = lerp(x, w3[0], port);
          y = lerp(y, w3[1], port);
          z = lerp(z, w3[2], port);
          s = lerp(s, 0.24, port);
        } else al = 1 - smooth((port - 0.1) / 0.6);
      }
      if (port < 0.3) al *= smooth(((x - cx) * vF.x + (y - cy) * vF.y + (z - cz) * vF.z - 0.7) / 0.9);
      if (al <= 0) continue;
      const fl = Math.sin(t * f.fl + f.seed) * 0.62 + 0.5,
        rl = Math.sin(t * 0.9 + f.seed) * 0.45,
        c = Math.cos(rl),
        q = Math.sin(rl),
        tilt = 0.8,
        cf = Math.cos(fl),
        sf = Math.sin(fl);
      const ex = [vR.x * c + vU.x * q, vR.y * c + vU.y * q, vR.z * c + vU.z * q],
        ey = [vU.x * c - vR.x * q, vU.y * c - vR.y * q, vU.z * c - vR.z * q];
      for (let j = 0; j < 3; j++) ey[j] = ey[j] * tilt + vF.getComponent(j) * 0.5;
      for (const sd of [1, -1]) {
        const h = ex.map((v, j) => v * sd * cf * s - vF.getComponent(j) * sf * s);
        put(x + h[0], y + h[1], z + h[2], h[0], h[1], h[2], ey[0] * s, ey[1] * s, ey[2] * s, WHITE, 0, f.c, 1.02, al, 0);
      }
    }
    {
      const q = smooth((t - 8.7) / 1.2) * (1 - smooth((t - 10.9) / 1.1));
      if (q > 0) {
        toWorld(0, 1.2, D + 0.5);
        bill(w3[0], w3[1], w3[2], 5.5, 0, [1, 0.42, 0.6], 1, CELL.dot, 0.8, q, 1);
      }
    }
    if (port < 1)
      for (const f of fire)
        bill(
          f[0] + Math.sin(t * 0.5 + f[3]) * 0.6,
          f[1] + Math.sin(t * 0.8 + f[3] * 2) * 0.3 + smooth((t - T.drop) / 2) * 4 * (f[3] % 1),
          f[2],
          0.045,
          0,
          [1, 0.86, 0.55],
          1,
          CELL.dot,
          1.5,
          (1 - port) * clamp(t - 1.5) * (0.5 + 0.5 * Math.sin(t * 3 + f[3] * 5)),
          1,
        );
    if (port > 0)
      for (const d of dust) {
        toWorld(
          (d[0] + Math.sin(t * 0.4 + d[4]) * 14) * PX,
          (467 - d[1] + Math.sin(t * 0.9 + d[0] * 0.02) * 12) * PX,
          D + d[2] - 2,
        );
        bill(
          w3[0],
          w3[1],
          w3[2],
          0.022 * d[3] + 0.012,
          0,
          [1, 0.82, 0.86],
          1,
          CELL.dot,
          0.9,
          port * (0.3 + 0.5 * Math.abs(Math.sin(t * 1.4 + d[4]))),
          1,
        );
      }

    // painter's order, back to front
    const ord = order.subarray(0, n);
    ord.sort((a, b) => depth[b] - depth[a]);
    const dst = buf.array;
    for (let i = 0; i < n; i++) {
      const o = ord[i] * STR;
      for (let j = 0, p = i * STR; j < STR; j++) dst[p + j] = raw[o + j];
    }
    buf.clearUpdateRanges();
    buf.addUpdateRange(0, n * STR);
    buf.needsUpdate = true;
    geo.instanceCount = n;
    gl.setRenderTarget(main);
    gl.clear();
    gl.render(scene, cam);
    run(bright, q1);
    blurPair(q1, q2);
    copy.uniforms.m.value = q1.texture;
    run(copy, e1);
    blurPair(e1, e2);
    const hit = (t0, k) => (t >= t0 ? Math.exp(-(t - t0) * k) : 0);
    grade.uniforms.g.value = 0.8 + pulse * lerp(0.22, 0.07, port) + hit(T.drop, 2) * 0.7 - port * 0.32;
    grade.uniforms.fl.value = hit(T.drop, 5) * 0.16 + hit(T.eyes + 0.25, 3.5) * 0.07;
    grade.uniforms.t.value = Math.floor(t * 30) % 64;
    run(grade, null);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(gl.domElement, 0, 0);
    ctx.setTransform(S, 0, 0, S, 0, 0);
    overlay(ctx, t);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return n;
  }
  render(0);
  return { render, usedPhoto: !!photo, petals: pts.length, flowers: flowers.length };
}

// ─────────────────────────────────────────────────────────────
//  THIS IS THE ONLY FILE YOU NEED TO EDIT.
//  1. Put your picture in this folder and name it  photo.jpg
//  2. Change the words below
//  3. Run it (see README.md)
// ─────────────────────────────────────────────────────────────
export const CFG = {
  // Your picture. Until you add one, a drawn sample face is used.
  photo: 'photo.jpg',

  // Shown before it starts: "For Priya" + "tap to open"
  forName: 'you',

  // The two caption lines. boldText is the highlighted part.
  line1: 'POV: ',
  boldText: 'she said flowers die too fast.',
  line2: 'so I coded ones that can’t',

  // Appears at the very end
  endLine: 'these ones never wilt',

  // Your @name (leave '' for none)
  handle: '',

  // Fine-tune the picture if needed
  zoom: 1,        // 1.2 = closer, 0.8 = further away
  moveUp: 0,      // 40 = higher, -40 = lower
  brightness: 0,  // 0.1 = brighter face, -0.1 = darker
  blink: true,    // eyes start closed, then open

  // Text typed in the code window
  fileName: 'never-wilt — three.js',
  code: [
    '// fall from the sky into a heart of flowers',
    'const garden = heartField({ flowers: 4200 });',
    'camera.path = spiral({ from: 22, to: 0.95 });',
    '// each one flickers like a fairy light',
    'flower.glow = 0.7 + 0.3 * flicker(t, seed);',
    'onBeat(b => garden.ripple(b));',
    'sky.add(moon, stars(900), butterflies(520));',
    'onDrop(7.5, () => garden.lift(vortex));',
    '// now every petal finds its place',
    'const you = poissonPetals("photo.jpg");',
    'petals.morph(garden, vortex, you);',
    'you.sway({ amp: 0.12 });',
    'you.eyes.open(13.75);',
    'renderer.render(neverWilt);',
  ],

  // ── Advanced: timing in seconds, matched to assets/music.m4a ──
  music: 'assets/music.m4a',
  bpm: 96,
  duration: 18,
  drop: 7.5,      // flowers lift off
  gather: 9.5,    // petals start forming the face
  eyes: 13.75,    // eyes open
  endText: 15,    // end line appears
  fps: 30,
  width: 1080,
  height: 1920,
};

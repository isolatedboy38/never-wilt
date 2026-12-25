// Makes the video:  npm run video   ->  my-video.mp4
// It draws every frame at its exact time instead of recording the screen, so slow computers still get smooth video.
import { chromium } from 'playwright-core';
import ffmpegPath from 'ffmpeg-static';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './server.mjs';

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
const ffmpeg = spawnSync('ffmpeg', ['-version']).status === 0 ? 'ffmpeg' : ffmpegPath;
const stills = process.argv[2] === '--stills' ? process.argv[3].split(',').map(Number) : null; // npm run video -- --stills 0,8,16
const server = await serve(0);

const args = ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader']; // still works without a graphics card
let browser;
const tries = process.env.CHROME ? [{ executablePath: process.env.CHROME }] : [{ channel: 'chrome' }, { channel: 'msedge' }];
for (const t of tries)
  try {
    browser = await chromium.launch({ ...t, args });
    break;
  } catch {}
if (!browser) {
  console.error('Install Google Chrome or Edge first (or set CHROME to its full path).');
  process.exit(1);
}

const page = await browser.newPage();
page.setDefaultTimeout(0);
page.on('console', (m) => m.type() === 'warning' && m.text().startsWith('No face') && console.log(m.text()));
console.log('Loading…');
await page.goto(`http://127.0.0.1:${server.address().port}/?record`);
await page.waitForFunction(() => window.film || window.filmError);
const { error, cfg, usedPhoto } = await page.evaluate(() => ({
  error: window.filmError,
  cfg: window.film?.cfg,
  usedPhoto: window.film?.usedPhoto,
}));
let ok = false;
const frame = async (t) => Buffer.from((await page.evaluate((t) => window.film.frame(t), t)).split(',')[1], 'base64');

if (error) console.error(error);
else {
  console.log(usedPhoto ? `Using ${cfg.photo}` : `No ${cfg.photo || 'photo'} found, using the sample face`);
  if (stills) {
    fs.mkdirSync('stills', { recursive: true });
    for (const t of stills) fs.writeFileSync(`stills/${t.toFixed(2).padStart(5, '0')}.jpg`, await frame(t));
    ok = true;
  } else {
    const ff = spawn(
      ffmpeg,
      [
        '-y',
        '-v',
        'error',
        '-f',
        'image2pipe',
        '-c:v',
        'mjpeg',
        '-framerate',
        `${cfg.fps}`,
        '-i',
        '-',
        '-i',
        cfg.music,
        '-map',
        '0:v',
        '-map',
        '1:a',
        '-vf',
        'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
        '-c:v',
        'libx264',
        '-preset',
        'medium',
        '-crf',
        '18',
        '-maxrate',
        '16M',
        '-bufsize',
        '24M',
        '-colorspace',
        'bt709',
        '-color_primaries',
        'bt709',
        '-color_trc',
        'bt709',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-t',
        `${cfg.duration}`,
        '-movflags',
        '+faststart',
        'part.mp4',
      ],
      { stdio: ['pipe', 'inherit', 'inherit'] },
    );
    const closed = new Promise((r) => ff.on('close', r));
    const total = Math.round(cfg.duration * cfg.fps);
    for (let i = 0; i < total; i++) {
      const jpg = await frame(i / cfg.fps);
      if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once('drain', r));
      if (i % 15 === 0 || i === total - 1) process.stdout.write(`\rMaking video ${Math.round(((i + 1) / total) * 100)}%  `);
    }
    ff.stdin.end();
    if ((await closed) === 0) {
      fs.renameSync('part.mp4', 'my-video.mp4');
      console.log('\nDone: my-video.mp4');
      ok = true;
    }
  }
}
await browser.close();
server.close();
process.exit(ok ? 0 : 1);

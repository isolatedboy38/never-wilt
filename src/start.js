// Page start: load everything, wait for a tap (browsers need one for sound), then play.
import { CFG } from '../config.js';

const recording = new URLSearchParams(location.search).has('record');
const phone = matchMedia('(pointer: coarse)').matches;
if (phone && !recording) {
  CFG.width = 720;
  CFG.height = 1280;
} // lighter on phones

const canvas = document.querySelector('canvas');
const cover = document.getElementById('cover');
const title = document.getElementById('title');
const hint = document.getElementById('hint');
title.textContent = document.title = CFG.forName ? `For ${CFG.forName}` : 'For you';
const showError = (e) => {
  console.error(e);
  hint.textContent = e.message;
};

if (location.protocol === 'file:') hint.textContent = 'Run "npm start" to open this (see README.md)';

try {
  const { init } = await import('./main.js'); // after the size is set
  const film = await init(canvas);

  if (recording) {
    cover.remove();
    window.film = {
      cfg: CFG,
      usedPhoto: film.usedPhoto,
      frame: (t) => {
        film.render(t);
        return canvas.toDataURL('image/jpeg', 0.94);
      },
    };
  } else {
    const music = new Audio(CFG.music);
    hint.textContent = 'tap to open';

    const tick = () => {
      if (music.ended || music.currentTime >= CFG.duration) {
        music.pause();
        film.render(CFG.duration - 0.001);
        hint.textContent = 'tap to play again';
        title.textContent = '';
        cover.style.background = 'none';
        cover.style.alignContent = 'end';
        cover.classList.remove('hide');
        return;
      }
      film.render(music.currentTime);
      requestAnimationFrame(tick);
    };
    cover.onclick = async () => {
      music.currentTime = 0;
      try {
        await music.play();
      } catch (e) {
        return showError(e);
      }
      cover.classList.add('hide');
      tick();
    };
  }
} catch (e) {
  showError(e);
  window.filmError = e.message;
}

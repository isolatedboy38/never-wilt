# Never wilt 🌸

A garden of flowers that lifts off and turns into someone you love.
Add one photo, change the words, and send it to them as a video or a link.

Built with three.js. Everything runs on your own computer; your photo is not uploaded anywhere.

![Heart garden, flying flowers and the finished flower portrait](assets/preview.jpg)

## Make your own

You need [Node.js](https://nodejs.org) (18 or newer) and Google Chrome.

1. **Download** this project: green **Code** button → **Download ZIP** → unzip it.
2. **Add your photo** to the main folder and name it `photo.jpg`.
3. **Change the words** in `config.js`: the name, the caption and the last line.
4. **See it.** Open a terminal in the folder and run:

   ```
   npm start
   ```

   Then open http://localhost:3000 and tap to play.

5. **Make the video:**

   ```
   npm install
   npm run video
   ```

   This creates `my-video.mp4`, ready for WhatsApp or Instagram. It takes a few minutes.

## Which photo works best

- One face or a couple, looking at the camera, eyes open
- Good light, with the face large and clear
- The top of the hair and the shoulders in the picture
- Pets work too, but without the blink
- JPG or PNG. iPhone HEIC photos need to be exported as JPG first

The code finds the face, removes the background and makes the eyes close and open by itself.

| Problem | Change in `config.js` |
|---|---|
| Face too small or too big | `zoom: 1.2` or `zoom: 0.8` |
| Face too low or too high | `moveUp: 40` or `moveUp: -40` |
| Face too dark or too bright | `brightness: 0.1` or `brightness: -0.1` |
| Closed eyes look odd | `blink: false` |

## Send it as a link (optional)

1. Create a new repository on GitHub and upload this whole folder, including your `photo.jpg` (leave out `node_modules`).
2. Go to **Settings → Pages**, choose the `main` branch and save.
3. After a minute your page is at `https://YOUR-NAME.github.io/REPO-NAME/`.

**Anyone with that link can see the photo, and in a public repository anyone can download it.** Ask the person first, or just send the video instead.

## How it works

| File | What it does |
|---|---|
| `config.js` | Your photo, words and timing |
| `src/main.js` | Heart garden, camera, garden → swirl → face, glow |
| `src/photo.js` | Finds the face, removes the background, makes the closed-eyes copy |
| `src/portrait.js` | Turns a picture into thousands of petal positions and colours |
| `src/atlas.js` | Draws every flower and butterfly with code |
| `src/overlay.js` | Caption and code window |
| `src/start.js` | Tap to play |
| `tools/record.mjs` | Draws every frame and saves the video |
| `tools/make_music.py` | Generates the music (Python + numpy) |

To use your own song, put it in `assets/`, set `music` in `config.js`, and match `bpm`, `drop`, `eyes` and `endText` to its beats.

## Credits

Code: MIT, see `LICENSE`. Bundled in this repo: [three.js](https://threejs.org) (MIT), [MediaPipe](https://github.com/google-ai-edge/mediapipe) (Apache 2.0), and the fonts Poppins, Cormorant Garamond and JetBrains Mono (SIL OFL 1.1).

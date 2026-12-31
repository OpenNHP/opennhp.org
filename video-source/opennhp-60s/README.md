# OpenNHP 60-second homepage film

A frame-driven canvas animation. Every frame is a pure function of its frame number
(`src/film.js`), drawn with `@napi-rs/canvas` in Node and encoded with the ffmpeg binary
from `ffmpeg-static`. No browser, no stock footage, no clock, no `Math.random`: two renders
of the same source produce the same frames.

## Render

```
npm install
npm run render
```

This writes to `out/`:

| File | What it is |
| --- | --- |
| `opennhp-60s-silent.mp4` | 1920x1080, 30 fps, H.264, 60 s, captions burned in, no audio track |
| `opennhp-60s.mp4` | the same picture with narration and the ambient bed (AAC, 48 kHz) |
| `captions.vtt` | the narration as WebVTT, from the same cue list as the burned-in captions |
| `poster.jpg` | the title frame, without a caption |
| `check/sheet-*.png` | one frame every 2 seconds, read back from the encoded MP4, for review |

`npm run web` then writes `out/opennhp-60s-web.mp4`, a copy of about 8 MB for the website.
To publish it, copy it over `video/opennhp-60s.mp4` at the root of this repository.

`out/` is not committed. `final/` holds a backup of the finished `captions.vtt` and `poster.jpg`;
copy them again after a render that changes them. Keep this folder out of `video/`: Hugo publishes everything there.

`npm run stills` writes one PNG per scene to `out/stills/`.
`node render.js still 36.5 frame.png` writes any single frame.

## Narration

The voice is `en-US-AndrewNeural`, a Microsoft Edge online neural voice, generated with the
`edge-tts` Python package. The four takes are kept in `audio/scene-N.mp3`, so a render does
not need the network. To regenerate them (this sends the narration text to Microsoft's
speech service):

```
pip install edge-tts
python tools/tts.py
npm run render
```

`tools/tts.py` speaks each scene as one take and writes `src/cues.json` from the word
timings the service reports, so captions match the voice. The visual beats in
`src/script.js` are computed from those cues, so the picture follows the voice too. Voice,
speaking rate, the text and where each take starts are in `src/narration.json`.

Check the terms of the voice before publishing: `edge-tts` uses the Edge browser's
read-aloud service, not a licensed Azure Speech subscription.

To use your own recording instead, save it as `voiceover.wav` in this folder, starting at
0:00 of the film. It takes precedence over `audio/`. Then edit the start and end times in
`src/cues.json` to match it and run `npm run render`. The voice is padded or trimmed to
60 s, normalized to -16 LUFS and mixed with the bed.

## Music

The bed under the narration is synthesized in `src/music.js`: slow sine pads and filtered
noise, computed sample by sample, so there is nothing to license. It moves from a dark
D minor (the threat), thins out for the forest, lifts through B-flat and F as the servers
vanish, and resolves to D major for the home. Chords and their times are in `SECTIONS`;
the level is `TARGET_RMS_DB` (about 14 dB under the voice).

To use your own track instead, save it as `music.wav` in this folder; it is mixed in at the
level it has. `npm run audio` redoes only the sound and keeps the rendered picture.

## Where things are

- `src/narration.json`, `src/cues.json`: the narration text, voice and caption timings.
- `src/script.js`: on-screen text, scene and beat timing.
- `tools/tts.py`: generates the narration and fits the cues to it.
- `src/film.js`: all drawing. Palette constants are at the top.
- `src/music.js`: the ambient bed.
- `src/build.js`: encode, sound mix, captions, poster, review sheets.
- `assets/site-logo.png`: the logo as served at `https://opennhp.org/assets/images/logo.png`, unmodified.

Colors (`#0a0e17` background, `#e8edf5` / `#a0aec0` text, `#00ff9d` accent) and fonts
(Outfit, Inter, both SIL OFL, from `@fontsource`) are the ones opennhp.org uses.

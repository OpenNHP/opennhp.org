// Usage:
//   node render.js stills            one PNG per scene (plus title and end card) into out/stills/
//   node render.js still 13.0 a.png  a single frame at a time in seconds
//   node render.js all               the full video (see README.md)
//   node render.js audio             redo only the sound, keeping the rendered picture
//   node render.js web               the smaller copy for opennhp.org, from the finished video
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drawFrame } from './src/film.js';
import { FPS, W, H } from './src/script.js';

const root = dirname(fileURLToPath(import.meta.url));
const font = (pkg, file) => join(root, 'node_modules', '@fontsource', pkg, 'files', file);
for (const w of [700, 800]) GlobalFonts.registerFromPath(font('outfit', `outfit-latin-${w}-normal.woff2`), 'Outfit');
for (const w of [400, 500, 600]) GlobalFonts.registerFromPath(font('inter', `inter-latin-${w}-normal.woff2`), 'Inter');

export async function setup() {
  const logo = await loadImage(join(root, 'assets', 'site-logo.png'));
  const canvas = createCanvas(W, H);
  return { canvas, ctx: canvas.getContext('2d'), assets: { logo } };
}

async function still(seconds, file) {
  const { canvas, ctx, assets } = await setup();
  drawFrame(ctx, Math.round(seconds * FPS), assets);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, canvas.toBuffer('image/png'));
  console.log('wrote', file);
}

const [cmd, a, b] = process.argv.slice(2);
if (cmd === 'stills') {
  const shots = [['0-title', 3.0], ['1-threat', 13.4], ['2-dark-forest', 22.9], ['3-answer', 36.6], ['3b-counter', 43.2], ['4-home', 54.6], ['4b-globe', 48.6], ['5-end-card', 58.5]];
  for (const [name, t] of shots) await still(t, join(root, 'out', 'stills', `${name}.png`));
} else if (cmd === 'still') {
  await still(parseFloat(a), b || join(root, 'out', 'stills', `t${a}.png`));
} else if (cmd === 'all' || cmd === 'audio') {
  const { renderAll } = await import('./src/build.js');
  await renderAll(root, setup, { audioOnly: cmd === 'audio' });
} else if (cmd === 'web') {
  const { encodeWeb } = await import('./src/build.js');
  encodeWeb(root);
} else {
  console.log('usage: node render.js stills | still <seconds> [file] | all | audio | web');
}

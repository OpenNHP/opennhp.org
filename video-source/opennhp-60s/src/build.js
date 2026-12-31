// Full render: frames -> ffmpeg -> MP4s, captions.vtt, poster.jpg, and review sheets.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import ffmpegPath from 'ffmpeg-static';
import { drawFrame } from './film.js';
import { FPS, DURATION, W, H, cues } from './script.js';
import { synthMusic } from './music.js';

const stamp = (s) => {
  const ms = Math.round(s * 1000);
  const p = (n, l = 2) => String(n).padStart(l, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}.${p(ms % 1000, 3)}`;
};

export function writeVtt(file) {
  const body = cues.map(([a, b, t], i) => `${i + 1}\n${stamp(a)} --> ${stamp(b)}\n${t.replace(' / ', '\n')}\n`).join('\n');
  writeFileSync(file, `WEBVTT\n\n${body}`);
}

function ffmpeg(args) {
  const r = spawnSync(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${args.join(' ')}`);
}

// The copy opennhp.org serves: same picture and sound at about a third of the size.
export function encodeWeb(root) {
  const web = join(root, 'out', 'opennhp-60s-web.mp4');
  ffmpeg(['-i', join(root, 'out', 'opennhp-60s.mp4'),
    '-c:v', 'libx264', '-preset', 'veryslow', '-tune', 'animation', '-crf', '29', '-pix_fmt', 'yuv420p', '-profile:v', 'high',
    '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', web]);
  console.log('wrote', web);
}

export async function renderAll(root, setup, { audioOnly = false } = {}) {
  const out = join(root, 'out');
  mkdirSync(out, { recursive: true });
  const { canvas, ctx, assets } = await setup();
  const silent = join(out, 'opennhp-60s-silent.mp4');
  const total = FPS * DURATION;

  // 1. picture, captions burned in (skipped by `node render.js audio`)
  if (!audioOnly || !existsSync(silent)) {
  const ff = spawn(ffmpegPath, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-',
    '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p',
    '-profile:v', 'high', '-level', '4.1', '-r', String(FPS), '-movflags', '+faststart', silent,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => ff.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`)))));
  for (let f = 0; f < total; f++) {
    drawFrame(ctx, f, assets);
    if (!ff.stdin.write(canvas.data())) await new Promise((r) => ff.stdin.once('drain', r));
    if (f % 150 === 0) console.log(`frame ${f}/${total}`);
  }
  ff.stdin.end();
  await done;
  console.log('wrote', silent);
  }

  // 2. captions and poster (the poster is the title frame, without the caption)
  writeVtt(join(out, 'captions.vtt'));
  drawFrame(ctx, Math.round(4.0 * FPS), { ...assets, captions: false });
  writeFileSync(join(out, 'poster.jpg'), canvas.toBuffer('image/jpeg', 92));
  console.log('wrote captions.vtt, poster.jpg');

  // 3. narrated version, when a voiceover is present
  // voiceover.wav in the project root wins; otherwise the generated takes in audio/ are
  // placed at the scene starts from src/narration.json.
  let voice = join(root, 'voiceover.wav');
  const narrated = join(out, 'opennhp-60s.mp4');
  if (!existsSync(voice)) {
    const scenes = JSON.parse(readFileSync(join(root, 'src', 'narration.json'), 'utf8')).scenes;
    const takes = scenes.map((s, i) => join(root, 'audio', `scene-${i + 1}.mp3`));
    if (takes.every((f) => existsSync(f))) {
      voice = join(out, 'narration.wav');
      const delays = scenes.map((s, i) => `[${i}:a]aresample=48000,adelay=${Math.round(s.start * 1000)}:all=1[a${i}]`).join(';');
      ffmpeg([...takes.flatMap((f) => ['-i', f]), '-filter_complex',
        `${delays};${scenes.map((_, i) => `[a${i}]`).join('')}amix=inputs=${scenes.length}:normalize=0,apad,atrim=0:${DURATION}[out]`,
        '-map', '[out]', '-ar', '48000', '-ac', '2', voice]);
      console.log('wrote', voice);
    }
  }
  if (existsSync(voice)) {
    // the bed: music.wav in the project root if you supply one, otherwise synthesized here
    let music = join(root, 'music.wav');
    if (!existsSync(music)) {
      music = join(out, 'music.wav');
      writeFileSync(music, synthMusic());
      console.log('wrote', music);
    }
    // the voice is levelled on its own, then the bed goes under it at its own fixed level
    ffmpeg(['-i', silent, '-i', voice, '-i', music, '-filter_complex',
      `[1:a]apad,atrim=0:${DURATION},loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[v];` +
      `[2:a]aresample=48000,apad,atrim=0:${DURATION}[m];` +
      '[v][m]amix=inputs=2:normalize=0,alimiter=limit=0.84:level=disabled[out]',
      '-map', '0:v', '-map', '[out]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
      '-t', String(DURATION), '-movflags', '+faststart', narrated]);
    console.log('wrote', narrated);
  } else {
    console.log('no voiceover.wav and no audio/scene-*.mp3: skipped opennhp-60s.mp4 (see README.md)');
  }

  // 4. review sheets: one frame every 2 seconds, read back from the encoded MP4
  const check = join(out, 'check');
  rmSync(check, { recursive: true, force: true });
  mkdirSync(check, { recursive: true });
  ffmpeg(['-i', silent, '-vf', `select='not(mod(n\\,${FPS * 2}))',scale=960:-1,tile=2x3`, '-vsync', 'vfr', join(check, 'sheet-%02d.png')]);
  console.log('wrote review sheets to', check);
}

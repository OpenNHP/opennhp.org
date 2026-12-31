// Narration, caption cues and scene timing. Everything on screen is timed from this file.
// Times are in seconds.

import cuesJson from './cues.json' with { type: 'json' };

export const FPS = 30;
export const DURATION = 60;
export const W = 1920;
export const H = 1080;

export const TITLE = ['OpenNHP', 'Make the Internet invisible to attackers'];

// Scene boundaries.
export const SCENES = {
  threat: [0, 16],
  forest: [16, 27],
  answer: [27, 44],
  home: [44, 60],
};

// Caption cues: [start, end, text]. A " / " marks a line break in the burned-in caption.
// Joined in order, the text is the narration, word for word (src/narration.json).
// src/cues.json is written by tools/tts.py from the voice's own word timings; edit it by
// hand if you record your own voiceover.
export const cues = cuesJson;
const c = cues.map(([start, end]) => ({ start, end }));

// Visual beats. Each follows the caption cue it belongs to, so the picture moves with the voice.
export const beats = {
  titleIn: 0.5, titleOut: c[1].start + 1.4,
  probesStart: c[0].start + 0.6, probesFull: c[3].end - 0.6,
  statIn: c[3].start - 0.2, statOut: Math.min(c[3].end + 1.0, 14.9),

  forestIn: 16.0, forestOut: 25.8,
  lightOn: c[4].end - 1.6, noticed: c[5].start + 0.5, lightOff: c[5].end - 0.1,

  vanishStart: c[7].start + 1.0, vanishStep: 0.5,
  userIn: c[8].end - 0.6, userArrive: c[8].end + 2.2,
  counterIn: c[11].start - 0.1, counterDone: c[11].end - 0.5, counterOut: Math.min(c[11].end, 43.5),

  globeIn: 44.0, connect: c[13].start + 0.4,
  open1: c[12].start, open2: c[13].start, open3: c[14].start, openOut: c[15].end - 0.4,
  homeIn: c[15].start + 1.4, homeDone: c[15].start + 4.8,
  endCard: Math.min(55.4, c[16].end + 0.2),
};

export const STAT = {
  label: 'Vulnerability pressure:',
  value: '424%',
  tail: 'of the same quarter last year',
  source: 'Source: zerodayclock.com, December 2026',
};

export const COUNTER = {
  value: 6622036,
  label: 'attack packets blocked',
  source: 'Live demo, since October 16, 2026. Source: stats.opennhp.org',
};

export const OPEN = ['Open Source', 'Open Data', 'Open Science'];
export const END = ['opennhp.org', 'github.com/OpenNHP'];

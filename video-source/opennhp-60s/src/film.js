// The whole film as one pure function: drawFrame(ctx, frame, assets).
// Nothing here reads a clock or Math.random; every value derives from the frame number,
// so every render is identical.

import { FPS, W, H, TITLE, cues, beats as B, STAT, COUNTER, OPEN, END } from './script.js';

// ---------- palette (opennhp.org: --bg-primary, --text-*, --accent-primary; logo blue) ----------
const BG = '#0a0e17';
const ICE = [232, 237, 245];     // --text-primary
const MUTED = [160, 174, 192];   // --text-secondary
const COOL = [56, 189, 248];     // network light, the logo's blue
const HOSTILE = [255, 59, 92];   // probes, and nothing else
const MINT = [0, 255, 157];      // --accent-primary, the verified user only
const WARM = [255, 184, 92];     // saved for the final scene

// ---------- helpers ----------
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);
const ramp = (t, a, b) => clamp((t - a) / (b - a));
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${clamp(a).toFixed(4)})`;
const mix = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (a, b = 0, c = 0) => mulberry32((a * 73856093) ^ (b * 19349663) ^ (c * 83492791) ^ 0x9e3779b9)();

// ---------- static geometry, built once ----------
const N = 300;          // particles: the same points are nodes, stars, a globe and a home
const NODES = 64;       // the first 64 are the network map
const GLOBE = { x: 960, y: 545, r: 268 };
const HOME = { x: 960, y: 700 };    // centre of the ground line
const USER = { x: 300, y: 330 };
const LIGHT = { x: 1180, y: 772 };

const P = [];
{
  const r = mulberry32(20261230);
  // home outline: sheltering arc, ground, house, window
  const lines = [];
  const arc = [];
  for (let i = 0; i <= 64; i++) {
    const a = Math.PI + (Math.PI * i) / 64;
    arc.push([HOME.x + Math.cos(a) * 372, HOME.y + Math.sin(a) * 372]);
  }
  lines.push(arc);
  lines.push([[HOME.x - 470, HOME.y], [HOME.x + 470, HOME.y]]);
  lines.push([[HOME.x - 140, HOME.y], [HOME.x - 140, HOME.y - 170], [HOME.x + 140, HOME.y - 170], [HOME.x + 140, HOME.y]]);
  lines.push([[HOME.x - 182, HOME.y - 152], [HOME.x, HOME.y - 300], [HOME.x + 182, HOME.y - 152]]);
  lines.push([[HOME.x - 34, HOME.y - 122], [HOME.x + 34, HOME.y - 122], [HOME.x + 34, HOME.y - 54], [HOME.x - 34, HOME.y - 54], [HOME.x - 34, HOME.y - 122]]);
  const segs = [];
  let total = 0;
  lines.forEach((l, li) => { for (let i = 0; i < l.length - 1; i++) {
    const len = Math.hypot(l[i + 1][0] - l[i][0], l[i + 1][1] - l[i][1]);
    segs.push([l[i], l[i + 1], len, li]);
    total += len;
  } });
  const homePts = [];
  for (let i = 0; i < N; i++) {
    let d = ((i + 0.5) / N) * total;
    for (const s of segs) {
      if (d <= s[2]) { homePts.push([lerp(s[0][0], s[1][0], d / s[2]), lerp(s[0][1], s[1][1], d / s[2]), s[3]]); break; }
      d -= s[2];
    }
  }
  // shuffle so neighbours on the map do not stay neighbours on the house
  const order = homePts.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }

  for (let i = 0; i < N; i++) {
    let mx, my;
    if (i < NODES) {
      const gx = i % 8, gy = Math.floor(i / 8);
      mx = 150 + gx * 231 + (r() - 0.5) * 150;
      my = 110 + gy * 108 + (r() - 0.5) * 80;
    } else {
      mx = r() * W; my = r() * H;
    }
    // fibonacci sphere
    const k = i + 0.5;
    const phi = Math.acos(1 - (2 * k) / N), th = Math.PI * (1 + Math.sqrt(5)) * k;
    P.push({
      mx, my,
      sx: r() * W, sy: Math.pow(r(), 1.5) * 760,
      star: 0.25 + r() * 0.75,
      vx: Math.cos(th) * Math.sin(phi), vy: Math.cos(phi), vz: Math.sin(th) * Math.sin(phi),
      hx: homePts[order[i]][0], hy: homePts[order[i]][1], house: homePts[order[i]][2] >= 2,
      d: r(), ph: r() * Math.PI * 2, tw: 0.6 + r() * 1.6,
      server: -1,
    });
  }
  P.homeLines = lines;
}

// nine servers, spread over the map
const SERVER_NODES = [9, 12, 22, 26, 33, 37, 43, 50, 54];
SERVER_NODES.forEach((n, k) => { P[n].server = k; });
// the one server the verified user reaches: nearest to the right-centre of the upper map
const CHOSEN = SERVER_NODES.reduce((best, n, k) => {
  const d = Math.hypot(P[n].mx - 1430, P[n].my - 400);
  return d < best.d ? { k, d } : best;
}, { k: 0, d: 1e9 }).k;
const VANISH_ORDER = [4, 0, 7, 2, 5, 1, 8, 3, 6];

// the three stars that notice the light: high in the sky, spread across it
const WATCHERS = [[120, 520], [820, 1100], [1560, 1840]].map(([x0, x1]) => {
  let best = -1;
  for (let i = NODES; i < N; i++) {
    const x = P[i].sx, y = P[i].sy;
    if (x > x0 && x < x1 && y > 60 && y < 330 && (best < 0 || P[i].star > P[best].star)) best = i;
  }
  return best;
});

// map edges: each node to its nearest neighbours
const EDGES = [];
for (let i = 0; i < NODES; i++) {
  const near = [];
  for (let j = 0; j < NODES; j++) if (j !== i) near.push([Math.hypot(P[i].mx - P[j].mx, P[i].my - P[j].my), j]);
  near.sort((a, b) => a[0] - b[0]);
  for (let k = 0; k < 3; k++) {
    const j = near[k][1];
    if (!EDGES.some((e) => (e[0] === j && e[1] === i))) EDGES.push([i, j]);
  }
}

// globe connections
const LINKS = [];
{
  const r = mulberry32(77);
  for (let n = 0; n < 70; n++) {
    const i = Math.floor(r() * N);
    let best = -1, bd = 9;
    for (let t = 0; t < 14; t++) {
      const j = Math.floor(r() * N);
      const dot = P[i].vx * P[j].vx + P[i].vy * P[j].vy + P[i].vz * P[j].vz;
      const d = Math.abs(dot - 0.55);
      if (j !== i && d < bd) { bd = d; best = j; }
    }
    LINKS.push([i, best, r()]);
  }
}

// forest silhouettes
const FOREST = [];
{
  const r = mulberry32(4242);
  const layers = [
    { n: 54, base: 812, hMin: 170, hMax: 330, color: '#0f1829' },
    { n: 38, base: 900, hMin: 250, hMax: 430, color: '#080d17' },
    { n: 26, base: 1030, hMin: 330, hMax: 560, color: '#03060a' },
  ];
  layers.forEach((L, li) => {
    const trees = [];
    for (let i = 0; i < L.n; i++) {
      const x = ((i + r()) / L.n) * (W + 200) - 100;
      const h = lerp(L.hMin, L.hMax, r());
      // keep a clearing in front of the light
      if (li > 0 && Math.abs(x - LIGHT.x) < 120) continue;
      if (li === 0 && Math.abs(x - LIGHT.x) < 34) continue;
      trees.push({ x, h, w: h * (0.2 + r() * 0.07), tiers: 5 + Math.floor(r() * 3), lean: (r() - 0.5) * 0.04 });
    }
    FOREST.push({ ...L, trees });
  });
}

function edgePoint(u) {
  // a point on the frame perimeter, u in [0,1)
  const per = 2 * (W + H);
  let d = u * per;
  if (d < W) return [d, -30];
  d -= W;
  if (d < H) return [W + 30, d];
  d -= H;
  if (d < W) return [W - d, H + 30];
  d -= W;
  return [-30, H - d];
}

// ---------- drawing primitives ----------
function glow(ctx, x, y, r, c, a) {
  if (a <= 0.003 || r <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(c, a));
  g.addColorStop(0.25, rgba(c, a * 0.45));
  g.addColorStop(1, rgba(c, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
function disc(ctx, x, y, r, c, a) {
  if (a <= 0.003) return;
  ctx.fillStyle = rgba(c, a);
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}
function ring(ctx, x, y, r, c, a, w = 1.5) {
  if (a <= 0.003) return;
  ctx.strokeStyle = rgba(c, a); ctx.lineWidth = w;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
}
function scrim(ctx, x, y, rx, ry, a) {
  if (a <= 0.003) return;
  ctx.save();
  ctx.translate(x, y); ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(6,9,15,${a})`);
  g.addColorStop(0.62, `rgba(6,9,15,${a * 0.86})`);
  g.addColorStop(1, 'rgba(6,9,15,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}
function text(ctx, s, x, y, font, c, a, align = 'center') {
  if (a <= 0.003) return;
  ctx.font = font; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = rgba(c, a);
  ctx.fillText(s, x, y);
}
const fade = (t, tin, tout, din = 0.9, dout = 0.8) => ease(ramp(t, tin, tin + din)) * (1 - ease(ramp(t, tout, tout + dout)));

// ---------- the film ----------
export function drawFrame(ctx, frame, assets) {
  const t = frame / FPS;

  // state blends
  const fStar = ramp(t, B.forestIn, B.forestIn + 2.6) * (1 - ramp(t, B.forestOut, B.forestOut + 2.6));
  const fForest = ease(ramp(t, B.forestIn + 0.2, B.forestIn + 3.0)) * (1 - ease(ramp(t, B.forestOut - 0.2, B.forestOut + 2.6)));
  const fGlobe = ramp(t, B.globeIn, B.globeIn + 3.0);
  const fHome = ramp(t, B.homeIn, B.homeDone);
  const fWarm = ease(ramp(t, B.connect + 1.0, B.homeDone - 0.6));
  const fEnd = ease(ramp(t, B.endCard, B.endCard + 1.3));
  const zoom = 1 + 0.05 * Math.sin((Math.PI * Math.min(t, 44)) / 44);
  const rot = 0.22 * (t - B.globeIn) + 0.6;

  // server visibility: 1 lit, 0 hidden
  const vis = [];
  for (let k = 0; k < 9; k++) {
    const tv = B.vanishStart + VANISH_ORDER.indexOf(k) * B.vanishStep;
    vis.push(1 - ease(ramp(t, tv, tv + 0.9)));
  }
  const reveal = ease(ramp(t, B.userArrive, B.userArrive + 0.9));   // the chosen server, for its user only
  const back = ease(ramp(t, B.globeIn, B.globeIn + 2.0));          // every light returns in the last scene

  // particle positions for this frame
  const pos = new Array(N);
  for (let i = 0; i < N; i++) {
    const p = P[i];
    const wob = 5;
    const mx = W / 2 + (p.mx + Math.sin(t * 0.21 + p.ph) * wob - W / 2) * zoom;
    const my = H / 2 + (p.my + Math.cos(t * 0.17 + p.ph * 1.3) * wob - H / 2) * zoom;
    const eS = ease(clamp(fStar * 1.35 - p.d * 0.35));
    const eG = ease(clamp(fGlobe * 1.4 - p.d * 0.4));
    const eH = ease(clamp(fHome * 1.5 - p.d * 0.5));
    const sx = p.sx - (t - 21.5) * 3.0, sy = p.sy - (t - 21.5) * 1.2;   // the sky drifts, slowly
    const c = Math.cos(rot), s = Math.sin(rot);
    const gx3 = p.vx * c + p.vz * s, gz3 = -p.vx * s + p.vz * c;
    const gx = GLOBE.x + gx3 * GLOBE.r, gy = GLOBE.y - p.vy * GLOBE.r;
    let x = lerp(mx, sx, eS), y = lerp(my, sy, eS);
    x = lerp(x, gx, eG); y = lerp(y, gy, eG);
    x = lerp(x, p.hx, eH); y = lerp(y, p.hy, eH);
    pos[i] = { x, y, mx, my, eS, eG, eH, depth: gz3 };
  }

  // ----- background -----
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);
  if (fForest > 0) {
    const g = ctx.createLinearGradient(0, 240, 0, 860);
    g.addColorStop(0, 'rgba(22,38,74,0)');
    g.addColorStop(1, `rgba(26,46,90,${0.6 * fForest})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  if (fWarm > 0) {
    // the warm room: the only place this colour is used
    ctx.globalCompositeOperation = 'lighter';
    const hy = lerp(HOME.y - 110, HOME.y - 150, fEnd);
    glow(ctx, HOME.x, hy, lerp(560, 780, fEnd), WARM, lerp(0.2, 0.26, fEnd) * fWarm * ease(fHome));
    ctx.globalCompositeOperation = 'source-over';
  }

  ctx.globalCompositeOperation = 'lighter';

  // ----- map edges -----
  const edgeBase = (1 - ease(fStar)) * (1 - ease(ramp(t, B.globeIn, B.globeIn + 1.6)));
  if (edgeBase > 0.003) {
    ctx.lineWidth = 1.2;
    for (const [i, j] of EDGES) {
      let a = 0.16 * edgeBase;
      for (const n of [i, j]) if (P[n].server >= 0) a *= vis[P[n].server];
      if (a <= 0.003) continue;
      ctx.strokeStyle = rgba(COOL, a);
      ctx.beginPath(); ctx.moveTo(pos[i].x, pos[i].y); ctx.lineTo(pos[j].x, pos[j].y); ctx.stroke();
    }
  }

  // ----- globe connections and outline -----
  const fLink = ease(ramp(t, B.connect, B.connect + 3.2)) * (1 - ease(ramp(t, B.homeIn + 0.3, B.homeIn + 2.2)));
  if (fGlobe > 0 && fHome < 1) {
    const gA = ease(ramp(t, B.globeIn + 1.2, B.globeIn + 3.2)) * (1 - ease(ramp(t, B.homeIn, B.homeIn + 1.6)));
    ring(ctx, GLOBE.x, GLOBE.y, GLOBE.r + 6, mix(COOL, WARM, fWarm), 0.16 * gA, 1.5);
    if (fLink > 0.003) {
      const col = mix(COOL, WARM, fWarm);
      ctx.lineWidth = 1.4;
      for (const [i, j, u] of LINKS) {
        const a = pos[i], b = pos[j];
        const front = clamp((a.depth + b.depth) * 0.5 + 0.55);
        const grow = ease(clamp(fLink * 1.6 - u * 0.6));
        if (grow <= 0 || front <= 0) continue;
        const mxp = (a.x + b.x) / 2, myp = (a.y + b.y) / 2;
        const lift = 1 + 0.22 * Math.hypot(b.x - a.x, b.y - a.y) / GLOBE.r;
        const cx = GLOBE.x + (mxp - GLOBE.x) * lift, cy = GLOBE.y + (myp - GLOBE.y) * lift;
        ctx.strokeStyle = rgba(col, 0.34 * front * fLink);
        ctx.beginPath(); ctx.moveTo(a.x, a.y);
        // partial quadratic, drawn as short segments so it can grow
        const steps = 14, upto = Math.max(1, Math.round(steps * grow));
        for (let s = 1; s <= upto; s++) {
          const q = s / steps, iq = 1 - q;
          ctx.lineTo(iq * iq * a.x + 2 * iq * q * cx + q * q * b.x, iq * iq * a.y + 2 * iq * q * cy + q * q * b.y);
        }
        ctx.stroke();
      }
    }
  }

  // ----- home outline -----
  const fLine = ease(ramp(t, B.homeIn + 1.6, B.homeDone + 0.4));
  const homeScale = lerp(1, 1.62, fEnd);
  const homeT = (x, y) => [HOME.x + (x - HOME.x) * homeScale, (HOME.y - 150) + (y - (HOME.y - 150)) * homeScale + 30 * fEnd];
  if (fLine > 0.003) {
    const a = fLine * lerp(0.85, 0.26, fEnd);
    ctx.strokeStyle = rgba(WARM, a); ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    P.homeLines.forEach((l, li) => {
      if (li >= 2) ctx.strokeStyle = rgba(WARM, fLine * 0.85 * (1 - fEnd));
      else ctx.strokeStyle = rgba(WARM, fLine * lerp(0.85, 0.5, fEnd));
      ctx.beginPath();
      l.forEach((pt, i) => { const [x, y] = homeT(pt[0], pt[1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.stroke();
    });
    // the lit window
    const [wx, wy] = homeT(HOME.x, HOME.y - 88);
    ctx.fillStyle = rgba(WARM, 0.55 * fLine * (1 - fEnd));
    ctx.fillRect(wx - 32 * homeScale, wy - 32 * homeScale, 64 * homeScale, 64 * homeScale);
    glow(ctx, wx, wy, 230 * homeScale, WARM, 0.42 * fLine * (1 - fEnd));
  }

  // ----- particles: nodes, stars, world, home -----
  const noticedA = ease(ramp(t, B.noticed, B.noticed + 1.0)) * (1 - ease(ramp(t, B.lightOff + 0.5, B.lightOff + 1.7)));
  for (let i = 0; i < N; i++) {
    const p = P[i], q = pos[i];
    const isNode = i < NODES, k = p.server;
    let aMap = isNode ? 0.62 : 0;
    let size = isNode ? 2.6 : 1.8;
    let col = COOL;
    let halo = 0, haloCol = COOL;
    if (k >= 0) {
      let v = Math.max(vis[k], back);
      size = 5.2;
      aMap = v;
      halo = v * (0.5 + 0.08 * Math.sin(t * 1.7 + p.ph));
      if (k === CHOSEN && back < 1) {
        const rv = reveal * (1 - back);
        if (rv > v) { aMap = rv; halo = rv * 0.55; haloCol = MINT; col = mix(COOL, MINT, 0.6); }
      }
    }
    const tw = 0.72 + 0.28 * Math.sin(t * p.tw + p.ph);
    const aStar = p.star * tw;
    let a = lerp(aMap, aStar, q.eS);
    let c = mix(col, ICE, q.eS);
    let sz = lerp(size, 1.2 + p.star * 1.6, q.eS);
    if (q.eG > 0) {
      const depthA = lerp(1, clamp(0.22 + 0.78 * (q.depth * 0.5 + 0.5)), 1 - q.eH);
      a = lerp(a, 0.95 * depthA, q.eG);
      sz = lerp(sz, lerp(2.4, 2.0, q.eH), q.eG);
      c = mix(c, mix(COOL, WARM, fWarm), q.eG);
      a *= p.house ? 1 - fEnd : lerp(1, 0.7, fEnd);
    }
    const serverness = (1 - q.eS) * (1 - q.eG);
    let x = q.x, y = q.y;
    if (fEnd > 0) { [x, y] = [lerp(x, homeT(p.hx, p.hy)[0], 1), lerp(y, homeT(p.hx, p.hy)[1], 1)]; }
    if (noticedA > 0 && WATCHERS.includes(i)) { c = mix(c, HOSTILE, noticedA); a = Math.max(a, noticedA); sz += 1.4 * noticedA; glow(ctx, x, y, 26, HOSTILE, 0.5 * noticedA); }
    if (a <= 0.004) continue;
    if (halo * serverness > 0.003) {
      glow(ctx, x, y, 78, haloCol, halo * serverness);
      ring(ctx, x, y, 15, haloCol, 0.5 * halo * serverness, 1.4);
    }
    glow(ctx, x, y, sz * 5.5, c, a * 0.5);
    disc(ctx, x, y, sz, mix(c, ICE, 0.35), a);
  }

  // ----- probes, scene 1: they appear, then multiply -----
  const env1 = ease(ramp(t, B.probesStart, B.probesStart + 0.5)) * (1 - ease(ramp(t, 15.3, 17.6)));
  if (env1 > 0.003) {
    const N1 = 760;
    ctx.lineCap = 'round';
    for (let i = 0; i < N1; i++) {
      const birth = B.probesStart + (Math.log(i + 1) / Math.log(N1)) * (B.probesFull - B.probesStart);
      const age = t - birth;
      if (age < 0) break;
      const period = 1.5 + hash(i, 1) * 1.4;
      const loop = Math.floor(age / period), u = age / period - loop;
      const [ox, oy] = edgePoint(hash(i, loop, 2));
      const pick = hash(i, loop, 3);
      const target = (i < 60 || pick < 0.45) ? SERVER_NODES[Math.floor(hash(i, loop, 4) * 9)] : Math.floor(hash(i, loop, 5) * NODES);
      const tx = pos[target].x, ty = pos[target].y;
      const trav = clamp(u / 0.78);
      const hx = lerp(ox, tx, trav), hy = lerp(oy, ty, trav);
      const len = Math.hypot(tx - ox, ty - oy) || 1;
      const tail = Math.min(220, len * trav);
      const bx = hx - ((tx - ox) / len) * tail, by = hy - ((ty - oy) / len) * tail;
      const life = env1 * (u < 0.78 ? 1 : 1 - (u - 0.78) / 0.22);
      ctx.strokeStyle = rgba(HOSTILE, 0.055 * life); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.strokeStyle = rgba(HOSTILE, 0.75 * life); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(hx, hy); ctx.stroke();
      if (u >= 0.78) ring(ctx, tx, ty, 8 + 46 * ((u - 0.78) / 0.22), HOSTILE, 0.5 * life, 1.5);
      else disc(ctx, hx, hy, 2.4, HOSTILE, life);
    }
  }

  // ----- probes, scene 3: they pass through empty space -----
  const env3 = ease(ramp(t, 27.0, 29.0)) * (1 - ease(ramp(t, 43.4, 45.2)));
  if (env3 > 0.003) {
    const N3 = 84;
    ctx.lineCap = 'round';
    for (let i = 0; i < N3; i++) {
      const period = 3.0 + hash(i, 11) * 2.0;
      const age = t - 20 + hash(i, 12) * period;
      const loop = Math.floor(age / period), u = age / period - loop;
      const [ox, oy] = edgePoint(hash(i, loop, 13));
      let k = Math.floor(hash(i, loop, 14) * 9);
      if (k === CHOSEN) k = (k + 1) % 9;
      const viaServer = hash(i, loop, 15) < 0.7;
      const n = viaServer ? SERVER_NODES[k] : Math.floor(hash(i, loop, 16) * NODES);
      if (P[n].server === CHOSEN) continue;
      const tx = pos[n].mx, ty = pos[n].my;
      const dl = Math.hypot(tx - ox, ty - oy) || 1;
      const dx = (tx - ox) / dl, dy = (ty - oy) / dl;
      const L = 2700, head = u * L;
      const hx = ox + dx * head, hy = oy + dy * head;
      const tail = Math.min(300, head);
      ctx.strokeStyle = rgba(HOSTILE, 0.05 * env3); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(hx, hy); ctx.stroke();
      const g = ctx.createLinearGradient(hx - dx * tail, hy - dy * tail, hx, hy);
      g.addColorStop(0, rgba(HOSTILE, 0)); g.addColorStop(1, rgba(HOSTILE, 0.8 * env3));
      ctx.strokeStyle = g; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(hx - dx * tail, hy - dy * tail); ctx.lineTo(hx, hy); ctx.stroke();
      disc(ctx, hx, hy, 2.4, HOSTILE, env3);
      // a lit server answers a probe; a hidden one does not
      if (viaServer && head > dl && head < dl + 420) ring(ctx, tx, ty, 8 + (head - dl) * 0.12, HOSTILE, 0.55 * env3 * vis[k] * (1 - (head - dl) / 420), 1.5);
    }
  }

  // ----- the verified user -----
  const fUser = ease(ramp(t, B.userIn, B.userIn + 0.9)) * (1 - ease(ramp(t, B.globeIn - 0.2, B.globeIn + 1.2)));
  if (fUser > 0.003) {
    const sp = pos[SERVER_NODES[CHOSEN]];
    const go = ease(ramp(t, B.userIn + 0.9, B.userArrive));
    const cx = (USER.x + sp.mx) / 2, cy = Math.min(USER.y, sp.my) - 170;
    const bez = (q) => { const iq = 1 - q; return [iq * iq * USER.x + 2 * iq * q * cx + q * q * sp.mx, iq * iq * USER.y + 2 * iq * q * cy + q * q * sp.my]; };
    glow(ctx, USER.x, USER.y, 70, MINT, 0.45 * fUser);
    ring(ctx, USER.x, USER.y, 15 + 2 * Math.sin(t * 2), MINT, 0.6 * fUser, 1.6);
    disc(ctx, USER.x, USER.y, 5.5, mix(MINT, ICE, 0.4), fUser);
    if (go > 0) {
      ctx.strokeStyle = rgba(MINT, 0.6 * fUser); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(USER.x, USER.y);
      const steps = 48, upto = Math.round(steps * go);
      for (let s = 1; s <= upto; s++) { const [x, y] = bez(s / steps); ctx.lineTo(x, y); }
      ctx.stroke();
      const [hx, hy] = bez(go);
      if (go < 1) { glow(ctx, hx, hy, 34, MINT, 0.8 * fUser); disc(ctx, hx, hy, 4, ICE, fUser); }
    }
  }

  ctx.globalCompositeOperation = 'source-over';

  // ----- the dark forest -----
  if (fForest > 0.001) {
    const lightA = ease(ramp(t, B.lightOn, B.lightOn + 1.3)) * (1 - ease(ramp(t, B.lightOff, B.lightOff + 0.3)));
    FOREST.forEach((L, li) => {
      const yOff = (1 - fForest) * (560 + li * 160);
      if (li === 1) {
        // the small light sits between the far trees and the near ones
        const ly = LIGHT.y + (1 - fForest) * 560;
        ctx.globalCompositeOperation = 'lighter';
        if (noticedA > 0) {
          const grow = easeOut(ramp(t, B.noticed + 0.5, B.noticed + 2.0));
          ctx.lineWidth = 1.4;
          for (const w of WATCHERS) {
            const a = pos[w];
            const g = ctx.createLinearGradient(a.x, a.y, LIGHT.x, ly);
            g.addColorStop(0, rgba(HOSTILE, 0.7 * noticedA)); g.addColorStop(1, rgba(HOSTILE, 0.25 * noticedA));
            ctx.strokeStyle = g;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(lerp(a.x, LIGHT.x, grow), lerp(a.y, ly, grow)); ctx.stroke();
          }
        }
        if (lightA > 0.003) {
          const fl = 0.9 + 0.1 * Math.sin(t * 5.3) * Math.sin(t * 1.9);
          glow(ctx, LIGHT.x, ly, 150, ICE, 0.42 * lightA * fl);
          glow(ctx, LIGHT.x, ly, 34, ICE, 0.9 * lightA * fl);
          disc(ctx, LIGHT.x, ly, 4.2, [255, 255, 255], lightA);
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.fillStyle = L.color;
      ctx.fillRect(0, L.base - 14 + yOff, W, H);
      for (const tr of L.trees) {
        const bx = tr.x, by = L.base + yOff, top = by - tr.h;
        ctx.beginPath();
        ctx.moveTo(bx + tr.lean * tr.h, top);
        for (let j = 1; j <= tr.tiers; j++) {
          const f = j / tr.tiers, y = top + tr.h * f, wj = tr.w * Math.pow(f, 0.85);
          ctx.lineTo(bx + wj, y); if (j < tr.tiers) ctx.lineTo(bx + wj * 0.5, y - tr.h * 0.02);
        }
        for (let j = tr.tiers; j >= 1; j--) {
          const f = j / tr.tiers, y = top + tr.h * f, wj = tr.w * Math.pow(f, 0.85);
          if (j < tr.tiers) ctx.lineTo(bx - wj * 0.5, y - tr.h * 0.02); ctx.lineTo(bx - wj, y);
        }
        ctx.closePath(); ctx.fill();
      }
    });
  }

  // ----- vignette -----
  {
    const g = ctx.createRadialGradient(W / 2, H / 2, 520, W / 2, H / 2, 1180);
    g.addColorStop(0, 'rgba(4,6,10,0)'); g.addColorStop(1, 'rgba(4,6,10,0.62)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  // ----- on-screen text -----
  // title
  {
    const a = fade(t, B.titleIn, B.titleOut, 1.2, 1.0);
    if (a > 0.003) {
      scrim(ctx, W / 2, 470, 900, 330, 0.74 * a);
      const rise = (1 - easeOut(ramp(t, B.titleIn, B.titleIn + 1.6))) * 18;
      text(ctx, TITLE[0], W / 2, 490 + rise, '800 176px Outfit', ICE, a);
      text(ctx, TITLE[1], W / 2, 590 + rise, '500 58px Inter', ICE, a * 0.92);
    }
  }
  // the 424% figure
  {
    const a = fade(t, B.statIn, B.statOut, 1.0, 0.9);
    if (a > 0.003) {
      scrim(ctx, W / 2, 500, 880, 400, 0.86 * a);
      text(ctx, STAT.label, W / 2, 330, '600 52px Inter', ICE, a * 0.95);
      text(ctx, STAT.value, W / 2, 570, '800 268px Outfit', ICE, a);
      text(ctx, STAT.tail, W / 2, 664, '600 58px Inter', ICE, a * 0.95);
      text(ctx, STAT.source, W / 2, 736, '500 34px Inter', MUTED, a);
    }
  }
  // the counter
  {
    const a = fade(t, B.counterIn, B.counterOut, 0.9, 0.9);
    if (a > 0.003) {
      const v = Math.round(COUNTER.value * easeOut(ramp(t, B.counterIn + 0.3, B.counterDone)));
      scrim(ctx, W / 2, 680, 900, 250, 0.84 * a);
      const s = v.toLocaleString('en-US');
      ctx.font = '800 150px Outfit';
      const dw = Math.max(...'0123456789'.split('').map((d) => ctx.measureText(d).width));
      const cw = ctx.measureText(',').width;
      const widthOf = (str) => str.split('').reduce((w, ch) => w + (ch === ',' ? cw : dw), 0);
      let x = W / 2 + widthOf(s) / 2;           // fixed-width cells: digits never jitter while counting
      for (let i = s.length - 1; i >= 0; i--) {
        const ch = s[i], w = ch === ',' ? cw : dw;
        text(ctx, ch, x - w / 2, 672, '800 150px Outfit', ICE, a);
        x -= w;
      }
      text(ctx, COUNTER.label, W / 2, 750, '600 58px Inter', ICE, a * 0.95);
      text(ctx, COUNTER.source, W / 2, 810, '500 34px Inter', MUTED, a);
    }
  }
  // Open Source. Open Data. Open Science.
  {
    const xs = [470, 960, 1450], ins = [B.open1, B.open2, B.open3];
    for (let i = 0; i < 3; i++) {
      const a = fade(t, ins[i], B.openOut, 0.6, 1.0);
      text(ctx, OPEN[i], xs[i], 176, '700 76px Outfit', mix(ICE, WARM, 0.25 * fWarm), a);
    }
  }
  // end card
  if (fEnd > 0.003) {
    const a = ease(ramp(t, B.endCard + 0.4, B.endCard + 1.5));
    const lw = 680, lh = lw * (assets.logo.height / assets.logo.width);
    ctx.globalAlpha = a;
    ctx.drawImage(assets.logo, W / 2 - lw / 2, 380, lw, lh);
    ctx.globalAlpha = 1;
    text(ctx, END[0], W / 2, 676, '700 70px Outfit', ICE, a);
    text(ctx, END[1], W / 2, 752, '500 46px Inter', ICE, a * 0.9);
  }

  // ----- captions (burned in; pass assets.captions === false for a clean plate) -----
  if (assets.captions !== false) drawCaption(ctx, t);
}

function drawCaption(ctx, t) {
  for (const [a0, a1, str] of cues) {
    if (t < a0 || t >= a1) continue;
    const lines = str.split(' / ');
    const a = Math.min(ramp(t, a0, a0 + 0.15), 1 - ramp(t, a1 - 0.15, a1));
    ctx.font = '600 44px Inter';
    const lh = 58, padX = 34, padY = 20;
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + padX * 2;
    const h = lines.length * lh + padY * 2 - 8;
    const x = W / 2 - w / 2, y = H - 52 - h;
    ctx.fillStyle = `rgba(4,6,10,${0.78 * a})`;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill();
    lines.forEach((l, i) => text(ctx, l, W / 2, y + padY + 42 + i * lh, '600 44px Inter', [255, 255, 255], a));
  }
}

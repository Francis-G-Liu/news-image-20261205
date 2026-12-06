// news-image-20261205 v8: "The World in One Day" - an illustrated front page for
// Saturday 5 December 2026. Node standard library only: this file draws every
// pixel itself (own 5x7 bitmap font, own shapes) and encodes a truecolour PNG
// with zlib. No network, no randomness outside a fixed seed: two runs write
// identical bytes.
// Run: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { join } from 'node:path';

const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H * 3);

// ---- deterministic helpers -------------------------------------------------
function hash2(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) >>> 0;
  h = ((h ^ (h >> 13)) * 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}
type RGB = [number, number, number];
function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
}
function blendPx(x: number, y: number, c: RGB, a: number): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = Math.round(px[i]! * (1 - a) + c[0] * a);
  px[i + 1] = Math.round(px[i + 1]! * (1 - a) + c[1] * a);
  px[i + 2] = Math.round(px[i + 2]! * (1 - a) + c[2] * a);
}
function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) setPx(xx, yy, c);
}
function strokeRect(x: number, y: number, w: number, h: number, c: RGB, t = 2): void {
  fillRect(x, y, w, t, c); fillRect(x, y + h - t, w, t, c);
  fillRect(x, y, t, h, c); fillRect(x + w - t, y, t, h, c);
}
function gradRect(x: number, y: number, w: number, h: number, top: RGB, bot: RGB): void {
  for (let yy = 0; yy < h; yy++) {
    const f = h <= 1 ? 0 : yy / (h - 1);
    const c: RGB = [
      Math.round(top[0] + (bot[0] - top[0]) * f),
      Math.round(top[1] + (bot[1] - top[1]) * f),
      Math.round(top[2] + (bot[2] - top[2]) * f),
    ];
    for (let xx = 0; xx < w; xx++) setPx(x + xx, y + yy, c);
  }
}
function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let yy = cy - r; yy <= cy + r; yy++)
    for (let xx = cx - r; xx <= cx + r; xx++)
      if ((xx - cx) * (xx - cx) + (yy - cy) * (yy - cy) <= r * r) setPx(xx, yy, c);
}
function ringCircle(cx: number, cy: number, r: number, c: RGB, t = 2): void {
  for (let yy = cy - r; yy <= cy + r; yy++)
    for (let xx = cx - r; xx <= cx + r; xx++) {
      const d = Math.sqrt((xx - cx) * (xx - cx) + (yy - cy) * (yy - cy));
      if (d <= r && d >= r - t) setPx(xx, yy, c);
    }
}
function line(x0: number, y0: number, x1: number, y1: number, c: RGB, t = 2): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let s = 0; s <= steps; s++) {
    const x = Math.round(x0 + ((x1 - x0) * s) / steps);
    const y = Math.round(y0 + ((y1 - y0) * s) / steps);
    fillCircle(x, y, Math.floor(t / 2), c);
  }
}
function fillPoly(pts: [number, number][], c: RGB): void {
  let minY = H, maxY = 0;
  for (const p of pts) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
  for (let y = Math.max(0, minY); y <= Math.min(H - 1, maxY); y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!, b = pts[(i + 1) % pts.length]!;
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
        xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
      }
    }
    xs.sort((m, n) => m - n);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = Math.round(xs[k]!); x <= Math.round(xs[k + 1]!); x++) setPx(x, y, c);
    }
  }
}
function grain(x: number, y: number, w: number, h: number, amp: number): void {
  for (let yy = y; yy < y + h; yy++)
    for (let xx = x; xx < x + w; xx++) {
      const n = Math.round((hash2(xx, yy) - 0.5) * 2 * amp);
      const i = (yy * W + xx) * 3;
      px[i] = Math.max(0, Math.min(255, px[i]! + n));
      px[i + 1] = Math.max(0, Math.min(255, px[i + 1]! + n));
      px[i + 2] = Math.max(0, Math.min(255, px[i + 2]! + n));
    }
}

// ---- 5x7 bitmap font (caps, digits, punctuation) ---------------------------
const F: Record<string, string[]> = {
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  D: ['###..', '#..#.', '#...#', '#...#', '#...#', '#..#.', '###..'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.####', '#....', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '.#.#.', '..#..', '..#..', '..#..', '.#.#.', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#..##', '#.#.#', '##..#', '#...#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  '3': ['#####', '...#.', '..#..', '...#.', '....#', '#...#', '.###.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '..#..', '..#..', '..#..'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.##..', '.##..'],
  ',': ['.....', '.....', '.....', '.....', '.##..', '.##..', '.#...'],
  ':': ['.....', '.##..', '.##..', '.....', '.##..', '.##..', '.....'],
  ';': ['.....', '.##..', '.##..', '.....', '.##..', '.##..', '.#...'],
  "'": ['..#..', '..#..', '.#...', '.....', '.....', '.....', '.....'],
  '"': ['.#.#.', '.#.#.', '.#.#.', '.....', '.....', '.....', '.....'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '/': ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'],
  '(': ['...#.', '..#..', '.#...', '.#...', '.#...', '..#..', '...#.'],
  ')': ['.#...', '..#..', '...#.', '...#.', '...#.', '..#..', '.#...'],
  '%': ['##..#', '##.#.', '....#', '...#.', '..#..', '.#...', '#..##'],
  $: ['..#..', '.####', '#.#..', '.###.', '..#.#', '####.', '..#..'],
  '&': ['.##..', '#..#.', '#.#..', '.#...', '#.#.#', '#..#.', '.##.#'],
  '*': ['.....', '#.#.#', '.###.', '#####', '.###.', '#.#.#', '.....'],
  '=': ['.....', '.....', '#####', '.....', '#####', '.....', '.....'],
  '<': ['...#.', '..#..', '.#...', '#....', '.#...', '..#..', '...#.'],
  '>': ['.#...', '..#..', '...#.', '....#', '...#.', '..#..', '.#...'],
  '#': ['.#.#.', '.#.#.', '#####', '.#.#.', '#####', '.#.#.', '.#.#.'],
};
function textW(s: string, scale: number): number { return s.length * 6 * scale - scale; }
function drawText(x: number, y: number, s: string, scale: number, c: RGB, bold = false): void {
  const up = s.toUpperCase();
  for (let i = 0; i < up.length; i++) {
    const g = F[up[i]!] ?? F['?']!;
    const gx = x + i * 6 * scale;
    for (let r = 0; r < 7; r++)
      for (let col = 0; col < 5; col++)
        if (g[r]![col] === '#') {
          fillRect(gx + col * scale, y + r * scale, scale, scale, c);
          if (bold) fillRect(gx + col * scale + 1, y + r * scale, scale, scale, c);
        }
  }
}
function drawTextC(cx: number, y: number, s: string, scale: number, c: RGB, bold = false): void {
  drawText(Math.round(cx - textW(s, scale) / 2), y, s, scale, c, bold);
}
function wrap(s: string, maxChars: number): string[] {
  const words = s.toUpperCase().split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (cur === '') cur = w;
    else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}
function drawWrap(x: number, y: number, s: string, scale: number, c: RGB, maxChars: number, lineGap = 3): number {
  const lines = wrap(s, maxChars);
  lines.forEach((ln, i) => drawText(x, y + i * (7 * scale + lineGap), ln, scale, c));
  return y + lines.length * (7 * scale + lineGap);
}

// ---- palette ---------------------------------------------------------------
const INK: RGB = [24, 28, 38];
const NAVY: RGB = [18, 38, 74];
const RED: RGB = [176, 32, 40];
const PAPER: RGB = [247, 241, 227];
const TEAL: RGB = [14, 96, 110];
const GOLD: RGB = [196, 138, 28];
const GREY: RGB = [92, 96, 104];
const SKY1: RGB = [168, 205, 232];
const SKY2: RGB = [240, 214, 170];
const SEA1: RGB = [36, 110, 148];
const SEA2: RGB = [16, 62, 96];
const SAND: RGB = [222, 190, 130];
const LAND: RGB = [120, 158, 96];

function chip(x: number, y: number, label: string, bg: RGB, fg: RGB): void {
  const w = textW(label, 1) + 10;
  fillRect(x, y, w, 13, bg);
  drawText(x + 5, y + 3, label, 1, fg, true);
}

// ---- scenes (v1 skeleton, refined next steps) ------------------------------
function hormuzScene(x: number, y: number, w: number, h: number): void {
  gradRect(x, y, w, Math.round(h * 0.42), SKY1, SKY2);
  gradRect(x, y + Math.round(h * 0.42), w, h - Math.round(h * 0.42), SEA1, SEA2);
  // sun + clouds
  fillCircle(x + w - 70, y + 42, 20, [250, 205, 90]);
  ringCircle(x + w - 70, y + 42, 26, [250, 205, 90], 2);
  for (const [cx, cy, r] of [[90, 34, 16], [120, 30, 12], [300, 26, 14]] as [number, number, number][]) {
    fillCircle(x + cx, y + cy, r, [252, 250, 246]);
    fillCircle(x + cx + r, y + cy + 3, Math.round(r * 0.7), [252, 250, 246]);
  }
  // land: Iran north (top-left), Oman south (bottom-right)
  fillPoly([[x, y + 58], [x + 210, y + 44], [x + 300, y + 86], [x + 190, y + 112], [x, y + 104]], SAND);
  fillPoly([[x + w, y + h], [x + w, y + h - 52], [x + w - 190, y + h - 40], [x + w - 250, y + h]], SAND);
  drawText(x + 12, y + 66, 'IRAN', 2, INK, true);
  drawText(x + w - 72, y + h - 22, 'OMAN', 2, INK, true);
  drawText(x + 12, y + h - 24, 'FUJAIRAH 18 NM E', 1, [240, 248, 255], true);
  // tanker
  const ty = y + Math.round(h * 0.58);
  fillPoly([[x + 120, ty], [x + 400, ty], [x + 378, ty + 34], [x + 150, ty + 34]], [38, 44, 58]);
  fillRect(x + 330, ty - 34, 52, 34, [232, 234, 238]);
  fillRect(x + 338, ty - 26, 10, 8, NAVY); fillRect(x + 354, ty - 26, 10, 8, NAVY);
  fillRect(x + 150, ty - 12, 160, 12, [176, 60, 48]);
  for (let i = 0; i < 5; i++) fillCircle(x + 172 + i * 34, ty + 14, 6, [240, 200, 90]);
  // smoke + flame at bow (soft grey puffs drifting left)
  for (let i = 0; i < 6; i++) {
    const sx = x + 142 - i * 13, sy = ty - 18 - i * 9, sr = 7 + i * 2;
    fillCircle(sx, sy, sr, [128, 132, 140]);
    fillCircle(sx - 4, sy - 3, Math.max(3, sr - 4), [160, 164, 172]);
  }
  fillPoly([[x + 128, ty - 2], [x + 146, ty - 22], [x + 158, ty - 2]], [240, 130, 30]);
  fillPoly([[x + 136, ty - 2], [x + 146, ty - 14], [x + 152, ty - 2]], [252, 200, 60]);
  // mines (positions scale with scene height)
  const mineAt = (mx: number, fy: number): void => {
    const my = Math.round(h * fy);
    fillCircle(x + mx, y + my, 11, [30, 32, 40]);
    for (let a = 0; a < 8; a++) {
      const ang = (a * Math.PI) / 4;
      line(x + mx, y + my, x + mx + Math.round(Math.cos(ang) * 17), y + my + Math.round(Math.sin(ang) * 17), [30, 32, 40], 3);
    }
    fillCircle(x + mx - 3, y + my - 3, 3, [220, 220, 220]);
  };
  mineAt(460, 0.62); mineAt(502, 0.74); mineAt(428, 0.80);
  drawText(x + 440, y + Math.round(h * 0.62) - 26, 'MINES?', 1, [240, 248, 255], true);
  // F-16 silhouette: fuselage, swept wings, tail fin, canopy
  const fx = x + 468, fy = y + 36;
  fillPoly([[fx, fy + 8], [fx + 34, fy], [fx + 78, fy + 6], [fx + 84, fy + 12], [fx + 40, fy + 16], [fx + 6, fy + 14]], [40, 48, 66]);
  fillPoly([[fx + 34, fy + 12], [fx + 52, fy + 30], [fx + 38, fy + 28], [fx + 26, fy + 16]], [40, 48, 66]);
  fillPoly([[fx + 6, fy + 8], [fx - 4, fy - 6], [fx + 10, fy - 2]], [40, 48, 66]);
  fillCircle(fx + 58, fy + 7, 5, [150, 200, 230]);
  line(fx + 84, fy + 12, fx + 104, fy + 20, [200, 210, 220], 2);
  drawText(x + 452, y + 76, 'F-16 DOWN FRI', 1, INK, true);
  // drone rescue boat with label clear of the hull
  fillPoly([[x + 250, ty + 58], [x + 310, ty + 58], [x + 300, ty + 70], [x + 260, ty + 70]], [240, 240, 240]);
  fillRect(x + 272, ty + 48, 16, 10, RED);
  fillRect(x + 320, ty + 50, 118, 13, NAVY);
  drawText(x + 326, ty + 53, 'DRONE BOAT RESCUE', 1, [255, 255, 255], true);
  // waves
  for (let r = 0; r < 4; r++)
    for (let i = 0; i < 9; i++) {
      const wx = x + 24 + i * 66 + (r % 2) * 26;
      const wy = y + Math.round(h * 0.5) + r * 26;
      line(wx, wy, wx + 22, wy - 5, [190, 225, 245], 2);
      line(wx + 22, wy - 5, wx + 44, wy, [190, 225, 245], 2);
    }
  strokeRect(x, y, w, h, INK, 3);
  chip(x + 10, y + 10, 'LEAD 1-3', RED, [255, 255, 255]);
}

function worldStrip(x: number, y: number, w: number, h: number): void {
  gradRect(x, y, w, h, [214, 232, 242], [238, 244, 238]);
  // graticule
  for (let i = 1; i < 10; i++) line(x + Math.round((w * i) / 10), y + 4, x + Math.round((w * i) / 10), y + h - 4, [190, 208, 220], 1);
  for (let i = 1; i < 4; i++) line(x + 4, y + Math.round((h * i) / 4), x + w - 4, y + Math.round((h * i) / 4), [190, 208, 220], 1);
  // chunky stylised continents (coords in a 100x100 box over the strip)
  const S = (pts: [number, number][]): [number, number][] =>
    pts.map(([a, b]) => [x + Math.round((a / 100) * w), y + Math.round((b / 100) * h)] as [number, number]);
  fillPoly(S([[3, 26], [7, 12], [15, 8], [22, 12], [25, 22], [21, 36], [17, 46], [12, 44], [8, 38], [4, 34]]), LAND); // N America
  fillPoly(S([[19, 52], [26, 50], [30, 58], [29, 74], [25, 92], [21, 86], [18, 66]]), LAND); // S America
  fillPoly(S([[43, 20], [48, 10], [55, 10], [58, 20], [54, 30], [47, 32], [43, 27]]), LAND); // Europe
  fillPoly(S([[45, 38], [54, 34], [60, 42], [59, 60], [54, 80], [48, 78], [44, 58]]), [196, 168, 96]); // Africa
  fillPoly(S([[59, 16], [70, 8], [84, 10], [91, 20], [88, 32], [79, 30], [76, 42], [70, 48], [66, 36], [60, 30]]), LAND); // Asia
  fillPoly(S([[69, 52], [73, 50], [74, 58], [71, 62], [69, 57]]), LAND); // SE Asia islands hint
  fillPoly(S([[82, 60], [90, 56], [94, 64], [92, 76], [85, 78], [81, 69]]), [196, 168, 96]); // Oceania
  drawText(x + Math.round(w * 0.06), y + Math.round(h * 0.24), 'N AMERICA', 1, INK, true);
  drawText(x + Math.round(w * 0.185), y + Math.round(h * 0.68), 'S AMERICA', 1, INK, true);
  drawText(x + Math.round(w * 0.445), y + Math.round(h * 0.20), 'EUROPE', 1, INK, true);
  drawText(x + Math.round(w * 0.485), y + Math.round(h * 0.68), 'AFRICA', 1, INK, true);
  drawText(x + Math.round(w * 0.735), y + Math.round(h * 0.16), 'ASIA', 1, INK, true);
  drawText(x + Math.round(w * 0.835), y + Math.round(h * 0.66), 'OCEANIA', 1, INK, true);
  const pins: [number, number, string][] = [
    [62, 32, '1'], [52, 24, '5'], [78, 30, '7'], [66, 36, '8'], [55, 16, '9'],
    [14, 32, '10'], [58, 30, '11'], [86, 24, '13'], [52, 48, '20'], [50, 60, '21'],
    [47, 46, '22'], [88, 68, '33'],
  ];
  for (const [a, b, n] of pins) {
    const pxp = x + Math.round((a / 100) * w), pyp = y + Math.round((b / 100) * h);
    fillCircle(pxp, pyp, 10, RED);
    ringCircle(pxp, pyp, 10, [255, 255, 255], 2);
    drawText(Math.round(pxp - (n.length * 6 - 1) / 2), pyp - 3, n, 1, [255, 255, 255], true);
  }
  fillRect(x + 8, y + 8, 330, 20, NAVY);
  drawText(x + 16, y + 12, 'WHERE IT HAPPENED - 5 DEC 2026', 2, [255, 255, 255], true);
  drawText(x + w - 250, y + h - 18, 'PINS = STORY NUMBERS BELOW', 1, NAVY, true);
  strokeRect(x, y, w, h, INK, 3);
}

// ---- small scene icons for the continent panels ----------------------------
function iconTunnel(x: number, y: number): void {
  fillRect(x, y + 18, 56, 38, [90, 96, 108]);
  fillPoly([[x + 8, y + 56], [x + 8, y + 34], [x + 28, y + 20], [x + 48, y + 34], [x + 48, y + 56]], [24, 26, 32]);
  fillPoly([[x + 22, y + 52], [x + 28, y + 34], [x + 34, y + 52]], [240, 130, 30]);
  fillPoly([[x + 25, y + 52], [x + 28, y + 42], [x + 31, y + 52]], [252, 200, 60]);
  fillCircle(x + 28, y + 24, 6, [150, 154, 162]); fillCircle(x + 36, y + 18, 5, [170, 174, 182]);
}
function iconDam(x: number, y: number): void {
  gradRect(x, y + 30, 56, 26, SEA1, SEA2);
  fillPoly([[x + 6, y + 56], [x + 14, y + 22], [x + 42, y + 22], [x + 50, y + 56]], [150, 156, 166]);
  fillRect(x + 24, y + 22, 8, 34, [120, 128, 140]);
  line(x + 4, y + 6, x + 30, y + 18, RED, 3);
  fillPoly([[x + 30, y + 18], [x + 24, y + 12], [x + 34, y + 10]], RED);
  fillCircle(x + 40, y + 26, 7, [240, 150, 40]);
}
function iconTent(x: number, y: number): void {
  fillCircle(x + 44, y + 12, 9, [250, 205, 90]);
  fillPoly([[x + 4, y + 52], [x + 26, y + 22], [x + 48, y + 52]], [214, 170, 110]);
  fillPoly([[x + 20, y + 52], [x + 26, y + 36], [x + 32, y + 52]], [90, 66, 40]);
  line(x + 2, y + 56, x + 54, y + 56, [160, 120, 70], 3);
  line(x + 8, y + 50, x + 14, y + 44, [160, 120, 70], 2);
}
function iconCourt(x: number, y: number): void {
  fillPoly([[x + 4, y + 16], [x + 28, y + 4], [x + 52, y + 16]], NAVY);
  fillRect(x + 4, y + 16, 48, 5, NAVY);
  for (let i = 0; i < 4; i++) fillRect(x + 8 + i * 12, y + 23, 6, 24, [200, 204, 212]);
  fillRect(x + 2, y + 48, 52, 6, NAVY);
  fillCircle(x + 28, y + 12, 4, [250, 205, 90]);
}
function iconPlane(x: number, y: number): void {
  gradRect(x, y, 56, 30, SKY1, SKY2);
  fillPoly([[x + 2, y + 14], [x + 30, y + 6], [x + 54, y + 12], [x + 30, y + 18], [x + 8, y + 20]], [70, 84, 110]);
  fillPoly([[x + 24, y + 14], [x + 34, y + 26], [x + 26, y + 24]], [50, 62, 84]);
  fillCircle(x + 40, y + 11, 3, [180, 220, 245]);
  for (const [lx, ly] of [[10, 34], [24, 40], [38, 34], [17, 48], [32, 50]] as [number, number][]) {
    fillRect(x + lx, y + ly, 8, 10, [252, 252, 250]);
    strokeRect(x + lx, y + ly, 8, 10, GREY, 1);
    line(x + lx + 2, y + ly + 4, x + lx + 6, y + ly + 4, GREY, 1);
  }
}
function iconCricket(x: number, y: number): void {
  fillPoly([[x + 14, y + 52], [x + 34, y + 10], [x + 42, y + 14], [x + 26, y + 52]], [214, 170, 110]);
  fillRect(x + 36, y + 4, 6, 12, [90, 66, 40]);
  fillCircle(x + 46, y + 40, 8, RED);
  line(x + 41, y + 34, x + 51, y + 46, [255, 255, 255], 2);
  line(x + 2, y + 56, x + 54, y + 56, LAND, 3);
}
function panel(x: number, y: number, title: string, icon: (a: number, b: number) => void, items: string[]): void {
  fillRect(x, y, 312, 132, [255, 253, 247]);
  strokeRect(x, y, 312, 132, INK, 2);
  fillRect(x, y, 312, 24, TEAL);
  drawText(x + 10, y + 6, title, 2, [255, 255, 255], true);
  icon(x + 8, y + 34);
  let ty = y + 32;
  for (const it of items) {
    ty = drawWrap(x + 70, ty, it, 1, INK, 40, 3) + 3;
  }
}

// ---- page ------------------------------------------------------------------
function main(): void {
  fillRect(0, 0, W, H, PAPER);
  grain(0, 0, W, H, 3);
  // masthead
  fillRect(0, 0, W, 112, NAVY);
  drawTextC(W / 2, 14, 'THE WORLD IN ONE DAY', 5, [255, 255, 255], true);
  drawTextC(W / 2, 56, 'SATURDAY 5 DECEMBER 2026', 4, [250, 205, 90], true);
  drawTextC(W / 2, 88, 'EVERY STORY HAPPENED OR WAS FIRST REPORTED ON 5 DEC 2026', 1, [220, 230, 245], true);
  fillRect(0, 112, W, 5, RED);
  // lead
  hormuzScene(24, 130, 596, 210);
  drawText(636, 130, 'HORMUZ ON EDGE', 3, RED, true);
  let ly = 162;
  ly = drawWrap(636, ly, '1 TANKER HIT E OF FUJAIRAH. FIRE OUT, CREW SAFE. UKMTO/REUTERS', 1, INK, 34, 4);
  ly = drawWrap(636, ly + 4, '2 IRAN CLAIMS 3-5 MINED TANKERS. UNVERIFIED. CENTCOM: LANES CLEAR.', 1, INK, 34, 4);
  ly = drawWrap(636, ly + 4, '3 F-16 DOWN OFF OMAN FRI. PILOT RESCUED. US OFFICIALS BELIEVE FRIENDLY FIRE; INQUIRY OPEN.', 1, INK, 34, 4);
  // traffic gauge
  drawText(636, ly + 8, 'HORMUZ TRAFFIC 40% OF NORMAL', 1, NAVY, true);
  fillRect(636, ly + 24, 364, 14, [216, 220, 228]);
  fillRect(636, ly + 24, Math.round(364 * 0.4), 14, RED);
  drawText(636, ly + 42, '1 DEC AIS - GLOBAL FISHING WATCH', 1, GREY);
  // second-story callout fills the column foot
  fillRect(636, 300, 364, 40, NAVY);
  drawText(648, 306, 'SECOND STORY: UKRAINE', 2, [250, 205, 90], true);
  drawText(648, 326, 'TALKS ALIGNED, STRIKES KILL 4 - SEE 4-6', 1, [255, 255, 255], true);
  // map
  worldStrip(24, 352, 976, 150);
  // continent panels: icon + numbered stories with sources (all 5 Dec 2026)
  panel(24, 514, 'ASIA', iconTunnel, [
    '7 FUJIAN TUNNEL FIRE KILLS 26, 5 HELD. CCTV/XINHUA',
    '8 REKO DIQ ATTACK: 5 DEAD, 30 HOSTAGES, 950 SAVED. BBC',
    '11 GAZA HOSPITALS RATION FUEL. AP/UN',
    '13 JAPAN JETS SCRAMBLE AT SENKAKU. JAPAN TIMES',
  ]);
  panel(356, 514, 'EUROPE - UKRAINE', iconDam, [
    '4 ALLIES FULLY ALIGNED FOR TALKS. REUTERS',
    '5 KYIV+KHARKIV HIT, 4 DEAD. 25 MISSILES, 123 DRONES',
    '6 FAKE MACRON-BURNHAM CALL ROW. BBC',
    '9 SAROV BLAST KILLS 5, NO RADIATION. AP',
  ]);
  panel(688, 514, 'AFRICA', iconTent, [
    '20 TUNISIA: 23 MIGRANTS DEAD. REUTERS',
    '21 NIGERIA: 50+ KILLED, MIDDLE BELT. HINDU',
    '22 GAMBIA VOTES ON 3RD TERM. AFRICA NEWS',
    '23 S SUDAN: 736K HUNGRY. 24 EBOLA 12,500 CASES',
  ]);
  panel(24, 654, 'N AMERICA', iconCourt, [
    '10 HASAN EXECUTED 1:17PM CT, 1ST SINCE 1961. AP',
    '29 BOLTON: 6 MONTHS OVER DOCUMENTS. WSJ',
    '27 CUBA LEAFLETS URGE FAIR VOTE. LE MONDE',
    '12 JOBS -6,000 VS +90,000 SEEN. BLS',
  ]);
  panel(356, 654, 'S AMERICA', iconPlane, [
    '28 ARGENTINA GROWTH CUT TO 0.8%. OECD',
    '32 EL NINO FLOODS PERU + CALIFORNIA. WMO',
    '32B FIRES IN INDONESIA. GUARDIAN',
    'CLIMATE RECORD EL NINO BITES 3 CONTINENTS',
  ]);
  panel(688, 654, 'OCEANIA + SPORT', iconCricket, [
    '19 NAURU: FIJI TRANSIT NEEDS HIV TEST. ABC',
    '33 SYDNEY SIXERS WIN WBBL BY 1 WICKET. ESPN',
    '30 HUANG: 250+ DONT-REMEMBER ANSWERS',
    '31 BITCOIN QUANTUM FEARS SPREAD. CMC',
  ]);
  // numbers box with bar chart
  fillRect(24, 794, 470, 190, [255, 253, 247]);
  strokeRect(24, 794, 470, 190, INK, 2);
  fillRect(24, 794, 470, 24, NAVY);
  drawText(36, 800, 'THE NUMBERS - 5 DEC CLOSE', 2, [255, 255, 255], true);
  const bars: [string, number, string][] = [
    ['S+P 500', -1.47, '7297'], ['NASDAQ', -2.37, '24187'], ['NIKKEI', -2.7, ''],
    ['BRENT $', -1.41, '91.63'], ['GOLD $', 1.3, '3820'], ['BTC %', -15.5, '43936'],
  ];
  bars.forEach(([label, v, val], i) => {
    const by = 830 + i * 22;
    drawText(36, by, label, 1, INK, true);
    const zeroX = 230;
    line(zeroX, by - 2, zeroX, by + 10, GREY, 1);
    const len = Math.min(115, Math.round(Math.sqrt(Math.abs(v)) * 28));
    if (v < 0) fillRect(zeroX - len, by, len, 9, RED);
    else fillRect(zeroX, by, len, 9, [32, 140, 70]);
    drawText(zeroX + 122, by, `${v > 0 ? '+' : ''}${v}% ${val}`, 1, INK, true);
  });
  drawText(36, 966, 'PAYROLLS -6,000. BTC FRI CLOSE $45,358, LOW $41,949.', 1, NAVY, true);
  // 60-seconds ticker
  fillRect(506, 794, 494, 190, [255, 253, 247]);
  strokeRect(506, 794, 494, 190, INK, 2);
  fillRect(506, 794, 494, 24, RED);
  drawText(518, 800, 'AROUND THE WORLD IN 60 SECONDS', 2, [255, 255, 255], true);
  const ticker = [
    '14 INDIA IOC APPROVES $1.8BN GREEN PROJECTS. REUTERS',
    '15 INDONESIA BULLYING DEATH SPARKS RIOTS, ARRESTS',
    '16 CHINA ARMED-SATELLITE CLAIM. UNVERIFIED',
    '17 S KOREA-MERCOSUR TRADE TALKS RESUME. YONHAP',
    '18 LEBANON PROTESTS, BEIRUT CLASHES. THE NATIONAL',
    '25 LAGARDE CHOSEN TO LEAD WORLD ECONOMIC FORUM',
    '26 UK GBP1.2BN MINERS PENSION DEAL. BBC',
    '33 STORIES, 6 CONTINENTS, 1 DAY: SAT 5 DEC 2026',
  ];
  ticker.forEach((t, i) => drawText(518, 830 + i * 18, t, 1, INK, i === ticker.length - 1));
  drawTextC(W / 2, 992, 'SOURCES NAMED PER STORY. UNVERIFIED = NOT INDEPENDENTLY CONFIRMED. SAT 5 DEC 2026.', 1, GREY, true);
  grain(24, 130, 596, 210, 4);
  grain(24, 352, 976, 150, 2);
  writePng();
}

// ---- PNG encoder -----------------------------------------------------------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), Buffer.from(data)]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}
function writePng(): void {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) {
    raw[y * (W * 3 + 1)] = 0;
    Buffer.from(px.buffer, y * W * 3, W * 3).copy(raw, y * (W * 3 + 1) + 1);
  }
  const idat = deflateSync(raw, { level: 6 });
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', new Uint8Array(0)),
  ]);
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'entry.png'), png);
  console.log(`entry.png ${png.length} bytes ${W}x${H}`);
}
main();

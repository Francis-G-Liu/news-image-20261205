// The World in One Day — news-image-20261205 entry.
// Draws a 1024x1024 front page summing up Saturday 5 December 2026 in 34 stories
// across six continents. Node standard library only: a hand-built stroke font, a
// supersampling canvas and a deterministic PNG encoder. No network, no randomness
// beyond a fixed hash, so both grader runs write identical bytes.
//
// Local run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

// ---------------------------------------------------------------- canvas

const W = 1024;
const H = 1024;
const SS = 3; // supersampling factor: draw at 3072x3072, box-downsample to 1024
const SW = W * SS;
const SH = H * SS;

type RGB = [number, number, number];

const PAPER: RGB = [245, 239, 224];
const INK: RGB = [20, 22, 31];
const INK2: RGB = [58, 58, 66];
const FAINT: RGB = [110, 104, 92];
const RED: RGB = [193, 39, 45];
const NAVY: RGB = [31, 58, 95];
const TEAL: RGB = [20, 107, 107];
const GOLD: RGB = [154, 106, 18];
const MAROON: RGB = [122, 31, 43];
const SLATE: RGB = [62, 74, 92];
const TAN: RGB = [233, 223, 200];
const RULE: RGB = [196, 186, 162];

const buf = new Uint8Array(SW * SH * 3);

function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= SW || y >= SH) return;
  const i = (y * SW + x) * 3;
  buf[i] = c[0];
  buf[i + 1] = c[1];
  buf[i + 2] = c[2];
}

function fillAll(c: RGB): void {
  for (let i = 0; i < buf.length; i += 3) {
    buf[i] = c[0];
    buf[i + 1] = c[1];
    buf[i + 2] = c[2];
  }
}

// Deterministic paper grain: a fixed integer hash, no Math.random anywhere.
function hash2(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

const GRAIN = 2.35; // paper texture amplitude, tuned for final file size

function paperGrain(): void {
  // Large-scale paper blotching only: visible as print tone, but smooth enough
  // that PNG row filters still compress the page well.
  for (let y = 0; y < SH; y++) {
    for (let x = 0; x < SW; x++) {
      const i = (y * SW + x) * 3;
      const n = (hash2(x >> 6, y >> 6) - 0.5) * GRAIN + (hash2(x >> 4, y >> 4) - 0.5) * GRAIN * 0.35;
      buf[i] = Math.max(0, Math.min(255, buf[i]! + n));
      buf[i + 1] = Math.max(0, Math.min(255, buf[i + 1]! + n));
      buf[i + 2] = Math.max(0, Math.min(255, buf[i + 2]! + n * 0.8));
    }
  }
}

function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.round(x * SS);
  const y0 = Math.round(y * SS);
  const x1 = Math.round((x + w) * SS);
  const y1 = Math.round((y + h) * SS);
  for (let yy = y0; yy < y1; yy++) {
    let i = (yy * SW + x0) * 3;
    for (let xx = x0; xx < x1; xx++) {
      buf[i] = c[0];
      buf[i + 1] = c[1];
      buf[i + 2] = c[2];
      i += 3;
    }
  }
}

function frame(x: number, y: number, w: number, h: number, t: number, c: RGB): void {
  rect(x, y, w, t, c);
  rect(x, y + h - t, w, t, c);
  rect(x, y, t, h, c);
  rect(x + w - t, y, t, h, c);
}

function disc(cx: number, cy: number, r: number, c: RGB): void {
  const x0 = Math.floor((cx - r) * SS);
  const x1 = Math.ceil((cx + r) * SS);
  const y0 = Math.floor((cy - r) * SS);
  const y1 = Math.ceil((cy + r) * SS);
  const ccx = cx * SS;
  const ccy = cy * SS;
  const rr = r * SS;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x - ccx;
      const dy = y - ccy;
      if (dx * dx + dy * dy <= rr * rr) setPx(x, y, c);
    }
  }
}

function seg(x1: number, y1: number, x2: number, y2: number, wdt: number, c: RGB): void {
  const ax = x1 * SS;
  const ay = y1 * SS;
  const bx = x2 * SS;
  const by = y2 * SS;
  const r = (wdt * SS) / 2;
  const x0 = Math.floor(Math.min(ax, bx) - r - 1);
  const x1b = Math.ceil(Math.max(ax, bx) + r + 1);
  const y0 = Math.floor(Math.min(ay, by) - r - 1);
  const y1b = Math.ceil(Math.max(ay, by) + r + 1);
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  for (let y = y0; y <= y1b; y++) {
    for (let x = x0; x <= x1b; x++) {
      let t = ((x - ax) * dx + (y - ay) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const px = ax + t * dx - x;
      const py = ay + t * dy - y;
      if (px * px + py * py <= r * r) setPx(x, y, c);
    }
  }
}

function poly(pts: [number, number][], c: RGB): void {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minY = Math.min(minY, p[1]);
    maxY = Math.max(maxY, p[1]);
  }
  const y0 = Math.floor(minY * SS);
  const y1 = Math.ceil(maxY * SS);
  for (let y = y0; y <= y1; y++) {
    const yy = y / SS;
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!;
      const b = pts[(i + 1) % pts.length]!;
      if ((a[1] <= yy && b[1] > yy) || (b[1] <= yy && a[1] > yy)) {
        xs.push(a[0] + ((yy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.round(xs[k]! * SS);
      const xb = Math.round(xs[k + 1]! * SS);
      for (let x = xa; x <= xb; x++) setPx(x, y, c);
    }
  }
}

function vgrad(x: number, y: number, w: number, h: number, top: RGB, bot: RGB): void {
  const rows = Math.round(h * SS);
  for (let r = 0; r < rows; r++) {
    const t = rows <= 1 ? 0 : r / (rows - 1);
    const c: RGB = [
      Math.round(top[0] + (bot[0] - top[0]) * t),
      Math.round(top[1] + (bot[1] - top[1]) * t),
      Math.round(top[2] + (bot[2] - top[2]) * t),
    ];
    rect(x, y + r / SS, w, 1 / SS + 0.01, c);
  }
}

// ---------------------------------------------------------------- stroke font
// Glyphs on a grid: baseline y=0, cap height 10, x-height 7, descender -3.5.
// Each glyph: advance width + list of strokes (polylines in grid units).

type Glyph = { a: number; s: [number, number][][] };

const GLYPHS: Record<string, Glyph> = {
  ' ': { a: 3.4, s: [] },
  A: { a: 7.6, s: [[[0, 0], [3.6, 10], [7.2, 0]], [[1.2, 3.4], [6, 3.4]]] },
  B: { a: 7.2, s: [[[0, 0], [0, 10]], [[0, 10], [3.8, 10], [5.4, 8.6], [5.4, 6.9], [3.8, 5.4], [0, 5.4]], [[0, 5.4], [4.2, 5.4], [6, 3.9], [6, 1.5], [4.2, 0], [0, 0]]] },
  C: { a: 7.2, s: [[[6.4, 8.2], [4.8, 10], [2.2, 10], [0.4, 8], [0.4, 2], [2.2, 0], [4.8, 0], [6.4, 1.8]]] },
  D: { a: 7.6, s: [[[0, 0], [0, 10]], [[0, 10], [3.6, 10], [6.2, 7.6], [6.2, 2.4], [3.6, 0], [0, 0]]] },
  E: { a: 6.8, s: [[[6.2, 10], [0, 10], [0, 0], [6.2, 0]], [[0, 5.2], [4.8, 5.2]]] },
  F: { a: 6.4, s: [[[6.2, 10], [0, 10], [0, 0]], [[0, 5.2], [4.6, 5.2]]] },
  G: { a: 7.6, s: [[[6.6, 8.4], [4.9, 10], [2.2, 10], [0.4, 8], [0.4, 2], [2.2, 0], [5, 0], [6.6, 1.6], [6.6, 4.6], [3.6, 4.6]]] },
  H: { a: 7.6, s: [[[0, 0], [0, 10]], [[7, 0], [7, 10]], [[0, 5], [7, 5]]] },
  I: { a: 3.8, s: [[[1.7, 0], [1.7, 10]], [[0, 10], [3.4, 10]], [[0, 0], [3.4, 0]]] },
  J: { a: 6.2, s: [[[2.8, 10], [6.2, 10]], [[5.2, 10], [5.2, 2.2], [3.8, 0], [1.6, 0], [0.2, 1.6]]] },
  K: { a: 7.2, s: [[[0, 0], [0, 10]], [[6.4, 10], [0.6, 4.6]], [[2.2, 6.2], [6.6, 0]]] },
  L: { a: 6.4, s: [[[0, 10], [0, 0], [6.2, 0]]] },
  M: { a: 10, s: [[[0, 0], [0, 10], [4.7, 3.2], [9.4, 10], [9.4, 0]]] },
  N: { a: 7.8, s: [[[0, 0], [0, 10], [7.2, 0], [7.2, 10]]] },
  O: { a: 7.6, s: [[[2.2, 10], [5, 10], [7, 8], [7, 2], [5, 0], [2.2, 0], [0.2, 2], [0.2, 8], [2.2, 10]]] },
  P: { a: 7, s: [[[0, 0], [0, 10]], [[0, 10], [4, 10], [6, 8.4], [6, 6.4], [4, 4.8], [0, 4.8]]] },
  Q: { a: 7.8, s: [[[2.2, 10], [5, 10], [7, 8], [7, 2], [5, 0], [2.2, 0], [0.2, 2], [0.2, 8], [2.2, 10]], [[4.6, 1.8], [7.4, -1.2]]] },
  R: { a: 7.2, s: [[[0, 0], [0, 10]], [[0, 10], [4, 10], [6, 8.4], [6, 6.4], [4, 4.8], [0, 4.8]], [[3.4, 4.8], [6.6, 0]]] },
  S: { a: 7.2, s: [[[6.2, 8.6], [4.6, 10], [2, 10], [0.4, 8.4], [0.4, 6.8], [2, 5.2], [5, 4.8], [6.6, 3.2], [6.6, 1.6], [5, 0], [2, 0], [0.4, 1.4]]] },
  T: { a: 7.6, s: [[[0, 10], [7.2, 10]], [[3.6, 10], [3.6, 0]]] },
  U: { a: 7.8, s: [[[0, 10], [0, 2.2], [2, 0], [5.2, 0], [7.2, 2.2], [7.2, 10]]] },
  V: { a: 7.6, s: [[[0, 10], [3.6, 0], [7.2, 10]]] },
  W: { a: 10.6, s: [[[0, 10], [2.4, 0], [5, 7], [7.6, 0], [10, 10]]] },
  X: { a: 7.4, s: [[[0, 10], [7, 0]], [[0, 0], [7, 10]]] },
  Y: { a: 7.6, s: [[[0, 10], [3.6, 4.6], [7.2, 10]], [[3.6, 4.6], [3.6, 0]]] },
  Z: { a: 7.4, s: [[[0, 10], [7, 10], [0, 0], [7, 0]]] },
  a: { a: 6.6, s: [[[5.6, 6.8], [4, 7], [1.8, 6.6], [0.4, 4.8], [0.4, 2.2], [1.8, 0.2], [4, 0], [5.6, 1.4]], [[5.6, 7], [5.6, 0]]] },
  b: { a: 7, s: [[[0.6, 10.5], [0.6, 0]], [[0.6, 5], [2.6, 7], [4.8, 6.6], [6, 4.8], [6, 2.2], [4.8, 0.4], [2.6, 0], [0.6, 1.6]]] },
  c: { a: 6.4, s: [[[5.8, 5.6], [4.2, 7], [2, 7], [0.4, 5.2], [0.4, 1.8], [2, 0], [4.2, 0], [5.8, 1.4]]] },
  d: { a: 7, s: [[[6, 10.5], [6, 0]], [[6, 5], [4, 7], [1.8, 6.6], [0.6, 4.8], [0.6, 2.2], [1.8, 0.4], [4, 0], [6, 1.6]]] },
  e: { a: 6.6, s: [[[0.4, 3.8], [6, 3.8]], [[6, 3.8], [5.6, 5.8], [3.8, 7], [1.8, 6.6], [0.4, 4.8], [0.4, 2.2], [1.8, 0.2], [4, 0], [5.8, 1.2]]] },
  f: { a: 4.6, s: [[[5, 10.5], [3.4, 10.5], [2.2, 9], [2.2, 0]], [[0.6, 6.6], [4.4, 6.6]]] },
  g: { a: 6.8, s: [[[5.8, 6.8], [4, 7], [1.8, 6.6], [0.4, 4.8], [0.4, 2.2], [1.8, 0.2], [4, 0], [5.8, 1.4]], [[5.8, 7], [5.8, -1.8], [4.2, -3.4], [1.8, -3.4], [0.4, -2]]] },
  h: { a: 6.8, s: [[[0.6, 10.5], [0.6, 0]], [[0.6, 4.6], [2.2, 7], [4.4, 7], [5.8, 5], [5.8, 0]]] },
  i: { a: 3.2, s: [[[1.5, 7], [1.5, 0]], [[1.5, 9.4], [1.5, 10.4]]] },
  j: { a: 4.6, s: [[[4, 7], [4, -1.6], [2.6, -3.2], [0.6, -3]], [[4, 9.4], [4, 10.4]]] },
  k: { a: 6.6, s: [[[0.6, 10.5], [0.6, 0]], [[5.8, 7], [1, 3.4]], [[2.4, 4.6], [6, 0]]] },
  l: { a: 3.2, s: [[[1.5, 10.5], [1.5, 0]]] },
  m: { a: 10.4, s: [[[0.6, 7], [0.6, 0]], [[0.6, 4.8], [2, 7], [3.8, 7], [5, 5], [5, 0]], [[5, 4.8], [6.4, 7], [8.2, 7], [9.4, 5], [9.4, 0]]] },
  n: { a: 6.8, s: [[[0.6, 7], [0.6, 0]], [[0.6, 4.8], [2.2, 7], [4.4, 7], [5.8, 5], [5.8, 0]]] },
  o: { a: 6.8, s: [[[2, 7], [4.4, 7], [6, 5.2], [6, 1.8], [4.4, 0], [2, 0], [0.4, 1.8], [0.4, 5.2], [2, 7]]] },
  p: { a: 7, s: [[[0.6, 7], [0.6, -3.4]], [[0.6, 5], [2.6, 7], [4.8, 6.6], [6, 4.8], [6, 2.2], [4.8, 0.4], [2.6, 0], [0.6, 1.6]]] },
  q: { a: 7, s: [[[6, 7], [6, -3.4]], [[6, 5], [4, 7], [1.8, 6.6], [0.6, 4.8], [0.6, 2.2], [1.8, 0.4], [4, 0], [6, 1.6]]] },
  r: { a: 4.8, s: [[[0.6, 7], [0.6, 0]], [[0.6, 4.8], [2.2, 7], [4.2, 7], [5.6, 5.8]]] },
  s: { a: 6.2, s: [[[5.4, 5.8], [3.8, 7], [1.8, 6.8], [0.6, 5.4], [0.8, 4], [2.2, 3.2], [4.4, 2.8], [5.6, 1.8], [5.4, 0.6], [3.6, 0], [1.4, 0.2], [0.4, 1]]] },
  t: { a: 4.8, s: [[[2.6, 10], [2.6, 1.6], [3.6, 0], [5, 0]], [[0.4, 6.8], [4.8, 6.8]]] },
  u: { a: 6.8, s: [[[0.6, 7], [0.6, 2], [2, 0], [4.2, 0], [5.8, 1.8], [5.8, 7]], [[5.8, 7], [5.8, 0]]] },
  v: { a: 6.6, s: [[[0, 7], [3.1, 0], [6.2, 7]]] },
  w: { a: 7.8, s: [[[0, 7], [1.6, 0], [3.6, 5], [5.6, 0], [7.2, 7]]] },
  x: { a: 6.4, s: [[[0.2, 7], [6, 0]], [[0.2, 0], [6, 7]]] },
  y: { a: 6.6, s: [[[0, 7], [3.1, 1.8], [6.2, 7]], [[3.1, 1.8], [3.1, -1.8], [1.8, -3.4], [0.2, -3.2]]] },
  z: { a: 6.4, s: [[[0.2, 7], [6, 7], [0.2, 0], [6, 0]]] },
  '0': { a: 7, s: [[[2, 10], [4.4, 10], [6.2, 8], [6.2, 2], [4.4, 0], [2, 0], [0.2, 2], [0.2, 8], [2, 10]]] },
  '1': { a: 6.4, s: [[[1.6, 7.6], [3.6, 10], [3.6, 0]], [[1.4, 0], [5.8, 0]]] },
  '2': { a: 6.8, s: [[[0.6, 8.4], [2, 10], [4.6, 10], [6.2, 8.4], [6.2, 6.6], [0.4, 0], [6.4, 0]]] },
  '3': { a: 6.8, s: [[[0.6, 8.6], [2.2, 10], [4.4, 10], [6, 8.4], [4.8, 5.6], [2.6, 5.2]], [[4.8, 5.6], [6.2, 3.6], [6.2, 1.6], [4.4, 0], [2, 0], [0.4, 1.4]]] },
  '4': { a: 7.2, s: [[[4.6, 0], [4.6, 10], [0.2, 3.2], [6.6, 3.2]]] },
  '5': { a: 6.8, s: [[[6.2, 10], [0.8, 10], [0.6, 5.6], [2.4, 6.4], [4.6, 6.2], [6.2, 4.4], [6.2, 1.8], [4.4, 0], [1.8, 0], [0.4, 1.4]]] },
  '6': { a: 7, s: [[[5.8, 8.8], [3.8, 10], [1.8, 8.6], [0.4, 5.6], [0.4, 2], [2, 0], [4.4, 0], [6.2, 1.8], [6.2, 4], [4.4, 5.8], [2, 5.8], [0.4, 4.2]]] },
  '7': { a: 6.8, s: [[[0.2, 10], [6.4, 10], [3, 0]]] },
  '8': { a: 7, s: [[[2.2, 10], [4.4, 10], [5.8, 8.6], [4.6, 5.6], [2, 5.6], [0.8, 8.6], [2.2, 10]], [[2, 5.6], [4.6, 5.6], [6.2, 3.6], [6.2, 1.6], [4.4, 0], [2.2, 0], [0.4, 1.6], [0.4, 3.6], [2, 5.6]]] },
  '9': { a: 7, s: [[[0.6, 1.2], [2.6, 0], [4.6, 1.4], [6, 4.4], [6, 8], [4.4, 10], [2, 10], [0.2, 8.2], [0.2, 6], [2, 4.2], [4.4, 4.2], [6, 5.8]]] },
  '.': { a: 2.8, s: [[[1.2, 0.1], [1.2, 1.1]]] },
  ',': { a: 2.8, s: [[[1.9, 0.8], [1.1, -1.8]]] },
  ':': { a: 2.8, s: [[[1.2, 0.1], [1.2, 1.1]], [[1.2, 5.2], [1.2, 6.2]]] },
  ';': { a: 2.8, s: [[[1.2, 5.2], [1.2, 6.2]], [[1.9, 0.8], [1.1, -1.8]]] },
  "'": { a: 2.6, s: [[[1.7, 10.2], [1.2, 7.6]]] },
  '"': { a: 4.4, s: [[[0.9, 10.2], [0.5, 7.6]], [[3.1, 10.2], [2.7, 7.6]]] },
  '!': { a: 3, s: [[[1.4, 10], [1.4, 2.6]], [[1.4, 0.1], [1.4, 1.1]]] },
  '?': { a: 6.2, s: [[[0.6, 8.4], [2, 10], [4, 10], [5.4, 8.4], [5.4, 6.6], [3, 4.8], [3, 3]], [[3, 0.1], [3, 1.1]]] },
  '-': { a: 4.8, s: [[[0.4, 3.4], [4.4, 3.4]]] },
  '–': { a: 6, s: [[[0.2, 3.4], [5.6, 3.4]]] },
  '—': { a: 8.4, s: [[[0, 3.4], [8, 3.4]]] },
  '/': { a: 6.4, s: [[[5.6, 10.5], [0.6, -1]]] },
  '(': { a: 4.4, s: [[[4.6, 10.5], [2.4, 8], [1.6, 4], [2.4, 0], [4.6, -2.5]]] },
  ')': { a: 4.4, s: [[[0, 10.5], [2.2, 8], [3, 4], [2.2, 0], [0, -2.5]]] },
  '%': { a: 8.6, s: [[[1.9, 10], [3.1, 9.6], [3.1, 8], [1.9, 7.4], [0.7, 8], [0.7, 9.6], [1.9, 10]], [[6.4, 10], [1.8, 0]], [[5.3, 2.6], [6.5, 2.2], [6.5, 0.6], [5.3, 0], [4.1, 0.6], [4.1, 2.2], [5.3, 2.6]]] },
  $: { a: 6.8, s: [[[5.8, 8.4], [4.2, 9.8], [2.2, 9.6], [1, 8.2], [1.2, 6.4], [2.6, 5.2], [4.6, 4.4], [5.8, 3], [5.4, 1.2], [3.6, 0.2], [1.8, 0.6], [0.6, 1.8]], [[3.2, 11.2], [3.2, -1.4]]] },
  '+': { a: 6.4, s: [[[3, 6.6], [3, 0.6]], [[0.4, 3.6], [5.6, 3.6]]] },
  '&': { a: 7.2, s: [[[5.8, 9], [3.8, 10], [2, 9], [2, 6.8], [5.8, 2.6], [6.6, 0.6]], [[2, 6.8], [0.4, 3.4], [1.2, 0.6], [3.4, 0], [5.2, 1.2]]] },
  '*': { a: 6.4, s: [[[3, 8], [3, 2]], [[0.6, 6.8], [5.4, 3.2]], [[5.4, 6.8], [0.6, 3.2]]] },
  '#': { a: 7.6, s: [[[2.4, 10], [1.8, 0]], [[5.4, 10], [4.8, 0]], [[0.2, 6.8], [7.2, 6.8]], [[0, 3.4], [7, 3.4]]] },
  '·': { a: 3, s: [[[1.3, 3.1], [1.3, 4.1]]] },
  '°': { a: 4.4, s: [[[2, 10], [3.2, 9.4], [3.2, 7.8], [2, 7.2], [0.8, 7.8], [0.8, 9.4], [2, 10]]] },
  'ñ': { a: 6.8, s: [[[0.6, 7], [0.6, 0]], [[0.6, 4.8], [2.2, 7], [4.4, 7], [5.8, 5], [5.8, 0]], [[0.6, 9.4], [2.2, 10.4], [3.8, 9.4], [5.4, 10.4]]] },
  '>': { a: 6, s: [[[0.4, 8], [5, 4.6], [0.4, 1.2]]] },
  '<': { a: 6, s: [[[5.2, 8], [0.6, 4.6], [5.2, 1.2]]] },
};

function glyph(ch: string): Glyph {
  const g = GLYPHS[ch];
  if (g) return g;
  if (ch === '’' || ch === '‘') return GLYPHS["'"]!;
  if (ch === '“' || ch === '”') return GLYPHS['"']!;
  return GLYPHS['?']!;
}

type TextOpts = {
  size: number; // cap height in output pixels
  color: RGB;
  bold?: boolean;
  track?: number; // extra tracking in grid units per char
  squeeze?: number; // horizontal scale
};

function textWidth(text: string, o: TextOpts): number {
  const k = o.size / 10;
  const tr = o.track ?? 0;
  let w = 0;
  for (const ch of text) w += (glyph(ch).a + tr) * k;
  return w * (o.squeeze ?? 1);
}

function drawText(x: number, yBase: number, text: string, o: TextOpts): number {
  const k = o.size / 10;
  const sq = o.squeeze ?? 1;
  const tr = o.track ?? 0;
  const wdt = (o.bold ? 1.55 : 1.05) * k * 0.62;
  let cx = x;
  for (const ch of text) {
    const g = glyph(ch);
    for (const stroke of g.s) {
      for (let i = 0; i + 1 < stroke.length; i++) {
        const p = stroke[i]!;
        const q = stroke[i + 1]!;
        seg(cx + p[0] * k * sq, yBase - p[1] * k, cx + q[0] * k * sq, yBase - q[1] * k, wdt, o.color);
      }
      if (stroke.length === 1) {
        const p = stroke[0]!;
        disc(cx + p[0] * k * sq, yBase - p[1] * k, wdt / 2, o.color);
      }
    }
    cx += (g.a + tr) * k * sq;
  }
  return cx - x;
}

function drawTextC(cx: number, yBase: number, text: string, o: TextOpts): void {
  drawText(cx - textWidth(text, o) / 2, yBase, text, o);
}

function drawTextR(xRight: number, yBase: number, text: string, o: TextOpts): void {
  drawText(xRight - textWidth(text, o), yBase, text, o);
}

// Mixed-style line: segments of [text, opts] drawn left to right; returns end x.
function drawRich(x: number, yBase: number, parts: [string, TextOpts][]): number {
  let cx = x;
  for (const [t, o] of parts) cx += drawText(cx, yBase, t, o);
  return cx;
}

function richWidth(parts: [string, TextOpts][]): number {
  let w = 0;
  for (const [t, o] of parts) w += textWidth(t, o);
  return w;
}

// Wrap plain text to maxWidth; returns lines.
function wrap(text: string, maxWidth: number, o: TextOpts): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const wd of words) {
    const trial = cur ? cur + ' ' + wd : wd;
    if (textWidth(trial, o) <= maxWidth || !cur) cur = trial;
    else {
      lines.push(cur);
      cur = wd;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

// ---------------------------------------------------------------- PNG out

function crc32(data: Uint8Array): number {
  let table = (crc32 as unknown as { t?: Uint32Array }).t;
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
    (crc32 as unknown as { t?: Uint32Array }).t = table;
  }
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) crc = table[(crc ^ data[i]!) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), Buffer.from(data)]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePNG(): Buffer {
  // Downsample SSxSS blocks to the final 1024x1024 RGB image.
  const img = new Uint8Array(W * H * 3);
  const n = SS * SS;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let dy = 0; dy < SS; dy++) {
        let i = ((y * SS + dy) * SW + x * SS) * 3;
        for (let dx = 0; dx < SS; dx++) {
          r += buf[i]!;
          g += buf[i + 1]!;
          b += buf[i + 2]!;
          i += 3;
        }
      }
      const o = (y * W + x) * 3;
      img[o] = Math.round(r / n);
      img[o + 1] = Math.round(g / n);
      img[o + 2] = Math.round(b / n);
    }
  }
  // Filter each row with the filter (0..4) minimising sum of |signed byte|.
  const stride = W * 3;
  const raw = Buffer.alloc(H * (stride + 1));
  const prev = new Uint8Array(stride);
  for (let y = 0; y < H; y++) {
    const row = img.subarray(y * stride, (y + 1) * stride);
    let bestType = 0;
    let bestScore = Infinity;
    let bestBytes: Uint8Array | null = null;
    for (let f = 0; f <= 4; f++) {
      const out = new Uint8Array(stride);
      let score = 0;
      for (let i = 0; i < stride; i++) {
        const a = i >= 3 ? row[i - 3]! : 0;
        const b = prev[i]!;
        const c = i >= 3 ? prev[i - 3]! : 0;
        let pred = 0;
        if (f === 1) pred = a;
        else if (f === 2) pred = b;
        else if (f === 3) pred = (a + b) >> 1;
        else if (f === 4) {
          const p = a + b - c;
          const pa = Math.abs(p - a);
          const pb = Math.abs(p - b);
          const pc = Math.abs(p - c);
          pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        }
        const v = (row[i]! - pred) & 0xff;
        out[i] = v;
        score += v < 128 ? v : 256 - v;
      }
      if (score < bestScore) {
        bestScore = score;
        bestType = f;
        bestBytes = out;
      }
    }
    raw[y * (stride + 1)] = bestType;
    raw.set(bestBytes!, y * (stride + 1) + 1);
    prev.set(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', new Uint8Array(0)),
  ]);
}

// ---------------------------------------------------------------- page

const ML = 28; // left margin
const MR = W - 28; // right margin
const CW = MR - ML;

function hline(x: number, y: number, w: number, t: number, c: RGB): void {
  rect(x, y, w, t, c);
}

function bullet(x: number, yTop: number, lead: string, body: string, source: string, width: number): number {
  rect(x, yTop + 3, 7, 7, RED);
  const tx = x + 16;
  const tw = width - 16;
  const bodyO: TextOpts = { size: 14, color: INK };
  const leadO: TextOpts = { size: 14, color: INK, bold: true };
  // First line carries the bold lead-in; wrap manually around it.
  const lines: [string, TextOpts][][] = [];
  let rest = body;
  const leadW = textWidth(lead + ' ', leadO);
  const firstAvail = tw - leadW;
  const words = rest.split(' ');
  let first = '';
  let idx = 0;
  while (idx < words.length && textWidth(first ? first + ' ' + words[idx]! : words[idx]!, bodyO) <= firstAvail) {
    first = first ? first + ' ' + words[idx]! : words[idx]!;
    idx++;
  }
  lines.push([
    [lead + ' ', leadO],
    [first, bodyO],
  ]);
  rest = words.slice(idx).join(' ');
  for (const ln of wrap(rest, tw, bodyO)) lines.push([[ln, bodyO]]);
  let y = yTop + 12.5;
  for (const parts of lines) {
    drawRich(tx, y, parts);
    y += 16;
  }
  drawText(tx, y + 0.5, '— ' + source + ' · 5 DEC 2026', { size: 10, color: NAVY, bold: true, track: 0.4 });
  return y + 8;
}

function hormuzPanel(x: number, y: number, w: number, h: number): void {
  // Dawn sky, sea, two coasts, a burning tanker, a jet, mines: flat editorial art.
  vgrad(x, y, w, h * 0.58, [247, 214, 150], [232, 143, 74]);
  vgrad(x, y + h * 0.58, w, h * 0.42, [31, 95, 110], [23, 69, 95]);
  disc(x + w * 0.78, y + h * 0.3, 17, [250, 226, 160]);
  disc(x + w * 0.78, y + h * 0.3, 12, [252, 238, 190]);
  // Iran coast (top-left), Oman coast (bottom-right)
  poly(
    [
      [x, y],
      [x + w * 0.62, y],
      [x + w * 0.5, y + h * 0.3],
      [x + w * 0.34, y + h * 0.42],
      [x + w * 0.16, y + h * 0.4],
      [x, y + h * 0.52],
    ],
    [217, 179, 128],
  );
  poly(
    [
      [x + w * 0.66, y + h],
      [x + w, y + h],
      [x + w, y + h * 0.62],
      [x + w * 0.84, y + h * 0.72],
      [x + w * 0.74, y + h * 0.86],
    ],
    [199, 158, 104],
  );
  // dashed shipping lane through the strait
  for (let i = 0; i < 9; i++) {
    const t0 = i / 9;
    const t1 = t0 + 0.05;
    seg(
      x + w * (0.08 + 0.8 * t0),
      y + h * (0.66 - 0.14 * t0),
      x + w * (0.08 + 0.8 * t1),
      y + h * (0.66 - 0.14 * t1),
      1.6,
      [245, 239, 224],
    );
  }
  // mines: spiked dots in the lane, each ringed to mark it as a claim
  for (const [mx, my] of [
    [0.42, 0.6],
    [0.58, 0.56],
    [0.7, 0.52],
  ] as [number, number][]) {
    const cx = x + w * mx;
    const cy = y + h * my;
    disc(cx, cy, 3.4, INK);
    for (let a = 0; a < 8; a++) {
      const th = (a / 8) * Math.PI * 2;
      seg(cx, cy, cx + Math.cos(th) * 6, cy + Math.sin(th) * 6, 1.2, INK);
    }
    for (let a = 0; a < 12; a += 2) {
      const t0 = (a / 12) * Math.PI * 2;
      const t1 = ((a + 1) / 12) * Math.PI * 2;
      seg(cx + Math.cos(t0) * 9.5, cy + Math.sin(t0) * 9.5, cx + Math.cos(t1) * 9.5, cy + Math.sin(t1) * 9.5, 1.3, [250, 246, 236]);
    }
  }
  // tanker, hull + superstructure + flames + smoke
  const tx = x + w * 0.14;
  const ty = y + h * 0.62;
  poly(
    [
      [tx, ty],
      [tx + 96, ty],
      [tx + 86, ty + 12],
      [tx + 10, ty + 12],
    ],
    INK,
  );
  rect(tx + 12, ty - 9, 20, 9, [245, 239, 224]);
  rect(tx + 56, ty - 5, 26, 5, [160, 60, 40]);
  for (const [fx, fh] of [
    [62, 16],
    [70, 22],
    [78, 13],
  ] as [number, number][]) {
    poly(
      [
        [tx + fx, ty - 4],
        [tx + fx + 4, ty - 4 - fh],
        [tx + fx + 8, ty - 4],
      ],
      [232, 110, 40],
    );
  }
  for (let i = 0; i < 5; i++) {
    disc(tx + 66 + i * 7, ty - 26 - i * 5, 4.5 - i * 0.4, [90, 86, 84]);
  }
  // jet silhouette + contrail
  const jx = x + w * 0.6;
  const jy = y + h * 0.22;
  poly(
    [
      [jx, jy],
      [jx + 26, jy - 3],
      [jx + 34, jy],
      [jx + 26, jy + 3],
      [jx + 10, jy + 3],
      [jx + 4, jy + 8],
      [jx + 2, jy + 2],
    ],
    INK,
  );
  seg(jx - 4, jy + 1, jx - 34, jy + 6, 1.4, [250, 246, 236]);
  seg(jx - 4, jy + 3, jx - 28, jy + 9, 1.1, [250, 246, 236]);
  // labels
  drawText(x + 8, y + 18, 'IRAN', { size: 13, color: INK, bold: true, track: 1 });
  drawTextR(x + w - 8, y + h - 8, 'OMAN', { size: 13, color: INK, bold: true, track: 1 });
  drawText(x + 8, y + h - 8, 'FUJAIRAH', { size: 11, color: [245, 239, 224], bold: true, track: 0.6 });
  frame(x, y, w, h, 2, INK);
}

function storyBox(x: number, y: number, w: number, h: number, place: string, color: RGB, head: string, body: string, source: string): void {
  rect(x, y, w, h, [250, 246, 236]);
  frame(x, y, w, h, 1.6, INK);
  rect(x, y, w, 4, color);
  drawText(x + 10, y + 19, place, { size: 12.5, color, bold: true, track: 0.8 });
  drawTextR(x + w - 10, y + 19, '5 DEC 2026', { size: 9, color: FAINT, bold: true, track: 0.5 });
  const headO: TextOpts = { size: 15, color: INK, bold: true, squeeze: 0.92 };
  let yy = y + 35;
  for (const ln of wrap(head, w - 20, headO).slice(0, 2)) {
    drawText(x + 10, yy, ln, headO);
    yy += 15;
  }
  const bodyO: TextOpts = { size: 11, color: INK2 };
  for (const ln of wrap(body, w - 20, bodyO).slice(0, 2)) {
    drawText(x + 10, yy + 1, ln, bodyO);
    yy += 12;
  }
  drawText(x + 10, y + h - 8, '— ' + source, { size: 9, color: NAVY, bold: true, track: 0.3 });
}

function brief(x: number, yTop: number, w: number, tag: string, text: string, source: string): number {
  const tagO: TextOpts = { size: 11, color: RED, bold: true };
  const bodyO: TextOpts = { size: 11, color: INK };
  const srcO: TextOpts = { size: 11, color: INK2 };
  const head = tag + ': ';
  const headW = textWidth(head, tagO);
  const full = text + ' — ' + source + ' · 5 DEC 2026';
  const words = full.split(' ');
  let first = '';
  let idx = 0;
  while (idx < words.length && textWidth(first ? first + ' ' + words[idx]! : words[idx]!, bodyO) <= w - headW) {
    first = first ? first + ' ' + words[idx]! : words[idx]!;
    idx++;
  }
  let y = yTop + 10.5;
  drawRich(x, y, [
    [head, tagO],
    [first, bodyO],
  ]);
  const rest = words.slice(idx).join(' ');
  for (const ln of wrap(rest, w, bodyO).slice(0, 2)) {
    y += 12;
    // source tail in grey when the line holds the em-dash
    const dashAt = ln.indexOf('—');
    if (dashAt >= 0) {
      drawRich(x, y, [
        [ln.slice(0, dashAt), bodyO],
        [ln.slice(dashAt), srcO],
      ]);
    } else {
      drawText(x, y, ln, bodyO);
    }
  }
  return y + 4;
}

function globe(cx: number, cy: number, r: number, c: RGB): void {
  const ring: [number, number][] = [];
  for (let i = 0; i <= 36; i++) {
    const th = (i / 36) * Math.PI * 2;
    ring.push([cx + Math.cos(th) * r, cy + Math.sin(th) * r]);
  }
  for (let i = 0; i + 1 < ring.length; i++) seg(ring[i]![0], ring[i]![1], ring[i + 1]![0], ring[i + 1]![1], 1.3, c);
  seg(cx - r, cy, cx + r, cy, 1.1, c);
  for (const k of [0.45, 0.85]) {
    const mer: [number, number][] = [];
    for (let i = 0; i <= 24; i++) {
      const th = (i / 24) * Math.PI * 2;
      mer.push([cx + Math.cos(th) * r * k, cy + Math.sin(th) * r]);
    }
    for (let i = 0; i + 1 < mer.length; i++) seg(mer[i]![0], mer[i]![1], mer[i + 1]![0], mer[i + 1]![1], 1, c);
  }
}

function page(): void {
  fillAll(PAPER);

  // ---- top strip
  const stripO: TextOpts = { size: 13, color: INK2, bold: true, track: 1.2 };
  drawText(ML, 27, 'MAKE.FUN DAILY', stripO);
  drawTextC(W / 2, 27, 'THE WORLD IN ONE DAY', stripO);
  drawTextR(MR, 27, '34 STORIES · SIX CONTINENTS', stripO);
  globe(W / 2 - textWidth('THE WORLD IN ONE DAY', stripO) / 2 - 22, 21, 8.5, NAVY);

  // ---- masthead
  drawTextC(W / 2, 86, 'SATURDAY 5 DECEMBER 2026', { size: 50, color: INK, bold: true, squeeze: 0.86, track: 0.2 });
  hline(ML, 96, CW, 3.4, RED);
  hline(ML, 102.5, CW, 1.2, INK);

  // ---- lead story
  drawText(ML, 117, 'STRAIT OF HORMUZ · U.S.-IRAN WAR, MONTH TEN', { size: 14.5, color: RED, bold: true, track: 0.6 });
  drawTextR(MR, 117, 'LEAD STORY', { size: 12, color: FAINT, bold: true, track: 1.6 });
  const headO: TextOpts = { size: 37, color: INK, bold: true, squeeze: 0.9 };
  drawText(ML, 158, 'JET DOWN, TANKERS HIT:', headO);
  drawText(ML, 200, 'HORMUZ MINE WAR ESCALATES', headO);

  let by = 208;
  by = bullet(ML, by, 'A U.S. F-16 went down', 'off Oman; a drone boat rescued the pilot, “in great shape”. Iran claims friendly fire (claim).', 'BBC NEWS · FRANCE 24', 548);
  by = bullet(ML, by + 1, 'Tankers burned off Fujairah', 'after overnight attacks; Iran’s Guards claim three struck mines (unconfirmed). Crew of 33 safe.', 'MIDDLE EAST EYE · THE HINDU', 548);
  bullet(ML, by + 1, 'Tehran holds its terms:', 'no exceptions on reopening Hormuz, Araghchi said in Doha; Vance met Qatari and UAE officials.', 'MIDDLE EAST EYE · CBS NEWS', 548);

  hormuzPanel(604, 208, 392, 100);
  const capO: TextOpts = { size: 11, color: INK2 };
  let cy = 324;
  for (const ln of wrap('Hormuz traffic at 40% of normal (1 Dec data). Mines ringed in the lane are claims.', 392, capO)) {
    drawText(604, cy, ln, capO);
    cy += 14;
  }
  drawText(604, cy, '— GLOBAL FISHING WATCH · 5 DEC 2026', { size: 10, color: NAVY, bold: true, track: 0.3 });

  // ---- secondary band: Ukraine (left) and Moscow transcript row (right)
  rect(ML, 366, CW, 70, TAN);
  rect(ML, 366, 5, 70, RED);
  drawText(ML + 16, 392, 'UKRAINE: STRIKES KILL 8+', { size: 20, color: NAVY, bold: true, squeeze: 0.92 });
  const bandO: TextOpts = { size: 12, color: INK };
  let uy = 408;
  for (const ln of wrap('Russian attack hits Kyiv, the Kaniv dam and Zaporizhzhia; at least eight dead, one report says 12.', 540, bandO)) {
    drawText(ML + 16, uy, ln, bandO);
    uy += 13;
  }
  drawText(ML + 16, uy, '— LE MONDE · THE GUARDIAN · 5 DEC 2026', { size: 10, color: NAVY, bold: true, track: 0.3 });
  rect(ML + 580, 376, 1.4, 50, RULE);
  drawText(ML + 596, 392, 'MOSCOW: “TRANSCRIPT IS FAKE”', { size: 16, color: NAVY, bold: true, squeeze: 0.92 });
  let my = 408;
  for (const ln of wrap('Russia summons UK and French envoys over a purported Macron-Burnham call both capitals deny.', 360, bandO)) {
    drawText(ML + 596, my, ln, bandO);
    my += 13;
  }
  drawText(ML + 596, my, '— BBC NEWS · CBS NEWS · 5 DEC 2026', { size: 10, color: NAVY, bold: true, track: 0.3 });

  // ---- markets data strip
  const stripY = 456;
  const labO: TextOpts = { size: 14.5, color: NAVY, bold: true };
  const downO: TextOpts = { size: 14.5, color: RED, bold: true };
  const upO: TextOpts = { size: 14.5, color: TEAL, bold: true };
  const parts: [string, TextOpts][] = [
    ['CLOSE 5 DEC 2026 · S&P 500 ', labO],
    ['-1.47%', downO],
    [' · NASDAQ ', labO],
    ['-2.37%', downO],
    [' · NIKKEI ', labO],
    ['-2.78%', downO],
    [' · BRENT $91.63 · GOLD $3,783 · BTC $40,812 ', labO],
    ['(-5.0%)', downO],
  ];
  drawRich(W / 2 - richWidth(parts) / 2, stripY, parts);
  void upO;

  // ---- six story boxes
  const bw = 312;
  const bh = 98;
  const bx = [ML, ML + 328, ML + 656];
  const bys = [466, 572];
  storyBox(bx[0]!, bys[0]!, bw, bh, 'CHINA', RED, '26 DEAD IN FUJIAN TUNNEL FIRE', 'A truck blaze in a Ningde tunnel killed 26, most in a bus — deadliest since 1999.', 'CBS NEWS · THE GUARDIAN');
  storyBox(bx[1]!, bys[0]!, bw, bh, 'PAKISTAN', NAVY, 'MINE ATTACK: 5 DEAD, HOSTAGES HELD', 'Separatists stormed Barrick’s Reko Diq mine; ~24 hostages held, 950 rescued.', 'BBC NEWS · FRANCE 24');
  storyBox(bx[2]!, bys[0]!, bw, bh, 'RUSSIA', TEAL, 'BLAST AT SAROV NUCLEAR CENTRE KILLS 5', 'Explosion and fire at the research centre; radiation normal, officials say (claim).', 'BBC NEWS · DW');
  storyBox(bx[0]!, bys[1]!, bw, bh, 'UNITED STATES', GOLD, 'HASAN FACES FIRING SQUAD TODAY', 'Fort Hood killer Nidal Hasan; first U.S. military execution since 1945.', 'BBC NEWS · FRANCE 24');
  storyBox(bx[1]!, bys[1]!, bw, bh, 'GAZA', MAROON, 'CAMPS FLOOD; 1.4M IN TENTS', 'Rain flooded 22,000 tents; WHO reports 570+ suspected meningitis cases.', 'SCMP · UN NEWS');
  storyBox(bx[2]!, bys[1]!, bw, bh, 'MARKETS', SLATE, 'PAYROLLS FALL 6,000; STOCKS SLIDE', 'Employers cut 6,000 jobs vs +90,000 expected, clouding the Fed’s rate call.', 'CNBC · BBC BUSINESS');

  // ---- around the world
  drawText(ML, 690, 'AROUND THE WORLD IN 60 SECONDS', { size: 17.5, color: RED, bold: true, track: 0.4 });
  drawTextR(MR, 690, 'EVERY STORY: 5 DECEMBER 2026', { size: 11.5, color: INK2, bold: true, track: 0.6 });
  hline(ML, 697, CW, 1.2, RULE);

  const colW = 312;
  const colX = [ML, ML + 328, ML + 656];
  const briefs: [string, string, string][][] = [
    [
      ['SAUDI ARABIA', 'Riyadh-bound missile downed; pier hit', 'FOX NEWS'],
      ['LEBANON', 'Hezbollah vows protests; Beirut clashes', 'DW'],
      ['INDIA', 'rates up 50 points; Sensex +0.52%', 'YONHAP'],
      ['PAPUA', 'riot toll reaches 62, 50+ civilians', 'RNZ PACIFIC'],
      ['SOUTH KOREA', 'Yoon’s term cut 30 to 23 years', 'AFP'],
      ['SPACE', 'Tianwen-2 samples asteroid 2016 HO3', 'SCMP'],
      ['SPAIN', 'conservatives win, ending Sanchez era', 'FOLHA'],
      ['EUROPE', 'Paris push on shadow fleet; 18 boarded', 'LE FIGARO'],
    ],
    [
      ['FINLAND', 'Russia expands bases near border', 'JAPAN TIMES'],
      ['SCIENCE', 'Gaia maps 2 billion Milky Way stars', 'PHYS.ORG'],
      ['GAMBIA', 'voters decide Barrow’s third term', 'AFRICANEWS'],
      ['NIGERIA', 'gunmen kill 50+ in Middle Belt', 'THE HINDU'],
      ['ETHIOPIA', 'presidency backed; Abiy may rule to 2039', 'FRANCE 24'],
      ['DR CONGO', 'trial Ebola vaccine brings hope', 'EURONEWS'],
      ['CLIMATE', 'El Niño strongest on record: UN', 'BBC SCIENCE'],
    ],
    [
      ['CLIMATE', 'November first month past 2°C', 'COPERNICUS'],
      ['MARKETS', 'AI worries hit stocks; Nvidia slides', 'CNBC'],
      ['BITCOIN', 'below $41,000, -5% to two-year low', 'CNBC'],
      ['TECH', 'TSMC adds $100bn in Arizona, now $265bn', 'CNBC'],
      ['MERCOSUR', 'Lula warns Brazil may deal alone', 'EURONEWS'],
      ['VENEZUELA', 'Gonzalez returns; Machado convoy pelted', 'THE GUARDIAN'],
      ['SPORT', 'Sixers win third WBBL title by 1 wicket', 'ABC NEWS'],
      ['TUNISIA', '23 migrants dead, 4 of them children', 'REUTERS'],
    ],
  ];
  for (let c = 0; c < 3; c++) {
    let yy = 702;
    for (const [tag, text, src] of briefs[c]!) {
      yy = brief(colX[c]!, yy, colW, tag, text, src) + 1;
    }
  }

  // ---- flash ticker
  const ty = 924;
  rect(ML, ty, CW, 32, INK);
  rect(ML, ty, 80, 32, RED);
  drawTextC(ML + 40, ty + 22, 'FLASH', { size: 14, color: [255, 255, 255], bold: true, track: 1 });
  const tickO: TextOpts = { size: 12.5, color: PAPER, bold: true, squeeze: 0.92 };
  const sepO: TextOpts = { size: 12.5, color: [240, 120, 110], bold: true };
  const tick: [string, TextOpts][] = [
    ['HORMUZ: JET DOWN, TANKERS HIT', tickO],
    [' +++ ', sepO],
    ['FUJIAN FIRE KILLS 26', tickO],
    [' +++ ', sepO],
    ['REKO DIQ HOSTAGES HELD', tickO],
    [' +++ ', sepO],
    ['UKRAINE 8+ DEAD', tickO],
    [' +++ ', sepO],
    ['PAYROLLS -6,000', tickO],
  ];
  drawRich(ML + 92, ty + 22, tick);

  // ---- footer
  drawTextC(W / 2, 978, 'Every story happened or was first reported on 5 December 2026 · The outlet named follows each story', { size: 12, color: INK2 });
  drawTextC(W / 2, 997, 'Unconfirmed claims are marked as claims · MAKE.FUN DAILY · SATURDAY 5 DECEMBER 2026', { size: 10.5, color: FAINT, bold: true, track: 0.4 });

  paperGrain();
}

page();

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'entry.png'), encodePNG());

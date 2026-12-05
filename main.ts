// The World in One Day — Saturday 5 December 2026 (v3).
// A data-driven broadsheet drawn pixel by pixel with the Node standard
// library only: this file carries its own bitmap font, gradient and
// illustration primitives, and a deterministic PNG encoder (fixed-Huffman
// DEFLATE written from scratch, so output bytes are identical anywhere).
// It writes entry.png (1024x1024) to MAKEFUN_OUTPUT_DIR or /output.
// Every story happened, or was first reported, on 5 December 2026; the
// outlet named after each item is the one whose reporting it follows.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// ---------------------------------------------------------------- canvas
const W = 1024;
const H = 1024;
type RGB = [number, number, number];
const PAPER: RGB = [248, 243, 229];
const INK: RGB = [18, 22, 30];
const RED: RGB = [192, 36, 42];
const NAVY: RGB = [20, 48, 78];
const TEAL: RGB = [11, 112, 110];
const AMBER: RGB = [172, 112, 18];
const GRAY: RGB = [88, 96, 108];
const RULE: RGB = [196, 186, 158];
const BAND: RGB = [236, 228, 204];
const WHITE: RGB = [255, 253, 246];
const SKY1: RGB = [252, 214, 150];
const SKY2: RGB = [244, 168, 92];
const SEA1: RGB = [38, 110, 138];
const SEA2: RGB = [14, 58, 86];

const px = new Uint8Array(W * H * 3);

function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function getPx(x: number, y: number): RGB {
  const i = (y * W + x) * 3;
  return [px[i]!, px[i + 1]!, px[i + 2]!];
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, Math.round(x));
  const y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(W, Math.round(x + w));
  const y1 = Math.min(H, Math.round(y + h));
  for (let yy = y0; yy < y1; yy++) {
    let i = (yy * W + x0) * 3;
    for (let xx = x0; xx < x1; xx++) {
      px[i] = c[0];
      px[i + 1] = c[1];
      px[i + 2] = c[2];
      i += 3;
    }
  }
}

function gradRect(x: number, y: number, w: number, h: number, top: RGB, bot: RGB): void {
  for (let yy = 0; yy < h; yy++) {
    fillRect(x, y + yy, w, 1, mix(top, bot, h <= 1 ? 0 : yy / (h - 1)));
  }
}

function rectOutline(x: number, y: number, w: number, h: number, c: RGB, t = 1): void {
  fillRect(x, y, w, t, c);
  fillRect(x, y + h - t, w, t, c);
  fillRect(x, y, t, h, c);
  fillRect(x + w - t, y, t, h, c);
}

function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  const r2 = r * r;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r2) setPx(x, y, c);
    }
  }
}

function shadeCircle(cx: number, cy: number, r: number, hi: RGB, lo: RGB): void {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = (x - cx) / r;
      const dy = (y - cy) / r;
      const d2 = dx * dx + dy * dy;
      if (d2 <= 1) setPx(x, y, mix(hi, lo, Math.min(1, d2 * 0.85 + (dy + 1) * 0.12)));
    }
  }
}

function thickLine(x0: number, y0: number, x1: number, y1: number, c: RGB, t = 2): void {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  const r = t / 2;
  for (let s = 0; s <= steps; s++) {
    fillCircle(x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps, r, c);
  }
}

function fillPoly(pts: Array<[number, number]>, c: RGB): void {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  }
  for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!;
      const b = pts[(i + 1) % pts.length]!;
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
        xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
    }
    xs.sort((m, n) => m - n);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      fillRect(xs[k]!, y, xs[k + 1]! - xs[k]! + 1, 1, c);
    }
  }
}

function gradPoly(pts: Array<[number, number]>, top: RGB, bot: RGB): void {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  }
  for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!;
      const b = pts[(i + 1) % pts.length]!;
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
        xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
    }
    xs.sort((m, n) => m - n);
    const c = mix(top, bot, maxY <= minY ? 0 : (y - minY) / (maxY - minY));
    for (let k = 0; k + 1 < xs.length; k += 2) {
      fillRect(xs[k]!, y, xs[k + 1]! - xs[k]! + 1, 1, c);
    }
  }
}

// Deterministic speckle for sea spray, stars and paper grain: a small
// integer hash, so every run paints the same dots.
function hash2(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) >>> 0;
  h = ((h ^ (h >>> 13)) * 1274126177) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

function speckle(x: number, y: number, w: number, h: number, c: RGB, density: number, seed: number): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      if (hash2(xx + seed * 131, yy) % 1000 < density) setPx(xx, yy, c);
    }
  }
}

// Halftone dot screen (print texture): dots grow toward the bottom of
// the panel, like a newspaper photograph's screen.
function halftone(x: number, y: number, w: number, h: number, c: RGB, step = 6): void {
  for (let yy = y; yy < y + h; yy += step) {
    const r = 0.6 + ((yy - y) / Math.max(1, h)) * 1.7;
    const off = ((yy - y) / step) % 2 === 0 ? 0 : step / 2;
    for (let xx = x + off; xx < x + w; xx += step) {
      fillCircle(xx, yy, r, c);
    }
  }
}

// Wavy contour lines for sea and terrain panels.
function contours(x: number, y: number, w: number, h: number, c: RGB, rows: number, amp = 3): void {
  for (let r = 0; r < rows; r++) {
    const baseY = y + (r + 0.5) * (h / rows);
    let prevX = x;
    let prevY = baseY + Math.sin(r * 1.7) * amp;
    for (let xx = x + 8; xx <= x + w; xx += 8) {
      const yy = baseY + Math.sin(xx * 0.045 + r * 1.7) * amp;
      thickLine(prevX, prevY, xx, yy, c, 1.4);
      prevX = xx;
      prevY = yy;
    }
  }
}

// Ordered-dither gradient: mixes two colours pixel by pixel with a 4x4
// Bayer screen, the way a printed photograph breaks tone into dots.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function ditherRect(x: number, y: number, w: number, h: number, top: RGB, bot: RGB): void {
  for (let yy = y; yy < y + h; yy++) {
    const t = h <= 1 ? 0 : (yy - y) / (h - 1);
    for (let xx = x; xx < x + w; xx++) {
      const b = BAYER[(yy % 4) * 4 + (xx % 4)]! / 16;
      const tt = Math.min(1, Math.max(0, t + (b - 0.5) * 0.22));
      setPx(xx, yy, mix(top, bot, tt));
    }
  }
}

// Organic sea shading: layered sine swells plus sun glitter, painted
// per pixel so the water reads as water, not a flat fill.
function seaShade(x: number, y: number, w: number, h: number): void {
  for (let yy = y; yy < y + h; yy++) {
    const v = (yy - y) / Math.max(1, h);
    for (let xx = x; xx < x + w; xx++) {
      const swell =
        Math.sin(xx * 0.11 + yy * 0.23) * 0.5 +
        Math.sin(xx * 0.031 - yy * 0.07) * 0.5 +
        Math.sin((xx + yy) * 0.017) * 0.5;
      let t = Math.min(1, Math.max(0, v * 0.85 + swell * 0.14));
      let c = mix(SEA1, SEA2, t);
      const glit = hash2(xx, yy * 3) % 100;
      if (glit < 3) c = mix(c, [190, 225, 238], 0.55);
      else if (glit < 6) c = mix(c, [70, 150, 175], 0.4);
      setPx(xx, yy, c);
    }
  }
}

// Dawn sky shading: warm vertical blend with soft cloud bands.
function skyShade(x: number, y: number, w: number, h: number): void {
  for (let yy = y; yy < y + h; yy++) {
    const v = (yy - y) / Math.max(1, h);
    for (let xx = x; xx < x + w; xx++) {
      const band = Math.sin(yy * 0.16 + Math.sin(xx * 0.02) * 2.2) * 0.06;
      const t = Math.min(1, Math.max(0, v + band));
      setPx(xx, yy, mix(SKY1, SKY2, t));
    }
  }
}

// ---------------------------------------------------------------- font
// A 12-row bitmap font drawn for this entry. Rows run top to bottom;
// capitals occupy rows 0-8, lowercase x-height rows 3-8, descenders 9-11.
// '#' is ink, '.' is blank; rows are separated by '/'.
const GLYPH_SRC: Record<string, string> = {
  A: '.###./#...#/#...#/#...#/#####/#...#/#...#/#...#/#...#///',
  B: '####./#...#/#...#/#...#/####./#...#/#...#/#...#/####.///',
  C: '.###./#...#/#..../#..../#..../#..../#..../#...#/.###.///',
  D: '####./#...#/#...#/#...#/#...#/#...#/#...#/#...#/####.///',
  E: '#####/#..../#..../#..../####./#..../#..../#..../#####///',
  F: '#####/#..../#..../#..../####./#..../#..../#..../#....///',
  G: '.####./#....#/#...../#...../#.####/#....#/#....#/#....#/.####.///',
  H: '#...#/#...#/#...#/#...#/#####/#...#/#...#/#...#/#...#///',
  I: '###/.#./.#./.#./.#./.#./.#./.#./###///',
  J: '..###/...#./...#./...#./...#./...#./...#./#..#./.##..///',
  K: '#...#/#..#./#.#../##.../#.#../#..#./#...#/#...#/#...#///',
  L: '#..../#..../#..../#..../#..../#..../#..../#..../#####///',
  M: '#.....#/##...##/#.#.#.#/#.#.#.#/#..#..#/#.....#/#.....#/#.....#/#.....#///',
  N: '#...#/##..#/##..#/#.#.#/#.#.#/#..##/#..##/#...#/#...#///',
  O: '.###./#...#/#...#/#...#/#...#/#...#/#...#/#...#/.###.///',
  P: '####./#...#/#...#/#...#/####./#..../#..../#..../#....///',
  Q: '.####./#....#/#....#/#....#/#....#/#..#.#/#...#./#....#/.##.#.///',
  R: '####./#...#/#...#/#...#/####./#.#../#..#./#...#/#...#///',
  S: '.####/#..../#..../.###./....#/....#/....#/#...#/.###.///',
  T: '#####/..#../..#../..#../..#../..#../..#../..#../..#..///',
  U: '#...#/#...#/#...#/#...#/#...#/#...#/#...#/#...#/.###.///',
  V: '#...#/#...#/#...#/#...#/#...#/#...#/#...#/.#.#./..#..///',
  W: '#.....#/#.....#/#.....#/#.....#/#..#..#/#.#.#.#/#.#.#.#/##...##/#.....#///',
  X: '#...#/.#.#./.#.#./..#../..#../..#../.#.#./.#.#./#...#///',
  Y: '#...#/#...#/.#.#./..#../..#../..#../..#../..#../..#..///',
  Z: '#####/....#/...#./..#../..#../.#.../.#.../#..../#####///',
  a: '///.###./....#/.####/#...#/#...#/.####///',
  b: '#..../#..../#..../####./#...#/#...#/#...#/#...#/####.///',
  c: '///.###./#...#/#..../#..../#...#/.###.///',
  d: '....#/....#/....#/.####/#...#/#...#/#...#/#...#/.####///',
  e: '///.###./#...#/#####/#..../#..../.###.///',
  f: '..##/.#../.#../####/.#../.#../.#../.#../.#..///',
  g: '///.####/#...#/#...#/#...#/.####/....#/....#/#...#/.###.',
  h: '#..../#..../#..../####./#...#/#...#/#...#/#...#/#...#///',
  i: '/.#.//.#./.#./.#./.#./.#./###///',
  j: '/...#//...#/...#/...#/...#/...#/...#/...#/#..#/.##.',
  k: '#..../#..../#..../#..#./#.#../##.../#.#../#..#./#...#///',
  l: '##./.#./.#./.#./.#./.#./.#./.#./###///',
  m: '///##.##.#/#.#.#.#/#.#.#.#/#.#.#.#/#.#.#.#/#.#.#.#///',
  n: '///####./#...#/#...#/#...#/#...#/#...#///',
  o: '///.###./#...#/#...#/#...#/#...#/.###.///',
  p: '///####./#...#/#...#/#...#/####./#..../#..../#..../#....',
  q: '///.####/#...#/#...#/#...#/.####/....#/....#/....#/....#',
  r: '///#.##./##..#/#..../#..../#..../#....///',
  s: '///.####/#..../.###./....#/....#/.###.///',
  t: '/.#../.#../####/.#../.#../.#../.#../.##.///',
  u: '///#...#/#...#/#...#/#...#/#...#/.####///',
  v: '///#...#/#...#/#...#/#...#/.#.#./..#..///',
  w: '///#.....#/#.....#/#.....#/#..#..#/#.#.#.#/.#...#.///',
  x: '///#...#/.#.#./..#../..#../.#.#./#...#///',
  y: '///#...#/#...#/#...#/.####/....#/....#/....#/#...#/.###.',
  z: '///#####/...#./..#../.#.../#..../#####///',
  '0': '.###./#...#/#..##/#.#.#/##..#/#...#/#...#/#...#/.###.///',
  '1': '.#../##../.#../.#../.#../.#../.#../.#../###///',
  '2': '.###./#...#/....#/...#./..#../.#.../#..../#..../#####///',
  '3': '.###./#...#/....#/..##./....#/....#/....#/#...#/.###.///',
  '4': '...#./..##./.#.#./#..#./#####/...#./...#./...#./...#.///',
  '5': '#####/#..../#..../####./....#/....#/....#/#...#/.###.///',
  '6': '.###./#..../#..../####./#...#/#...#/#...#/#...#/.###.///',
  '7': '#####/....#/...#./...#./..#../..#../..#../..#../..#..///',
  '8': '.###./#...#/#...#/.###./#...#/#...#/#...#/#...#/.###.///',
  '9': '.###./#...#/#...#/#...#/.####/....#/....#/....#/.###.///',
  ' ': '////////////',
  '.': '////////##.///',
  ',': '////////##./#..',
  ':': '////.#.//.#.///',
  ';': '////.#.//##./#..',
  "'": '.#/.#//////////',
  '"': '#.#/#.#//////////',
  '!': '.#./.#./.#./.#./.#./.#./.#.//.#.///',
  '?': '.##./#..#/....#/..#./..#.////..#.///',
  '-': '/////####//////',
  '–': '/////#####//////',
  '—': '/////#######//////',
  '(': '..#/.#./.#./#../#../#../#../.#./.#./..#//',
  ')': '#../.#./.#./..#/..#/..#/..#/.#./.#./#..//',
  '/': '....#/....#/...#./...#./..#../..#../.#.../.#.../#....///',
  '&': '.##../#..#./#.#../.#.../#.#.#/#..#./#...#/#..#./.##.#///',
  '%': '##.../#.#../##..#/...#./..#../.#.../#.##./..#.#/...##///',
  $: '..#../.####/#.#../#.#../.###./..#.#/..#.#/####./..#..///',
  '+': '///..#../..#../#####/..#../..#..///',
  '=': '////#####//#####///',
  '·': '/////.#.//////',
  '•': '////.#./###/.#.///',
  '°': '.##./#..#/#..#/.##.////////',
  '×': '///#...#/.#.#./..#../.#.#./#...#///',
};

interface Glyph {
  rows: string[];
  w: number;
}
const GLYPHS: Record<string, Glyph> = {};
for (const ch of Object.keys(GLYPH_SRC)) {
  const rows = GLYPH_SRC[ch]!.split('/');
  while (rows.length < 12) rows.push('');
  let w = 0;
  for (const r of rows) if (r.length > w) w = r.length;
  GLYPHS[ch] = { rows, w: ch === ' ' ? 3 : w };
}

function normalize(s: string): string {
  return s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/ /g, ' ');
}

interface TextOpts {
  sx: number;
  sy: number;
  color: RGB;
  bold?: boolean;
  tracking?: number;
}

function glyphAdvance(ch: string, o: TextOpts): number {
  const g = GLYPHS[ch] ?? GLYPHS['?']!;
  return (g.w + 1) * o.sx + (o.tracking ?? 0);
}

function textWidth(s: string, o: TextOpts): number {
  let w = 0;
  for (const ch of normalize(s)) w += glyphAdvance(ch, o);
  return w - o.sx;
}

function drawText(x: number, y: number, s: string, o: TextOpts): number {
  let cx = x;
  const boldOff = o.bold ? Math.max(1, Math.round(o.sx * 0.45)) : 0;
  for (const ch of normalize(s)) {
    const g = GLYPHS[ch] ?? GLYPHS['?']!;
    for (let r = 0; r < 12; r++) {
      const row = g.rows[r]!;
      const y0 = Math.round(y + r * o.sy);
      const y1 = Math.round(y + (r + 1) * o.sy);
      for (let c = 0; c < row.length; c++) {
        if (row[c] !== '#') continue;
        const x0 = Math.round(cx + c * o.sx);
        const x1 = Math.round(cx + (c + 1) * o.sx);
        fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0), o.color);
        if (boldOff > 0) fillRect(x0 + boldOff, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0), o.color);
      }
    }
    cx += glyphAdvance(ch, o);
  }
  return cx - x;
}

function drawTextCentered(cx: number, y: number, s: string, o: TextOpts): void {
  drawText(cx - textWidth(s, o) / 2, y, s, o);
}

function wrapText(s: string, maxW: number, o: TextOpts): string[] {
  const words = normalize(s).split(/\s+/).filter((w) => w.length > 0);
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const trial = cur === '' ? word : cur + ' ' + word;
    if (textWidth(trial, o) <= maxW || cur === '') {
      cur = trial;
    } else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur !== '') lines.push(cur);
  return lines;
}

function drawPara(
  x: number,
  y: number,
  s: string,
  maxW: number,
  o: TextOpts,
  lh: number,
  maxLines = 99,
): number {
  const lines = wrapText(s, maxW, o).slice(0, maxLines);
  lines.forEach((line, i) => drawText(x, y + i * lh, line, o));
  return lines.length * lh;
}

// ---------------------------------------------------------------- PNG
// A deterministic PNG encoder: CRC32 and Adler32 tables, per-row filter
// choice by a fixed scoring rule, and a fixed-Huffman DEFLATE compressor
// (greedy LZ77 over a hash table). Pure arithmetic, no library calls, so
// the same pixels always produce the same bytes on any machine.

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function crc32(data: Uint8Array, start = 0, end = data.length): number {
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = CRC_TABLE[(c ^ data[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(data: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < data.length; i++) {
    a = (a + data[i]!) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

class BitWriter {
  bytes: number[] = [];
  private acc = 0;
  private nbits = 0;
  bits(value: number, count: number): void {
    this.acc |= value << this.nbits;
    this.nbits += count;
    while (this.nbits >= 8) {
      this.bytes.push(this.acc & 0xff);
      this.acc >>>= 8;
      this.nbits -= 8;
    }
  }
  code(codeValue: number, count: number): void {
    let rev = 0;
    for (let i = 0; i < count; i++) rev = (rev << 1) | ((codeValue >>> i) & 1);
    this.bits(rev, count);
  }
  finish(): Uint8Array {
    if (this.nbits > 0) {
      this.bytes.push(this.acc & 0xff);
      this.acc = 0;
      this.nbits = 0;
    }
    return new Uint8Array(this.bytes);
  }
}

function canonicalCodes(lengths: number[]): number[] {
  const maxLen = Math.max(...lengths);
  const blCount = new Array<number>(maxLen + 1).fill(0);
  for (const l of lengths) if (l > 0) blCount[l]!++;
  const next = new Array<number>(maxLen + 1).fill(0);
  let code = 0;
  for (let b = 1; b <= maxLen; b++) {
    code = (code + blCount[b - 1]!) << 1;
    next[b] = code;
  }
  return lengths.map((l) => (l > 0 ? next[l]!++ : 0));
}

const LIT_LEN_LENGTHS: number[] = [];
for (let i = 0; i < 288; i++) LIT_LEN_LENGTHS.push(i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8);
const DIST_LENGTHS: number[] = new Array<number>(30).fill(5);
const LIT_CODES = canonicalCodes(LIT_LEN_LENGTHS);
const DIST_CODES = canonicalCodes(DIST_LENGTHS);

const LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];

function lengthCode(len: number): { code: number; extra: number; extraBits: number } {
  for (let i = LEN_BASE.length - 1; i >= 0; i--) {
    if (len >= LEN_BASE[i]!) return { code: 257 + i, extra: len - LEN_BASE[i]!, extraBits: LEN_EXTRA[i]! };
  }
  return { code: 257, extra: 0, extraBits: 0 };
}

function distCode(dist: number): { code: number; extra: number; extraBits: number } {
  for (let i = DIST_BASE.length - 1; i >= 0; i--) {
    if (dist >= DIST_BASE[i]!) return { code: i, extra: dist - DIST_BASE[i]!, extraBits: DIST_EXTRA[i]! };
  }
  return { code: 0, extra: 0, extraBits: 0 };
}

function deflateFixed(data: Uint8Array): Uint8Array {
  const bw = new BitWriter();
  bw.bits(1, 1);
  bw.bits(1, 2);
  const HASH_BITS = 15;
  const HASH_SIZE = 1 << HASH_BITS;
  const head = new Int32Array(HASH_SIZE).fill(-1);
  const prev = new Int32Array(data.length).fill(-1);
  const hashAt = (i: number): number =>
    (((data[i]! << 10) ^ (data[i + 1]! << 5) ^ data[i + 2]!) & (HASH_SIZE - 1)) >>> 0;
  const emitLiteral = (b: number): void => bw.code(LIT_CODES[b]!, LIT_LEN_LENGTHS[b]!);
  let i = 0;
  while (i < data.length) {
    let bestLen = 0;
    let bestDist = 0;
    if (i + 2 < data.length) {
      const h = hashAt(i);
      let cand = head[h]!;
      let chain = 0;
      const maxLen = Math.min(258, data.length - i);
      while (cand >= 0 && chain < 48 && i - cand <= 32768) {
        let len = 0;
        while (len < maxLen && data[cand + len] === data[i + len]) len++;
        if (len > bestLen) {
          bestLen = len;
          bestDist = i - cand;
          if (len >= maxLen) break;
        }
        cand = prev[cand]!;
        chain++;
      }
    }
    if (bestLen >= 3) {
      const lc = lengthCode(bestLen);
      bw.code(LIT_CODES[lc.code]!, LIT_LEN_LENGTHS[lc.code]!);
      if (lc.extraBits > 0) bw.bits(lc.extra, lc.extraBits);
      const dc = distCode(bestDist);
      bw.code(DIST_CODES[dc.code]!, DIST_LENGTHS[dc.code]!);
      if (dc.extraBits > 0) bw.bits(dc.extra, dc.extraBits);
      for (let k = 0; k < bestLen; k++) {
        if (i + k + 2 < data.length) {
          const h = hashAt(i + k);
          prev[i + k] = head[h]!;
          head[h] = i + k;
        }
      }
      i += bestLen;
    } else {
      emitLiteral(data[i]!);
      if (i + 2 < data.length) {
        const h = hashAt(i);
        prev[i] = head[h]!;
        head[h] = i;
      }
      i++;
    }
  }
  bw.code(LIT_CODES[256]!, LIT_LEN_LENGTHS[256]!);
  const body = bw.finish();
  const adler = adler32(data);
  const out = new Uint8Array(2 + body.length + 4);
  out[0] = 0x78;
  out[1] = 0x01;
  out.set(body, 2);
  out[out.length - 4] = (adler >>> 24) & 0xff;
  out[out.length - 3] = (adler >>> 16) & 0xff;
  out[out.length - 2] = (adler >>> 8) & 0xff;
  out[out.length - 1] = adler & 0xff;
  return out;
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

function filteredScanlines(): Uint8Array {
  const rowBytes = W * 3;
  const out = new Uint8Array(H * (rowBytes + 1));
  const candidates: Uint8Array[] = [];
  for (let f = 0; f < 5; f++) candidates.push(new Uint8Array(rowBytes));
  for (let y = 0; y < H; y++) {
    const rowStart = y * rowBytes;
    const prevStart = (y - 1) * rowBytes;
    for (let f = 0; f < 5; f++) {
      const buf = candidates[f]!;
      for (let i = 0; i < rowBytes; i++) {
        const cur = px[rowStart + i]!;
        const left = i >= 3 ? px[rowStart + i - 3]! : 0;
        const up = y > 0 ? px[prevStart + i]! : 0;
        const upLeft = y > 0 && i >= 3 ? px[prevStart + i - 3]! : 0;
        let v = cur;
        if (f === 1) v = cur - left;
        else if (f === 2) v = cur - up;
        else if (f === 3) v = cur - ((left + up) >> 1);
        else if (f === 4) v = cur - paeth(left, up, upLeft);
        buf[i] = v & 0xff;
      }
    }
    let bestF = 0;
    let bestScore = Infinity;
    for (let f = 0; f < 5; f++) {
      let score = 0;
      const buf = candidates[f]!;
      for (let i = 0; i < rowBytes; i++) {
        const b = buf[i]!;
        score += b < 128 ? b : 256 - b;
      }
      if (score < bestScore) {
        bestScore = score;
        bestF = f;
      }
    }
    const o = y * (rowBytes + 1);
    out[o] = bestF;
    out.set(candidates[bestF]!, o + 1);
  }
  return out;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out, 4, 8 + data.length));
  return out;
}

function encodePNG(): Uint8Array {
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, W);
  dv.setUint32(4, H);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const compressed = deflateFixed(filteredScanlines());
  const parts: Uint8Array[] = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', ihdr)];
  const IDAT_MAX = 65536;
  for (let off = 0; off < compressed.length; off += IDAT_MAX) {
    parts.push(pngChunk('IDAT', compressed.subarray(off, Math.min(compressed.length, off + IDAT_MAX))));
  }
  parts.push(pngChunk('IEND', new Uint8Array(0)));
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

// ---------------------------------------------------------------- art
// Hand-drawn illustration primitives: gradient skies and seas, shaded
// spheres, halftone spray. Every panel below is polygons, circles and
// lines — no photographs, no copied artwork.

function chipLabel(lx: number, ly: number, s: string): void {
  const o: TextOpts = { sx: 1.6, sy: 1.8, color: WHITE, bold: true };
  fillRect(lx - 4, ly - 3, textWidth(s, o) + 8, 24, INK);
  drawText(lx, ly, s, o);
}

function drawMine(mx: number, my: number, r: number): void {
  shadeCircle(mx, my, r, [70, 76, 88], [16, 20, 28]);
  for (let a = 0; a < 8; a++) {
    const t = (a * Math.PI) / 4;
    thickLine(mx, my, mx + Math.cos(t) * (r + 5), my + Math.sin(t) * (r + 5), INK, 2);
  }
  fillCircle(mx - r * 0.3, my - r * 0.3, Math.max(1.5, r * 0.22), [190, 198, 210]);
}

function drawTanker(tx: number, ty: number, scale: number, burning: boolean): void {
  const HULL: RGB = [34, 44, 62];
  const DECK: RGB = [86, 104, 128];
  // wake foam and hull reflection
  for (let i = 0; i < 6; i++) {
    thickLine(tx - 14 - i * 8, ty + 20 * scale + i * 2, tx + 6, ty + 20 * scale + i * 2, [170, 215, 228], 1.6);
  }
  gradRect(tx + 10 * scale, ty + 19 * scale, 130 * scale, 8 * scale, [60, 110, 130], [30, 80, 105]);
  fillPoly(
    [
      [tx, ty],
      [tx + 150 * scale, ty],
      [tx + 134 * scale, ty + 18 * scale],
      [tx + 16 * scale, ty + 18 * scale],
    ],
    HULL,
  );
  thickLine(tx + 2 * scale, ty + 2 * scale, tx + 146 * scale, ty + 2 * scale, [150, 168, 188], 2);
  fillRect(tx + 4 * scale, ty - 7 * scale, 96 * scale, 7 * scale, DECK);
  for (let i = 0; i < 5; i++) {
    fillRect(tx + (10 + i * 18) * scale, ty - 12 * scale, 12 * scale, 5 * scale, [150, 162, 178]);
    fillRect(tx + (10 + i * 18) * scale, ty - 12 * scale, 12 * scale, 2 * scale, [196, 204, 216]);
  }
  fillRect(tx + 112 * scale, ty - 22 * scale, 22 * scale, 22 * scale, [232, 230, 220]);
  fillRect(tx + 116 * scale, ty - 18 * scale, 6 * scale, 5 * scale, NAVY);
  fillRect(tx + 124 * scale, ty - 18 * scale, 6 * scale, 5 * scale, NAVY);
  fillRect(tx + 120 * scale, ty - 30 * scale, 8 * scale, 8 * scale, RED);
  thickLine(tx + 8 * scale, ty + 20 * scale, tx + 140 * scale, ty + 20 * scale, [150, 205, 220], 2);
  if (burning) {
    shadeCircle(tx + 48 * scale, ty - 12 * scale, 10 * scale, [252, 205, 80], [232, 100, 24]);
    shadeCircle(tx + 48 * scale, ty - 16 * scale, 5.5 * scale, [255, 240, 170], [248, 160, 50]);
    shadeCircle(tx + 42 * scale, ty - 26 * scale, 5.5 * scale, [175, 178, 185], [125, 128, 135]);
    shadeCircle(tx + 36 * scale, ty - 38 * scale, 7 * scale, [188, 191, 198], [140, 143, 150]);
    shadeCircle(tx + 31 * scale, ty - 48 * scale, 5 * scale, [202, 205, 211], [158, 161, 168]);
  }
}

function drawJet(jx: number, jy: number, scale: number): void {
  const HULL: RGB = [52, 64, 84];
  fillPoly(
    [
      [jx, jy + 10 * scale],
      [jx + 58 * scale, jy],
      [jx + 44 * scale, jy + 13 * scale],
      [jx + 68 * scale, jy + 18 * scale],
      [jx + 38 * scale, jy + 22 * scale],
      [jx + 18 * scale, jy + 20 * scale],
    ],
    HULL,
  );
  thickLine(jx + 8 * scale, jy + 10 * scale, jx + 50 * scale, jy + 4 * scale, [140, 158, 180], 1.6);
  fillCircle(jx + 46 * scale, jy + 8 * scale, 3 * scale, [170, 215, 240]);
  thickLine(jx - 30 * scale, jy + 17 * scale, jx, jy + 13 * scale, [255, 250, 238], 3);
  thickLine(jx - 44 * scale, jy + 21 * scale, jx - 6 * scale, jy + 17 * scale, [250, 240, 220], 2);
}

function drawDroneBoat(bx: number, by: number): void {
  fillPoly(
    [
      [bx, by],
      [bx + 44, by],
      [bx + 36, by + 9],
      [bx + 8, by + 9],
    ],
    [30, 40, 56],
  );
  fillRect(bx + 18, by - 8, 10, 8, [232, 230, 220]);
  thickLine(bx + 23, by - 8, bx + 23, by - 16, INK, 2);
  fillCircle(bx + 23, by - 18, 3, RED);
  thickLine(bx - 10, by + 10, bx + 2, by + 10, [170, 215, 228], 2);
  thickLine(bx + 42, by + 10, bx + 54, by + 10, [170, 215, 228], 2);
}

// Lead panel: dawn over the strait — Iran above, Oman below, a burning
// tanker in the channel, mines, a jet, the rescue drone boat, and a
// shipping-lane inset. Gradient sky/sea plus spray speckle.
function drawHormuzArt(x: number, y: number, w: number, h: number): void {
  skyShade(x, y, w, Math.round(h * 0.46));
  seaShade(x, y + Math.round(h * 0.46), w, h - Math.round(h * 0.46));
  shadeCircle(x + w * 0.82, y + h * 0.16, 13, [255, 230, 160], [240, 160, 60]);
  shadeCircle(x + w * 0.82, y + h * 0.16, 7, [255, 244, 200], [250, 190, 90]);
  // sun rays
  for (let a = 0; a < 8; a++) {
    const t = (a * Math.PI) / 4 + 0.2;
    thickLine(
      x + w * 0.82 + Math.cos(t) * 17,
      y + h * 0.16 + Math.sin(t) * 17,
      x + w * 0.82 + Math.cos(t) * 25,
      y + h * 0.16 + Math.sin(t) * 25,
      [248, 190, 100],
      2,
    );
  }
  // layered clouds
  for (const [cx, cy, r] of [
    [x + w * 0.18, y + h * 0.14, 13],
    [x + w * 0.27, y + h * 0.11, 10],
    [x + w * 0.35, y + h * 0.15, 8],
    [x + w * 0.55, y + h * 0.24, 8],
    [x + w * 0.62, y + h * 0.21, 6],
    [x + w * 0.08, y + h * 0.26, 7],
  ] as Array<[number, number, number]>) {
    shadeCircle(cx, cy, r, [255, 246, 226], [246, 214, 168]);
  }
  // birds
  for (const [bx, by] of [
    [x + w * 0.44, y + h * 0.12],
    [x + w * 0.5, y + h * 0.16],
    [x + w * 0.38, y + h * 0.18],
  ] as Array<[number, number]>) {
    thickLine(bx - 6, by, bx, by - 3, [90, 70, 50], 1.6);
    thickLine(bx, by - 3, bx + 6, by, [90, 70, 50], 1.6);
  }
  // Iran (north) and Oman (south) headlands, shaded with contour hatching
  gradPoly(
    [
      [x, y],
      [x + w * 0.4, y],
      [x + w * 0.52, y + h * 0.3],
      [x + w * 0.36, y + h * 0.52],
      [x + w * 0.13, y + h * 0.46],
      [x, y + h * 0.38],
    ],
    [110, 96, 70],
    [52, 46, 36],
  );
  gradPoly(
    [
      [x + w * 0.55, y + h],
      [x + w, y + h],
      [x + w, y + h * 0.6],
      [x + w * 0.79, y + h * 0.44],
      [x + w * 0.63, y + h * 0.7],
    ],
    [110, 96, 70],
    [52, 46, 36],
  );
  contours(x + 4, y + 6, w * 0.34, h * 0.3, [140, 124, 94], 4, 2);
  contours(x + w * 0.68, y + h * 0.62, w * 0.28, h * 0.3, [140, 124, 94], 4, 2);
  // shipping lane dashes through the channel
  for (let s = 0; s < 7; s++) {
    const lx = x + w * 0.3 + s * (w * 0.075);
    const ly = y + h * 0.52 + s * h * 0.018;
    thickLine(lx, ly, lx + 14, ly + 2, [255, 226, 140], 2);
  }
  // waves, contours and spray
  contours(x + 4, y + Math.round(h * 0.5), w - 8, Math.round(h * 0.46), [90, 160, 185], 7, 2.5);
  for (let r = 0; r < 4; r++) {
    const wy = y + h * (0.56 + r * 0.11);
    for (let s = 0; s < 6; s++) {
      const wx = x + 12 + s * (w / 6) + (r % 2) * 14;
      thickLine(wx, wy, wx + 24, wy, [140, 205, 220], 2);
    }
  }
  speckle(x + 4, y + Math.round(h * 0.48), w - 8, Math.round(h * 0.5), [200, 230, 240], 14, 7);
  speckle(x + 4, y + Math.round(h * 0.48), w - 8, Math.round(h * 0.5), [120, 185, 205], 10, 13);
  // tanker, drone boat, mines, jet
  drawTanker(x + w * 0.14, y + h * 0.72, w / 300, true);
  drawDroneBoat(x + w * 0.6, y + h * 0.86);
  drawMine(x + w * 0.52, y + h * 0.62, 6);
  drawMine(x + w * 0.7, y + h * 0.72, 5);
  drawMine(x + w * 0.42, y + h * 0.88, 5);
  drawJet(x + w * 0.58, y + h * 0.06, 0.5);
  // distant escort ship on the horizon + lighthouse on the Oman point
  fillPoly(
    [
      [x + w * 0.8, y + h * 0.5],
      [x + w * 0.92, y + h * 0.5],
      [x + w * 0.9, y + h * 0.55],
      [x + w * 0.82, y + h * 0.55],
    ],
    [40, 52, 70],
  );
  fillRect(x + w * 0.845, y + h * 0.44, 5, h * 0.06, [40, 52, 70]);
  thickLine(x + w * 0.79, y + h * 0.56, x + w * 0.93, y + h * 0.56, [170, 215, 228], 1.6);
  fillRect(x + w * 0.78, y + h * 0.42, 6, 16, [240, 238, 230]);
  fillRect(x + w * 0.78, y + h * 0.42, 6, 4, RED);
  fillCircle(x + w * 0.78 + 3, y + h * 0.42 - 2, 3, [255, 240, 170]);
  thickLine(x + w * 0.78, y + h * 0.42, x + w * 0.62, y + h * 0.52, [255, 240, 180], 1.4);
  chipLabel(x + 10, y + 8, 'IRAN');
  chipLabel(x + w - 66, y + h - 30, 'OMAN');
  chipLabel(x + 10, y + h - 30, 'FUJAIRAH 18 NM');
  rectOutline(x, y, w, h, INK, 2);
}

// Mini illustrations for the story cards (each ~300x36 strip).
function artTunnel(x: number, y: number, w: number, h: number): void {
  ditherRect(x, y, w, h, [52, 56, 66], [20, 22, 28]);
  fillPoly(
    [
      [x + w * 0.3, y + h],
      [x + w * 0.36, y + 4],
      [x + w * 0.64, y + 4],
      [x + w * 0.7, y + h],
    ],
    [14, 15, 18],
  );
  shadeCircle(x + w * 0.5, y + h * 0.62, 11, [252, 205, 80], [232, 100, 24]);
  shadeCircle(x + w * 0.5, y + h * 0.5, 6, [255, 240, 170], [248, 160, 50]);
  shadeCircle(x + w * 0.46, y + h * 0.3, 7, [150, 152, 158], [100, 102, 108]);
  fillRect(x + w * 0.38, y + h - 9, 26, 7, [70, 78, 92]);
  fillRect(x + w * 0.56, y + h - 9, 26, 7, [70, 78, 92]);
  speckle(x + 2, y + 2, w - 4, h - 4, [230, 160, 90], 16, 11);
  halftone(x + 2, y + 2, w - 4, h - 4, [70, 74, 84], 6);
}

function artMineCamp(x: number, y: number, w: number, h: number): void {
  ditherRect(x, y, w, h, [252, 222, 168], [234, 180, 110]);
  gradPoly(
    [
      [x, y + h],
      [x + w * 0.3, y + h * 0.3],
      [x + w * 0.55, y + h],
    ],
    [150, 116, 72],
    [104, 78, 46],
  );
  gradPoly(
    [
      [x + w * 0.45, y + h],
      [x + w * 0.75, y + h * 0.2],
      [x + w, y + h],
    ],
    [164, 128, 80],
    [112, 84, 50],
  );
  // pit benches
  for (let i = 0; i < 3; i++) {
    fillRect(x + w * 0.55 + i * 8, y + h - 8 - i * 6, w * 0.34 - i * 16, 3, [86, 64, 38]);
  }
  shadeCircle(x + w * 0.86, y + h * 0.24, 8, [255, 232, 165], [242, 168, 66]);
  // watch post
  fillRect(x + w * 0.16, y + h * 0.42, 4, h * 0.5, INK);
  fillRect(x + w * 0.16 - 5, y + h * 0.34, 14, 6, INK);
  contours(x + 4, y + 4, w - 8, h - 8, [196, 158, 104], 4, 2);
  speckle(x + 2, y + 2, w - 4, h - 4, [214, 178, 124], 12, 17);
}

function artBallot(x: number, y: number, w: number, h: number): void {
  ditherRect(x, y, w, h, [242, 246, 240], [210, 224, 208]);
  // queue of voters (heads + shoulders)
  for (let i = 0; i < 6; i++) {
    const vx = x + 24 + i * (w - 90) / 5;
    shadeCircle(vx, y + h * 0.42, 6, [214, 170, 128], [150, 108, 72]);
    fillRect(vx - 7, y + h * 0.42 + 6, 14, h * 0.5, [44 + i * 22, 70, 96]);
  }
  // marble drum
  fillRect(x + w - 52, y + h * 0.3, 34, h * 0.62, [120, 128, 138]);
  rectOutline(x + w - 52, y + h * 0.3, 34, Math.round(h * 0.62), INK, 1);
  fillCircle(x + w - 35, y + h * 0.2, 5, RED);
  fillRect(x + w - 44, y + h * 0.3 + 6, 18, 3, INK);
  halftone(x + 2, y + 2, w - 4, h - 4, [226, 234, 222], 6);
}

function artFlood(x: number, y: number, w: number, h: number): void {
  gradRect(x, y, w, Math.round(h * 0.45), [196, 208, 220], [150, 168, 186]);
  gradRect(x, y + Math.round(h * 0.45), w, h - Math.round(h * 0.45), [96, 128, 152], [58, 92, 120]);
  for (let i = 0; i < 5; i++) {
    const tx = x + 14 + i * (w - 40) / 4;
    fillPoly(
      [
        [tx - 13, y + h * 0.72],
        [tx, y + h * 0.34],
        [tx + 13, y + h * 0.72],
      ],
      i % 2 === 0 ? [232, 228, 214] : [206, 198, 178],
    );
    fillRect(tx - 2, y + h * 0.58, 4, h * 0.14, [60, 56, 48]);
  }
  for (let s = 0; s < 7; s++) {
    thickLine(x + 10 + s * (w / 7), y + h * 0.84, x + 30 + s * (w / 7), y + h * 0.84, [190, 220, 235], 2);
  }
  speckle(x + 2, y + 2, w - 4, Math.round(h * 0.4), [230, 240, 248], 22, 3);
  contours(x + 4, y + Math.round(h * 0.5), w - 8, Math.round(h * 0.44), [150, 190, 210], 4, 1.5);
}

function artSarov(x: number, y: number, w: number, h: number): void {
  ditherRect(x, y, w, h, [226, 230, 236], [180, 190, 204]);
  // institute block + cooling tower
  fillRect(x + w * 0.12, y + h * 0.34, w * 0.4, h * 0.62, [110, 118, 130]);
  for (let r = 0; r < 3; r++) {
    for (let cix = 0; cix < 5; cix++) {
      fillRect(x + w * 0.16 + cix * w * 0.07, y + h * 0.42 + r * h * 0.16, 7, 5, [250, 226, 140]);
    }
  }
  fillPoly(
    [
      [x + w * 0.62, y + h],
      [x + w * 0.66, y + h * 0.3],
      [x + w * 0.8, y + h * 0.3],
      [x + w * 0.84, y + h],
    ],
    [138, 146, 158],
  );
  shadeCircle(x + w * 0.73, y + h * 0.22, 9, [210, 214, 220], [160, 166, 176]);
  shadeCircle(x + w * 0.32, y + h * 0.3, 8, [252, 205, 80], [232, 100, 24]);
  // atom mark
  const ax = x + w * 0.92;
  const ay = y + h * 0.4;
  fillCircle(ax, ay, 3, NAVY);
  thickLine(ax - 11, ay, ax + 11, ay, NAVY, 1);
  thickLine(ax - 6, ay - 9, ax + 6, ay + 9, NAVY, 1);
  thickLine(ax + 6, ay - 9, ax - 6, ay + 9, NAVY, 1);
  halftone(x + 2, y + 2, w - 4, h - 4, [204, 210, 220], 6);
}

function artGavel(x: number, y: number, w: number, h: number): void {
  ditherRect(x, y, w, h, [244, 238, 224], [222, 208, 182]);
  // courthouse columns
  for (let i = 0; i < 6; i++) {
    const cx = x + 16 + i * (w - 32) / 5;
    fillRect(cx - 3, y + h * 0.34, 6, h * 0.56, [176, 168, 146]);
    fillRect(cx - 5, y + h * 0.28, 10, 4, [150, 142, 122]);
  }
  fillPoly(
    [
      [x + 6, y + h * 0.28],
      [x + w / 2, y + 3],
      [x + w - 6, y + h * 0.28],
    ],
    [150, 142, 122],
  );
  fillCircle(x + w / 2, y + h * 0.2, 4, RED);
  halftone(x + 2, y + 2, w - 4, h - 4, [232, 222, 198], 6);
}

// Markets panel: the day's closes as bars, BTC as a falling line.
function drawMarkets(x: number, y: number, w: number, h: number): void {
  gradRect(x, y, w, h, WHITE, [244, 240, 228]);
  rectOutline(x, y, w, h, RULE, 1);
  drawText(x + 8, y + 5, 'MARKETS · SAT 5 DEC', { sx: 1.6, sy: 1.8, color: NAVY, bold: true });
  drawText(x + 8, y + 24, 'BRENT $91.63 · JOBS -6,000', { sx: 1.05, sy: 1.2, color: NAVY, bold: true });
  // gridlines
  for (let g = 0; g < 4; g++) {
    thickLine(x + 8, y + 38 + g * 14, x + w - 8, y + 38 + g * 14, [224, 218, 200], 1);
  }
  const bars: Array<[string, number, string]> = [
    ['S&P', -1.47, '-1.47'],
    ['NASDAQ', -2.37, '-2.37'],
    ['NIKKEI', -2.7, '-2.70'],
    ['SENSEX', 0.52, '+0.52'],
  ];
  const zeroY = y + 60;
  thickLine(x + 8, zeroY, x + w - 8, zeroY, GRAY, 1);
  const bw = (w - 24) / 4;
  bars.forEach((b, i) => {
    const bx = x + 10 + i * bw;
    const bh = Math.max(3, Math.abs(b[1]) * 7);
    const c = b[1] < 0 ? RED : TEAL;
    if (b[1] < 0) gradRect(bx, zeroY, bw - 8, bh, mix(c, WHITE, 0.3), c);
    else gradRect(bx, zeroY - bh, bw - 8, bh, mix(c, WHITE, 0.3), c);
    drawTextCentered(bx + (bw - 8) / 2, y + h - 22, b[0], { sx: 1.05, sy: 1.15, color: INK, bold: true });
    drawTextCentered(bx + (bw - 8) / 2, y + h - 11, b[2] + '%', { sx: 1.05, sy: 1.15, color: c, bold: true });
  });
  // BTC falling line above the bars
  const drops = [0, 3, 1, 7, 5, 11, 9, 15, 19, 17, 23, 27];
  let pxp = x + 10;
  let pyp = y + 40;
  drops.forEach((d, i) => {
    const nx = x + 10 + i * ((w - 125) / (drops.length - 1));
    const ny = y + 40 + d * 0.28;
    if (i > 0) thickLine(pxp, pyp, nx, ny, AMBER, 2);
    pxp = nx;
    pyp = ny;
  });
  drawText(x + w - 82, y + 33, 'BTC -13.8%', { sx: 1.2, sy: 1.35, color: AMBER, bold: true });
  drawText(x + w - 82, y + 44, '$41,399', { sx: 1.2, sy: 1.35, color: AMBER, bold: true });
}

// Stylised world map (dot continents) with story pins.
function drawWorldMap(x: number, y: number, w: number, h: number): void {
  ditherRect(x, y, w, h, [230, 240, 244], [194, 216, 228]);
  const land: RGB = [120, 150, 128];
  const blobs: Array<[number, number, number, number]> = [
    [0.08, 0.18, 0.2, 0.3], // N America
    [0.2, 0.52, 0.1, 0.3], // S America
    [0.44, 0.16, 0.12, 0.2], // Europe
    [0.48, 0.4, 0.14, 0.34], // Africa
    [0.58, 0.14, 0.3, 0.32], // Asia
    [0.78, 0.56, 0.12, 0.18], // Oceania
  ];
  for (const b of blobs) {
    const bx = x + b[0] * w;
    const by = y + b[1] * h;
    const bw2 = b[2] * w;
    const bh2 = b[3] * h;
    for (let yy = by; yy < by + bh2; yy += 5) {
      for (let xx = bx; xx < bx + bw2; xx += 5) {
        const ex = (xx - (bx + bw2 / 2)) / (bw2 / 2);
        const ey = (yy - (by + bh2 / 2)) / (bh2 / 2);
        if (ex * ex + ey * ey < 1 && hash2(xx, yy) % 100 < 82) fillCircle(xx, yy, 2, land);
      }
    }
  }
  for (let g = 1; g < 5; g++) {
    thickLine(x + (w * g) / 5, y + 4, x + (w * g) / 5, y + h - 4, [196, 214, 224], 1);
    thickLine(x + 4, y + (h * g) / 5, x + w - 4, y + (h * g) / 5, [196, 214, 224], 1);
  }
  const pins: Array<[number, number, string]> = [
    [0.63, 0.34, 'HORMUZ'],
    [0.53, 0.24, 'KYIV'],
    [0.68, 0.42, 'REKO DIQ'],
    [0.76, 0.4, 'FUJIAN'],
    [0.42, 0.46, 'GAMBIA'],
    [0.16, 0.3, 'TEXAS'],
    [0.56, 0.36, 'GAZA'],
    [0.8, 0.62, 'SYDNEY'],
  ];
  for (const p of pins) {
    const pxp = x + p[0] * w;
    const pyp = y + p[1] * h;
    fillCircle(pxp, pyp, 4, RED);
    fillCircle(pxp, pyp, 1.6, WHITE);
  }
  drawText(x + w * 0.6, y + h * 0.42, 'HORMUZ', { sx: 1.05, sy: 1.2, color: RED, bold: true });
  drawText(x + w * 0.41, y + h * 0.24 + 2, 'KYIV', { sx: 1.05, sy: 1.2, color: RED, bold: true });
  drawText(x + 8, y + 6, 'WHERE IT HAPPENED', { sx: 1.6, sy: 1.8, color: NAVY, bold: true });
  rectOutline(x, y, w, h, RULE, 1);
}

// ---------------------------------------------------------------- layout
const MX = 26;
const CW = W - MX * 2;
const BODY: TextOpts = { sx: 1.4, sy: 1.7, color: [48, 54, 64] };
const SMALL: TextOpts = { sx: 2, sy: 2, color: INK };
const KICKER_COLORS: RGB[] = [RED, NAVY, TEAL, AMBER];

function drawCard(
  x: number,
  y: number,
  w: number,
  h: number,
  kicker: string,
  title: string,
  body: string,
  accent: RGB,
  art: (x: number, y: number, w: number, h: number) => void,
): void {
  ditherRect(x, y, w, h, WHITE, [247, 242, 229]);
  rectOutline(x, y, w, h, RULE, 1);
  fillRect(x, y, w, 5, accent);
  art(x + 6, y + 8, w - 12, 38);
  const ix = x + 10;
  const iw = w - 20;
  drawText(ix, y + 49, kicker, { sx: 1.7, sy: 1.7, color: accent, bold: true, tracking: 1 });
  drawPara(ix, y + 69, title, iw, { sx: 1.55, sy: 1.7, color: INK, bold: true }, 16, 2);
  drawPara(ix, y + 103, body, iw, { sx: 1.35, sy: 1.5, color: [48, 54, 64] }, 14, 3);
}

function bullet(x: number, y: number, maxW: number, text: string, o: TextOpts, lh: number): number {
  fillRect(x, y + 5, 7, 7, RED);
  return drawPara(x + 16, y, text, maxW - 16, o, lh, 3);
}

function buildFrontPage(): void {
  ditherRect(0, 0, W, H, [250, 246, 233], [242, 234, 212]);
  speckle(0, 0, W, H, [238, 230, 208], 3, 5);
  // masthead globe: dotted continents on a shaded disc
  shadeCircle(MX + 24, 62, 21, [214, 232, 238], [150, 190, 205]);
  for (let gy = 44; gy < 82; gy += 4) {
    for (let gx = MX + 6; gx < MX + 44; gx += 4) {
      const ex = (gx - (MX + 24)) / 21;
      const ey = (gy - 62) / 21;
      if (ex * ex + ey * ey < 0.92 && hash2(gx, gy) % 100 < 42) fillCircle(gx, gy, 1.5, [104, 150, 112]);
    }
  }
  thickLine(MX + 3, 62, MX + 45, 62, [120, 170, 190], 1);

  // ---- masthead
  drawText(MX, 8, 'MAKE.FUN DAILY', { sx: 2, sy: 2, color: GRAY, bold: true });
  const rightTop = '32 STORIES · SIX CONTINENTS';
  drawText(MX + CW - textWidth(rightTop, SMALL), 8, rightTop, { sx: 2, sy: 2, color: GRAY, bold: true });
  drawTextCentered(W / 2, 6, 'THE WORLD IN ONE DAY', { sx: 2, sy: 2, color: INK, bold: true, tracking: 3 });
  drawTextCentered(W / 2, 30, 'SATURDAY · 5 DECEMBER 2026', { sx: 5.6, sy: 6, color: INK, bold: true });
  fillRect(MX, 104, CW, 5, RED);
  fillRect(MX, 112, CW, 2, INK);

  // ---- lead story: Strait of Hormuz mine war
  drawText(MX, 120, 'STRAIT OF HORMUZ · U.S.-IRAN WAR, MONTH TEN', { sx: 2, sy: 2, color: RED, bold: true });
  const leadTag = 'LEAD STORY';
  drawText(MX + CW - textWidth(leadTag, SMALL), 120, leadTag, { sx: 2, sy: 2, color: GRAY, bold: true });
  drawText(MX, 142, 'JET DOWN, TANKERS HIT:', { sx: 4.6, sy: 5, color: INK, bold: true });
  drawText(MX, 196, 'HORMUZ MINE WAR ESCALATES', { sx: 4.6, sy: 5, color: INK, bold: true });

  const artX = MX + 540;
  const artW = CW - 540;
  drawHormuzArt(artX, 252, artW, 152);
  drawPara(
    artX,
    408,
    'A tanker burns east of Fujairah; a drone boat rescues the F-16 pilot. — UKMTO, Reuters',
    artW,
    { sx: 1.35, sy: 1.7, color: GRAY },
    16,
    2,
  );

  const bulletOpts: TextOpts = { sx: 1.5, sy: 1.9, color: [38, 44, 56] };
  let by = 252;
  by += bullet(MX, by, 524, 'A projectile hit a tanker 18 nautical miles east of Fujairah on Saturday; the fire is out and all crew are safe. — UKMTO via Reuters', bulletOpts, 22) + 4;
  by += bullet(MX, by, 524, "Iran's Revolutionary Guards claim three tankers struck mines in the strait; Reuters could not verify the claim. — Reuters", bulletOpts, 22) + 4;
  by += bullet(MX, by, 524, 'A U.S. F-16 went down off Oman on Friday; a drone boat rescued the pilot. Iran calls it friendly fire. — Reuters, France 24', bulletOpts, 22) + 4;
  by += bullet(MX, by, 524, 'In Doha, Iran says no exceptions or discounts on its conditions to reopen the strait. — Guardian, Middle East Eye', bulletOpts, 22);

  // ---- Ukraine band + markets + map row
  const uy = 436;
  ditherRect(MX, uy, 540, 102, [240, 233, 210], [230, 220, 192]);
  fillRect(MX, uy, 6, 102, RED);
  // Kyiv skyline silhouette along the band's base, missile trails above
  const skyBase = uy + 102;
  const towers: Array<[number, number, number]> = [
    [344, 24, 34], [372, 18, 48], [394, 28, 28], [426, 20, 56], [450, 26, 38], [480, 18, 44], [502, 24, 30],
  ];
  for (const t of towers) {
    fillRect(MX + t[0], skyBase - t[2], t[1], t[2], [96, 104, 120]);
    for (let wy = skyBase - t[2] + 5; wy < skyBase - 5; wy += 8) {
      for (let wx = MX + t[0] + 4; wx < MX + t[0] + t[1] - 4; wx += 8) {
        if (hash2(wx, wy) % 100 < 55) fillRect(wx, wy, 3, 4, [250, 226, 140]);
      }
    }
  }
  // church dome
  fillRect(MX + 400, skyBase - 34, 16, 34, [96, 104, 120]);
  shadeCircle(MX + 408, skyBase - 38, 8, [210, 175, 90], [160, 128, 60]);
  thickLine(MX + 408, skyBase - 46, MX + 408, skyBase - 52, [160, 128, 60], 2);
  // missile trails + interception flashes
  thickLine(MX + 470, uy + 8, MX + 428, uy + 44, [200, 120, 70], 2);
  thickLine(MX + 510, uy + 6, MX + 478, uy + 38, [200, 120, 70], 2);
  shadeCircle(MX + 428, uy + 46, 6, [255, 240, 170], [248, 160, 50]);
  shadeCircle(MX + 478, uy + 40, 5, [255, 240, 170], [248, 160, 50]);
  shadeCircle(MX + 452, uy + 58, 8, [252, 205, 80], [232, 100, 24]);
  drawText(MX + 16, uy + 7, 'UKRAINE: MISSILES HIT KYIV AND KANIV DAM', { sx: 2.1, sy: 2.5, color: INK, bold: true });
  const ukOpts: TextOpts = { sx: 1.4, sy: 1.75, color: [38, 44, 56] };
  drawPara(MX + 16, uy + 34, '25 cruise missiles + 123 drones; ballistic hits on Kyiv homes and Kaniv dam. 4+ killed. — Reuters', 312, { sx: 1.35, sy: 1.6, color: [38, 44, 56] }, 16, 3);
  drawText(MX + 16, uy + 86, "EU: 'may amount to war crimes' — EU", ukOpts);

  drawMarkets(MX + 552, uy, 200, 102);
  drawWorldMap(MX + 552 + 208, uy, CW - 552 - 208, 102);

  // ---- story cards (3 x 2), each with its own illustration strip
  const cards: Array<[string, string, string, (x: number, y: number, w: number, h: number) => void]> = [
    ['PAKISTAN', 'MINE ATTACK: 5 DEAD, HOSTAGES HELD', "Separatists stormed Barrick's Reko Diq copper-gold mine; about two dozen hostages remain, incl. Australians. — BBC, AP", artMineCamp],
    ['CHINA', '26 DEAD IN FUJIAN TUNNEL FIRE', 'A truck blaze in the Jikeng tunnel trapped vehicles late Friday; most died from smoke. — CCTV, Guardian', artTunnel],
    ['GAMBIA', 'VOTERS DECIDE ON BARROW THIRD TERM', 'Gambians dropped marbles into drums at 1,773 polling stations; jobs and prices top concerns. — Reuters, AP', artBallot],
    ['GAZA', 'FLOODS SWAMP TENT CAMPS', 'Rain flooded 22,000 tents sheltering 1.4m displaced people; 570+ suspected meningitis cases. — UN, SCMP', artFlood],
    ['RUSSIA', 'BLAST AT SAROV NUCLEAR CENTRE KILLS 5', 'A charge self-detonated in a conventional-arms shop; officials say no radiation risk. — BBC, AP', artSarov],
    ['UNITED STATES', 'HASAN FACES FIRING SQUAD TODAY', 'First U.S. military execution since 1945, set for Fort Hood, Texas; Supreme Court declined a stay. — BBC, AP', artGavel],
  ];
  const cardW = Math.floor((CW - 20) / 3);
  const cardH = 144;
  const cardsY = 540;
  cards.forEach((card, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    drawCard(
      MX + col * (cardW + 10),
      cardsY + row * (cardH + 8),
      cardW,
      cardH,
      card[0],
      card[1],
      card[2],
      KICKER_COLORS[i % KICKER_COLORS.length]!,
      card[3],
    );
  });

  // ---- day timeline (UTC)
  const tly = cardsY + 2 * cardH + 8 + 6;
  drawText(MX, tly, 'SATURDAY, HOUR BY HOUR (UTC)', { sx: 1.9, sy: 2, color: RED, bold: true });
  const tlRight = 'EVERY STORY: 5 DECEMBER 2026';
  drawText(MX + CW - textWidth(tlRight, SMALL), tly, tlRight, { sx: 1.9, sy: 2, color: GRAY, bold: true });
  const lineY = tly + 26;
  thickLine(MX + 10, lineY, MX + CW - 10, lineY, NAVY, 3);
  const stops: Array<[number, string, string]> = [
    [0.02, '00:00', 'Kyiv strikes'],
    [0.22, '05:30', 'Fujairah hit'],
    [0.42, '10:00', 'Gambia votes'],
    [0.6, '14:30', 'Reko Diq siege'],
    [0.78, '17:25', 'SCS cannon'],
    [0.96, '23:00', 'BTC slide'],
  ];
  stops.forEach((s, i) => {
    const sx = MX + 10 + s[0] * (CW - 20);
    fillCircle(sx, lineY, 6, i % 2 === 0 ? RED : NAVY);
    fillCircle(sx, lineY, 2.2, WHITE);
    drawTextCentered(sx, lineY + 8, s[1], { sx: 1.35, sy: 1.55, color: INK, bold: true });
    drawTextCentered(sx, lineY + 22, s[2], { sx: 1.2, sy: 1.4, color: GRAY });
  });

  // ---- ticker: eighteen more dated stories, three columns
  const ty = lineY + 42;
  drawText(MX, ty, 'AROUND THE WORLD IN 60 SECONDS', { sx: 1.9, sy: 2, color: RED, bold: true });
  const ticker: string[] = [
    'SAUDI stops Houthi missile — Fox',
    'HEZBOLLAH vows protests — Reuters',
    'CHINA cannon vs PH ship — Reuters',
    'PAPUA toll reaches 62 — BBC',
    'NIGERIA: 50+ killed — Hindu',
    'SPAIN right wins election — Folha',
    'GONZALEZ back in Venezuela — Guardian',
    'LULA warns Mercosur — Euronews',
    'INDIA rates +50bp — Yonhap',
    'TSMC Arizona $265bn — CNBC',
    'EL NINO strongest ever — BBC',
    'GAIA maps 2bn stars — ESA',
    'TIANWEN-2 samples asteroid — SCMP',
    'HUANG: 250x "do not know" — BBC',
    'BOLTON jailed 6 months — BBC',
    'HADJAR first F1 pole — Reuters',
    'CHELSEA 3-0 Liverpool — Reuters',
    'MARCHAND world record — Reuters',
  ];
  const tickOpts: TextOpts = { sx: 1.3, sy: 1.35, color: [38, 44, 56] };
  ticker.forEach((item, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = MX + col * (CW / 3);
    const y = ty + 18 + row * 12;
    fillRect(x, y + 4, 6, 6, NAVY);
    drawText(x + 12, y, item, tickOpts);
  });

  // ---- footer
  const footY = ty + 18 + 6 * 12 + 4;
  fillRect(MX, footY, CW, 2, INK);
  drawTextCentered(
    W / 2,
    footY + 5,
    'Every story happened or was first reported on Saturday 5 December 2026 · The outlet named follows each story',
    { sx: 1.3, sy: 1.4, color: GRAY },
  );
}

// ---------------------------------------------------------------- main
buildFrontPage();
const png = encodePNG();
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'entry.png'), png);
if (png.length > 1048576) {
  console.error(`main.ts: entry.png is ${png.length} bytes, past the 1 MiB gate limit`);
} else {
  console.error(`main.ts: wrote entry.png (${png.length} bytes, ${W}x${H})`);
}

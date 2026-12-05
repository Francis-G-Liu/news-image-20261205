// The World in One Day — Saturday 5 December 2026.
// A data-driven news front page drawn pixel by pixel with the Node standard
// library only: this file carries its own bitmap font, drawing primitives
// and a deterministic PNG encoder (fixed-Huffman DEFLATE written from
// scratch, so the output bytes are identical on any Node version).
// It writes entry.png (1024x1024) to MAKEFUN_OUTPUT_DIR or /output.
// Every story below happened, or was first reported, on 5 December 2026;
// the outlet named after each item is the one whose reporting it follows.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// ---------------------------------------------------------------- canvas
const W = 1024;
const H = 1024;
type RGB = [number, number, number];
const PAPER: RGB = [246, 241, 227];
const INK: RGB = [20, 24, 31];
const RED: RGB = [193, 39, 45];
const NAVY: RGB = [22, 50, 79];
const TEAL: RGB = [13, 116, 114];
const AMBER: RGB = [176, 116, 20];
const GRAY: RGB = [92, 100, 112];
const RULE: RGB = [198, 188, 162];
const BAND: RGB = [238, 231, 210];
const WHITE: RGB = [255, 253, 247];

const px = new Uint8Array(W * H * 3);

function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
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
  return s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/ /g, ' ');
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
    // Huffman codes are written most-significant-bit first.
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
  bw.bits(1, 1); // BFINAL
  bw.bits(1, 2); // BTYPE = fixed Huffman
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
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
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
// A flat, hand-drawn Strait of Hormuz scene for the lead story: the Iranian
// coast above, Oman below, a tanker ablaze in the channel, a jet overhead
// and mines in the water. Everything is polygons, circles and lines.
function drawHormuzArt(x: number, y: number, w: number, h: number): void {
  const SKY: RGB = [248, 205, 140];
  const SEA: RGB = [24, 84, 110];
  const LAND: RGB = [58, 52, 44];
  const HULL: RGB = [26, 34, 48];
  fillRect(x, y, w, h, SKY);
  fillRect(x, y + h * 0.42, w, h * 0.58, SEA);
  fillCircle(x + w * 0.72, y + h * 0.2, 15, [240, 160, 60]);
  // Iran (north shore) and Oman (south shore)
  fillPoly(
    [
      [x, y],
      [x + w * 0.42, y],
      [x + w * 0.52, y + h * 0.3],
      [x + w * 0.36, y + h * 0.5],
      [x + w * 0.14, y + h * 0.44],
      [x, y + h * 0.36],
    ],
    LAND,
  );
  fillPoly(
    [
      [x + w * 0.56, y + h],
      [x + w, y + h],
      [x + w, y + h * 0.62],
      [x + w * 0.8, y + h * 0.46],
      [x + w * 0.64, y + h * 0.7],
    ],
    LAND,
  );
  // waves
  for (let r = 0; r < 3; r++) {
    const wy = y + h * (0.58 + r * 0.14);
    for (let s = 0; s < 5; s++) {
      const wx = x + 14 + s * (w / 5) + (r % 2) * 12;
      thickLine(wx, wy, wx + 22, wy, [110, 180, 200], 2);
    }
  }
  // tanker with fire and smoke
  const tx = x + w * 0.24;
  const ty = y + h * 0.72;
  fillPoly(
    [
      [tx, ty],
      [tx + 118, ty],
      [tx + 106, ty + 14],
      [tx + 12, ty + 14],
    ],
    HULL,
  );
  fillRect(tx + 92, ty - 16, 18, 16, [232, 230, 222]);
  fillRect(tx + 8, ty - 6, 70, 6, [44, 58, 78]);
  fillCircle(tx + 38, ty - 9, 14, [235, 110, 30]);
  fillCircle(tx + 38, ty - 12, 8, [250, 195, 70]);
  fillCircle(tx + 30, ty - 28, 9, [110, 112, 118]);
  fillCircle(tx + 20, ty - 42, 12, [128, 130, 136]);
  // mines
  for (const [mx, my] of [
    [x + w * 0.52, y + h * 0.84],
    [x + w * 0.62, y + h * 0.66],
  ] as Array<[number, number]>) {
    fillCircle(mx, my, 5, INK);
    thickLine(mx - 8, my, mx + 8, my, INK, 2);
    thickLine(mx, my - 8, mx, my + 8, INK, 2);
  }
  // jet silhouette
  const jx = x + w * 0.74;
  const jy = y + h * 0.16;
  fillPoly(
    [
      [jx, jy + 10],
      [jx + 52, jy],
      [jx + 40, jy + 12],
      [jx + 62, jy + 16],
      [jx + 34, jy + 20],
      [jx + 16, jy + 18],
    ],
    HULL,
  );
  thickLine(jx - 26, jy + 16, jx, jy + 12, [255, 250, 238], 3);
  // labels
  const chip = (lx: number, ly: number, s: string): void => {
    const o: TextOpts = { sx: 1.6, sy: 1.8, color: WHITE, bold: true };
    fillRect(lx - 4, ly - 3, textWidth(s, o) + 8, 24, INK);
    drawText(lx, ly, s, o);
  };
  chip(x + 10, y + 8, 'IRAN');
  chip(x + w - 62, y + h - 30, 'OMAN');
  chip(x + 10, y + h - 30, 'FUJAIRAH');
  rectOutline(x, y, w, h, INK, 2);
}

// ---------------------------------------------------------------- layout
const MX = 28;
const CW = W - MX * 2;
const BODY: TextOpts = { sx: 1.35, sy: 1.65, color: [52, 58, 68] };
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
): void {
  fillRect(x, y, w, h, WHITE);
  rectOutline(x, y, w, h, RULE, 1);
  fillRect(x, y, w, 5, accent);
  const ix = x + 10;
  const iw = w - 20;
  drawText(ix, y + 8, kicker, { sx: 2, sy: 2, color: accent, bold: true, tracking: 1 });
  drawPara(ix, y + 27, title, iw, { sx: 2, sy: 2, color: INK, bold: true }, 20, 2);
  drawPara(ix, y + 69, body, iw, BODY, 16, 3);
}

function bullet(x: number, y: number, maxW: number, text: string, o: TextOpts, lh: number): number {
  fillRect(x, y + 5, 7, 7, RED);
  return drawPara(x + 16, y, text, maxW - 16, o, lh, 3);
}

function buildFrontPage(): void {
  fillRect(0, 0, W, H, PAPER);

  // ---- masthead
  drawText(MX, 8, 'MAKE.FUN DAILY', { sx: 2, sy: 2, color: GRAY, bold: true });
  const rightTop = '30 STORIES · SIX CONTINENTS';
  drawText(MX + CW - textWidth(rightTop, SMALL), 8, rightTop, { sx: 2, sy: 2, color: GRAY, bold: true });
  drawTextCentered(W / 2, 6, 'THE WORLD IN ONE DAY', { sx: 2, sy: 2, color: INK, bold: true, tracking: 3 });
  drawTextCentered(W / 2, 32, 'SATURDAY 5 DECEMBER 2026', { sx: 6, sy: 6, color: INK, bold: true });
  fillRect(MX, 108, CW, 5, RED);
  fillRect(MX, 116, CW, 2, INK);

  // ---- lead story: Strait of Hormuz
  drawText(MX, 124, 'STRAIT OF HORMUZ · U.S.-IRAN WAR, MONTH TEN', { sx: 2, sy: 2, color: RED, bold: true });
  const leadTag = 'LEAD STORY';
  drawText(MX + CW - textWidth(leadTag, SMALL), 124, leadTag, { sx: 2, sy: 2, color: GRAY, bold: true });
  drawText(MX, 148, 'JET DOWN, TANKERS HIT:', { sx: 5, sy: 5, color: INK, bold: true });
  drawText(MX, 204, 'HORMUZ MINE WAR ESCALATES', { sx: 5, sy: 5, color: INK, bold: true });

  const artX = MX + 588;
  const artW = CW - 588;
  drawHormuzArt(artX, 270, artW, 104);
  drawPara(
    artX,
    378,
    'Hormuz traffic at 40% of normal (1 Dec data). — Global Fishing Watch',
    artW,
    { sx: 1.35, sy: 1.7, color: GRAY },
    16,
    2,
  );

  const bulletOpts: TextOpts = { sx: 1.5, sy: 1.95, color: [40, 46, 58] };
  let by = 270;
  by += bullet(MX, by, 572, "A projectile hit a tanker east of Fujairah early Saturday; the fire is out and all crew are safe. — UKMTO via Reuters", bulletOpts, 24) + 6;
  by += bullet(MX, by, 572, "Iran's Revolutionary Guards claim three tankers struck mines in the strait; Reuters could not verify the claim. — Reuters", bulletOpts, 24) + 6;
  by += bullet(MX, by, 572, 'A U.S. F-16 went down off Oman on Friday; a drone boat rescued the pilot. The cause is still unknown. — CENTCOM, Reuters', bulletOpts, 24);

  // ---- Ukraine band
  const uy = 434;
  fillRect(MX, uy, CW, 94, BAND);
  fillRect(MX, uy, 6, 94, RED);
  drawText(MX + 16, uy + 7, "UKRAINE: WEST SAYS 'READY FOR PEACE' — MOSCOW: 'WHICH EUROPE?'", {
    sx: 2.3,
    sy: 2.8,
    color: INK,
    bold: true,
  });
  drawText(MX + 16, uy + 44, "EU, E5, NATO and Ukraine: 'fully aligned and fully prepared' — Russia urged to name a date. — Reuters", bulletOpts);
  drawText(MX + 16, uy + 66, 'Strikes go on: Kyiv kills 2; Zaporizhzhia drone wounds 5; grid hit by 160+ drones. — Le Monde', bulletOpts);

  // ---- markets strip
  fillRect(MX, 534, CW, 1, RULE);
  drawTextCentered(
    W / 2,
    540,
    'CLOSE 5 DEC: S&P 500 -1.47% · NASDAQ -2.37% · NIKKEI -2.70% · BRENT $91.63 · GOLD $3,783 · BTC $45,194 (-12.2%)',
    { sx: 1.4, sy: 2, color: NAVY, bold: true },
  );
  fillRect(MX, 566, CW, 1, RULE);

  // ---- story cards (3 x 2)
  const cards: Array<[string, string, string]> = [
    ['CHINA', '26 DEAD IN FUJIAN TUNNEL FIRE', 'Truck blaze spread to other vehicles; most died from smoke. Driver arrested. — CCTV'],
    ['PAKISTAN', 'MINE ATTACK: 5 DEAD, HOSTAGES HELD', "Gunmen stormed Barrick's Reko Diq copper-gold mine; foreigners among the hostages. — CNN, AP"],
    ['RUSSIA', 'BLAST AT SAROV NUCLEAR CENTRE KILLS 5', 'A gunpowder charge self-detonated in a conventional-arms shop; no radiation risk. — AP, CNN'],
    ['UNITED STATES', 'HASAN FACES FIRING SQUAD TODAY', 'First U.S. military execution since 1945, set for 1 p.m. CT at Fort Hood, Texas. — AP, Reuters'],
    ['GAZA', 'HOSPITALS RATION FUEL AND OXYGEN', 'Fuel deliveries stopped on Dec 2; hospitals have days of minimum cover left. — AP, Al Jazeera'],
    ['MARKETS', 'PAYROLLS FALL 6,000; NASDAQ -2.37%', 'Jobs miss vs +86,000 expected; Bitcoin fell 12% to $45,194 on quantum fears. — BLS, Reuters'],
  ];
  const cardW = Math.floor((CW - 20) / 3);
  const cardH = 122;
  const cardsY = 572;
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
    );
  });

  // ---- ticker
  const ty = cardsY + 2 * cardH + 8 + 10;
  drawText(MX, ty, 'AROUND THE WORLD IN 60 SECONDS', { sx: 2, sy: 2, color: RED, bold: true });
  const tickerRight = 'EVERY STORY: 5 DECEMBER 2026';
  drawText(MX + CW - textWidth(tickerRight, SMALL), ty, tickerRight, { sx: 2, sy: 2, color: GRAY, bold: true });
  const ticker: string[] = [
    'TUNISIA: 23 migrants dead incl. 4 children — Reuters',
    'CUBA: leaflets over Havana urge elections — Le Monde',
    'UN: Latin bloc presses for new chief — Reuters',
    'ARGENTINA: OECD cuts growth forecast to 0.8% — OECD',
    'SAUDI ARAMCO cuts Asia oil price by $1 — Reuters',
    'INDIA-U.S. trade talks restart, Delhi says — Inshorts',
    'TEXAS: tornado threat from tonight — Candid Dragon',
    'CLIMATE: November first month past 2°C — Copernicus',
    'DENMARK opens Greenland to U.S. forces — Nexus',
    'SPORT: Man Utd bus blocked, Utah wins — ESPN/AP',
  ];
  const tickOpts: TextOpts = { sx: 1.45, sy: 1.55, color: [40, 46, 58] };
  ticker.forEach((item, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = MX + col * (CW / 2);
    const y = ty + 24 + row * 19;
    fillRect(x, y + 4, 6, 6, NAVY);
    drawText(x + 13, y, item, tickOpts);
  });
  const microY = ty + 24 + 5 * 19 + 4;
  drawText(
    MX,
    microY,
    'ALSO: Bolton jailed 6 months (WSJ) · Waltz named press secretary (Reuters) · Huang: chips smuggled to China (Senate)',
    { sx: 1.25, sy: 1.5, color: GRAY },
  );
  drawText(
    MX,
    microY + 15,
    'Japan jets scramble near Senkaku (Japan Times) · Hezbollah protests in Beirut (The National) · Nauru: HIV test via Fiji (ABC)',
    { sx: 1.25, sy: 1.5, color: GRAY },
  );

  // ---- footer
  drawTextCentered(
    W / 2,
    microY + 34,
    'Every story happened or was first reported on 5 December 2026 · The outlet named follows each story',
    { sx: 1.35, sy: 1.6, color: GRAY },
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

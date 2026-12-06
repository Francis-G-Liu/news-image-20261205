// news-image-20261205 v7 — "The World in One Day"
// Draws a 1024x1024 front page summing up Saturday 5 December 2026 in 33 stories.
// Node 22 standard library only, no network. Deterministic: both runs write identical bytes.
// Run locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

const W = 1024;
const H = 1024;

// ---------- palette ----------
type RGB = [number, number, number];
const PAPER: RGB = [246, 241, 227];
const INK: RGB = [26, 24, 22];
const RED: RGB = [179, 35, 27];
const NAVY: RGB = [29, 58, 95];
const TEAL: RGB = [15, 118, 110];
const GOLD: RGB = [160, 110, 20];
const TAN: RGB = [237, 228, 203];
const SAND: RGB = [222, 199, 150];
const SEA1: RGB = [38, 92, 122];
const SEA2: RGB = [62, 122, 152];
const SEA3: RGB = [96, 152, 178];
const WHITE: RGB = [255, 255, 255];
const GREY: RGB = [105, 100, 92];
const SKY: RGB = [244, 183, 110];
const SUN: RGB = [238, 140, 52];

// ---------- canvas ----------
const px = new Uint8Array(W * H * 3);
function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
}
function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) setPx(xx, yy, c);
}
function frame(x: number, y: number, w: number, h: number, c: RGB, t = 2): void {
  rect(x, y, w, t, c); rect(x, y + h - t, w, t, c);
  rect(x, y, t, h, c); rect(x + w - t, y, t, h, c);
}
function disc(cx: number, cy: number, r: number, c: RGB): void {
  for (let yy = cy - r; yy <= cy + r; yy++)
    for (let xx = cx - r; xx <= cx + r; xx++)
      if ((xx - cx) * (xx - cx) + (yy - cy) * (yy - cy) <= r * r) setPx(xx, yy, c);
}
function tri(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, c: RGB): void {
  const minX = Math.min(x1, x2, x3), maxX = Math.max(x1, x2, x3);
  const minY = Math.min(y1, y2, y3), maxY = Math.max(y1, y2, y3);
  const d = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
  for (let yy = minY; yy <= maxY; yy++) for (let xx = minX; xx <= maxX; xx++) {
    const a = ((y2 - y3) * (xx - x3) + (x3 - x2) * (yy - y3)) / d;
    const b = ((y3 - y1) * (xx - x3) + (x1 - x3) * (yy - y3)) / d;
    const g = 1 - a - b;
    if (a >= 0 && b >= 0 && g >= 0) setPx(xx, yy, c);
  }
}

// ---------- 5x7 bitmap font (rows top to bottom, 5 bits, MSB = left) ----------
const GLYPH: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14], D: [28, 18, 17, 17, 17, 18, 28],
  E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 21, 10], X: [17, 10, 4, 4, 4, 10, 17],
  Y: [17, 10, 4, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  a: [0, 0, 14, 1, 15, 17, 15], b: [16, 16, 30, 17, 17, 17, 30],
  c: [0, 0, 14, 17, 16, 17, 14], d: [1, 1, 15, 17, 17, 17, 15],
  e: [0, 0, 14, 17, 31, 16, 14], f: [6, 9, 8, 30, 8, 8, 8],
  g: [0, 15, 17, 17, 15, 1, 14], h: [16, 16, 30, 17, 17, 17, 17],
  i: [4, 0, 12, 4, 4, 4, 14], j: [2, 0, 6, 2, 2, 18, 12],
  k: [16, 16, 18, 20, 24, 20, 18], l: [12, 4, 4, 4, 4, 4, 14],
  m: [0, 0, 26, 21, 21, 21, 21], n: [0, 0, 30, 17, 17, 17, 17],
  o: [0, 0, 14, 17, 17, 17, 14], p: [0, 0, 30, 17, 30, 16, 16],
  q: [0, 0, 15, 17, 15, 1, 1], r: [0, 0, 22, 25, 16, 16, 16],
  s: [0, 0, 15, 16, 14, 1, 30], t: [8, 8, 28, 8, 8, 9, 6],
  u: [0, 0, 17, 17, 17, 19, 13], v: [0, 0, 17, 17, 17, 10, 4],
  w: [0, 0, 17, 21, 21, 21, 10], x: [0, 0, 17, 10, 4, 10, 17],
  y: [0, 0, 17, 17, 15, 1, 14], z: [0, 0, 31, 2, 4, 8, 31],
  '0': [14, 17, 19, 21, 25, 17, 14], '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 6, 8, 16, 31], '3': [31, 2, 4, 2, 1, 17, 14],
  '4': [2, 6, 10, 18, 31, 2, 2], '5': [31, 16, 30, 1, 1, 17, 14],
  '6': [6, 8, 16, 30, 17, 17, 14], '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14], '9': [14, 17, 17, 15, 1, 2, 12],
  ' ': [0, 0, 0, 0, 0, 0, 0], '.': [0, 0, 0, 0, 0, 12, 12],
  ',': [0, 0, 0, 0, 12, 4, 8], "'": [4, 4, 8, 0, 0, 0, 0],
  '"': [10, 10, 10, 0, 0, 0, 0], '-': [0, 0, 0, 31, 0, 0, 0],
  ':': [0, 12, 12, 0, 12, 12, 0], ';': [0, 12, 12, 0, 12, 4, 8],
  '!': [4, 4, 4, 4, 4, 0, 4], '?': [14, 17, 1, 6, 4, 0, 4],
  '(': [2, 4, 8, 8, 8, 4, 2], ')': [8, 4, 2, 2, 2, 4, 8],
  '/': [1, 1, 2, 4, 8, 16, 16], '%': [24, 25, 2, 4, 8, 19, 3],
  '$': [4, 15, 20, 14, 5, 30, 4], '+': [0, 4, 4, 31, 4, 4, 0],
  '=': [0, 0, 31, 0, 31, 0, 0], '&': [12, 18, 20, 8, 21, 18, 13],
  '*': [0, 21, 14, 31, 14, 21, 0], '#': [10, 10, 31, 10, 31, 10, 10],
  '>': [8, 4, 2, 1, 2, 4, 8], '<': [2, 4, 8, 16, 8, 4, 2],
};
GLYPH['·'] = [0, 0, 0, 4, 0, 0, 0];
GLYPH['°'] = [12, 18, 18, 12, 0, 0, 0];
GLYPH['–'] = GLYPH['-'];
GLYPH['—'] = GLYPH['-'];
GLYPH['‘'] = GLYPH["'"];
GLYPH['’'] = GLYPH["'"];
GLYPH['“'] = GLYPH['"'];
GLYPH['”'] = GLYPH['"'];

function adv(scale: number): number { return 6 * scale; }
function textW(s: string, scale: number): number {
  return s.length === 0 ? 0 : s.length * adv(scale) - scale;
}
function drawText(x: number, y: number, s: string, scale: number, c: RGB, bold = false): number {
  let cx = x;
  for (const ch of s) {
    const g = GLYPH[ch] ?? GLYPH['?'];
    for (let row = 0; row < 7; row++) {
      const bits = g[row];
      for (let col = 0; col < 5; col++) {
        if (bits & (16 >> col)) {
          rect(cx + col * scale, y + row * scale, scale, scale, c);
          if (bold) rect(cx + col * scale + 1, y + row * scale, scale, scale, c);
        }
      }
    }
    cx += adv(scale);
  }
  return cx - x;
}
function centerText(cx: number, y: number, s: string, scale: number, c: RGB, bold = false): void {
  drawText(Math.round(cx - textW(s, scale) / 2), y, s, scale, c, bold);
}
function rightText(rx: number, y: number, s: string, scale: number, c: RGB, bold = false): void {
  drawText(rx - textW(s, scale), y, s, scale, c, bold);
}
function wrap(s: string, scale: number, maxW: number): string[] {
  const words = s.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur === '' ? w : cur + ' ' + w;
    if (textW(next, scale) <= maxW || cur === '') cur = next;
    else { lines.push(cur); cur = w; }
  }
  if (cur !== '') lines.push(cur);
  return lines;
}
function para(x: number, y: number, s: string, scale: number, maxW: number, lineH: number, c: RGB, bold = false): number {
  const lines = wrap(s, scale, maxW);
  lines.forEach((ln, i) => drawText(x, y + i * lineH, ln, scale, c, bold));
  return y + lines.length * lineH;
}

// ---------- page furniture ----------
rect(0, 0, W, H, PAPER);
rect(0, 0, W, 6, RED);

// masthead row
drawText(24, 16, 'MAKE.FUN DAILY', 2, NAVY, true);
centerText(512, 16, 'THE WORLD IN ONE DAY', 2, INK, true);
rightText(1000, 16, '33 STORIES · SIX CONTINENTS', 2, NAVY, true);

// the date, as large as the page allows, with a calendar block
let dx = 24;
dx += drawText(dx, 44, 'SATURDAY ', 5, INK, true);
dx += drawText(dx, 44, '5', 5, RED, true);
dx += drawText(dx, 44, ' DECEMBER 2026', 5, INK, true);
frame(892, 40, 108, 66, INK, 3);
rect(895, 43, 102, 20, RED);
centerText(946, 47, 'DEC', 2, WHITE, true);
centerText(946, 65, '05', 4, INK, true);
centerText(946, 95, '2026 · SAT', 1, GREY, true);
rect(24, 92, 852, 4, RED);
rect(24, 100, 852, 2, INK);

// ---------- lead story: Hormuz ----------
drawText(24, 112, 'STRAIT OF HORMUZ · U.S.-IRAN WAR, MONTH TEN', 2, RED, true);
rightText(1000, 112, 'LEAD STORY', 2, NAVY, true);
drawText(24, 132, 'JET DOWN, TANKERS HIT:', 5, INK, true);
drawText(24, 172, 'HORMUZ MINE WAR ESCALATES', 5, INK, true);
drawText(24, 214, "Pilot rescued · Mines claimed, lanes 'clear' · Traffic at 40% of normal", 2, NAVY, true);

const leadBullets: string[] = [
  'A projectile hit a tanker east of Fujairah early Saturday; the fire is out and all crew are safe. — UKMTO via Reuters',
  "Iran's Guards claim 3-5 tankers hit mines. UNVERIFIED: CENTCOM says lanes clear. — Reuters",
  "A U.S. F-16 went down off Oman Friday; pilot rescued by drone boat. Cause unknown; 'friendly fire' claim UNVERIFIED. — CENTCOM, Reuters",
];
let ly = 240;
leadBullets.forEach((b, i) => {
  rect(24, ly + 1, 16, 16, RED);
  drawText(28, ly + 5, String(i + 1), 1, WHITE, true);
  ly = para(50, ly, b, 2, 574, 15, INK) + 6;
});

// Hormuz schematic, flat colours only
const mx = 632, my = 240, mw = 368, mh = 92;
frame(mx, my, mw, mh, INK, 2);
rect(mx + 2, my + 2, mw - 4, 26, SKY);
rect(mx + 2, my + 28, mw - 4, 20, SEA3);
rect(mx + 2, my + 48, mw - 4, 20, SEA2);
rect(mx + 2, my + 68, mw - 4, mh - 70, SEA1);
tri(mx + 2, my + 2, mx + 150, my + 2, mx + 2, my + 30, SAND);
tri(mx + mw - 2, my + mh - 2, mx + mw - 130, my + mh - 2, mx + mw - 2, my + mh - 34, SAND);
disc(mx + 300, my + 20, 11, SUN);
drawText(mx + 8, my + 6, 'IRAN', 2, INK, true);
drawText(mx + 128, my + 33, 'STRAIT OF HORMUZ', 1, WHITE, true);
drawText(mx + 8, my + mh - 18, 'FUJAIRAH', 2, WHITE, true);
rightText(mx + mw - 8, my + mh - 18, 'OMAN', 2, INK, true);
// tanker
rect(mx + 150, my + 58, 86, 10, INK);
rect(mx + 214, my + 48, 14, 10, INK);
rect(mx + 160, my + 52, 40, 6, INK);
tri(mx + 236, my + 58, mx + 248, my + 63, mx + 236, my + 68, INK);
// jet
tri(mx + 268, my + 26, mx + 306, my + 36, mx + 270, my + 42, INK);
tri(mx + 278, my + 34, mx + 262, my + 48, mx + 282, my + 44, INK);
// claimed mines, marked as claims
for (const off of [100, 272, 322]) {
  disc(mx + off, my + 60, 5, RED);
  drawText(mx + off - 3, my + 64, '?', 1, WHITE, true);
}
para(mx, my + mh + 6, 'Hormuz traffic at 40% of normal (1 Dec data). Red dots: mine claims, unverified. — Global Fishing Watch', 1, mw, 10, GREY);

// ---------- second story: Ukraine ----------
const uy = 400;
rect(24, uy, 976, 80, TAN);
rect(24, uy, 6, 80, RED);
drawText(42, uy + 8, "UKRAINE: 'READY FOR PEACE' — STRIKES KILL AT LEAST 4", 3, INK, true);
para(42, uy + 36, "PEACE TRACK — EU, E5, NATO, Ukraine and U.S. envoys: 'fully aligned, fully prepared'; Moscow urged to name a date. — Reuters", 1, 466, 10, INK);
para(524, uy + 36, 'WAR TRACK — Missiles and drones hit Kyiv, Zaporizhzhia and the Kaniv dam overnight. Moscow calls a Macron-Burnham transcript fake; Paris and London deny it. — Le Monde, BBC', 1, 460, 10, INK);

// ---------- market ticker ----------
const ty = 488;
rect(24, ty, 976, 40, NAVY);
centerText(512, ty + 5, 'CLOSE · 5 DEC 2026 — S&P 500 -1.47% · NASDAQ -2.37% · NIKKEI -2.70%', 2, WHITE, true);
centerText(512, ty + 23, 'BRENT $91.63 · GOLD $3,783 · BITCOIN $45,194 (-12.2%)', 2, WHITE, true);

// ---------- six news boxes ----------
interface Box { kicker: string; color: RGB; head: string; body: string }
const boxes: Box[] = [
  { kicker: 'CHINA', color: RED, head: '26 DEAD IN FUJIAN TUNNEL FIRE', body: 'Truck blaze trapped vehicles; most died from smoke. Driver detained. — CCTV, Xinhua' },
  { kicker: 'PAKISTAN', color: NAVY, head: 'MINE ATTACK: 5 DEAD, HOSTAGES HELD', body: 'Separatists stormed Reko Diq mine; about 30 held incl. foreigners, 950 freed. — BBC, Reuters' },
  { kicker: 'RUSSIA', color: TEAL, head: 'BLAST AT SAROV NUCLEAR CENTRE KILLS 5', body: 'Explosion in a conventional-arms shop; no radiation risk, officials say. — AP' },
  { kicker: 'UNITED STATES', color: GOLD, head: 'HASAN EXECUTED BY FIRING SQUAD', body: 'Fort Hood gunman put to death at 1:17 p.m. CT; first since 1961. — AP, U.S. Army' },
  { kicker: 'GAZA', color: RED, head: 'HOSPITALS RATION FUEL AND OXYGEN', body: 'Fuel cut since Dec 2 leaves days of cover; rain floods tent camps. — AP, UN News' },
  { kicker: 'MARKETS', color: NAVY, head: 'PAYROLLS FALL 6,000; NASDAQ -2.37%', body: 'Jobs miss vs +90,000 expected; AI selloff hits Nvidia. — BLS, Reuters' },
];
const boxY = 536, boxW = 320, boxH = 82;
boxes.forEach((b, i) => {
  const bx = 24 + (i % 3) * (boxW + 8);
  const by = boxY + Math.floor(i / 3) * (boxH + 6);
  frame(bx, by, boxW, boxH, INK, 2);
  rect(bx + 2, by + 2, boxW - 4, 5, b.color);
  drawText(bx + 8, by + 10, b.kicker, 1, b.color, true);
  rightText(bx + boxW - 8, by + 10, '5 DEC 2026', 1, GREY, true);
  const hy = para(bx + 8, by + 20, b.head, 2, boxW - 16, 15, INK, true);
  para(bx + 8, hy + 1, b.body, 1, boxW - 16, 9, INK);
});

// ---------- around the world ----------
const ay = 714;
drawText(24, ay, 'AROUND THE WORLD IN 60 SECONDS', 3, RED, true);
rightText(1000, ay + 4, 'EVERY STORY: 5 DECEMBER 2026', 2, NAVY, true);
rect(24, ay + 24, 976, 3, INK);

interface BriefCol { title: string; color: RGB; items: string[] }
const briefCols: BriefCol[] = [
  {
    title: 'ASIA & PACIFIC', color: NAVY,
    items: [
      'JAPAN: jets scramble as Russian helicopter nears Senkaku, first in 10+ years. — Japan Times',
      "INDIA: state refiner IOC approves $1.8bn of green projects. — Reuters",
      'INDONESIA: Malang school-bullying death sparks riots, arrests. — Indonesian media',
      'CHINA: armed-satellite test claim, unverified. — Straits Times',
      'S. KOREA: Seoul and Mercosur resume free-trade talks. — Yonhap',
      'LEBANON: Hezbollah vows protests; clashes in Beirut. — The National',
      'NAURU: arrivals via Fiji must now show an HIV test. — ABC News',
    ],
  },
  {
    title: 'EUROPE & AFRICA', color: TEAL,
    items: [
      'TUNISIA: 23 migrants dead incl. 4 children; 15 rescued. — Reuters',
      "NIGERIA: gunmen kill at least 50 in Middle Belt villages. — The Hindu",
      "GAMBIA: voters decide President Barrow's third-term bid. — Africa News",
      'SOUTH SUDAN: Warrap drought leaves 736,000 food-insecure. — UNMISS',
      'AFRICA: Ebola cases pass 12,500, deaths 6,166. — Africa CDC',
      'EUROPE: Lagarde chosen to lead the World Economic Forum. — WEF',
      "BRITAIN: GBP 1.2bn miners' pension transfer confirmed. — BBC Business",
    ],
  },
  {
    title: 'AMERICAS · CLIMATE · SPORT', color: RED,
    items: [
      'CUBA: plane drops leaflets over Havana urging elections. — Le Monde',
      'ARGENTINA: OECD cuts 2026 growth forecast to 0.8%. — OECD',
      'U.S.: ex-adviser John Bolton jailed 6 months over documents. — WSJ',
      "TECH: Nvidia chief 'can't recall' 250+ times at hearing. — Congress transcripts",
      'BITCOIN: quantum-fear selloff deepens; $45,194, -12.2% in 24h. — CoinMarketCap',
      'CLIMATE: record El Nino floods California and Peru, fires Indonesia. — WMO, Guardian',
      'SPORT: Sydney Sixers win WBBL final by 1 wicket. — ESPNcricinfo',
    ],
  },
];
briefCols.forEach((col, ci) => {
  const cx = 24 + ci * (boxW + 8);
  let cy = ay + 34;
  drawText(cx, cy, col.title, 2, col.color, true);
  cy += 18;
  rect(cx, cy, boxW, 2, col.color);
  cy += 7;
  for (const item of col.items) {
    rect(cx, cy + 1, 5, 5, col.color);
    cy = para(cx + 11, cy, item, 1, boxW - 11, 9, INK) + 5;
  }
});

// ---------- footer ----------
rect(24, 962, 976, 3, RED);
centerText(512, 970, 'Every story happened or was first reported on 5 December 2026 · The outlet named follows each story · UNVERIFIED = claim not independently confirmed', 1, GREY);
centerText(512, 984, 'MAKE.FUN DAILY · SATURDAY 5 DECEMBER 2026', 2, INK, true);
rect(0, 1018, W, 6, RED);

// ---------- palette PNG encoder (deterministic) ----------
const CRC_TABLE = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c;
}
function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
function encodePng(): Uint8Array {
  const palette: RGB[] = [];
  const indexOf = new Map<string, number>();
  const idx = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const key = px[i * 3] + ',' + px[i * 3 + 1] + ',' + px[i * 3 + 2];
    let id = indexOf.get(key);
    if (id === undefined) {
      id = palette.length;
      indexOf.set(key, id);
      palette.push([px[i * 3], px[i * 3 + 1], px[i * 3 + 2]]);
    }
    idx[i] = id;
  }
  if (palette.length > 256) throw new Error('palette overflow: ' + palette.length);
  const raw = new Uint8Array(H * (W + 1));
  for (let y = 0; y < H; y++) {
    raw[y * (W + 1)] = 0;
    raw.set(idx.subarray(y * W, (y + 1) * W), y * (W + 1) + 1);
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, W); dv.setUint32(4, H);
  ihdr[8] = 8; ihdr[9] = 3; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const plte = new Uint8Array(palette.length * 3);
  palette.forEach((c, i) => { plte[i * 3] = c[0]; plte[i * 3 + 1] = c[1]; plte[i * 3 + 2] = c[2]; });
  const idat = deflateSync(raw, { level: 9 });
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('PLTE', plte),
    chunk('IDAT', idat),
    chunk('IEND', new Uint8Array(0)),
  ];
  const total = parts.reduce((a, p) => a + p.length, 0);
  const png = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { png.set(p, off); off += p.length; }
  return png;
}

const png = encodePng();
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'entry.png'), png);
console.log('wrote entry.png: ' + png.length + ' bytes, ' + W + 'x' + H);

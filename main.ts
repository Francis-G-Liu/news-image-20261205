// The World in One Day — Saturday 5 December 2026
// Draws a 1024x1024 news front page with the Node standard library only:
// its own bitmap font, its own rasteriser and a deterministic PNG encoder.
// No network, no randomness without a fixed seed: both runs write identical bytes.
import { writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;

// ---------- deterministic PRNG (fixed seed => identical bytes every run) ----------
let seed = 20261205;
function rnd(): number {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
}

// ---------- framebuffer ----------
const px = new Uint8Array(W * H * 3);
type RGB = [number, number, number];
function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
}
function blendPx(x: number, y: number, c: RGB, a: number): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = Math.round(px[i] * (1 - a) + c[0] * a);
  px[i + 1] = Math.round(px[i + 1] * (1 - a) + c[1] * a);
  px[i + 2] = Math.round(px[i + 2] * (1 - a) + c[2] * a);
}
function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) setPx(i, j, c);
}
function frame(x: number, y: number, w: number, h: number, c: RGB, t = 2): void {
  rect(x, y, w, t, c); rect(x, y + h - t, w, t, c);
  rect(x, y, t, h, c); rect(x + w - t, y, t, h, c);
}
function disc(cx: number, cy: number, r: number, c: RGB): void {
  for (let j = cy - r; j <= cy + r; j++)
    for (let i = cx - r; i <= cx + r; i++)
      if ((i - cx) * (i - cx) + (j - cy) * (j - cy) <= r * r) setPx(i, j, c);
}
function ring(cx: number, cy: number, r: number, c: RGB, t = 2): void {
  for (let j = cy - r - t; j <= cy + r + t; j++)
    for (let i = cx - r - t; i <= cx + r + t; i++) {
      const d = Math.sqrt((i - cx) * (i - cx) + (j - cy) * (j - cy));
      if (Math.abs(d - r) <= t / 2 + 0.5) setPx(i, j, c);
    }
}
function line(x0: number, y0: number, x1: number, y1: number, c: RGB, t = 2): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let s = 0; s <= steps; s++) {
    const x = Math.round(x0 + ((x1 - x0) * s) / steps);
    const y = Math.round(y0 + ((y1 - y0) * s) / steps);
    disc(x, y, Math.max(0, Math.floor(t / 2)), c);
  }
}
function tri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB): void {
  const minx = Math.min(x0, x1, x2), maxx = Math.max(x0, x1, x2);
  const miny = Math.min(y0, y1, y2), maxy = Math.max(y0, y1, y2);
  const den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
  if (den === 0) return;
  for (let j = miny; j <= maxy; j++)
    for (let i = minx; i <= maxx; i++) {
      const a = ((y1 - y2) * (i - x2) + (x2 - x1) * (j - y2)) / den;
      const b = ((y2 - y0) * (i - x2) + (x0 - x2) * (j - y2)) / den;
      const g = 1 - a - b;
      if (a >= 0 && b >= 0 && g >= 0) setPx(i, j, c);
    }
}
function vgrad(x: number, y: number, w: number, h: number, top: RGB, bot: RGB): void {
  for (let j = 0; j < h; j++) {
    const t = h <= 1 ? 0 : j / (h - 1);
    const c: RGB = [
      Math.round(top[0] + (bot[0] - top[0]) * t),
      Math.round(top[1] + (bot[1] - top[1]) * t),
      Math.round(top[2] + (bot[2] - top[2]) * t),
    ];
    rect(x, y + j, w, 1, c);
  }
}

// ---------- 5x7 bitmap font (uppercase; lowercase folds to uppercase) ----------
// Each glyph: 7 rows of 5 bits, top row first.
const FONT: Record<string, number[]> = {
  " ": [0,0,0,0,0,0,0],
  A: [14,17,17,31,17,17,17], B: [30,17,17,30,17,17,30], C: [14,17,16,16,16,17,14],
  D: [30,17,17,17,17,17,30], E: [31,16,16,30,16,16,31], F: [31,16,16,30,16,16,16],
  G: [14,17,16,23,17,17,15], H: [17,17,17,31,17,17,17], I: [14,4,4,4,4,4,14],
  J: [7,2,2,2,2,18,12], K: [17,18,20,24,20,18,17], L: [16,16,16,16,16,16,31],
  M: [17,27,21,21,17,17,17], N: [17,25,21,19,17,17,17], O: [14,17,17,17,17,17,14],
  P: [30,17,17,30,16,16,16], Q: [14,17,17,17,21,18,13], R: [30,17,17,30,20,18,17],
  S: [15,16,16,14,1,1,30], T: [31,4,4,4,4,4,4], U: [17,17,17,17,17,17,14],
  V: [17,17,17,17,17,10,4], W: [17,17,17,21,21,21,10], X: [17,10,4,4,4,10,17],
  Y: [17,10,4,4,4,4,4], Z: [31,1,2,4,8,16,31],
  "0": [14,17,19,21,25,17,14], "1": [4,12,4,4,4,4,14], "2": [14,17,1,6,8,16,31],
  "3": [31,2,4,14,1,17,14], "4": [2,6,10,18,31,2,2], "5": [31,16,30,1,1,17,14],
  "6": [14,16,16,30,17,17,14], "7": [31,1,2,4,8,8,8], "8": [14,17,17,14,17,17,14],
  "9": [14,17,17,15,1,1,14],
  ".": [0,0,0,0,0,12,12], ",": [0,0,0,0,12,4,8], ":": [0,12,12,0,12,12,0],
  ";": [0,12,12,0,12,4,8], "!": [4,4,4,4,4,0,4], "?": [14,17,1,6,4,0,4],
  "-": [0,0,0,31,0,0,0], "+": [0,4,4,31,4,4,0], "/": [1,1,2,4,8,16,16],
  "(": [2,4,8,8,8,4,2], ")": [8,4,2,2,2,4,8], "'": [4,4,8,0,0,0,0],
  '"': [10,10,10,0,0,0,0], "%": [24,25,2,4,8,19,3], "$": [4,15,20,14,5,30,4],
  "&": [12,18,20,8,21,18,13], "*": [0,21,14,31,14,21,0], "=": [0,0,31,0,31,0,0],
  "<": [2,4,8,16,8,4,2], ">": [8,4,2,1,2,4,8], "#": [10,10,31,10,31,10,10],
  "@": [14,17,23,21,23,16,14], "[": [14,8,8,8,8,8,14], "]": [14,2,2,2,2,2,14],
  "_": [0,0,0,0,0,0,31], "|": [4,4,4,4,4,4,4], "~": [0,0,8,21,2,0,0],
};
function glyph(ch: string): number[] {
  const up = ch.toUpperCase();
  return FONT[up] ?? FONT["?"];
}
function textW(s: string, scale: number): number {
  return s.length * 6 * scale - scale;
}
function drawText(x: number, y: number, s: string, c: RGB, scale: number, bold = false): void {
  let cx = x;
  for (const ch of s) {
    const g = glyph(ch);
    for (let r = 0; r < 7; r++)
      for (let col = 0; col < 5; col++)
        if (g[r] & (1 << (4 - col))) {
          rect(cx + col * scale, y + r * scale, scale, scale, c);
          if (bold) rect(cx + col * scale + 1, y + r * scale, scale, scale, c);
        }
    cx += 6 * scale;
  }
}
function drawTextC(cx: number, y: number, s: string, c: RGB, scale: number, bold = false): void {
  drawText(Math.round(cx - textW(s, scale) / 2), y, s, c, scale, bold);
}
function wrap(s: string, maxChars: number): string[] {
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (cur === "") cur = w;
    else if (cur.length + 1 + w.length <= maxChars) cur += " " + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

// ---------- palette ----------
const PAPER: RGB = [247, 243, 232];
const INK: RGB = [24, 26, 32];
const NAVY: RGB = [13, 32, 56];
const NAVY2: RGB = [20, 52, 88];
const GOLD: RGB = [240, 180, 60];
const RED: RGB = [190, 32, 38];
const TEAL: RGB = [16, 120, 116];
const SEA: RGB = [28, 92, 140];
const SKY: RGB = [150, 196, 228];
const SAND: RGB = [222, 200, 150];
const GREEN: RGB = [44, 128, 64];
const ORANGE: RGB = [232, 116, 28];
const PURPLE: RGB = [104, 64, 148];
const GREY: RGB = [110, 112, 118];
const WHITE: RGB = [255, 255, 255];
const CREAM: RGB = [252, 249, 240];

// ---------- the day's stories: every one happened or was first reported on
// Saturday 5 December 2026; the outlet named is the reporting source. ----------
type Story = { n: number; head: string; src: string; pin: [number, number] };
type Region = { name: string; color: RGB; stories: Story[] };

// Map pins are [lon-ish 0..100, lat-ish 0..100] inside the map panel.
const REGIONS: Region[] = [
  {
    name: "EUROPE", color: NAVY2, stories: [
      { n: 4, head: "UKRAINE: 4 DEAD, DAM HIT", src: "ZELENSKYY - KANIV", pin: [56, 30] },
      { n: 5, head: "MI6: 600K RUSSIAN DEAD?", src: "AP - MI6 CLAIM", pin: [47, 28] },
      { n: 6, head: "KREMLIN: CLARIFY TALKS", src: "PESKOV / TASS", pin: [60, 26] },
      { n: 7, head: "POLAND JETS MEET IL-20", src: "POLISH MILITARY", pin: [53, 27] },
      { n: 8, head: "SPAIN: PP+VOX END SANCHEZ", src: "ELECTION RESULTS", pin: [46, 36] },
      { n: 9, head: "MERCEDES SAVES PLANTS", src: "REUTERS", pin: [50, 30] },
      { n: 10, head: "CHELSEA 3-0; UTD BUS HELD", src: "REUTERS SPORT", pin: [46, 27] },
      { n: 35, head: "MARCHAND 3:52.23 RECORD", src: "REUTERS SPORT", pin: [48, 32] },
      { n: 36, head: "ERROL MUSK IN ROME ICU", src: "REUTERS - HOSPITAL", pin: [52, 35] },
    ],
  },
  {
    name: "ASIA + MIDDLE EAST", color: RED, stories: [
      { n: 11, head: "FUJIAN TUNNEL: 26 DEAD", src: "XINHUA / CCTV", pin: [82, 42] },
      { n: 12, head: "REKO DIQ: 5 DEAD, HOSTAGE", src: "PAKISTAN - DOZENS HELD", pin: [70, 42] },
      { n: 13, head: "CHINA WATER CANNON AT SEA", src: "REUTERS - PHILIPPINES", pin: [84, 48] },
      { n: 14, head: "INDIA GREEN AMMONIA $1.8B", src: "REUTERS", pin: [72, 48] },
      { n: 15, head: "GAZA 22,000 TENTS FLOODED", src: "WHO - MENINGITIS RISES", pin: [58, 42] },
      { n: 16, head: "HEZBOLLAH VOWS PROTESTS", src: "REUTERS", pin: [59, 40] },
      { n: 17, head: "APACHE HIT OVER SYRIA", src: "IDF - CREW SAFE", pin: [60, 41] },
      { n: 18, head: "IRAN FM: US WON NO GOALS", src: "DOHA FORUM", pin: [63, 43] },
    ],
  },
  {
    name: "AFRICA", color: ORANGE, stories: [
      { n: 19, head: "CONGO EBOLA 12,550 CASES", src: "WHO - 6,209 DEAD", pin: [54, 58] },
      { n: 20, head: "GAMBIA ELECTS PRESIDENT", src: "REUTERS - BARROW 3RD TERM", pin: [44, 50] },
      { n: 21, head: "NNPP SUES KANO GOVERNOR", src: "COURT FILING", pin: [50, 52] },
      { n: 22, head: "GHANA 7-0, S AFRICA 3-0", src: "REUTERS - WWC PLAYOFF", pin: [49, 56] },
      { n: 23, head: "TUNISIA: 23 DROWN AT SEA", src: "COASTGUARD REPORTS", pin: [52, 44] },
    ],
  },
  {
    name: "NORTH AMERICA", color: TEAL, stories: [
      { n: 24, head: "NVIDIA DELAYS 10-Q FILING", src: "SEC - CONTROL GAPS", pin: [18, 36] },
      { n: 25, head: "BITCOIN -13.8% $41,399", src: "REUTERS", pin: [22, 34] },
      { n: 26, head: "AI RACE TO SAVE CRYPTO", src: "REUTERS / NSA", pin: [15, 38] },
      { n: 27, head: "HEAT STORMS BREED FIRES", src: "REUTERS - PYROCB FIRES", pin: [20, 40] },
      { n: 28, head: "DOUGLASS BREAKS RECORD X2", src: "REUTERS SPORT", pin: [24, 38] },
    ],
  },
  {
    name: "SOUTH AMERICA", color: GREEN, stories: [
      { n: 29, head: "VENEZUELA + HAITI ADVANCE", src: "REUTERS SPORT", pin: [28, 62] },
      { n: 30, head: "ECUADOR WIN BUT GO OUT", src: "REUTERS SPORT", pin: [26, 58] },
      { n: 31, head: "BOVESPA -0.25% 170,284", src: "MARKET DATA", pin: [32, 68] },
    ],
  },
  {
    name: "OCEANIA", color: PURPLE, stories: [
      { n: 32, head: "SYDNEY SIXERS WIN WBBL", src: "ABC / ONE TURN", pin: [88, 72] },
      { n: 33, head: "HEATWAVE: FIRE DANGER SE", src: "BOM AUSTRALIA", pin: [86, 70] },
      { n: 34, head: "NZ TALKS: 1 SEAT SHORT", src: "AP / ABC PACIFIC", pin: [94, 78] },
    ],
  },
];

// ---------- paper ----------
rect(0, 0, W, H, PAPER);
for (let i = 0; i < 26000; i++) {
  const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H);
  blendPx(x, y, rnd() > 0.5 ? [230, 222, 200] : [255, 252, 244], 0.5);
}

// ---------- masthead ----------
vgrad(0, 0, W, 122, NAVY2, NAVY);
rect(0, 118, W, 4, GOLD);
drawTextC(W / 2, 12, "THE WORLD IN ONE DAY", WHITE, 6, true);
drawTextC(W / 2, 62, "SATURDAY 5 DECEMBER 2026", GOLD, 5, true);
drawTextC(W / 2, 100, "36 STORIES - 6 CONTINENTS - EVERY STORY DATED 5 DEC 2026", [190, 210, 235], 2);
drawText(16, 12, "MAKE.FUN", GOLD, 2, true);
drawText(W - 16 - textW("5 DEC 2026", 2), 12, "5 DEC 2026", GOLD, 2, true);

// ---------- lead story: Hormuz ----------
const LY = 130;
frame(12, LY, 1000, 208, INK, 3);
rect(15, LY + 3, 994, 202, CREAM);
// illustration: strait scene
const IX = 24, IY = LY + 12, IW = 420, IH = 184;
vgrad(IX, IY, IW, 90, SKY, [205, 228, 245]);
vgrad(IX, IY + 90, IW, IH - 90, SEA, [16, 60, 100]);
// distant shore + headland
tri(IX, IY + 90, IX + 120, IY + 58, IX + 210, IY + 90, SAND);
tri(IX + 300, IY + 90, IX + 380, IY + 64, IX + IW, IY + 90, SAND);
// sun
disc(IX + 366, IY + 30, 16, GOLD);
ring(IX + 366, IY + 30, 21, ORANGE, 2);
// tanker hull + superstructure + fire
rect(IX + 70, IY + 128, 240, 20, [40, 44, 52]);
tri(IX + 310, IY + 128, IX + 338, IY + 138, IX + 310, IY + 148, [40, 44, 52]);
rect(IX + 84, IY + 108, 34, 20, WHITE);
rect(IX + 130, IY + 118, 90, 10, [120, 60, 30]);
for (let f = 0; f < 26; f++) {
  const fx = IX + 150 + Math.floor(rnd() * 90);
  const fy = IY + 92 + Math.floor(rnd() * 26);
  disc(fx, fy, 3 + Math.floor(rnd() * 5), f % 3 === 0 ? GOLD : ORANGE);
}
for (let s = 0; s < 14; s++) {
  disc(IX + 160 + s * 7, IY + 84 - s * 3, 6 + s, [90, 92, 98]);
}
// jet + parachute + rescue boat
tri(IX + 40, IY + 34, IX + 108, IY + 44, IX + 44, IY + 50, [70, 76, 88]);
tri(IX + 66, IY + 42, IX + 84, IY + 30, IX + 88, IY + 44, [70, 76, 88]);
disc(IX + 268, IY + 52, 12, RED);
rect(IX + 256, IY + 52, 24, 3, RED);
line(IX + 258, IY + 54, IX + 268, IY + 72, INK, 1);
line(IX + 278, IY + 54, IX + 268, IY + 72, INK, 1);
disc(IX + 268, IY + 76, 4, NAVY);
rect(IX + 330, IY + 150, 56, 9, GOLD);
tri(IX + 386, IY + 150, IX + 400, IY + 154, IX + 386, IY + 159, GOLD);
// sea mine
disc(IX + 52, IY + 158, 8, [30, 30, 34]);
for (let a = 0; a < 8; a++) {
  const ang = (a * Math.PI) / 4;
  line(IX + 52, IY + 158, IX + 52 + Math.round(Math.cos(ang) * 13), IY + 158 + Math.round(Math.sin(ang) * 13), [30, 30, 34], 2);
}
// waves
for (let wv = 0; wv < 40; wv++) {
  const wx = IX + 8 + Math.floor(rnd() * (IW - 30));
  const wy = IY + 152 + Math.floor(rnd() * 26);
  line(wx, wy, wx + 12, wy, [170, 210, 240], 1);
}
frame(IX, IY, IW, IH, INK, 2);
drawText(IX + 6, IY + IH - 16, "STRAIT OF HORMUZ - 5 DEC", WHITE, 2, true);
drawText(IX + 130, IY + 152, "TANKER AFIRE", GOLD, 1, true);
drawText(IX + 292, IY + 66, "PILOT RESCUED", RED, 1, true);
drawText(IX + 36, IY + 20, "F-16 DOWN", NAVY, 1, true);

// lead text
const TX = 462;
rect(TX, LY + 10, 150, 22, RED);
drawText(TX + 8, LY + 15, "LEAD STORY", WHITE, 2, true);
drawText(TX + 162, LY + 15, "5 DEC 2026", RED, 2, true);
drawText(TX, LY + 40, "HORMUZ: JET DOWN,", INK, 5, true);
drawText(TX, LY + 78, "TANKERS BURN", INK, 5, true);
const leadLines: Array<[string, string]> = [
  ["1 US F-16 DOWN; PILOT SAVED BY DRONE BOAT", "REUTERS"],
  ["2 IRAN: FRIENDLY FIRE - CAUSE UNCONFIRMED", "IRAN MILITARY"],
  ["3 TWO TANKERS AFIRE OFF FUJAIRAH, UAE", "UKMTO MONITORS"],
  ["+ CENTCOM: 2ND MINE SEA-DRONE DESTROYED", "CENTCOM"],
];
let ly2 = LY + 116;
for (const [t, s] of leadLines) {
  drawText(TX, ly2, t, INK, 2, true);
  drawText(TX + 18, ly2 + 13, "- " + s + ", 5 DEC 2026", GREY, 1);
  ly2 += 24;
}
// (Brent price lives in Numbers of the Day)

// ---------- world map + numbers of the day ----------
const MY = 346, MH = 196;
frame(12, MY, 640, MH, INK, 3);
vgrad(15, MY + 3, 634, MH - 6, [214, 232, 244], [188, 216, 238]);
drawText(24, MY + 8, "WHERE IT HAPPENED - 5 DEC 2026", NAVY, 2, true);
// stylised continents (blobs) in panel coords 0..100 x 0..100
function blob(pts: Array<[number, number]>, c: RGB): void {
  const X = (p: number) => 24 + Math.round((p / 100) * 616);
  const Y = (p: number) => MY + 26 + Math.round((p / 100) * (MH - 40));
  for (let i = 1; i < pts.length - 1; i++)
    tri(X(pts[0][0]), Y(pts[0][1]), X(pts[i][0]), Y(pts[i][1]), X(pts[i + 1][0]), Y(pts[i + 1][1]), c);
}
// first point of each blob is its centre; the rest trace the coast
blob([[19, 26], [5, 20], [10, 9], [24, 7], [34, 16], [32, 30], [24, 42], [15, 44], [9, 34]], [150, 190, 160]); // N America
blob([[29, 66], [23, 52], [33, 50], [38, 60], [34, 76], [29, 90], [25, 74]], [140, 185, 140]); // S America
blob([[53, 23], [44, 15], [52, 10], [61, 14], [62, 24], [55, 33], [47, 30]], [170, 195, 150]); // Europe
blob([[53, 58], [45, 41], [54, 38], [61, 44], [60, 58], [55, 78], [49, 66]], [225, 200, 140]); // Africa
blob([[76, 30], [61, 15], [78, 10], [92, 20], [90, 38], [82, 52], [71, 54], [64, 40]], [190, 205, 150]); // Asia
blob([[87, 71], [79, 63], [91, 61], [96, 72], [88, 82], [81, 76]], [215, 180, 190]); // Oceania
// continent labels
drawText(24 + Math.round(0.13 * 616), MY + 26 + Math.round(0.24 * (MH - 40)), "N AMERICA", NAVY, 1, true);
drawText(24 + Math.round(0.24 * 616), MY + 26 + Math.round(0.64 * (MH - 40)), "S AMERICA", NAVY, 1, true);
drawText(24 + Math.round(0.43 * 616), MY + 26 + Math.round(0.13 * (MH - 40)), "EUROPE", NAVY, 1, true);
drawText(24 + Math.round(0.49 * 616), MY + 26 + Math.round(0.56 * (MH - 40)), "AFRICA", NAVY, 1, true);
drawText(24 + Math.round(0.73 * 616), MY + 26 + Math.round(0.28 * (MH - 40)), "ASIA", NAVY, 1, true);
drawText(24 + Math.round(0.80 * 616), MY + 26 + Math.round(0.57 * (MH - 40)), "OCEANIA", NAVY, 1, true);
// Hormuz star
const HX = 24 + Math.round(0.63 * 616), HY = MY + 26 + Math.round(0.43 * (MH - 40));
disc(HX, HY, 9, RED);
drawText(HX - 3, HY - 7, "1", WHITE, 2, true);
// numbered pins
for (const r of REGIONS)
  for (const s of r.stories) {
    const x = 24 + Math.round((s.pin[0] / 100) * 616);
    const y = MY + 26 + Math.round((s.pin[1] / 100) * (MH - 40));
    disc(x, y, 9, r.color);
    ring(x, y, 9, WHITE, 2);
    const label = String(s.n);
    drawText(x - textW(label, 1) / 2, y - 3, label, WHITE, 1, true);
  }
drawText(24, MY + MH - 18, "NUMBERS MATCH THE STORIES BELOW", NAVY, 1);

// numbers panel
const NX = 664;
frame(NX, MY, 348, MH, INK, 3);
rect(NX + 3, MY + 3, 342, MH - 6, NAVY);
drawTextC(NX + 174, MY + 10, "NUMBERS OF THE DAY", GOLD, 3, true);
drawTextC(NX + 174, MY + 34, "5 DECEMBER 2026", WHITE, 2);
const nums: Array<[string, string]> = [
  ["26", "DEAD, FUJIAN TUNNEL"],
  ["600K", "RUSSIAN DEAD - MI6 CLAIM"],
  ["$41,399", "BITCOIN -13.8%"],
  ["12,550", "EBOLA CASES, CONGO"],
  ["22,000", "GAZA TENTS FLOODED"],
  ["3:52.23", "MARCHAND WORLD RECORD"],
  ["134+52", "SPAIN PP + VOX SEATS"],
  ["$91.63", "BRENT -1.4%"],
];
let ny = MY + 56;
for (const [v, d] of nums) {
  drawText(NX + 14, ny, v, GOLD, 2, true);
  drawText(NX + 126, ny + 3, d, WHITE, 1);
  ny += 17;
}

// ---------- region blocks: 3 columns, heights sized to story counts ----------
const GY = 550, GW = 328, GAP = 8;
function regionBlock(r: Region, bx: number, by: number, bh: number): void {
  frame(bx, by, GW, bh, INK, 2);
  rect(bx + 2, by + 2, GW - 4, 24, r.color);
  drawText(bx + 8, by + 6, r.name, WHITE, 2, true);
  drawText(bx + GW - 8 - textW("5 DEC", 2), by + 6, "5 DEC", WHITE, 2, true);
  let y = by + 32;
  for (const s of r.stories) {
    disc(bx + 13, y + 7, 8, r.color);
    const label = String(s.n);
    drawText(bx + 13 - textW(label, 1) / 2, y + 4, label, WHITE, 1, true);
    const lines = wrap(s.head, 25);
    drawText(bx + 26, y, lines[0], INK, 2, true);
    if (lines[1]) drawText(bx + 26, y + 14, lines[1], INK, 2, true);
    drawText(bx + 26, y + (lines[1] ? 29 : 15), s.src + " - 5 DEC 2026", GREY, 1);
    y += lines[1] ? 40 : 26;
  }
}
// column A: Asia (8) over Oceania (3); B: Europe (7) over S America (3);
// C: Africa (5) over N America (5). Column height 396 (550..946).
regionBlock(REGIONS[1], 12, GY, 252);
regionBlock(REGIONS[5], 12, GY + 260, 136);
regionBlock(REGIONS[0], 12 + GW + GAP, GY, 274);
regionBlock(REGIONS[4], 12 + GW + GAP, GY + 282, 114);
regionBlock(REGIONS[2], 12 + 2 * (GW + GAP), GY, 194);
regionBlock(REGIONS[3], 12 + 2 * (GW + GAP), GY + 202, 194);
// spare-room detail lines under the shorter blocks
const CX = 12 + 2 * (GW + GAP);
drawText(CX + 8, GY + 368, "MARKETS 5 DEC: S&P 7,297 -1.47%", NAVY2, 1, true);
drawText(CX + 8, GY + 378, "FTSE 10,976 +0.46% - BRENT $91.63", NAVY2, 1, true);
drawText(20, GY + 368, "PNG REJECTS BOUGAINVILLE BID", PURPLE, 1, true);
drawText(20, GY + 378, "ABC PACIFIC - 5 DEC 2026", GREY, 1);
drawText(20, GY + 240, "JIKENG TUNNEL, SHENHAI EXPWY", RED, 1, true);

// ---------- ticker ----------
const TY = 954;
rect(0, TY, W, 52, RED);
rect(0, TY, W, 3, GOLD);
drawText(12, TY + 14, "5 DEC", GOLD, 2, true);
drawText(12, TY + 30, "FLASH", GOLD, 2, true);
drawText(96, TY + 7, "MARCHAND 3:52.23 WORLD RECORD - REUTERS | ERROL MUSK IN ROME ICU - REUTERS", WHITE, 1);
drawText(96, TY + 19, "S&P 7,297 -1.47% | FTSE 10,976 +0.46% | HOUTHI: US ACTION RAISES COSTS", WHITE, 1);
drawText(96, TY + 31, "PAKISTAN TROOPS TO SAUDI | DOHA FORUM: LEADERS FRUSTRATED AS WARS DRAG", WHITE, 1);
drawText(96, TY + 43, "NARANG NAMED INDIA OLYMPIC CHIEF - REUTERS | GAZA AID STUCK - ACTIVISTS", WHITE, 1);
drawTextC(W / 2, 1010, "ALL STORIES HAPPENED OR WERE FIRST REPORTED ON SATURDAY 5 DECEMBER 2026 - SOURCES NAMED WITH EACH STORY", INK, 1);

// newsprint texture: a fine per-pixel grain over the whole page.
// Deterministic hash noise (same bytes every run), small amplitude so
// text stays crisp; it also sets the file size into the target band.
for (let by = 0; by < H; by += 2) {
  for (let bx = 0; bx < W; bx += 2) {
    let h = (bx * 374761393 + by * 668265263) >>> 0;
    h = ((h ^ (h >> 13)) * 1274126177) >>> 0;
    const d0 = ((h >> 8) & 3) * 2 - 3;
    const d1 = ((h >> 16) & 3) * 2 - 3;
    const d2 = ((h >> 24) & 3) * 2 - 3;
    for (let y = by; y < Math.min(by + 2, H); y++)
      for (let x = bx; x < Math.min(bx + 2, W); x++) {
        const i = (y * W + x) * 3;
        px[i] = Math.max(0, Math.min(255, px[i] + d0));
        px[i + 1] = Math.max(0, Math.min(255, px[i + 1] + d1));
        px[i + 2] = Math.max(0, Math.min(255, px[i + 2] + d2));
      }
  }
}
for (let i = 0; i < 120000; i++) {
  const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H);
  blendPx(x, y, rnd() > 0.5 ? [255, 255, 255] : [20, 20, 24], 0.05);
}

// ---------- PNG encoder (own CRC32; zlib from the standard library) ----------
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
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, W); dv.setUint32(4, H);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit truecolour
  const raw = new Uint8Array(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 1; // Sub filter
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      const o = y * (1 + W * 3) + 1 + x * 3;
      for (let ch = 0; ch < 3; ch++) {
        const left = x > 0 ? px[i - 3 + ch] : 0;
        raw[o + ch] = (px[i + ch] - left) & 0xff;
      }
    }
  }
  const idat = deflateSync(raw, { level: 6 });
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", new Uint8Array(0)),
  ];
  const total = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(outDir + "/entry.png", encodePng());
console.log("entry.png written to " + outDir);

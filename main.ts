// The World in One Day — Saturday 5 December 2026.
// A 1024x1024 news front page drawn pixel by pixel with the Node standard
// library only: a supersampling canvas, a hand-drawn stroke font and a
// deterministic PNG encoder. No network, no randomness without a seed, so
// both runs write identical bytes.
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { join } from 'node:path';

const SIZE = 1024;
const SS = 2; // supersample factor: draw at 2048, box-downsample to 1024
const W = SIZE * SS;

// ---------- deterministic PRNG (for paper grain and star field) ----------
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- colour ----------
type RGB = [number, number, number];
function hex(h: string): RGB {
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}
function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

const PAPER = hex('#f6f1e6');
const INK = hex('#1b1a17');
const RED = hex('#b3271e');
const NAVY = hex('#1e3a5f');
const TEAL = hex('#14666b');
const GOLD = hex('#b07d1e');
const GREEN = hex('#5b7a2e');
const PLUM = hex('#7a3b69');
const GREY = hex('#5c574c');
const FAINT = hex('#8a8474');
const RULE = hex('#d9d1bd');
const SEA1 = hex('#2e7f8f');
const SEA2 = hex('#155e73');
const LAND = hex('#e3d3a8');
const LAND2 = hex('#cdb47e');

// ---------- canvas ----------
class Canvas {
  px: Uint8ClampedArray;
  constructor() {
    this.px = new Uint8ClampedArray(W * W * 3);
  }
  blend(x: number, y: number, c: RGB, a: number): void {
    if (x < 0 || y < 0 || x >= W || y >= W) return;
    const i = (y * W + x) * 3;
    const ia = 1 - a;
    this.px[i] = this.px[i] * ia + c[0] * a;
    this.px[i + 1] = this.px[i + 1] * ia + c[1] * a;
    this.px[i + 2] = this.px[i + 2] * ia + c[2] * a;
  }
  fill(c: RGB): void {
    for (let i = 0; i < W * W; i++) {
      this.px[i * 3] = c[0];
      this.px[i * 3 + 1] = c[1];
      this.px[i * 3 + 2] = c[2];
    }
  }
  rect(x: number, y: number, w: number, h: number, c: RGB, a = 1): void {
    const x0 = Math.round(x * SS), y0 = Math.round(y * SS);
    const x1 = Math.round((x + w) * SS), y1 = Math.round((y + h) * SS);
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) this.blend(xx, yy, c, a);
  }
  vgrad(x: number, y: number, w: number, h: number, top: RGB, bot: RGB): void {
    const x0 = Math.round(x * SS), x1 = Math.round((x + w) * SS);
    const y0 = Math.round(y * SS), y1 = Math.round((y + h) * SS);
    for (let yy = y0; yy < y1; yy++) {
      const c = mix(top, bot, (yy - y0) / Math.max(1, y1 - y0));
      for (let xx = x0; xx < x1; xx++) this.blend(xx, yy, c, 1);
    }
  }
  circle(cx: number, cy: number, r: number, c: RGB, a = 1): void {
    const cxp = cx * SS, cyp = cy * SS, rp = r * SS;
    const x0 = Math.floor(cxp - rp), x1 = Math.ceil(cxp + rp);
    const y0 = Math.floor(cyp - rp), y1 = Math.ceil(cyp + rp);
    for (let yy = y0; yy <= y1; yy++) {
      for (let xx = x0; xx <= x1; xx++) {
        const dx = xx - cxp, dy = yy - cyp;
        if (dx * dx + dy * dy <= rp * rp) this.blend(xx, yy, c, a);
      }
    }
  }
  ring(cx: number, cy: number, r: number, width: number, c: RGB, a = 1): void {
    const steps = Math.max(24, Math.floor(r * SS * 2));
    for (let i = 0; i < steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      this.circle(cx + Math.cos(t) * r, cy + Math.sin(t) * r, width / 2, c, a);
    }
  }
  line(x0: number, y0: number, x1: number, y1: number, width: number, c: RGB, a = 1): void {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(1, Math.ceil(dist * SS * 2));
    const r = Math.max(0.35, width / 2);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.circle(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r, c, a);
    }
  }
  polyline(pts: number[], width: number, c: RGB, a = 1, close = false): void {
    for (let i = 0; i + 3 < pts.length; i += 2) {
      this.line(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], width, c, a);
    }
    if (close && pts.length >= 4) {
      this.line(pts[pts.length - 2], pts[pts.length - 1], pts[0], pts[1], width, c, a);
    }
  }
  polygon(pts: number[], c: RGB, a = 1): void {
    let minY = Infinity, maxY = -Infinity;
    for (let i = 1; i < pts.length; i += 2) {
      minY = Math.min(minY, pts[i]);
      maxY = Math.max(maxY, pts[i]);
    }
    const y0 = Math.floor(minY * SS), y1 = Math.ceil(maxY * SS);
    const n = pts.length / 2;
    for (let yy = y0; yy <= y1; yy++) {
      const y = yy / SS;
      const xs: number[] = [];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const xa = pts[i * 2], ya = pts[i * 2 + 1], xb = pts[j * 2], yb = pts[j * 2 + 1];
        if ((ya <= y && yb > y) || (yb <= y && ya > y)) {
          xs.push(xa + ((y - ya) / (yb - ya)) * (xb - xa));
        }
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const xa = Math.round(xs[k] * SS), xb = Math.round(xs[k + 1] * SS);
        for (let xx = xa; xx <= xb; xx++) this.blend(xx, yy, c, a);
      }
    }
  }
  dashedLine(x0: number, y0: number, x1: number, y1: number, width: number, c: RGB, dash = 7, gap = 5): void {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const ux = (x1 - x0) / dist, uy = (y1 - y0) / dist;
    let d = 0;
    while (d < dist) {
      const e = Math.min(dist, d + dash);
      this.line(x0 + ux * d, y0 + uy * d, x0 + ux * e, y0 + uy * e, width, c);
      d = e + gap;
    }
  }
}

// ---------- stroke font ----------
// Glyphs on a grid: cap top y=0, baseline y=10, descenders to y=13.
// Each glyph: advance width w and a list of strokes (flat x,y point lists).
interface Glyph { w: number; s: number[][]; dots?: number[][] }
const G: Record<string, Glyph> = {
  'A': { w: 8, s: [[0, 10, 4, 0, 8, 10], [1.8, 6.6, 6.2, 6.6]] },
  'B': { w: 7, s: [[0, 0, 0, 10], [0, 0, 4.4, 0, 6.4, 1.4, 6.4, 3.4, 4.4, 5, 0, 5], [4.4, 5, 6.7, 6.4, 6.7, 8.4, 4.4, 10, 0, 10]] },
  'C': { w: 7.5, s: [[7, 2.2, 5, 0.4, 2.6, 0.4, 0.6, 2.6, 0.6, 7.4, 2.6, 9.6, 5, 9.6, 7, 7.8]] },
  'D': { w: 7.5, s: [[0, 0, 0, 10], [0, 0, 3.9, 0, 7, 2.6, 7, 7.4, 3.9, 10, 0, 10]] },
  'E': { w: 6.5, s: [[6.5, 0, 0, 0, 0, 10, 6.5, 10], [0, 5, 5.4, 5]] },
  'F': { w: 6, s: [[6, 0, 0, 0, 0, 10], [0, 5, 5, 5]] },
  'G': { w: 7.5, s: [[7, 2.2, 5, 0.4, 2.6, 0.4, 0.6, 2.6, 0.6, 7.4, 2.6, 9.6, 5, 9.6, 7.2, 8, 7.2, 5.6, 4.6, 5.6]] },
  'H': { w: 7.5, s: [[0, 0, 0, 10], [7.5, 0, 7.5, 10], [0, 5, 7.5, 5]] },
  'I': { w: 3, s: [[1.5, 0, 1.5, 10], [0, 0, 3, 0], [0, 10, 3, 10]] },
  'J': { w: 5.5, s: [[5.5, 0, 5.5, 7.8, 4, 10, 1.6, 10, 0.2, 8.4]] },
  'K': { w: 7, s: [[0, 0, 0, 10], [7, 0, 0.6, 5.6], [2.1, 4.3, 7, 10]] },
  'L': { w: 6, s: [[0, 0, 0, 10, 6, 10]] },
  'M': { w: 9, s: [[0, 10, 0, 0, 4.5, 5.2, 9, 0, 9, 10]] },
  'N': { w: 8, s: [[0, 10, 0, 0, 8, 10, 8, 0]] },
  'O': { w: 8, s: [[4, 0, 6.4, 0.9, 7.9, 3, 7.9, 7, 6.4, 9.1, 4, 10, 1.6, 9.1, 0.1, 7, 0.1, 3, 1.6, 0.9, 4, 0]] },
  'P': { w: 7, s: [[0, 10, 0, 0, 4.7, 0, 6.9, 1.7, 6.9, 3.7, 4.7, 5.2, 0, 5.2]] },
  'Q': { w: 8, s: [[4, 0, 6.4, 0.9, 7.9, 3, 7.9, 7, 6.4, 9.1, 4, 10, 1.6, 9.1, 0.1, 7, 0.1, 3, 1.6, 0.9, 4, 0], [5, 7.4, 8, 10.6]] },
  'R': { w: 7, s: [[0, 10, 0, 0, 4.7, 0, 6.9, 1.7, 6.9, 3.7, 4.7, 5.2, 0, 5.2], [4.4, 5.2, 7, 10]] },
  'S': { w: 6.5, s: [[6.2, 2.1, 4.5, 0.4, 2.1, 0.4, 0.4, 2, 0.6, 4, 2.1, 5.2, 4.7, 6, 6.2, 7.4, 5.9, 9.4, 4, 9.9, 1.6, 9.6, 0.3, 8.1]] },
  'T': { w: 7, s: [[0, 0, 7, 0], [3.5, 0, 3.5, 10]] },
  'U': { w: 7.5, s: [[0, 0, 0, 7.4, 1.9, 10, 5.6, 10, 7.5, 7.4, 7.5, 0]] },
  'V': { w: 8, s: [[0, 0, 4, 10, 8, 0]] },
  'W': { w: 10, s: [[0, 0, 2.4, 10, 5, 3.2, 7.6, 10, 10, 0]] },
  'X': { w: 7, s: [[0, 0, 7, 10], [7, 0, 0, 10]] },
  'Y': { w: 7, s: [[0, 0, 3.5, 4.6, 7, 0], [3.5, 4.6, 3.5, 10]] },
  'Z': { w: 7, s: [[0, 0, 7, 0, 0, 10, 7, 10]] },
  'a': { w: 6, s: [[5.5, 5.1, 4, 3.7, 1.9, 3.7, 0.4, 5.6, 0.4, 8.4, 1.9, 10, 4, 10, 5.5, 8.8], [5.5, 3.5, 5.5, 10]] },
  'b': { w: 6, s: [[0, 0, 0, 10], [0, 5.3, 1.9, 3.7, 4.1, 3.7, 5.6, 5.6, 5.6, 8.1, 4.1, 10, 1.9, 10, 0, 8.8]] },
  'c': { w: 5.5, s: [[5.2, 5.1, 3.8, 3.7, 1.9, 3.7, 0.4, 5.6, 0.4, 8.1, 1.9, 10, 3.8, 10, 5.2, 8.8]] },
  'd': { w: 6, s: [[5.6, 0, 5.6, 10], [5.6, 5.3, 3.8, 3.7, 1.7, 3.7, 0.4, 5.6, 0.4, 8.1, 1.7, 10, 3.8, 10, 5.6, 8.8]] },
  'e': { w: 5.5, s: [[0.4, 6.8, 5.5, 6.8, 5.5, 5.3, 4, 3.7, 1.9, 3.7, 0.4, 5.6, 0.4, 8.1, 1.9, 10, 4, 10, 5.2, 8.8]] },
  'f': { w: 3.5, s: [[3.4, 1.6, 2.1, 0.3, 0.9, 0.6, 0.9, 10], [0, 4.6, 3.2, 4.6]] },
  'g': { w: 6, s: [[5.5, 5.1, 4, 3.7, 1.9, 3.7, 0.4, 5.6, 0.4, 8.4, 1.9, 10, 4, 10, 5.5, 8.8], [5.5, 3.5, 5.5, 11.4, 4, 13, 1.9, 13, 0.6, 11.7]] },
  'h': { w: 6, s: [[0, 0, 0, 10], [0, 5.6, 1.9, 3.7, 4.1, 3.7, 5.6, 5.6, 5.6, 10]] },
  'i': { w: 2.5, s: [[1.25, 3.5, 1.25, 10]], dots: [[1.25, 1.3]] },
  'j': { w: 3, s: [[2.4, 3.5, 2.4, 11.4, 1.2, 13, 0.1, 12.1]], dots: [[2.4, 1.3]] },
  'k': { w: 5.5, s: [[0, 0, 0, 10], [5.5, 3.5, 0.6, 7.1], [2.1, 6.1, 5.5, 10]] },
  'l': { w: 2.5, s: [[1.25, 0, 1.25, 10]] },
  'm': { w: 9, s: [[0, 10, 0, 3.5], [0, 5.6, 1.9, 3.7, 3.9, 3.7, 4.5, 5.6, 4.5, 10], [4.5, 5.6, 6.4, 3.7, 8.4, 3.7, 9, 5.6, 9, 10]] },
  'n': { w: 6, s: [[0, 10, 0, 3.5], [0, 5.6, 1.9, 3.7, 4.1, 3.7, 5.6, 5.6, 5.6, 10]] },
  'o': { w: 6, s: [[3, 3.5, 4.9, 4.2, 5.7, 6.8, 4.9, 9.3, 3, 10, 1.1, 9.3, 0.3, 6.8, 1.1, 4.2, 3, 3.5]] },
  'p': { w: 6, s: [[0, 13, 0, 3.5], [0, 5.3, 1.9, 3.7, 4.1, 3.7, 5.6, 5.6, 5.6, 8.1, 4.1, 10, 1.9, 10, 0, 8.8]] },
  'q': { w: 6, s: [[5.6, 13, 5.6, 3.5], [5.6, 5.3, 3.8, 3.7, 1.7, 3.7, 0.4, 5.6, 0.4, 8.1, 1.7, 10, 3.8, 10, 5.6, 8.8]] },
  'r': { w: 4, s: [[0, 10, 0, 3.5], [0, 5.6, 1.7, 3.7, 4, 3.9]] },
  's': { w: 5, s: [[4.7, 5.1, 3.4, 3.7, 1.6, 3.7, 0.4, 5, 0.6, 6.5, 2, 7.3, 3.7, 8.1, 4.7, 9, 3.4, 10, 1.6, 10, 0.3, 9]] },
  't': { w: 3.5, s: [[1.8, 1, 1.8, 8.7, 3, 10, 3.5, 9.7], [0, 4.6, 3.5, 4.6]] },
  'u': { w: 6, s: [[0, 3.5, 0, 8.1, 1.8, 10, 4, 10, 5.6, 8.8], [5.6, 3.5, 5.6, 10]] },
  'v': { w: 6, s: [[0, 3.5, 3, 10, 6, 3.5]] },
  'w': { w: 8.5, s: [[0, 3.5, 1.9, 10, 4.2, 5.2, 6.4, 10, 8.5, 3.5]] },
  'x': { w: 5.5, s: [[0, 3.5, 5.5, 10], [5.5, 3.5, 0, 10]] },
  'y': { w: 6, s: [[0, 3.5, 3, 8.4, 6, 3.5], [3, 8.4, 1.9, 12.4, 0.4, 13]] },
  'z': { w: 5.5, s: [[0, 3.5, 5.5, 3.5, 0, 10, 5.5, 10]] },
  '0': { w: 7, s: [[3.5, 0, 5.6, 0.9, 6.8, 3, 6.8, 7, 5.6, 9.1, 3.5, 10, 1.4, 9.1, 0.2, 7, 0.2, 3, 1.4, 0.9, 3.5, 0]] },
  '1': { w: 4, s: [[0.9, 2.2, 2.9, 0, 2.9, 10], [0.4, 10, 3.6, 10]] },
  '2': { w: 6.5, s: [[0.4, 2.1, 2, 0.4, 4.4, 0.4, 6.2, 2.1, 5.9, 4.4, 0.2, 10, 6.5, 10]] },
  '3': { w: 6.5, s: [[0.4, 1.9, 2.4, 0.4, 4.7, 0.5, 5.9, 2.4, 4.4, 4.7, 2.4, 5], [4.4, 4.7, 6.1, 6.7, 5.4, 9.2, 3, 10, 0.6, 9]] },
  '4': { w: 7, s: [[5, 10, 5, 0, 0, 7, 7, 7]] },
  '5': { w: 6.5, s: [[6.2, 0, 0.6, 0, 0.4, 4.4, 2.4, 3.8, 4.9, 4.2, 6.2, 6.4, 5.4, 9.2, 3, 10, 0.6, 9]] },
  '6': { w: 6.5, s: [[5.9, 1.9, 4, 0.4, 1.9, 1.6, 0.4, 5, 0.4, 8, 2, 10, 4.4, 10, 6.2, 8, 5.9, 5.6, 4, 4.6, 1.6, 5.6]] },
  '7': { w: 6.5, s: [[0, 0, 6.5, 0, 2.6, 10]] },
  '8': { w: 6.5, s: [[3.2, 5, 1.6, 3.6, 1.9, 1.3, 3.2, 0.3, 4.7, 1.3, 4.9, 3.6, 3.2, 5, 1.3, 7, 1.6, 9.4, 3.2, 10, 4.9, 9.4, 5.2, 7, 3.2, 5]] },
  '9': { w: 6.5, s: [[0.6, 8.1, 2.4, 9.6, 4.7, 8.4, 6.2, 5, 6.2, 2, 4.4, 0, 2, 0, 0.4, 2, 0.7, 4.4, 2.7, 5.4, 4.9, 4.4]] },
  '.': { w: 2.5, s: [], dots: [[1.25, 9.6]] },
  ',': { w: 2.5, s: [[1.5, 9.4, 0.9, 11.4]], dots: [[1.3, 9.2]] },
  ':': { w: 2.5, s: [], dots: [[1.25, 3.4], [1.25, 9.6]] },
  ';': { w: 2.5, s: [[1.5, 9.4, 0.9, 11.4]], dots: [[1.25, 3.4], [1.3, 9.2]] },
  "'": { w: 2, s: [[1.1, 0, 0.8, 2.6]] },
  '"': { w: 3.4, s: [[0.9, 0, 0.6, 2.6], [2.7, 0, 2.4, 2.6]] },
  '!': { w: 2.5, s: [[1.25, 0, 1.25, 7]], dots: [[1.25, 9.6]] },
  '?': { w: 5.5, s: [[0.4, 2.1, 2, 0.4, 4.4, 0.5, 5.1, 2.4, 3, 4.4, 3, 6.2]], dots: [[3, 9.6]] },
  '-': { w: 4, s: [[0, 5, 4, 5]] },
  '(': { w: 3.4, s: [[3, 0, 1.2, 2.2, 1.2, 7.8, 3, 10]] },
  ')': { w: 3.4, s: [[0.4, 0, 2.2, 2.2, 2.2, 7.8, 0.4, 10]] },
  '/': { w: 5, s: [[5, 0, 0, 10]] },
  '%': { w: 8, s: [[6.8, 0, 1.2, 10]], dots: [] },
  '$': { w: 6.5, s: [[6.2, 2.1, 4.5, 0.4, 2.1, 0.4, 0.4, 2, 0.6, 4, 2.1, 5.2, 4.7, 6, 6.2, 7.4, 5.9, 9.4, 4, 9.9, 1.6, 9.6, 0.3, 8.1], [3.2, -0.6, 3.2, 10.6]] },
  '£': { w: 6, s: [[5.4, 2.1, 3.6, 0.4, 1.7, 1.1, 1.2, 4, 1.2, 10, 6, 10], [0, 6.2, 4.2, 6.2]] },
  '&': { w: 7, s: [[6.2, 9.2, 1.2, 4.2, 2, 1.2, 4.4, 1.1, 5.4, 3, 3.4, 6, 1.6, 8.4, 3, 10, 6.2, 7.6]] },
  '+': { w: 5, s: [[2.5, 2, 2.5, 8], [0, 5, 5, 5]] },
  '=': { w: 5, s: [[0, 3.6, 5, 3.6], [0, 6.4, 5, 6.4]] },
  '°': { w: 3.4, s: [[1.7, 0.2, 2.9, 0.7, 3.2, 1.7, 2.9, 2.7, 1.7, 3.2, 0.5, 2.7, 0.2, 1.7, 0.5, 0.7, 1.7, 0.2]] },
  '·': { w: 2.5, s: [], dots: [[1.25, 5]] },
  '•': { w: 3, s: [], dots: [[1.5, 5]] },
  '—': { w: 8, s: [[0, 5, 8, 5]] },
  '–': { w: 5.5, s: [[0, 5, 5.5, 5]] },
  '→': { w: 7, s: [[0, 5, 6.4, 5], [4.2, 2.6, 6.6, 5, 4.2, 7.4]] },
  '↑': { w: 5.5, s: [[2.75, 10, 2.75, 0.4], [0.5, 2.7, 2.75, 0.2, 5, 2.7]] },
  '↓': { w: 5.5, s: [[2.75, 0, 2.75, 9.6], [0.5, 7.3, 2.75, 9.8, 5, 7.3]] },
  '×': { w: 4.5, s: [[0.3, 3, 4.2, 7], [4.2, 3, 0.3, 7]] },
  '~': { w: 6, s: [[0.4, 5.2, 2, 3.9, 4, 5.2, 5.6, 3.9]] },
  '<': { w: 5, s: [[4.6, 2.4, 0.6, 5, 4.6, 7.6]] },
  '>': { w: 5, s: [[0.4, 2.4, 4.4, 5, 0.4, 7.6]] },
  ' ': { w: 3.4, s: [] },
};
G['‘'] = G["'"]; G['’'] = G["'"]; G['“'] = G['"']; G['”'] = G['"'];
// percent needs two small rings; add them as strokes
G['%'].s.push([1.9, 0.6, 3, 1.1, 3.1, 2.4, 2.4, 3.2, 1.2, 3, 0.8, 1.9, 1.3, 0.8, 1.9, 0.6]);
G['%'].s.push([5.9, 6.8, 7, 7.3, 7.1, 8.6, 6.4, 9.4, 5.2, 9.2, 4.8, 8.1, 5.3, 7, 5.9, 6.8]);

const TRACK = 1.15; // extra advance between glyphs, in grid units

function glyphOf(ch: string): Glyph {
  return G[ch] ?? G['?'];
}
function textWidth(text: string, size: number, track = TRACK): number {
  const k = size / 10;
  let w = 0;
  for (const ch of text) w += (glyphOf(ch).w + track) * k;
  return w - track * k;
}
interface TextOpts { bold?: boolean; align?: 'left' | 'center' | 'right'; track?: number; alpha?: number }
function drawText(cv: Canvas, text: string, x: number, yTop: number, size: number, color: RGB, opts: TextOpts = {}): number {
  const k = size / 10;
  const track = opts.track ?? TRACK;
  const w = textWidth(text, size, track);
  let cx = x;
  if (opts.align === 'center') cx = x - w / 2;
  if (opts.align === 'right') cx = x - w;
  const sw = size * (opts.bold ? 0.185 : 0.115);
  const a = opts.alpha ?? 1;
  for (const ch of text) {
    const g = glyphOf(ch);
    for (const stroke of g.s) {
      const pts: number[] = [];
      for (let i = 0; i < stroke.length; i += 2) {
        pts.push(cx + stroke[i] * k, yTop + stroke[i + 1] * k);
      }
      cv.polyline(pts, sw, color, a);
    }
    if (g.dots) {
      for (const d of g.dots) {
        cv.circle(cx + d[0] * k, yTop + d[1] * k, Math.max(0.5, sw * 0.62), color, a);
      }
    }
    cx += (g.w + track) * k;
  }
  return w;
}
function wrapText(text: string, size: number, maxW: number, track = TRACK): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const trial = cur ? cur + ' ' + word : word;
    if (textWidth(trial, size, track) <= maxW || !cur) cur = trial;
    else { lines.push(cur); cur = word; }
  }
  if (cur) lines.push(cur);
  return lines;
}
function drawWrapped(cv: Canvas, text: string, x: number, yTop: number, size: number, maxW: number, color: RGB, opts: TextOpts & { lineH?: number } = {}): number {
  const lines = wrapText(text, size, maxW, opts.track ?? TRACK);
  const lh = opts.lineH ?? size * 1.28;
  lines.forEach((ln, i) => drawText(cv, ln, x, yTop + i * lh, size, color, opts));
  return yTop + lines.length * lh;
}

// ---------- PNG encoder ----------
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
function encodePNG(rgb: Uint8ClampedArray): Buffer {
  const stride = SIZE * 3;
  const raw = Buffer.alloc((stride + 1) * SIZE);
  let prevRow: Uint8ClampedArray | null = null;
  for (let y = 0; y < SIZE; y++) {
    const row = rgb.subarray(y * stride, (y + 1) * stride);
    let bestType = 0;
    let bestScore = Infinity;
    let bestData: Buffer | null = null;
    for (let f = 0; f <= 4; f++) {
      const out = Buffer.alloc(stride);
      let score = 0;
      for (let i = 0; i < stride; i++) {
        const a = i >= 3 ? row[i - 3] : 0;
        const b = prevRow ? prevRow[i] : 0;
        const c = prevRow && i >= 3 ? prevRow[i - 3] : 0;
        let pred = 0;
        if (f === 1) pred = a;
        else if (f === 2) pred = b;
        else if (f === 3) pred = (a + b) >> 1;
        else if (f === 4) {
          const p = a + b - c;
          const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
          pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        }
        const v = (row[i] - pred) & 0xff;
        out[i] = v;
        score += v < 128 ? v : 256 - v;
      }
      if (score < bestScore) { bestScore = score; bestType = f; bestData = out; }
    }
    raw[y * (stride + 1)] = bestType;
    bestData!.copy(raw, y * (stride + 1) + 1);
    prevRow = row;
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(SIZE, 0);
  ihdr.writeUInt32BE(SIZE, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
function downsample(cv: Canvas): Uint8ClampedArray {
  const out = new Uint8ClampedArray(SIZE * SIZE * 3);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 3;
      for (let ch = 0; ch < 3; ch++) {
        let sum = 0;
        for (let dy = 0; dy < SS; dy++) {
          for (let dx = 0; dx < SS; dx++) {
            sum += cv.px[((y * SS + dy) * W + (x * SS + dx)) * 3 + ch];
          }
        }
        out[i + ch] = sum / (SS * SS);
      }
    }
  }
  return out;
}

// ---------- the day's news ----------
// Every story happened or was first reported on Saturday 5 December 2026.
// Numbers match the map pins and the repository README. "claim" marks a
// figure or assertion reported but not independently confirmed that day.
interface Story {
  n: number;
  continent: string;
  head: string;
  detail: string;
  source: string;
  lon: number;
  lat: number;
  claim?: boolean;
}
const STORIES: Story[] = [
  { n: 1, continent: 'ASIA', head: 'F-16 down near Hormuz; pilot rescued', detail: "Iran says friendly fire (claim); Trump: pilot 'in great shape'", source: 'BBC, France 24', lon: 56.3, lat: 26.5, claim: true },
  { n: 2, continent: 'ASIA', head: 'Tankers burn off UAE after attacks', detail: 'IRGC claims 3 struck mines (unconfirmed); Indian crew of 33 safe', source: 'Middle East Eye, The Hindu', lon: 56.3, lat: 25.1, claim: true },
  { n: 3, continent: 'ASIA', head: 'Iran firm on Hormuz reopening terms', detail: 'Araghchi in Doha: no exceptions; Vance met Qatar, UAE officials', source: 'Middle East Eye, CBS', lon: 51.5, lat: 25.3 },
  { n: 4, continent: 'ASIA', head: 'Saudi downs Houthi missile', detail: 'Riyadh-bound missile intercepted; Farasan pier hit — Fox News', source: 'Fox News, Straits Times', lon: 46.7, lat: 24.6 },
  { n: 5, continent: 'ASIA', head: 'Reko Diq attack: 5 dead', detail: '~24 hostages incl. foreigners; 950 rescued — BBC, France 24', source: 'BBC, France 24', lon: 62, lat: 29.5 },
  { n: 6, continent: 'ASIA', head: 'Fujian tunnel fire kills 26', detail: 'Truck blaze in Ningde tunnel; deadliest since 1999 — CBS', source: 'CBS, Guardian', lon: 119.5, lat: 26.7 },
  { n: 7, continent: 'ASIA', head: 'Gaza camps flood', detail: '22,000 tents flooded; 570+ meningitis cases (WHO) — UN News', source: 'SCMP, UN News', lon: 34.4, lat: 31.5 },
  { n: 8, continent: 'ASIA', head: 'Hezbollah protests', detail: 'Qassem vows more protests over disarmament push — DW', source: 'Straits Times, DW', lon: 35.5, lat: 33.9 },
  { n: 9, continent: 'ASIA', head: 'India raises rates 50 points', detail: 'RBI hikes half a point; Sensex rose 0.52% — Yonhap', source: 'Yonhap', lon: 72.9, lat: 19.1 },
  { n: 10, continent: 'ASIA', head: 'Papua toll reaches 62', detail: 'Police: 50+ civilians among the dead — RNZ, BBC', source: 'RNZ, BBC', lon: 140.7, lat: -2.5 },
  { n: 11, continent: 'ASIA', head: 'Yoon term cut to 23 years', detail: 'Seoul court reduces ex-president term from 30 — AFP', source: 'AFP', lon: 127, lat: 37.5 },
  { n: 12, continent: 'ASIA', head: 'Tianwen-2 samples asteroid', detail: 'China probe collects first samples from 2016 HO3 — SCMP', source: 'SCMP', lon: 110, lat: 35 },
  { n: 13, continent: 'EUROPE', head: 'Russian strikes kill 8+', detail: 'Kyiv, Kaniv dam, Zaporizhzhia hit; toll up to 12 — Guardian', source: 'Le Monde, Guardian', lon: 30.5, lat: 50.4 },
  { n: 14, continent: 'EUROPE', head: 'Sarov nuclear blast kills 5', detail: 'Officials: radiation normal (claim) — BBC, DW', source: 'BBC, DW', lon: 43.3, lat: 54.9, claim: true },
  { n: 15, continent: 'EUROPE', head: "Moscow: transcript is 'fake'", detail: 'UK, France deny Macron-Burnham call record — BBC, CBS', source: 'BBC, CBS', lon: 37.6, lat: 55.8 },
  { n: 16, continent: 'EUROPE', head: 'Spain elects conservatives', detail: 'Sanchez era ends; Milei among first to celebrate — Folha', source: 'Folha, NZZ', lon: -3.7, lat: 40.4 },
  { n: 17, continent: 'EUROPE', head: 'Shadow fleet targeted', detail: 'France, UK: 18 tankers boarded in 18 months — Le Figaro', source: 'Le Figaro, NZZ', lon: 2.35, lat: 48.9 },
  { n: 18, continent: 'EUROPE', head: 'Russia builds near Finland', detail: 'Satellites show expanded bases; Estonia shuts border — Le Monde', source: 'Japan Times, Le Monde', lon: 24.7, lat: 59.4 },
  { n: 19, continent: 'EUROPE', head: 'Gaia maps 2 billion stars', detail: 'ESA releases half its Milky Way data — Phys.org', source: 'Phys.org', lon: 8.65, lat: 49.9 },
  { n: 20, continent: 'AFRICA', head: 'Gambia votes on 3rd term', detail: 'Barrow favoured vs 6 challengers — Africanews, DW', source: 'Africanews, DW', lon: -16.6, lat: 13.5 },
  { n: 21, continent: 'AFRICA', head: 'Gunmen kill 50+ in Nigeria', detail: 'Middle Belt villages hit in land disputes — The Hindu', source: 'The Hindu', lon: 8, lat: 9 },
  { n: 22, continent: 'AFRICA', head: 'Ethiopia backs presidency', detail: 'Abiy could rule until 2039 under new system — France 24', source: 'France 24, AllAfrica', lon: 38.7, lat: 9 },
  { n: 23, continent: 'AFRICA', head: 'Ebola vaccine trial hope', detail: 'DR Congo trial raises hopes vs outbreaks — Euronews', source: 'Euronews', lon: 23, lat: -2.5 },
  { n: 24, continent: 'AFRICA', head: 'El Nino strongest on record', detail: 'UN: Somalia cholera up 60% in 3 weeks — BBC', source: 'BBC, AllAfrica', lon: 46, lat: 5 },
  { n: 25, continent: 'NORTH AMERICA', head: 'Fort Hood: firing squad', detail: 'First US military execution since 1945 — BBC', source: 'BBC, France 24', lon: -97.7, lat: 31.1 },
  { n: 26, continent: 'NORTH AMERICA', head: 'AI worries hit stocks', detail: 'S&P 500 -1.47%; Nvidia slides on scandal — CNBC', source: 'BBC, CNBC', lon: -74, lat: 40.7 },
  { n: 27, continent: 'NORTH AMERICA', head: 'US cuts 6,000 jobs', detail: 'Payrolls fell vs +90,000 forecast — CNBC, BBC', source: 'CNBC, BBC', lon: -77, lat: 38.9 },
  { n: 28, continent: 'NORTH AMERICA', head: 'Bitcoin below $41,000', detail: 'Two-year low on encryption fears — CNBC', source: 'CNBC', lon: -87.6, lat: 41.9 },
  { n: 29, continent: 'NORTH AMERICA', head: 'TSMC adds $100bn', detail: 'Arizona investment rises to $265bn — CNBC', source: 'CNBC', lon: -112, lat: 33.4 },
  { n: 30, continent: 'SOUTH AMERICA', head: 'Lula warns Mercosur', detail: 'Brazil may go alone; Milei takes presidency — Euronews', source: 'Euronews, Folha', lon: -56.2, lat: -34.9 },
  { n: 31, continent: 'SOUTH AMERICA', head: 'Gonzalez returns home', detail: 'Back from exile; Machado convoy pelted — Guardian', source: 'Guardian, Straits Times', lon: -66.9, lat: 10.5 },
  { n: 32, continent: 'OCEANIA', head: 'Sydney Sixers win WBBL', detail: 'Beat Perth by one wicket in last over — ABC', source: 'ABC, Sky Sports', lon: 151.2, lat: -33.9 },
];
const CONT_COLOR: Record<string, RGB> = {
  'ASIA': RED, 'EUROPE': NAVY, 'AFRICA': GOLD,
  'NORTH AMERICA': TEAL, 'SOUTH AMERICA': GREEN, 'OCEANIA': PLUM,
};

// ---------- world map (rough coastlines, lon/lat) ----------
const CONTINENTS: number[][] = [
  // North America
  [-168, 66, -140, 70, -125, 71, -110, 68, -95, 69, -85, 66, -80, 62, -78, 58, -65, 50, -55, 47, -60, 45, -70, 42, -74, 39, -76, 35, -80, 32, -81, 26, -84, 30, -89, 30, -94, 29, -97, 26, -97, 22, -94, 18, -90, 21, -87, 21, -88, 16, -83, 9, -79, 9, -83, 15, -87, 13, -92, 15, -97, 16, -102, 18, -105, 20, -110, 23, -114, 29, -117, 33, -122, 37, -124, 42, -124, 47, -130, 54, -135, 58, -145, 60, -155, 59, -162, 61],
  // Greenland
  [-45, 60, -30, 68, -22, 70, -20, 76, -30, 82, -45, 80, -55, 76, -58, 68, -53, 64],
  // South America
  [-79, 9, -72, 12, -64, 10, -55, 6, -50, 0, -44, -3, -35, -8, -39, -13, -40, -20, -48, -26, -52, -33, -57, -38, -62, -39, -65, -41, -65, -45, -67, -49, -69, -52, -71, -54, -74, -50, -73, -44, -73, -37, -71, -30, -70, -20, -75, -15, -77, -12, -80, -5, -80, 1, -77, 4],
  // Africa
  [-6, 35, 0, 36, 10, 37, 11, 34, 20, 32, 30, 31, 32, 31, 35, 28, 38, 22, 40, 15, 43, 12, 48, 11, 51, 12, 48, 5, 42, -2, 40, -10, 36, -18, 33, -26, 28, -33, 20, -35, 17, -32, 14, -22, 13, -12, 9, -1, 9, 4, 4, 6, -2, 5, -8, 5, -13, 8, -17, 15, -17, 21, -16, 24, -13, 28, -9, 31],
  // Eurasia
  [-10, 36, -9, 43, -2, 44, -1, 46, -5, 48, -2, 50, 2, 51, 5, 53, 8, 55, 8, 57, 12, 56, 18, 56, 21, 55, 24, 58, 30, 60, 28, 66, 32, 70, 40, 68, 50, 69, 60, 69, 70, 72, 80, 73, 90, 75, 100, 77, 110, 74, 120, 73, 130, 72, 140, 72, 150, 70, 160, 70, 170, 67, 178, 65, 170, 60, 162, 58, 158, 52, 156, 50, 142, 50, 140, 45, 138, 46, 135, 44, 130, 42, 127, 40, 122, 38, 120, 34, 122, 31, 120, 28, 115, 23, 110, 20, 108, 16, 106, 9, 103, 8, 100, 6, 98, 10, 97, 15, 92, 16, 89, 22, 86, 20, 80, 15, 77, 8, 72, 20, 68, 23, 66, 25, 61, 25, 57, 26, 52, 26, 50, 29, 48, 30, 43, 30, 35, 31, 34, 28, 35, 24, 38, 21, 40, 15, 43, 12, 45, 12, 52, 15, 55, 17, 59, 22, 58, 23, 55, 24, 51, 25, 50, 29, 48, 30, 43, 30, 35, 31, 34, 28, 35, 24, 38, 21, 40, 15, 43, 12, 43, 30, 35, 31, 34, 36, 36, 36, 30, 36, 27, 37, 27, 41, 22, 41, 19, 42, 12, 44, 10, 40, 5, 40, 0, 36, 5, 34, 8, 32, 12, 30, 18, 30, 20, 33, 26, 30, 30, 28, 30, 22, 28, 20, 22, 18, 18, 12, 10, 8, 2, 8, -4, 8, -6, 10, -10, 12],
  // Britain
  [-5, 50, -3, 53, -5, 55, -3, 58, -1, 57, 0, 53, 1, 51],
  // Japan
  [130, 31, 133, 34, 137, 35, 140, 36, 141, 40, 142, 44, 140, 42, 139, 38, 136, 35, 132, 33],
  // Indonesia / Papua blobs
  [95, 5, 100, 0, 105, -6, 110, -7, 115, -8, 120, -9, 125, -9, 130, -3, 136, -2, 142, -3, 147, -6, 150, -9, 145, -7, 138, -5, 131, -4, 124, -10, 116, -9, 108, -8, 100, -2],
  // Australia
  [113, -22, 114, -28, 115, -34, 118, -35, 124, -33, 129, -32, 132, -32, 135, -35, 138, -35, 140, -38, 145, -38, 147, -38, 150, -37, 153, -32, 153, -27, 151, -24, 149, -20, 146, -19, 143, -15, 142, -11, 142, -14, 141, -17, 136, -15, 135, -12, 132, -11, 130, -12, 126, -14, 122, -17, 118, -20],
  // New Zealand
  [167, -46, 171, -44, 173, -42, 175, -38, 178, -37, 176, -40, 174, -41, 172, -43, 169, -46],
];

// ---------- drawing helpers ----------
function hrule(cv: Canvas, x: number, y: number, w: number, c: RGB, thick = 1.6): void {
  cv.rect(x, y, w, thick, c);
}
function pin(cv: Canvas, x: number, y: number, n: number, c: RGB, claim: boolean): void {
  cv.circle(x, y, 8.6, PAPER);
  cv.circle(x, y, 7.6, c);
  if (claim) cv.ring(x, y, 8.6, 1.6, INK);
  const label = String(n);
  const size = label.length > 1 ? 8.6 : 9.6;
  drawText(cv, label, x, y - size / 2, size, hex('#ffffff'), { bold: true, align: 'center', track: 0.4 });
}

// ---------- sections ----------
function masthead(cv: Canvas): void {
  const cx = SIZE / 2;
  hrule(cv, 28, 14, SIZE - 56, INK, 3);
  hrule(cv, 28, 20, SIZE - 56, INK, 1.2);
  drawText(cv, 'THE WORLD IN ONE DAY', cx, 28, 40, INK, { bold: true, align: 'center', track: 2.2 });
  drawText(cv, 'Saturday 5 December 2026', cx, 76, 27, RED, { bold: true, align: 'center', track: 1.4 });
  drawText(cv, '32 stories · six continents', 28, 84, 12.5, GREY, { track: 0.8 });
  drawText(cv, 'Sources named · claims marked', SIZE - 28, 84, 12.5, GREY, { align: 'right', track: 0.8 });
  hrule(cv, 28, 112, SIZE - 56, INK, 1.6);
}

function tanker(cv: Canvas, x: number, y: number, s: number, hull: RGB, burning: boolean): void {
  // hull
  cv.polygon([x, y, x + 64 * s, y, x + 58 * s, y + 9 * s, x + 8 * s, y + 9 * s], hull);
  cv.rect(x + 6 * s, y - 4 * s, 44 * s, 4 * s, mix(hull, hex('#ffffff'), 0.25));
  // deck tanks
  for (let i = 0; i < 3; i++) cv.circle(x + (16 + i * 13) * s, y - 4 * s, 4.6 * s, mix(hull, hex('#ffffff'), 0.45));
  // bridge tower
  cv.rect(x + 52 * s, y - 13 * s, 8 * s, 13 * s, mix(hull, hex('#ffffff'), 0.35));
  if (burning) {
    const flame = hex('#e8641c'), flame2 = hex('#f5b921');
    cv.polygon([x + 18 * s, y - 6 * s, x + 26 * s, y - 22 * s, x + 34 * s, y - 6 * s], flame);
    cv.polygon([x + 22 * s, y - 6 * s, x + 27 * s, y - 16 * s, x + 31 * s, y - 6 * s], flame2);
    const smoke = hex('#4a4a4a');
    cv.circle(x + 28 * s, y - 26 * s, 5 * s, smoke, 0.75);
    cv.circle(x + 34 * s, y - 33 * s, 7 * s, smoke, 0.55);
    cv.circle(x + 42 * s, y - 41 * s, 9 * s, smoke, 0.35);
  }
}
function mine(cv: Canvas, x: number, y: number, r: number): void {
  const c = hex('#33302b');
  cv.circle(x, y, r, c);
  for (let i = 0; i < 8; i++) {
    const t = (i / 8) * Math.PI * 2;
    cv.line(x, y, x + Math.cos(t) * r * 1.55, y + Math.sin(t) * r * 1.55, 1.6, c);
  }
  cv.circle(x - r * 0.3, y - r * 0.3, r * 0.28, hex('#ffffff'), 0.5);
}
function jet(cv: Canvas, x: number, y: number, s: number, c: RGB): void {
  // simple F-16 silhouette, nose to the right
  cv.polygon([
    x, y, x + 26 * s, y - 3 * s, x + 40 * s, y - 2 * s, x + 46 * s, y,
    x + 40 * s, y + 2 * s, x + 26 * s, y + 3 * s, x, y,
  ], c);
  cv.polygon([x + 16 * s, y, x + 26 * s, y - 11 * s, x + 30 * s, y - 11 * s, x + 24 * s, y], c); // wing up
  cv.polygon([x + 16 * s, y, x + 26 * s, y + 11 * s, x + 30 * s, y + 11 * s, x + 24 * s, y], c); // wing down
  cv.polygon([x, y, x + 4 * s, y - 8 * s, x + 8 * s, y - 8 * s, x + 6 * s, y], c); // tail fin
  cv.circle(x + 34 * s, y, 2.2 * s, mix(c, hex('#ffffff'), 0.55)); // canopy
}

function leadArt(cv: Canvas, x: number, y: number, w: number, h: number): void {
  // frame + sea
  cv.vgrad(x, y, w, h, hex('#7fb6c4'), SEA2);
  // Iran (top) and Oman/UAE (bottom) landmasses with a strait between
  const iran: number[] = [
    x, y, x + w, y, x + w, y + h * 0.30, x + w * 0.78, y + h * 0.34, x + w * 0.62, y + h * 0.30,
    x + w * 0.50, y + h * 0.38, x + w * 0.38, y + h * 0.34, x + w * 0.20, y + h * 0.40, x, y + h * 0.44,
  ];
  const oman: number[] = [
    x, y + h, x + w, y + h, x + w, y + h * 0.66, x + w * 0.80, y + h * 0.60, x + w * 0.64, y + h * 0.68,
    x + w * 0.52, y + h * 0.62, x + w * 0.38, y + h * 0.70, x + w * 0.18, y + h * 0.66, x, y + h * 0.74,
  ];
  cv.polygon(iran, LAND);
  cv.polyline(iran, 2, LAND2, 1, true);
  cv.polygon(oman, LAND);
  cv.polyline(oman, 2, LAND2, 1, true);
  // Qeshm island
  cv.polygon([x + w * 0.44, y + h * 0.44, x + w * 0.56, y + h * 0.42, x + w * 0.58, y + h * 0.48, x + w * 0.46, y + h * 0.50], LAND);
  // shipping lane
  cv.dashedLine(x + 14, y + h * 0.56, x + w - 14, y + h * 0.50, 2, hex('#ffffff'));
  // tankers
  tanker(cv, x + w * 0.10, y + h * 0.60, 0.95, hex('#37424e'), false);
  tanker(cv, x + w * 0.66, y + h * 0.54, 0.9, hex('#5a3b2e'), true);
  // mines near the burning tanker
  mine(cv, x + w * 0.63, y + h * 0.66, 5);
  mine(cv, x + w * 0.76, y + h * 0.70, 4);
  mine(cv, x + w * 0.86, y + h * 0.62, 4.4);
  // F-16 + parachute + drone boat
  jet(cv, x + w * 0.30, y + h * 0.20, 1.0, hex('#26313d'));
  const px = x + w * 0.40, py = y + h * 0.34;
  cv.polygon([px - 9, py, px, py - 7, px + 9, py], hex('#e8e2d2'));
  cv.line(px - 9, py, px, py + 9, 1.2, INK);
  cv.line(px + 9, py, px, py + 9, 1.2, INK);
  cv.circle(px, py + 11, 2.4, INK);
  cv.polygon([x + w * 0.36, y + h * 0.86, x + w * 0.46, y + h * 0.86, x + w * 0.44, y + h * 0.90, x + w * 0.38, y + h * 0.90], hex('#26313d'));
  cv.circle(x + w * 0.41, y + h * 0.835, 2, RED);
  // labels
  drawText(cv, 'IRAN', x + 14, y + 10, 13, hex('#6b5a2e'), { bold: true, track: 2 });
  drawText(cv, 'OMAN', x + w - 14, y + h - 24, 13, hex('#6b5a2e'), { bold: true, align: 'right', track: 2 });
  drawText(cv, 'Qeshm I.', x + w * 0.51, y + h * 0.44, 9.5, hex('#6b5a2e'), { align: 'center' });
  drawText(cv, 'Strait of Hormuz', x + w * 0.50, y + h * 0.545, 12, hex('#ffffff'), { bold: true, align: 'center', track: 0.6 });
  drawText(cv, 'Fujairah', x + w * 0.80, y + h * 0.885, 9.5, hex('#6b5a2e'), { align: 'center' });
  drawText(cv, 'F-16 down', x + w * 0.185, y + h * 0.135, 9.5, hex('#ffffff'), { bold: true });
  drawText(cv, 'drone boat rescue', x + w * 0.41, y + h * 0.915, 9, hex('#6b5a2e'), { align: 'center' });
  drawText(cv, 'mines (claimed)', x + w * 0.74, y + h * 0.725, 9, hex('#ffffff'), { align: 'center' });
  // traffic badge
  const bx = x + w - 128, by = y + 10;
  cv.rect(bx, by, 118, 34, RED);
  drawText(cv, '40% of normal', bx + 59, by + 5, 12.5, hex('#ffffff'), { bold: true, align: 'center' });
  drawText(cv, 'traffic (1 Dec)', bx + 59, by + 20, 9.5, hex('#ffffff'), { align: 'center' });
  // frame
  cv.polyline([x, y, x + w, y, x + w, y + h, x, y + h], 2.2, INK, 1, true);
}

function lead(cv: Canvas): void {
  const y = 122;
  drawText(cv, 'LEAD STORY · STRAIT OF HORMUZ', 28, y, 13, RED, { bold: true, track: 1.6 });
  leadArt(cv, 28, y + 22, 552, 168);
  drawWrapped(cv, 'The strait on Saturday: a downed F-16, burning tankers and claimed mine strikes. Traffic: Global Fishing Watch, 1 Dec.', 28, y + 196, 10, 552, GREY, { lineH: 13.5 });
  const tx = 596, tw = SIZE - 28 - tx;
  let ty = y + 18;
  ty = drawWrapped(cv, 'F-16 down, tankers burning at Hormuz', tx, ty, 23, tw, INK, { bold: true, lineH: 28 });
  drawText(cv, 'Strait traffic at 40% of normal', tx, ty + 2, 14, RED, { bold: true, track: 0.4 });
  ty += 24;
  const bullets: string[] = [
    "Iran says the F-16 was hit by friendly fire (claim); Trump says the pilot, picked up by a drone boat, is 'in great shape'. — BBC, France 24",
    'IRGC claims three tankers struck mines (unconfirmed); two tankers burned off Fujairah, Indian crew of 33 safe. — Middle East Eye',
    "Araghchi in Doha: no exceptions to Iran's terms; oil still fell $5 on the week, Brent $91.63. — CBS, CNBC",
  ];
  for (const text of bullets) {
    cv.circle(tx + 4, ty + 5.5, 3, RED);
    ty = drawWrapped(cv, text, tx + 14, ty, 11.5, tw - 14, INK, { lineH: 15 });
    ty += 5;
  }
}

function worldMap(cv: Canvas, x: number, y: number, w: number, h: number): void {
  const capH = 16;
  const mh = h - capH;
  cv.rect(x, y, w, mh, hex('#dfe9e4'));
  const lonMin = -170, lonMax = 190, latMax = 84, latMin = -58;
  const px = (lon: number) => x + ((lon - lonMin) / (lonMax - lonMin)) * w;
  const py = (lat: number) => y + ((latMax - lat) / (latMax - latMin)) * mh;
  // graticule
  for (let lon = -150; lon <= 180; lon += 30) cv.line(px(lon), y + 4, px(lon), y + mh - 4, 0.7, hex('#ffffff'), 0.55);
  for (let lat = -30; lat <= 60; lat += 30) cv.line(x + 4, py(lat), x + w - 4, py(lat), 0.7, hex('#ffffff'), 0.55);
  for (const poly of CONTINENTS) {
    const pts: number[] = [];
    for (let i = 0; i < poly.length; i += 2) pts.push(px(poly[i]), py(poly[i + 1]));
    cv.polygon(pts, hex('#c9d4c2'));
    cv.polyline(pts, 1.1, hex('#8fa583'), 1, true);
  }
  // pins, with small manual nudges where stories cluster
  const nudge: Record<number, [number, number]> = {
    1: [-5, -7], 2: [6, 8], 3: [-9, 2], 4: [-4, 9], 7: [-8, -5], 8: [7, -7],
    14: [8, -6], 15: [-7, 6], 17: [-7, 5], 19: [8, 6], 26: [8, -5], 27: [-5, 8], 12: [5, -8],
    5: [4, -6], 13: [-8, -4], 18: [3, -8], 16: [-4, 7],
  };
  for (const s of STORIES) {
    const n = nudge[s.n] ?? [0, 0];
    pin(cv, px(s.lon) + n[0], py(s.lat) + n[1], s.n, CONT_COLOR[s.continent], !!s.claim);
  }
  cv.rect(x, y + mh, w, capH, INK);
  drawText(cv, 'WHERE IT HAPPENED — pins match the story numbers · ringed pins are claims', x + 8, y + mh + 3.5, 9.5, hex('#ffffff'), { bold: true, track: 0.4 });
  cv.polyline([x, y, x + w, y, x + w, y + h, x, y + h], 2, INK, 1, true);
}

function numbersRail(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.rect(x, y, w, h, hex('#efe8d8'));
  cv.polyline([x, y, x + w, y, x + w, y + h, x, y + h], 2, INK, 1, true);
  drawText(cv, 'THE DAY IN NUMBERS', x + w / 2, y + 7, 12.5, INK, { bold: true, align: 'center', track: 1.4 });
  const stats: [string, string][] = [
    ['40%', 'Hormuz traffic'],
    ['26', 'dead in Fujian'],
    ['950', 'rescued at mine'],
    ['-1.47%', 'S&P 500 falls'],
    ['<$41k', 'Bitcoin low'],
    ['2bn', 'Gaia stars'],
  ];
  const colW = w / 3, rowH = (h - 26) / 2;
  stats.forEach(([big, small], i) => {
    const cx = x + colW * (i % 3) + colW / 2;
    const cy = y + 26 + rowH * Math.floor(i / 3);
    drawText(cv, big, cx, cy + 1, 17, RED, { bold: true, align: 'center' });
    drawWrapped(cv, small, cx - colW / 2 + 6, cy + 21, 8.6, colW - 12, GREY, { align: 'center', lineH: 10 });
  });
}

function storyItem(cv: Canvas, s: Story, x: number, y: number, w: number): number {
  const c = CONT_COLOR[s.continent];
  // number chip
  cv.circle(x + 7.5, y + 7.5, 7.5, c);
  const label = String(s.n);
  drawText(cv, label, x + 7.5, y + 7.5 - (label.length > 1 ? 4.1 : 4.7), label.length > 1 ? 8.2 : 9.4, hex('#ffffff'), { bold: true, align: 'center', track: 0.3 });
  if (s.claim) cv.ring(x + 7.5, y + 7.5, 8.7, 1.4, INK);
  const hx = x + 20, hw = w - 20;
  let yy = drawWrapped(cv, s.head, hx, y, 12.3, hw, INK, { bold: true, lineH: 14.5 });
  yy = drawWrapped(cv, s.detail, hx, yy + 0.5, 9.6, hw, GREY, { lineH: 11.8 });
  return yy + 4.5;
}

function continentBlock(cv: Canvas, title: string, stories: Story[], x: number, y: number, w: number): number {
  const c = CONT_COLOR[title];
  cv.rect(x, y, w, 20, c);
  drawText(cv, title, x + 8, y + 4.5, 12.5, hex('#ffffff'), { bold: true, track: 1.6 });
  let yy = y + 27;
  for (const s of stories) yy = storyItem(cv, s, x, yy, w);
  return yy;
}

function marketsBox(cv: Canvas, x: number, y: number, w: number): number {
  const h = 104;
  cv.rect(x, y, w, h, hex('#eef0e6'));
  cv.polyline([x, y, x + w, y, x + w, y + h, x, y + h], 1.6, INK, 1, true);
  drawText(cv, 'MARKETS AT THE CLOSE', x + 8, y + 6, 11, NAVY, { bold: true, track: 1.1 });
  const rows: [string, string, RGB][] = [
    ['S&P 500', '-1.47%', RED], ['Nikkei', '-2.7%', RED], ['Brent crude', '$91.63 -1.41%', RED],
    ['Bitcoin', '-5.02%', RED], ['US 10-yr yield', '5.022%', GREY], ['Sensex', '+0.52%', GREEN],
  ];
  rows.forEach(([k, v, c], i) => {
    const ry = y + 26 + i * 12.5;
    drawText(cv, k, x + 8, ry, 9.6, INK, {});
    drawText(cv, v, x + w - 8, ry, 9.6, c, { bold: true, align: 'right' });
  });
  return y + h;
}

function chokepointsBox(cv: Canvas, x: number, y: number, w: number): number {
  const rows: [string, number][] = [
    ['Hormuz', 40], ['Bosphorus', 59], ['Taiwan Strait', 99],
    ['Panama', 105], ['Malacca', 107], ['Suez', 109],
  ];
  const h = 34 + rows.length * 12;
  cv.rect(x, y, w, h, hex('#e9eef2'));
  cv.polyline([x, y, x + w, y, x + w, y + h, x, y + h], 1.6, INK, 1, true);
  drawText(cv, 'CHOKEPOINTS · % OF NORMAL', x + 8, y + 6, 10.5, NAVY, { bold: true, track: 0.9 });
  drawText(cv, 'ship traffic, 1 Dec — Global Fishing Watch', x + 8, y + 19, 8.6, GREY, {});
  rows.forEach(([k, v], i) => {
    const ry = y + 33 + i * 12;
    drawText(cv, k, x + 8, ry, 9.4, INK, {});
    const bx = x + 108, bw = w - 108 - 40;
    cv.rect(bx, ry + 2.5, bw, 5.5, hex('#d5dde3'));
    cv.rect(bx, ry + 2.5, bw * Math.min(1, v / 115), 5.5, v < 70 ? RED : TEAL);
    drawText(cv, v + '%', x + w - 8, ry, 9.4, v < 70 ? RED : INK, { bold: true, align: 'right' });
  });
  return y + h;
}

function sportBox(cv: Canvas, x: number, y: number, w: number): number {
  const items = [
    'Hadjar: maiden F1 pole — BBC',
    'Sindarov leads Gukesh — Guardian',
    'Chelsea 3-0 Liverpool — Sky',
    'Pretorius: 3-format record — Al Jazeera',
  ];
  let contentH = 0;
  for (const it of items) contentH += wrapText('· ' + it, 9.6, w - 16).length * 12 + 2;
  const h = 26 + contentH;
  cv.rect(x, y, w, h, hex('#f3e9e2'));
  cv.polyline([x, y, x + w, y, x + w, y + h, x, y + h], 1.6, INK, 1, true);
  drawText(cv, 'SPORT', x + 8, y + 6, 11, PLUM, { bold: true, track: 1.6 });
  let yy = y + 23;
  for (const it of items) {
    yy = drawWrapped(cv, '· ' + it, x + 8, yy, 9.6, w - 16, INK, { lineH: 12 });
    yy += 2;
  }
  return y + h;
}

function columns(cv: Canvas): void {
  const y = 488;
  const colW = 233, gap = 12;
  const x1 = 28, x2 = x1 + colW + gap, x3 = x2 + colW + gap, x4 = x3 + colW + gap;
  const asia = STORIES.filter(s => s.continent === 'ASIA' && s.n >= 4);
  const europe = STORIES.filter(s => s.continent === 'EUROPE');
  const africa = STORIES.filter(s => s.continent === 'AFRICA');
  const nam = STORIES.filter(s => s.continent === 'NORTH AMERICA');
  const sam = STORIES.filter(s => s.continent === 'SOUTH AMERICA');
  const oce = STORIES.filter(s => s.continent === 'OCEANIA');
  continentBlock(cv, 'ASIA', asia, x1, y, colW);
  let yy = continentBlock(cv, 'EUROPE', europe, x2, y, colW);
  marketsBox(cv, x2, yy + 4, colW);
  yy = continentBlock(cv, 'AFRICA', africa, x3, y, colW);
  yy = continentBlock(cv, 'SOUTH AMERICA', sam, x3, yy + 2, colW);
  continentBlock(cv, 'OCEANIA', oce, x3, yy + 2, colW);
  yy = continentBlock(cv, 'NORTH AMERICA', nam, x4, y, colW);
  yy = sportBox(cv, x4, yy + 4, colW);
  chokepointsBox(cv, x4, yy + 6, colW);
  // column rules
  for (const rx of [x2 - gap / 2, x3 - gap / 2, x4 - gap / 2]) {
    cv.line(rx, y, rx, 950, 1, RULE);
  }
}

function footer(cv: Canvas): void {
  hrule(cv, 28, 956, SIZE - 56, INK, 1.6);
  drawText(cv, 'ALSO TODAY', 28, 962, 11.5, RED, { bold: true, track: 1.4 });
  drawWrapped(cv,
    'Bolton jailed 6 months · Waltz press secretary · Havana leaflets · Lagarde leads WEF · 3,302 billionaires (UBS) · Mars glaciers found · Shiveluch erupts · Sei whale upgraded · Girl dies in Channel · Putin skips G20 · Holiday pardoned · GTA VI soundtrack No.1',
    118, 962, 10.3, SIZE - 28 - 118, INK, { lineH: 13.5 });
  drawWrapped(cv,
    "Editor's note: every story happened or was first reported on Saturday 5 December 2026. Figures are as reported that day; where a claim could not be independently confirmed it is marked 'claim' and ringed on the map. Sources are named beside each story; numbers 1-32 match the map pins and the repository README.",
    28, 993, 9.6, SIZE - 56, GREY, { lineH: 12.5 });
}

function grain(cv: Canvas): void {
  const rnd = mulberry32(20261205);
  for (let i = 0; i < 26000; i++) {
    const x = Math.floor(rnd() * W), y = Math.floor(rnd() * W);
    const v = rnd();
    const idx = (y * W + x) * 3;
    const d = (v - 0.5) * 9;
    cv.px[idx] += d; cv.px[idx + 1] += d; cv.px[idx + 2] += d;
  }
}

function render(): Buffer {
  const cv = new Canvas();
  cv.fill(PAPER);
  masthead(cv);
  lead(cv);
  worldMap(cv, 28, 362, 648, 120);
  numbersRail(cv, 692, 362, 304, 120);
  columns(cv);
  footer(cv);
  grain(cv);
  return encodePNG(downsample(cv));
}

const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'entry.png'), render());
console.log('wrote entry.png');

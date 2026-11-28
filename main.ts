// news-image-20261128 entry: "The World in One Day" — a front-page poster of
// Saturday 28 November 2026 world news, drawn pixel by pixel with the Node
// standard library only (no network, no dependencies, deterministic output).
//
// Run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// The grader runs it twice with no network; both runs write identical bytes.

import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

// ---------------------------------------------------------------- canvas ---

const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H * 3); // RGB

type RGB = [number, number, number];

function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
}

function fillAll(c: RGB): void {
  for (let i = 0; i < W * H; i++) { px[i * 3] = c[0]; px[i * 3 + 1] = c[1]; px[i * 3 + 2] = c[2]; }
}

function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) setPx(xx, yy, c);
}

function frame(x: number, y: number, w: number, h: number, t: number, c: RGB): void {
  rect(x, y, w, t, c); rect(x, y + h - t, w, t, c);
  rect(x, y, t, h, c); rect(x + w - t, y, t, h, c);
}

function rrect(x: number, y: number, w: number, h: number, r: number, c: RGB): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      const dx = Math.min(xx - x, x + w - 1 - xx);
      const dy = Math.min(yy - y, y + h - 1 - yy);
      if (dx < r && dy < r) {
        const cx = r - dx, cy = r - dy;
        if (cx * cx + cy * cy > r * r) continue;
      }
      setPx(xx, yy, c);
    }
  }
}

function circle(cx: number, cy: number, r: number, c: RGB): void {
  for (let yy = cy - r; yy <= cy + r; yy++)
    for (let xx = cx - r; xx <= cx + r; xx++)
      if ((xx - cx) * (xx - cx) + (yy - cy) * (yy - cy) <= r * r) setPx(xx, yy, c);
}

function ring(cx: number, cy: number, r: number, t: number, c: RGB): void {
  for (let yy = cy - r; yy <= cy + r; yy++)
    for (let xx = cx - r; xx <= cx + r; xx++) {
      const d = Math.sqrt((xx - cx) * (xx - cx) + (yy - cy) * (yy - cy));
      if (d <= r && d > r - t) setPx(xx, yy, c);
    }
}

function line(x0: number, y0: number, x1: number, y1: number, t: number, c: RGB): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / steps);
    const y = Math.round(y0 + ((y1 - y0) * i) / steps);
    circle(x, y, Math.floor(t / 2), c);
  }
}

function tri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB): void {
  const minY = Math.min(y0, y1, y2), maxY = Math.max(y0, y1, y2);
  const edge = (ax: number, ay: number, bx: number, by: number, y: number): number =>
    by === ay ? ax : ax + ((bx - ax) * (y - ay)) / (by - ay);
  for (let y = minY; y <= maxY; y++) {
    const xs: number[] = [];
    if (y >= Math.min(y0, y1) && y <= Math.max(y0, y1)) xs.push(edge(x0, y0, x1, y1, y));
    if (y >= Math.min(y1, y2) && y <= Math.max(y1, y2)) xs.push(edge(x1, y1, x2, y2, y));
    if (y >= Math.min(y2, y0) && y <= Math.max(y2, y0)) xs.push(edge(x2, y2, x0, y0, y));
    if (xs.length >= 2) {
      const lo = Math.round(Math.min(...xs)), hi = Math.round(Math.max(...xs));
      for (let x = lo; x <= hi; x++) setPx(x, y, c);
    }
  }
}

function ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB): void {
  for (let yy = cy - ry; yy <= cy + ry; yy++)
    for (let xx = cx - rx; xx <= cx + rx; xx++)
      if (((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 <= 1) setPx(xx, yy, c);
}

// ------------------------------------------------------------- PNG write ---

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
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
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

function encodePng(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    Buffer.from(px.buffer, y * W * 3, W * 3).copy(raw, y * (1 + W * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------------ font ---
// A hand-drawn 5x7 bitmap font: each glyph is 7 rows of 5 pixels.

const GLYPHS: Record<string, string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.####', '#....', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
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
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '#####'],
  '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  '3': ['#####', '...#.', '..#..', '...#.', '....#', '#...#', '.###.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '..#..', '..#..', '..#..'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.##..', '.##..'],
  ',': ['.....', '.....', '.....', '.....', '.##..', '.##..', '.#...'],
  ':': ['.....', '.##..', '.##..', '.....', '.##..', '.##..', '.....'],
  ';': ['.....', '.##..', '.##..', '.....', '.##..', '.##..', '.#...'],
  "'": ['..#..', '..#..', '.#...', '.....', '.....', '.....', '.....'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '%': ['##..#', '##.#.', '...#.', '..#..', '.#...', '.#.#.', '#..##'],
  '/': ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'],
  '(': ['...#.', '..#..', '.#...', '.#...', '.#...', '..#..', '...#.'],
  ')': ['.#...', '..#..', '...#.', '...#.', '...#.', '..#..', '.#...'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
  '$': ['..#..', '.####', '#.#..', '.###.', '..#.#', '####.', '..#..'],
  '&': ['.#...', '#.#..', '#.#..', '.#...', '#.#.#', '#..#.', '.##.#'],
  '•': ['.....', '.....', '.....', '.##..', '.##..', '.....', '.....'],
};

function glyph(ch: string): string[] {
  const up = ch.toUpperCase();
  return GLYPHS[up] ?? GLYPHS[' '];
}

function textWidth(text: string, scale: number): number {
  return text.length === 0 ? 0 : text.length * 6 * scale - scale;
}

function drawText(x: number, y: number, text: string, scale: number, c: RGB): void {
  let cx = x;
  for (const ch of text) {
    const g = glyph(ch);
    for (let r = 0; r < 7; r++)
      for (let col = 0; col < 5; col++)
        if (g[r]![col] === '#') rect(cx + col * scale, y + r * scale, scale, scale, c);
    cx += 6 * scale;
  }
}

function drawTextCentered(cx: number, y: number, text: string, scale: number, c: RGB): void {
  drawText(Math.round(cx - textWidth(text, scale) / 2), y, text, scale, c);
}

function wrap(text: string, scale: number, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur === '' ? w : cur + ' ' + w;
    if (textWidth(next, scale) <= maxWidth || cur === '') cur = next;
    else { lines.push(cur); cur = w; }
  }
  if (cur !== '') lines.push(cur);
  return lines;
}

function drawWrapped(x: number, y: number, text: string, scale: number, maxWidth: number, c: RGB, maxLines: number): number {
  const lines = wrap(text, scale, maxWidth).slice(0, maxLines);
  lines.forEach((ln, i) => drawText(x, y + i * 9 * scale, ln, scale, c));
  return y + lines.length * 9 * scale;
}

// --------------------------------------------------------------- palette ---

const PAPER: RGB = [246, 241, 227];
const INK: RGB = [27, 42, 74];
const NAVY: RGB = [20, 33, 61];
const WHITE: RGB = [255, 255, 255];
const RED: RGB = [192, 57, 43];
const GOLD: RGB = [232, 179, 60];
const TEAL: RGB = [31, 122, 109];
const SKY: RGB = [52, 120, 198];
const ORANGE: RGB = [230, 126, 34];
const MUTED: RGB = [74, 85, 104];
const LINE: RGB = [201, 193, 174];

// ----------------------------------------------------------------- icons ---

function iconGlobe(cx: number, cy: number, r: number, c: RGB, bg: RGB): void {
  for (let yy = cy - r; yy <= cy + r; yy++) {
    for (let xx = cx - r; xx <= cx + r; xx++) {
      const dx = xx - cx, dy = yy - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 > r * r) continue;
      const onMeridian = Math.abs(dx) <= Math.max(2, Math.floor(r * 0.08)) ||
        Math.abs(Math.abs(dx) - Math.floor(r * 0.52)) <= 2;
      const onParallel = Math.abs(dy) <= 2 ||
        Math.abs(Math.abs(dy) - Math.floor(r * 0.52)) <= 2;
      const onRim = d2 > (r - 4) * (r - 4);
      setPx(xx, yy, onRim || onMeridian || onParallel ? bg : c);
    }
  }
}

function iconFlame(cx: number, cy: number, s: number): void {
  // teardrop flame: narrow tip, wide base; outer orange, inner gold, pale core
  for (let yy = -s; yy <= s; yy++) {
    const t = (yy + s) / (2 * s); // 0 top .. 1 bottom
    const half = Math.floor(s * 0.6 * Math.pow(Math.sin(Math.PI * (0.06 + 0.6 * t)), 1.2));
    const sway = Math.floor(s * 0.16 * Math.sin(t * 2.6) * (1 - t));
    for (let xx = -half; xx <= half; xx++) setPx(cx + sway + xx, cy + yy, ORANGE);
  }
  for (let yy = -Math.floor(s * 0.4); yy <= s; yy++) {
    const t = (yy + s * 0.4) / (s * 1.4);
    const half = Math.floor(s * 0.34 * Math.pow(Math.sin(Math.PI * (0.08 + 0.58 * t)), 1.2));
    for (let xx = -half; xx <= half; xx++) setPx(cx + xx, cy + yy, GOLD);
  }
  circle(cx, cy + Math.floor(s * 0.62), Math.floor(s * 0.15), [255, 240, 190]);
}

function iconSchool(x: number, y: number, w: number, h: number): void {
  const roofH = Math.floor(h * 0.34);
  tri(x - 6, y + roofH, x + w + 6, y + roofH, x + Math.floor(w / 2), y, RED);
  rect(x, y + roofH, w, h - roofH, [250, 246, 235]);
  frame(x, y + roofH, w, h - roofH, 3, INK);
  // flag pole
  rect(x + Math.floor(w / 2) - 2, y - 26, 4, 28, INK);
  tri(x + Math.floor(w / 2) + 2, y - 26, x + Math.floor(w / 2) + 2, y - 12, x + Math.floor(w / 2) + 26, y - 19, GOLD);
  // door + windows
  rect(x + Math.floor(w / 2) - 12, y + h - 44, 24, 44, INK);
  rect(x + 14, y + roofH + 16, 26, 26, SKY);
  rect(x + w - 40, y + roofH + 16, 26, 26, SKY);
}

function iconDrone(cx: number, cy: number, s: number, c: RGB): void {
  const arm = Math.floor(s * 0.72);
  line(cx - arm, cy - arm, cx + arm, cy + arm, 7, c);
  line(cx - arm, cy + arm, cx + arm, cy - arm, 7, c);
  for (const [dx, dy] of [[-arm, -arm], [arm, -arm], [-arm, arm], [arm, arm]] as const) {
    ring(cx + dx, cy + dy, Math.floor(s * 0.3), 5, c);
    circle(cx + dx, cy + dy, 4, c);
  }
  rrect(cx - Math.floor(s * 0.34), cy - Math.floor(s * 0.22), Math.floor(s * 0.68), Math.floor(s * 0.44), 6, c);
  circle(cx, cy + Math.floor(s * 0.34), 6, RED);
}

function iconCross(cx: number, cy: number, s: number): void {
  ring(cx, cy, s, 6, RED);
  rect(cx - Math.floor(s * 0.18), cy - Math.floor(s * 0.55), Math.floor(s * 0.36), Math.floor(s * 1.1), RED);
  rect(cx - Math.floor(s * 0.55), cy - Math.floor(s * 0.18), Math.floor(s * 1.1), Math.floor(s * 0.36), RED);
}

function iconBallot(x: number, y: number, w: number, h: number, c: RGB): void {
  // paper
  rect(x + Math.floor(w * 0.3), y, Math.floor(w * 0.4), Math.floor(h * 0.42), WHITE);
  frame(x + Math.floor(w * 0.3), y, Math.floor(w * 0.4), Math.floor(h * 0.42), 3, c);
  line(x + Math.floor(w * 0.38), y + Math.floor(h * 0.18), x + Math.floor(w * 0.47), y + Math.floor(h * 0.3), 5, TEAL);
  line(x + Math.floor(w * 0.47), y + Math.floor(h * 0.3), x + Math.floor(w * 0.62), y + Math.floor(h * 0.08), 5, TEAL);
  // box
  rrect(x, y + Math.floor(h * 0.4), w, Math.floor(h * 0.6), 5, c);
  rect(x + Math.floor(w * 0.24), y + Math.floor(h * 0.47), Math.floor(w * 0.52), 6, NAVY);
}

function iconCheck(cx: number, cy: number, s: number, c: RGB): void {
  ring(cx, cy, s, 7, c);
  line(cx - Math.floor(s * 0.45), cy + Math.floor(s * 0.05), cx - Math.floor(s * 0.12), cy + Math.floor(s * 0.42), 9, c);
  line(cx - Math.floor(s * 0.12), cy + Math.floor(s * 0.42), cx + Math.floor(s * 0.5), cy - Math.floor(s * 0.4), 9, c);
}

function iconColumns(x: number, y: number, w: number, h: number, c: RGB): void {
  tri(x - 4, y + Math.floor(h * 0.22), x + w + 4, y + Math.floor(h * 0.22), x + Math.floor(w / 2), y, c);
  rect(x, y + Math.floor(h * 0.26), w, 7, c);
  const cw = Math.floor(w * 0.11);
  for (let i = 0; i < 4; i++) rect(x + 6 + i * Math.floor((w - 12 - cw) / 3), y + Math.floor(h * 0.38), cw, Math.floor(h * 0.44), c);
  rect(x, y + Math.floor(h * 0.86), w, 7, c);
  rect(x - 4, y + Math.floor(h * 0.94), w + 8, 6, c);
}

function iconScales(cx: number, cy: number, s: number, c: RGB): void {
  rect(cx - 3, cy - s, 6, Math.floor(s * 1.7), c);
  circle(cx, cy - s, 7, c);
  rect(cx - s, cy - Math.floor(s * 0.72), 2 * s, 6, c);
  for (const side of [-1, 1] as const) {
    const px2 = cx + side * Math.floor(s * 0.82);
    line(px2, cy - Math.floor(s * 0.72), px2 - Math.floor(s * 0.3), cy + Math.floor(s * 0.1), 4, c);
    line(px2, cy - Math.floor(s * 0.72), px2 + Math.floor(s * 0.3), cy + Math.floor(s * 0.1), 4, c);
    ellipse(px2, cy + Math.floor(s * 0.14), Math.floor(s * 0.32), Math.floor(s * 0.12), c);
  }
  rect(cx - Math.floor(s * 0.4), cy + Math.floor(s * 0.7), Math.floor(s * 0.8), 7, c);
}

function iconChart(x: number, y: number, w: number, h: number, c: RGB): void {
  line(x, y + h, x + w, y + h, 5, INK);
  line(x, y + h, x, y, 5, INK);
  const pts: Array<[number, number]> = [
    [x + 8, y + Math.floor(h * 0.78)],
    [x + Math.floor(w * 0.34), y + Math.floor(h * 0.6)],
    [x + Math.floor(w * 0.55), y + Math.floor(h * 0.68)],
    [x + Math.floor(w * 0.82), y + Math.floor(h * 0.3)],
    [x + w - 6, y + Math.floor(h * 0.12)],
  ];
  for (let i = 0; i < pts.length - 1; i++) line(pts[i]![0], pts[i]![1], pts[i + 1]![0], pts[i + 1]![1], 6, c);
  tri(x + w - 22, y + Math.floor(h * 0.1), x + w - 2, y + Math.floor(h * 0.02), x + w - 8, y + Math.floor(h * 0.3), c);
}

function iconBall(cx: number, cy: number, r: number): void {
  circle(cx, cy, r, WHITE);
  ring(cx, cy, r, 4, INK);
  circle(cx, cy, Math.floor(r * 0.34), INK);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
    circle(cx + Math.round(Math.cos(a) * r * 0.72), cy + Math.round(Math.sin(a) * r * 0.72), Math.floor(r * 0.2), INK);
  }
}

// ---------------------------------------------------------------- layout ---

function tagChip(x: number, y: number, text: string, bg: RGB): number {
  const w = textWidth(text, 3) + 22;
  rrect(x, y, w, 30, 6, bg);
  drawText(x + 11, y + 5, text, 3, WHITE);
  return x + w;
}

interface Story {
  tag: string;
  tagColor: RGB;
  headline: string;
  sub: string;
  icon: (x: number, y: number) => void;
}

function storyCard(x: number, y: number, w: number, h: number, s: Story): void {
  rrect(x, y, w, h, 10, WHITE);
  frame(x, y, w, h, 2, LINE);
  rect(x, y + 10, 8, h - 20, s.tagColor);
  tagChip(x + 20, y + 8, s.tag, s.tagColor);
  s.icon(x + w - 88, y + 40);
  const hy = drawWrapped(x + 20, y + 42, s.headline, 4, w - 130, INK, 2);
  drawWrapped(x + 20, hy + 4, s.sub, 3, w - 40, MUTED, 2);
}

function build(): void {
  fillAll(PAPER);
  frame(10, 10, W - 20, H - 20, 3, INK);
  frame(18, 18, W - 36, H - 36, 1, INK);

  // ---- masthead ----
  rect(32, 32, W - 64, 108, NAVY);
  iconGlobe(100, 86, 38, GOLD, NAVY);
  drawText(160, 48, 'THE WORLD IN ONE DAY', 6, WHITE);
  drawText(162, 100, 'SATURDAY 28 NOVEMBER 2026', 4, GOLD);

  // ---- lead story ----
  const leadY = 152, leadH = 244;
  rrect(32, leadY, W - 64, leadH, 10, WHITE);
  frame(32, leadY, W - 64, leadH, 2, LINE);
  rect(32, leadY, W - 64, 10, RED);
  tagChip(56, leadY + 16, 'AFGHANISTAN - DISASTER', RED);
  const leadHeadEnd = drawWrapped(56, leadY + 58, 'BLAST BESIDE SCHOOL KILLS 10 STUDENTS', 5, 620, INK, 2);
  drawWrapped(56, leadHeadEnd + 8,
    'Depot blast beside a school in Asadabad, Kunar, wounded about 110 people, officials said.',
    3, 620, MUTED, 3);
  // lead illustration: schoolhouse with flames
  iconSchool(748, leadY + 76, 190, 140);
  iconFlame(728, leadY + 120, 40);
  iconFlame(962, leadY + 132, 30);

  // ---- story grid ----
  const stories: Story[] = [
    {
      tag: 'UKRAINE - WAR', tagColor: SKY,
      headline: 'RUSSIA: 1,246 DRONES DOWN',
      sub: 'Nine killed in Ukraine, Kyiv says.',
      icon: (x, y) => iconDrone(x + 40, y + 40, 34, SKY),
    },
    {
      tag: 'GAZA - CONFLICT', tagColor: RED,
      headline: 'STRIKE KILLS TWO AID MEDICS',
      sub: 'MSF: two staff killed at Gaza City clinic.',
      icon: (x, y) => iconCross(x + 40, y + 40, 32),
    },
    {
      tag: 'TAIWAN - ELECTION', tagColor: TEAL,
      headline: 'VOTERS ELECT LOCAL LEADERS',
      sub: 'KMT holds Taipei; China flies 33 warplanes.',
      icon: (x, y) => iconBallot(x + 8, y + 6, 64, 70, TEAL),
    },
    {
      tag: 'AUSTRALIA - ELECTION', tagColor: ORANGE,
      headline: 'CONSERVATIVES WIN VICTORIA',
      sub: 'Landslide ends 12 years of Labor rule.',
      icon: (x, y) => iconCheck(x + 40, y + 40, 32, ORANGE),
    },
    {
      tag: 'SPAIN - ELECTION', tagColor: [146, 64, 160],
      headline: 'SNAP VOTE SET FOR SUNDAY',
      sub: "People's Party leads final polls.",
      icon: (x, y) => iconColumns(x + 6, y + 8, 68, 64, [146, 64, 160]),
    },
    {
      tag: 'KENYA - JUSTICE', tagColor: [94, 124, 50],
      headline: 'CULT CHIEF GUILTY OF 123',
      sub: 'Followers starved to death in Shakahola.',
      icon: (x, y) => iconScales(x + 40, y + 42, 34, [94, 124, 50]),
    },
  ];
  const colW = 468, rowH = 168, gapX = 24, gapY = 10;
  const gridY = leadY + leadH + 12;
  stories.forEach((s, i) => {
    const x = 32 + (i % 2) * (colW + gapX);
    const y = gridY + Math.floor(i / 2) * (rowH + gapY);
    storyCard(x, y, colW, rowH, s);
  });

  // ---- ticker band ----
  const tickY = gridY + 3 * rowH + 2 * gapY + 10;
  rect(32, tickY, W - 64, 60, NAVY);
  rect(32, tickY, 8, 60, GOLD);
  iconChart(52, tickY + 10, 52, 40, GOLD);
  drawText(120, tickY + 6, 'MARKETS: S&P +1.6%  NASDAQ +2.3%  GOLD $3,668', 3, WHITE);
  iconBall(132, tickY + 43, 11);
  drawText(152, tickY + 33, 'SPORT: BRENTFORD 4-0 MAN UTD', 3, GOLD);
}

build();

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'entry.png'), encodePng());
console.log('wrote entry.png');

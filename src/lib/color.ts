/**
 * Dot plates generated on dichromat confusion lines.
 * Figure and ground differ only along the direction that a protanope / deuteranope cannot see
 * (null vectors of the Viénot-Brettel-Mollon 1999 RGB→LMS matrix), with random brightness per dot.
 */
import { numberShape } from './digits.ts';

export type Axis = 'protan' | 'deutan' | 'demo';
export type RGB = [number, number, number];
export interface Plate { id: number; axis: Axis; strength: number; number: string; seed: number }
/** `linear` is the dot's colour in linear light; `figure` tells whether it belongs to the number. */
export interface Dot { figure: boolean; linear: RGB; r: number; x: number; y: number }

const NULL: Record<'protan' | 'deutan', RGB> = {
  protan: [0.0809444479, -0.0102485335, -0.000365296938],
  deutan: [-0.130504409, 0.0540193266, -0.00412161469],
};
const BASE: RGB = [0.27, 0.23, 0.09];
/** Half-difference of the red channel (linear light) at strength 1. */
const RED_SHIFT = 0.17;

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function plateColors(axis: Axis, strength: number): { fig: RGB; bg: RGB } {
  if (axis === 'demo') return { fig: [0.62, 0.22, 0.03], bg: [0.12, 0.17, 0.2] };
  const n = NULL[axis], k = (RED_SHIFT * strength) / n[0];
  const mix = (s: number) => BASE.map((b, i) => b + s * k * n[i]) as RGB;
  return { fig: mix(1), bg: mix(-1) };
}

const enc = (v: number) => {
  const c = Math.min(1, Math.max(0, v));
  return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055));
};
export const css = (c: RGB) => `rgb(${c.map(enc).join(',')})`;

/** Non-overlapping dots in a unit disc of radius 200. */
export function makeDots(plate: Plate, inFigure = numberShape(plate.number)): Dot[] {
  const rand = rng(plate.seed), dots: Dot[] = [];
  const { fig, bg } = plateColors(plate.axis, plate.strength);
  const cell = 24, grid = new Map<string, Dot[]>();
  for (const [r, tries] of [[9, 220], [7, 900], [5, 5000], [3.4, 12000]] as const) {
    for (let i = 0; i < tries; i++) {
      const a = rand() * 2 * Math.PI, d = Math.sqrt(rand()) * (196 - r);
      const x = Math.cos(a) * d, y = Math.sin(a) * d, gx = Math.floor(x / cell), gy = Math.floor(y / cell);
      let free = true;
      for (let ix = gx - 1; free && ix <= gx + 1; ix++) for (let iy = gy - 1; free && iy <= gy + 1; iy++)
        for (const o of grid.get(`${ix},${iy}`) ?? []) if (Math.hypot(o.x - x, o.y - y) < o.r + r + 1) { free = false; break; }
      if (!free) continue;
      const figure = inFigure(x, y), lum = plate.axis === 'demo' ? 0.9 + rand() * 0.2 : 0.6 + rand() * 0.8;
      const linear = (figure ? fig : bg).map((c) => c * lum) as RGB;
      const dot: Dot = { figure, linear, r, x, y };
      dots.push(dot);
      const key = `${gx},${gy}`;
      grid.set(key, [...(grid.get(key) ?? []), dot]);
    }
  }
  return dots;
}

export function makePlates(seed: number): Plate[] {
  const rand = rng(seed), used = new Set<string>();
  const num = () => {
    for (;;) {
      const s = `${2 + Math.floor(rand() * 8)}${2 + Math.floor(rand() * 8)}`;
      if (s[0] !== s[1] && !used.has(s)) { used.add(s); return s; }
    }
  };
  const rest: [Axis, number][] = [['protan', 1], ['deutan', 1], ['protan', 0.75], ['deutan', 0.75], ['protan', 1], ['deutan', 1], ['protan', 0.65], ['deutan', 0.65]];
  for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  return ([['demo', 1], ...rest] as [Axis, number][]).map(([axis, strength], id) => ({ id, axis, strength, number: num(), seed: Math.floor(rand() * 2 ** 31) }));
}

export type ColorVerdict = 'invalid' | 'clear' | 'refer';
export function colorVerdict(plates: Plate[], answers: string[]): { verdict: ColorVerdict; correct: number; total: number } {
  const ok = plates.map((p, i) => answers[i] === p.number);
  const correct = ok.slice(1).filter(Boolean).length, total = plates.length - 1;
  return { correct, total, verdict: !ok[0] ? 'invalid' : correct >= total - 1 ? 'clear' : 'refer' };
}

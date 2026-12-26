/**
 * Digits 2-9 described as pen strokes, so a plate can tell whether a dot lies on its number
 * without a font or a canvas. Units are those of the plate (disc of radius 200), y grows downwards.
 */
type P = readonly [number, number];
/** Half the pen width, distance between digits, and a stretch that keeps the loops of 6, 8 and 9 open. */
const PEN = 16.5, ADVANCE = 142, WIDER = 1.1, TALLER = 1.04;

const curve = (cx: number, cy: number, rx: number, ry: number, from: number, to: number): P[] => {
  const steps = Math.ceil((to - from) / 10), out: P[] = [];
  for (let k = 0; k <= steps; k++) {
    const a = ((from + ((to - from) * k) / steps) * Math.PI) / 180;
    out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  return out;
};
const six = [curve(0, 28, 42, 44, 0, 360), curve(34, 28, 76, 100, 180, 265)];
const STROKES: Record<string, P[][]> = {
  2: [[...curve(0, -32, 40, 40, 190, 385), [-40, 72], [43, 72]]],
  3: [[...curve(0, -36, 38, 36, 200, 450), ...curve(0, 36, 42, 36, 270, 520)]],
  4: [[[20, 72], [20, -72], [-44, 30], [46, 30]]],
  5: [[[36, -72], [-30, -72], ...curve(0, 24, 42, 48, 225, 510)]],
  6: six,
  7: [[[-42, -72], [42, -72], [-14, 72]]],
  8: [curve(0, -36, 35, 36, 0, 360), curve(0, 36, 42, 36, 0, 360)],
  9: six.map((s) => s.map(([x, y]): P => [-x, -y])),
};

function distanceToSegment(x: number, y: number, [ax, ay]: P, [bx, by]: P) {
  const dx = bx - ax, dy = by - ay, along = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1);
  const t = Math.min(1, Math.max(0, along));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

/** Returns a test for "is this point on the number", with the number centred on the plate. */
export function numberShape(text: string) {
  const glyphs = [...text].map((d, i) => ({ strokes: STROKES[d].map((s) => s.map(([x, y]): P => [x * WIDER, y * TALLER])), left: (i - (text.length - 1) / 2) * ADVANCE }));
  return (x: number, y: number) => glyphs.some(({ strokes, left }) =>
    strokes.some((s) => s.some((p, i) => i > 0 && distanceToSegment(x - left, y, s[i - 1], p) <= PEN)));
}

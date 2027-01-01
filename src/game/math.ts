export type Vec = { x: number; y: number };

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function wrap(v: number, max: number): number {
  if (v < 0) return v + max;
  if (v >= max) return v - max;
  return v;
}

export function wrapPos(p: Vec, w: number, h: number): void {
  p.x = wrap(p.x, w);
  p.y = wrap(p.y, h);
}

export function len(v: Vec): number {
  return Math.hypot(v.x, v.y);
}

export function normalize(v: Vec): Vec {
  const l = len(v);
  if (l < 1e-8) return { x: 0, y: 0 };
  return { x: v.x / l, y: v.y / l };
}

export function dist(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Shortest wrapped delta from b → a on a toroidal field. */
export function wrappedDelta(a: Vec, b: Vec, w: number, h: number): Vec {
  let dx = a.x - b.x;
  let dy = a.y - b.y;
  if (dx > w / 2) dx -= w;
  if (dx < -w / 2) dx += w;
  if (dy > h / 2) dy -= h;
  if (dy < -h / 2) dy += h;
  return { x: dx, y: dy };
}

/** Shortest wrapped distance on a toroidal field. */
export function wrappedDist(a: Vec, b: Vec, w: number, h: number): number {
  const d = wrappedDelta(a, b, w, h);
  return Math.hypot(d.x, d.y);
}

export function angleDiff(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function randRange(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

export function randSign(): number {
  return Math.random() < 0.5 ? -1 : 1;
}

export function chance(p: number): boolean {
  return Math.random() < p;
}

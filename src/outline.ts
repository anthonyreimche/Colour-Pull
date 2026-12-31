// The circle's outline: a circle, bulged and dented at the anchors, and nowhere
// else, so it says what the hand did and nothing more.

import type { Anchor } from "./anchors";
import { clampWeight } from "./anchors";
import { RAD, turn, wrap, type Vec2 } from "./oklab";

/** The circle's radius and how far an anchor goes from it, in the drawing's
 *  own units, and half the drawing. */
export const REST = 70;
export const SPAN = 48;
export const HALF_SIZE = 127.5;
/** Points round the outline. */
export const POINTS = 180;
/** How wide a bulge is, in degrees. */
const BULGE = 32;
/** Nearer the middle than this a hand gives no hue. */
const MIDDLE = 14;

const bell = (d: number): number => Math.exp(-((wrap(d) / BULGE) ** 2));

/** Weights round the circle, from hue 0: the outline as a list of POINTS. */
export type Outline = readonly number[];

export function outlineOf(anchors: readonly Anchor[]): Outline {
  const firm = anchors.filter((a) => a.grip === 1);
  let line = through(firm);
  for (const a of anchors) {
    if (a.grip <= 0 || a.grip >= 1) continue;
    const to = through([...firm, a]);
    line = line.map((v, i) => v + (to[i] - v) * a.grip);
  }
  return line;
}

/** Through every anchor whatever its neighbours do: with plain bulges added up,
 *  one anchor's pull would lift the next off the hand. */
function through(anchors: readonly Anchor[]): number[] {
  const sizes = solve(
    anchors.map((a, i) => anchors.map((b, k) => bell(a.hue - b.hue) + (i === k ? 0.002 : 0))),
    anchors.map((a) => a.weight),
  );
  return Array.from({ length: POINTS }, (_, i) =>
    clampWeight(sizes.reduce((sum, v, k) => sum + v * bell((i * 360) / POINTS - anchors[k].hue), 0)),
  );
}

/** Gauss-Jordan elimination. */
function solve(matrix: readonly (readonly number[])[], values: readonly number[]): number[] {
  const n = values.length;
  const rows = matrix.map((row, i) => [...row, values[i]]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let k = i + 1; k < n; k++) if (Math.abs(rows[k][i]) > Math.abs(rows[p][i])) p = k;
    [rows[i], rows[p]] = [rows[p], rows[i]];
    for (let k = 0; k < n; k++) {
      if (k === i) continue;
      const f = rows[k][i] / rows[i][i];
      for (let c = i; c <= n; c++) rows[k][c] -= f * rows[i][c];
    }
  }
  return rows.map((row, i) => row[n] / row[i]);
}

/** The outline's weight at a hue. */
export function weightAt(line: Outline, hue: number): number {
  const x = (turn(hue) / 360) * line.length;
  const i = Math.floor(x) % line.length;
  return line[i] + (x - Math.floor(x)) * (line[(i + 1) % line.length] - line[i]);
}

/** A hue and a weight as a point from the middle, and back. */
export function pointOf(hue: number, weight: number): Vec2 {
  const r = REST + SPAN * weight;
  return [r * Math.cos(hue * RAD), r * Math.sin(hue * RAD)];
}
export function placeAt([x, y]: Vec2, hue: number): { hue: number; weight: number } {
  const far = Math.hypot(x, y);
  return { hue: far > MIDDLE ? turn(Math.atan2(y, x) / RAD) : hue, weight: clampWeight((far - REST) / SPAN) };
}

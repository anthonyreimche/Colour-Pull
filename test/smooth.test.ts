// The promise the tool stands on: near colours end near each other, brightness
// counted in, for any anchors, and a small move of the hand is a small move of
// the photo. The limits are the ones the trial was approved with.

import { describe, expect, it } from "vitest";
import type { Anchor } from "../src/anchors";
import { changeColour, changeOf, readChange } from "../src/change";
import { lit } from "../src/light";
import { fromLab, toLab, unit, wrap, type Vec3 } from "../src/oklab";

function seeded(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
function randomSets(count: number, seed: number): Anchor[][] {
  const rnd = seeded(seed);
  return Array.from({ length: count }, () => {
    const set: Anchor[] = [];
    const size = 1 + Math.floor(rnd() * 6);
    for (let t = 0; set.length < size && t < 60; t++) {
      const hue = rnd() * 360;
      if (set.some((o) => Math.abs(wrap(o.hue - hue)) < 12)) continue;
      set.push({ home: rnd() < 0.6 ? hue : hue + rnd() * 160 - 80, hue, weight: rnd() * 2 - 1, grip: 1 });
    }
    return set;
  });
}
const mapOf = (anchors: Anchor[]) => {
  const change = changeOf(anchors);
  return ([L, a, b]: Vec3): Vec3 => {
    const strength = Math.hypot(a, b);
    const [x, y, by] = readChange(change, Math.atan2(b, a));
    return [lit(L, strength, by), strength * x, strength * y];
  };
};
const onScreen = (lab: Vec3) => Math.hypot(...toLab(...fromLab(lab)).map((v, i) => v - lab[i])) < 0.004;
const COLOURS = [0.3, 0.55, 0.75, 0.9, 0.96].flatMap((L) =>
  [0.02, 0.07, 0.13, 0.2, 0.28].flatMap((s) => Array.from({ length: 45 }, (_, i): Vec3 => [L, s * unit(i * 8)[0], s * unit(i * 8)[1]])),
).filter(onScreen);

/** The most a small step grows in any direction, and what a step in brightness
 *  alone is still worth. */
function steepness(map: (lab: Vec3) => Vec3): { most: number; least: number } {
  const e = 0.0015;
  let [most, least] = [0, 9];
  for (const p of COLOURS) {
    const o = map(p);
    const by = [0, 1, 2].map((k) => {
      const q: [number, number, number] = [...p];
      q[k] += e;
      return map(q).map((v, r) => (v - o[r]) / e);
    });
    let [v, n] = [[0.6, 0.6, 0.5], 1];
    for (let i = 0; i < 12; i++) {
      const w = [0, 1, 2].map((r) => by[0][r] * v[0] + by[1][r] * v[1] + by[2][r] * v[2]);
      v = by.map((c) => c[0] * w[0] + c[1] * w[1] + c[2] * w[2]);
      n = Math.hypot(...v);
      v = v.map((x) => x / n);
    }
    most = Math.max(most, Math.sqrt(n));
    least = Math.min(least, by[0][0]);
  }
  return { most, least };
}

describe("smoothness", () => {
  it.each([7, 19, 41])("keeps near colours near for random anchors (seed %i)", (seed) => {
    for (const set of randomSets(60, seed)) {
      const { most, least } = steepness(mapOf(set));
      expect(most, JSON.stringify(set)).toBeLessThan(2.08);
      expect(least, JSON.stringify(set)).toBeGreaterThan(0.5);
    }
  });

  it("moves the photo a little for a little of the hand", () => {
    const rnd = seeded(23);
    for (const set of randomSets(80, 5)) {
      const k = Math.floor(rnd() * set.length);
      const nudged = set.map((a, i) => (i !== k ? a : rnd() < 0.5 ? { ...a, hue: a.hue + 0.5 } : { ...a, weight: Math.max(-1, a.weight - 0.01) }));
      const [p, q] = [mapOf(set), mapOf(nudged)];
      for (const c of COLOURS.filter((_, i) => i % 5 === 0)) {
        const [m, n] = [p(c), q(c)];
        expect(Math.hypot(m[0] - n[0], m[1] - n[1], m[2] - n[2]), JSON.stringify(set)).toBeLessThan(0.02);
      }
    }
  });

  it("gives a colour brighter than the screen the same new hue, and keeps its headroom", () => {
    const change = changeOf([{ home: 0, hue: 0, weight: 1, grip: 1 }]);
    for (const seen of [[1.3, 1.25, 0.1], [0.4, 0.4, 1.5], [0.2, 1.4, 0.3]] as Vec3[]) {
      const [r, g, b] = changeColour(change, seen);
      expect(r, String(seen)).toBeGreaterThan(1.2);
      expect(Math.max(g, b) / r, String(seen)).toBeLessThan(0.75);
      expect(g).toBeCloseTo(changeColour(change, seen.map((v) => v * 0.99) as unknown as Vec3)[1], 1);
    }
    for (const v of [0.5, 1, 1.7]) expect(changeColour(change, [v, v, v])).toEqual([v, v, v].map((x) => expect.closeTo(x, 5)));
    const [p, q] = [changeColour(change, [1, 0.9, 0.2]), changeColour(change, [1.0001, 0.9, 0.2])];
    p.forEach((v, i) => expect(Math.abs(v - q[i])).toBeLessThan(1e-3));
  });

  it("leaves nothing of the old hue in a colour outside sRGB, and all of one that doesn't move", () => {
    const blue = changeOf([{ home: 235, hue: 235, weight: 1, grip: 1 }]);
    for (const seen of [[0.25, 0.1, -0.12], [0.9, 0.5, -0.3], [-0.2, 0.7, 0.1]] as Vec3[]) {
      const [r, g, b] = changeColour(blue, seen);
      expect(b, String(seen)).toBeGreaterThan(1.3 * Math.max(r, g));
      expect(Math.min(r, g, b)).toBeGreaterThan(-1e-3);
    }
    const kept: Vec3 = [-0.1, 0.2, 0.9];
    changeColour(changeOf([]), kept).forEach((v, i) => expect(v).toBeCloseTo(kept[i], 3));
  });

  it("leaves greys, and takes yellow to red without turning it pink", () => {
    const map = mapOf([{ home: 0, hue: 0, weight: 1, grip: 1 }]);
    for (const L of [0.1, 0.5, 0.9]) expect(map([L, 0, 0])).toEqual([L, 0, 0]);
    const [L] = map(toLab(1, 1, 0));
    expect(L).toBeLessThan(0.78);
    expect(map(toLab(1, 0, 0))[0]).toBeCloseTo(toLab(1, 0, 0)[0], 2);
  });
});

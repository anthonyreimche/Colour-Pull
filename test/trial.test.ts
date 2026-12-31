// The maths against the approved trial's own answers (test/reference/trial.json,
// written from the trial page's modules): the same anchors must move the same
// colours the same way and draw the same outline.

import { describe, expect, it } from "vitest";
import type { Anchor } from "../src/anchors";
import { changeColour, changeOf, readChange } from "../src/change";
import { lightOf } from "../src/light";
import { RAD, type Vec3 } from "../src/oklab";
import { outlineOf, weightAt } from "../src/outline";
import { carried, softened } from "../src/presence";
import { tableOf } from "../src/table";
import trial from "./reference/trial.json";

const sets = trial.sets as unknown as { anchors: Anchor[]; table: Vec3[]; line: number[]; has: number[]; colours: Vec3[] }[];
const far = (p: readonly number[], q: readonly number[]) => Math.hypot(...p.map((v, i) => v - q[i]));

describe("against the approved trial", () => {
  it("sends every hue where the trial sends it, colour and brightness", () => {
    for (const s of sets) {
      const table = tableOf(s.anchors);
      const light = lightOf(table, s.anchors);
      s.table.forEach((want, i) => expect(far([...table[i * 10], light[i * 10]], want), JSON.stringify(s.anchors)).toBeLessThan(1e-5));
    }
  });

  it("follows the full table with the short one the shader gets", () => {
    for (const s of sets) {
      const change = changeOf(s.anchors);
      s.table.forEach((want, i) => expect(far(readChange(change, i * 10 * RAD), want), JSON.stringify(s.anchors)).toBeLessThan(0.008));
    }
  });

  it("gives a pixel the trial's colour, to under two 8-bit levels", () => {
    for (const s of sets) {
      const change = changeOf(s.anchors);
      s.colours.forEach((want, i) => {
        const got = changeColour(change, trial.colours[i] as unknown as Vec3);
        expect(Math.max(...got.map((v, k) => Math.abs(v - want[k]))), `${trial.colours[i]} in ${JSON.stringify(s.anchors)}`).toBeLessThan(2 / 255);
      });
    }
  });

  it("draws the trial's outline", () => {
    for (const s of sets) {
      const line = outlineOf(s.anchors);
      s.line.forEach((want, i) => expect(Math.abs(weightAt(line, i * 15) - want)).toBeLessThan(0.01));
    }
  });

  it("finds the same hues left in the photo", () => {
    const had = Float32Array.from(trial.had);
    for (const s of sets) {
      const has = softened(carried(had, changeOf(s.anchors)));
      s.has.forEach((want, i) => expect(Math.abs(has[i * 9] - want)).toBeLessThan(0.06));
    }
  });
});

// The stage's contract with Safelight: what it declares, what it derives, and
// the habits of GLSL that have broken extensions before.

import { describe, expect, it } from "vitest";
import type { Anchor } from "../src/anchors";
import { anchorsPatch, BYPASS, KEY, readAnchors, STAGE_ID } from "../src/params";
import { derive, HELPERS, pullStage } from "../src/stage";

const red: Anchor = { home: 0, hue: 0, weight: 0.8, grip: 1 };
const values = (anchors: Anchor[]) => {
  const bag = anchorsPatch(anchors);
  return { count: (bag[KEY.count] as number | undefined) ?? 0, anchors: (bag[KEY.anchors] as number[] | undefined) ?? [] };
};

describe("stage", () => {
  it("keeps every list within the 64 a Safelight extension may send", () => {
    for (const u of pullStage.uniforms) if (u.length !== undefined) expect(u.length).toBeLessThanOrEqual(64);
  });

  it("derives a value of the right size for every derived uniform", () => {
    const got = derive(values([red]));
    for (const u of pullStage.uniforms.filter((x) => x.derived)) {
      const size = (u.length ?? 1) * (u.glslType === "vec3" ? 3 : 1);
      expect([got[u.key]].flat(), u.key).toHaveLength(size);
      expect([got[u.key]].flat().every((v) => Number.isFinite(v)), u.key).toBe(true);
    }
    expect(Object.keys(got).sort()).toEqual(pullStage.uniforms.filter((u) => u.derived).map((u) => u.key).sort());
  });

  it("is dormant until an anchor does something", () => {
    expect(derive(values([])).on).toBe(0);
    expect(derive(values([{ home: 40, hue: 40, weight: 0, grip: 1 }])).on).toBe(0);
    expect(derive(values([{ home: 40, hue: 40, weight: 0.6, grip: 0 }])).on).toBe(0);
    expect(derive(values([red])).on).toBe(1);
    expect(derive(values([{ home: 40, hue: 41, weight: 0, grip: 1 }])).on).toBe(1);
    expect(derive({ count: BYPASS[KEY.count] as number, anchors: values([red]).anchors }).on).toBe(0);
    expect(pullStage.dormantWhen).toEqual({ on: 0 });
  });

  it("reads back what it stores, and leaves out what isn't an anchor", () => {
    const set: Anchor[] = [red, { home: 200, hue: 235, weight: -1, grip: 0.5 }];
    expect(readAnchors(anchorsPatch(set))).toEqual(set);
    expect(readAnchors({})).toEqual([]);
    expect(readAnchors({ [KEY.count]: 2, [KEY.anchors]: [0, 0, 0.8, 1, null, 3, 1, 1] })).toEqual([red]);
    expect(readAnchors({ [KEY.count]: 99, [KEY.anchors]: [370, -10, 7, 3] })).toEqual([{ home: 10, hue: 350, weight: 1, grip: 1 }]);
    expect(readAnchors({ [KEY.count]: "3", [KEY.anchors]: "x" })).toEqual([]);
  });

  it("clears its keys when the last anchor goes", () => {
    expect(anchorsPatch([])).toEqual({ [KEY.count]: undefined, [KEY.anchors]: undefined });
    expect(KEY.count.startsWith(`${STAGE_ID}.`)).toBe(true);
  });

  it("keeps a zoomed-in view on the photo's own pixels", () => {
    expect(pullStage.windowSafe).toBe(true);
  });

  it("takes no texture reads: its cost is the same few sums for every pixel", () => {
    expect(`${pullStage.glsl}${HELPERS}`).not.toMatch(/texture|texelFetch|readPrev/);
    expect(pullStage.passes).toBeUndefined();
    expect(HELPERS.match(/\bfor\b/g)).toHaveLength(1);
  });

  it("holds functions only, none of them with a parameter or local named like a uniform", () => {
    const top = HELPERS.replace(/\/\/.*$/gm, "").replace(/\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}/g, "{}");
    expect(top.trim().split(/\}\s*/).filter(Boolean).every((s) => /^(vec3|bool|float) cp\w+\([^)]*\) \{$/.test(s.trim()))).toBe(true);
    const names = [...HELPERS.matchAll(/\b(?:float|int|vec[234]|bool) (\w+)/g)].map((m) => m[1]);
    for (const u of pullStage.uniforms) expect(names, u.key).not.toContain(u.key);
  });

  it("writes every number a float needs with a point", () => {
    expect(HELPERS).not.toMatch(/(?:float \w+ = |vec[234]\()-?\d+[,;)]/);
    expect(HELPERS).not.toMatch(/NaN|Infinity|undefined/);
  });
});

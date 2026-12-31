// The stage on the real renderer. Run with `npm run test:gpu` (test/gpu/run.cjs
// copies this file into a Safelight checkout and runs it in its headless
// Chromium on SwiftShader). What the other tests can't see:
//
//  • the stage compiles and links with the core's renaming of its names;
//  • without anchors the photo is the same to the bit;
//  • every pixel matches the reference in change.ts, colours brighter than the
//    screen included;
//  • in a mask, it changes what the mask covers and not a bit elsewhere.

import { describe, expect, it } from "vitest";
import type { Anchor } from "@cp/anchors";
import { changeColour, changeOf } from "@cp/change";
import { anchorsPatch, KEY, STAGE_ID } from "@cp/params";
import { derive, pullStage } from "@cp/stage";
import { defaultMaskAdjustments, type Mask } from "@/catalog/types";
import type { ProcessingStageContribution } from "@/extensions/types";
import { builtinStages, floatImage, type Frame, identityParams, OPEN_PROBE, rendererBuildError, withRenderer } from "@/rendering/webgl/webgl.test-support";

const W = 192;
const H = 128;
const stage = pullStage as unknown as ProcessingStageContribution;
/** Runs last and fits the frame's whole range on the screen, so nothing brighter
 *  than white or below black is clipped before it can be read. */
const DOWN = 0.4;
const UP = 0.1;
const reader: ProcessingStageContribution = {
  id: "reader.test",
  name: "Reader",
  phase: "display-adjust",
  priority: 9999,
  space: { encoding: "perceptual" },
  glsl: `c = c * ${DOWN} + ${UP};`,
  uniforms: [],
};

/** What the core works out from stored anchors, for the stage or a mask's copy. */
function derivedOf(anchors: Anchor[], id = STAGE_ID): Record<string, unknown> {
  const values = derive({ count: anchors.length, anchors: (anchorsPatch(anchors)[KEY.anchors] as number[] | undefined) ?? [] });
  return Object.fromEntries(Object.entries(values).map(([k, v]) => [`${id}.${k}`, v]));
}
const bagOf = (anchors: Anchor[]) => ({ ...anchorsPatch(anchors), ...derivedOf(anchors) });

/** Every hue across, grey to full strength down, at three brightnesses; the last
 *  rows run past white and below black. */
const colourAt = (x: number, y: number): [number, number, number] => {
  const h = (x / W) * 6;
  const pure = [Math.abs(h - 3) - 1, 2 - Math.abs(h - 2), 2 - Math.abs(h - 4)].map((v) => Math.min(1, Math.max(0, v)));
  const band = Math.floor((4 * y) / H);
  const s = ((4 * y) / H) % 1;
  const level = [0.9, 0.35, 0.05, 1.6][band];
  return pure.map((v) => level * (1 - s + s * v) - (band === 3 ? 0.1 * s : 0)) as [number, number, number];
};
const image = floatImage(W, H, colourAt);

const SETS: [string, Anchor[]][] = [
  ["red all the way out", [{ home: 0, hue: 0, weight: 1, grip: 1 }]],
  ["red and blue out", [{ home: 0, hue: 0, weight: 0.8, grip: 1 }, { home: 235, hue: 235, weight: 0.8, grip: 1 }]],
  ["green turned orange, blue in", [{ home: 120, hue: 45, weight: 0, grip: 1 }, { home: 235, hue: 235, weight: -0.9, grip: 1 }]],
];

const frameOf = (stages: ProcessingStageContribution[], bag: Record<string, unknown>, masks: Mask[] = []): Frame =>
  withRenderer({ stages: [...builtinStages(), ...stages, reader], pipeline: OPEN_PROBE }, (r) => {
    r.setImage(image);
    r.setParams(identityParams({ processVersion: 2, masks }));
    r.setContributedParams(bag);
    const frame = r.captureFloatFrame();
    if (!frame) throw new Error("no frame");
    return frame;
  });

const clip = (v: number) => Math.min(1, Math.max(0, v));
const same = (a: Frame, b: Frame, keep: (x: number) => boolean = () => true) => {
  let differing = 0;
  for (let i = 0; i < W * H; i++) if (keep(i % W)) for (let k = 0; k < 3; k++) if (a.data[4 * i + k] !== b.data[4 * i + k]) differing++;
  return differing;
};

describe("Colour Pull on the real renderer", () => {
  const plain = frameOf([], {});

  // The renderer draws on without a stage that doesn't build, so ask.
  it("compiles and links on every process version", () => {
    expect(rendererBuildError({ stages: [...builtinStages(), stage], pipeline: OPEN_PROBE })).toBeNull();
  });

  it("leaves the photo alone without anchors", () => {
    expect(same(frameOf([stage], {}), plain)).toBe(0);
    expect(same(frameOf([stage], bagOf([])), plain)).toBe(0);
  });

  it.each(SETS)("matches the reference: %s", (name, anchors) => {
    const got = frameOf([stage], bagOf(anchors));
    const change = changeOf(anchors);
    let [worst, moved, where] = [0, 0, ""];
    const errors: number[] = [];
    for (let i = 0; i < W * H; i++) {
      const c = [0, 1, 2].map((k) => (plain.data[4 * i + k] - UP) / DOWN) as [number, number, number];
      const to = changeColour(change, c);
      const off = Math.max(...to.map((v, k) => Math.abs(clip(v * DOWN + UP) - got.data[4 * i + k]) / DOWN));
      moved = Math.max(moved, ...to.map((v, k) => Math.abs(v - c[k])));
      errors.push(off);
      if (off > worst) [worst, where] = [off, `${c.map((v) => v.toFixed(4))} at ${i % W}, ${Math.floor(i / W)}`];
    }
    errors.sort((a, b) => a - b);
    console.log(`[cp-gpu] ${name}: worst ${worst.toExponential(2)} (${where}), 99.9 % under ${errors[Math.floor(errors.length * 0.999)].toExponential(2)}, largest change ${moved.toFixed(2)}`);
    expect(moved).toBeGreaterThan(0.3);
    expect(errors[Math.floor(errors.length * 0.999)]).toBeLessThan(2 / 255);
    expect(worst).toBeLessThan(6 / 255);
  });

  it("changes only what a mask covers", () => {
    const at = 0.5;
    const mask: Mask = {
      id: "m",
      name: "Mask",
      visible: true,
      invert: false,
      opacity: 100,
      adj: defaultMaskAdjustments(),
      panels: ["colour-pull.panel"],
      bag: anchorsPatch(SETS[0][1]),
      components: [{ id: "step", kind: "linear", mode: "add", invert: false, linear: { x0: at, y0: 0, x1: at + 1e-3, y1: 0 } }],
    };
    const [got, whole] = [frameOf([stage], derivedOf(SETS[0][1], `${STAGE_ID}@0`), [mask]), frameOf([stage], bagOf(SETS[0][1]))];
    expect(same(got, plain, (x) => x < at * W - 1)).toBe(0);
    expect(same(got, plain, (x) => x > at * W + 1)).toBeGreaterThan(1000);
    let worst = 0;
    for (let i = 0; i < W * H; i++) if (i % W > at * W + 1) for (let k = 0; k < 3; k++) worst = Math.max(worst, Math.abs(got.data[4 * i + k] - whole.data[4 * i + k]));
    expect(worst).toBeLessThan(1e-3);
  });
});

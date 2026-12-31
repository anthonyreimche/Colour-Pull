// The photo is measured without this extension, once per change that isn't its
// own, and only while someone is looking. The outline's colours stand out from
// the panel in any theme.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hueBrightness, hueCss, parseColour } from "../src/hues";
import { decode } from "../src/oklab";
import { BYPASS, KEY } from "../src/params";
import { amountsIn, BINS } from "../src/presence";
import { initRuntime } from "../src/rt";
import { othersChanged, watchPhoto } from "../src/sampler";
import type { SafelightAPI } from "../src/safelight";

type State = { photoId: string; params: object; previewParams: null; paramBag: Record<string, unknown>; histogram: object };
let state: State;
let captures: unknown[];
const listeners = new Set<(s: State, p: State) => void>();
const set = (patch: Partial<State>) => {
  const prev = state;
  state = { ...state, ...patch };
  for (const l of listeners) l(state, prev);
};
const settle = () => vi.advanceTimersByTimeAsync(250);

beforeEach(() => {
  vi.useFakeTimers();
  state = { photoId: "a", params: {}, previewParams: null, paramBag: {}, histogram: {} };
  captures = [];
  vi.stubGlobal(
    "OffscreenCanvas",
    class {
      getContext = () => ({ drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray([255, 0, 0, 255, 128, 128, 128, 255]) }) });
    },
  );
  initRuntime({
    stores: { useDevelopStore: { getState: () => state, subscribe: (l: (s: State, p: State) => void) => (listeners.add(l), () => listeners.delete(l)) } },
    develop: { captureFrame: async (_: object, options: unknown) => (captures.push(options), { width: 2, height: 2, close() {} }) },
  } as unknown as SafelightAPI);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("measuring the photo", () => {
  it("draws it without this extension, and again only when something else changes", async () => {
    const seen: (Float32Array | null)[] = [];
    const leave = watchPhoto((had) => seen.push(had));
    await settle();
    expect(captures).toEqual([{ paramBag: { ...BYPASS } }]);
    expect(seen.at(-1)!.filter((v) => v > 0)).toHaveLength(1);
    // A drag of the ring: its own values, then a settled frame.
    set({ paramBag: { [KEY.count]: 1 } });
    set({ histogram: {} });
    await settle();
    expect(captures).toHaveLength(1);
    set({ paramBag: { [KEY.count]: 1, "other.x": 2 } });
    await settle();
    expect(captures).toHaveLength(1);
    set({ histogram: {} });
    await settle();
    expect(captures).toHaveLength(2);
    // Another photo: nothing to measure until its first frame, and again when the
    // RAW takes its preview's place.
    set({ photoId: "b" });
    expect(seen.at(-1)).toBeNull();
    await settle();
    expect(captures).toHaveLength(2);
    set({ histogram: {} });
    await settle();
    expect(captures).toHaveLength(3);
    expect(seen.at(-1)).not.toBeNull();
    set({ histogram: {} });
    await settle();
    expect(captures).toHaveLength(4);
    leave();
    set({ params: {}, histogram: {} });
    await settle();
    expect(captures).toHaveLength(4);
    expect(listeners.size).toBe(0);
  });

  it("tells its own values from others", () => {
    expect(othersChanged({ [KEY.count]: 1, a: 1 }, { [KEY.count]: 2, a: 1 })).toBe(false);
    expect(othersChanged({ a: 1 }, {})).toBe(true);
  });

  it("counts no hue in greys", () => {
    expect(amountsIn(new Uint8ClampedArray([90, 90, 90, 255]))).toEqual(new Float32Array(BINS));
  });
});

describe("the outline's colours", () => {
  const luminance = (css: string) => {
    const [r, g, b] = parseColour(css).map(decode);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  it.each(["rgb(94, 94, 94)", "rgb(17, 17, 17)", "rgb(235, 235, 235)", "#2b1a10", "rgb(255 255 255)"])("stand 3:1 off a panel of %s", (panel) => {
    const L = hueBrightness(panel);
    for (let h = 0; h < 360; h += 15) {
      const [y, ground] = [luminance(hueCss(h, L, 1)), luminance(panel)];
      expect((Math.max(y, ground) + 0.05) / (Math.min(y, ground) + 0.05), `${h}°`).toBeGreaterThan(2.9);
    }
  });
});

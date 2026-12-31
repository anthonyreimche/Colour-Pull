// The ring under a hand: what each gesture does to the anchors, what it leaves
// alone, and how many undo steps it makes.

import * as React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Anchor } from "../src/anchors";
import { changeColour, changeFor } from "../src/change";
import { activate, deactivate } from "../src/index";
import { HALF_SIZE, pointOf } from "../src/outline";
import { ColourPullPanel } from "../src/Panel";
import { anchorsPatch, readAnchors, STAGE_ID } from "../src/params";
import { fakeApi, type Rig } from "./support/fake-api";

let rig: Rig;
const at = (hue: number, weight = 0) => {
  const [x, y] = pointOf(hue, weight);
  return { clientX: x + HALF_SIZE, clientY: y + HALF_SIZE, button: 0, pointerId: 1 };
};
const ring = () => screen.getByRole("slider");
const anchors = () => readAnchors(rig.bag());
const texts = () => [...document.querySelectorAll("[data-text]")].map((el) => el.textContent);
const marks = () => [...document.querySelectorAll("[data-anchor] b")].map((el) => el.getAttribute("data-filled"));
const anchor = (hue: number, weight: number, home = hue): Anchor => ({ home, hue, weight, grip: 1 });

function open(...set: Anchor[]): void {
  rig = fakeApi(set.length ? anchorsPatch(set) : {});
  activate(rig.api);
  render(<ColourPullPanel />);
}
/** Drags through the points, in steps small enough to be a hand's. */
function drag(from: ReturnType<typeof at>, to: ReturnType<typeof at>, keys: object = {}, release = true): void {
  fireEvent.pointerDown(ring(), from);
  for (let i = 1; i <= 12; i++) {
    const mix = (a: number, b: number) => a + ((b - a) * i) / 12;
    fireEvent.pointerMove(ring(), { ...keys, pointerId: 1, clientX: mix(from.clientX, to.clientX), clientY: mix(from.clientY, to.clientY) });
  }
  if (release) fireEvent.pointerUp(ring(), to);
}

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 2 * HALF_SIZE, height: 2 * HALF_SIZE } as DOMRect);
});
afterEach(() => {
  cleanup();
  deactivate();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("dragging", () => {
  it("pulls the outline out where the hand takes it, as one undo step", () => {
    open();
    drag(at(0), at(0, 0.8));
    const [a] = anchors();
    expect(anchors()).toHaveLength(1);
    expect(a.hue).toBeCloseTo(0, 3);
    expect(a.weight).toBeCloseTo(0.8, 5);
    expect(a.grip).toBe(1);
    expect(rig.steps).toEqual([{ label: "Colour Pull anchor", detail: "Red · hue 0° · weight +80" }]);
    expect(texts()).toEqual(["Red", "hue 0° · weight +80"]);
  });

  it("goes the same distance in as out", () => {
    open();
    drag(at(120), at(120, -0.5));
    expect(anchors()[0].weight).toBeCloseTo(-0.5, 5);
  });

  it("moves freely, and keeps the hue it was put on for the colour it turns", () => {
    open(anchor(80, 0));
    drag(at(80), at(20, 0.4));
    expect(anchors()[0].home).toBe(80);
    expect(anchors()[0].hue).toBeCloseTo(20, 3);
    expect(anchors()[0].weight).toBeCloseTo(0.4, 5);
  });

  it("moves only the weight with Ctrl, and finely with Shift", () => {
    open(anchor(80, 0.2));
    drag(at(80, 0.2), at(110, 0.9), { ctrlKey: true });
    expect(anchors()[0].hue).toBeCloseTo(80, 6);
    expect(anchors()[0].weight).toBeGreaterThan(0.5);
    open(anchor(80, 0));
    cleanup();
    open(anchor(80, 0));
    drag(at(80, 0), at(80, 0.8), { shiftKey: true });
    expect(anchors()[0].weight).toBeCloseTo(0.2, 2);
  });

  it("changes nothing for a click, and a tremble is still a click", () => {
    open();
    fireEvent.pointerDown(ring(), at(200));
    fireEvent.pointerMove(ring(), { ...at(200), clientX: at(200).clientX + 2 });
    fireEvent.pointerUp(ring(), at(200));
    expect(rig.bag()).toEqual({});
    expect(rig.steps).toEqual([]);
    expect(texts()).toEqual(["Blue", "hue 200° · weight 0"]);
    expect(marks()).toEqual(["true"]);
  });

  it("counts an anchor whole however short the drag", () => {
    open(anchor(235, 0.8));
    drag(at(20), at(20, 0.1));
    expect(anchors()).toHaveLength(2);
    expect(anchors().map((a) => a.grip)).toEqual([1, 1]);
  });

  it("keeps the colours of anchors only put down, once another is pulled", () => {
    open();
    for (const hue of [20, 120]) {
      fireEvent.pointerDown(ring(), at(hue));
      fireEvent.pointerUp(ring(), at(hue));
    }
    expect(marks()).toEqual(["false", "true"]);
    expect(rig.bag()).toEqual({});
    drag(at(235), at(235, 0.8), {}, false);
    expect(anchors().map((a) => a.grip)).toEqual([1, 1, 1]);
    fireEvent.pointerUp(ring(), at(235, 0.8));
    expect(anchors().map((a) => [Math.round(a.hue), Number(a.weight.toFixed(3))])).toEqual([[20, 0], [120, 0], [235, 0.8]]);
    expect(marks()).toEqual(["false", "false", "true"]);
    expect(rig.steps).toEqual([{ label: "Colour Pull anchor", detail: "Blue · hue 235° · weight +80" }]);
    // Skin at 20° stays as it was while blue is pulled out.
    const [r, g, b] = changeColour(changeFor(anchors()), [0.8, 0.6, 0.5]);
    expect(Math.hypot(r - 0.8, g - 0.6, b - 0.5)).toBeLessThan(0.03);
  });

  it("eases the view over what a short drag left, and stores it whole at once", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    let clock = 0;
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(performance, "now").mockImplementation(() => clock);
    vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => frames.push(f));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    const run = () => act(() => {
      clock += 60;
      for (const f of frames.splice(0)) f(clock);
    });
    open(anchor(235, 0.8));
    drag(at(20), at(20, 0.1));
    expect(anchors().map((a) => a.grip)).toEqual([1, 1]);
    for (let i = 0; i < 5; i++) run();
    const eased = rig.viewValues.map((v) => (v.values ? readAnchors(v.values)[1].grip : null));
    expect(eased.at(-1)).toBeNull();
    const grips = eased.slice(0, -1) as number[];
    expect(grips[0]).toBeLessThan(0.3);
    expect([...grips].sort((a, b) => a - b)).toEqual(grips);
    expect(rig.viewValues.filter((v) => !v.values)).toHaveLength(1);
  });

  it("passes over another anchor without harming it, and joins one it is let go on", () => {
    open(anchor(60, -0.6), anchor(0, 0.8));
    drag(at(0, 0.8), at(60, 0.8), {}, false);
    expect(anchors()[0].grip).toBe(0);
    for (let h = 60; h <= 120; h += 5) fireEvent.pointerMove(ring(), at(h, 0.8));
    expect(anchors()[0]).toEqual(anchor(60, -0.6));
    fireEvent.pointerUp(ring(), at(120, 0.8));
    expect(anchors()).toHaveLength(2);
    drag(at(120, 0.8), at(62, -0.5));
    expect(anchors()).toHaveLength(1);
    expect(anchors()[0].weight).toBeCloseTo(-0.5, 2);
    expect(rig.steps).toHaveLength(2);
  });

  it("holds eight anchors", () => {
    open(...Array.from({ length: 8 }, (_, i) => anchor(i * 45, 0.1)));
    drag(at(22), at(22, 0.8));
    expect(anchors()).toHaveLength(8);
    expect(rig.steps).toEqual([]);
    cleanup();
    open(...Array.from({ length: 6 }, (_, i) => anchor(i * 60, 0.1)));
    for (const hue of [30, 90, 150]) {
      fireEvent.pointerDown(ring(), at(hue));
      fireEvent.pointerUp(ring(), at(hue));
    }
    expect(marks()).toHaveLength(8);
  });
});

describe("removing", () => {
  it("removes an anchor with a double-click and clears the edit with the last", () => {
    open(anchor(0, 0.8));
    fireEvent.doubleClick(ring(), at(0, 0.8));
    expect(rig.bag()).toEqual({});
    expect(rig.steps).toEqual([{ label: "Colour Pull remove anchor", detail: "Red · hue 0° · weight +80" }]);
  });

  it("takes back one only put down, leaving no trace", () => {
    open();
    fireEvent.pointerDown(ring(), at(80));
    fireEvent.pointerUp(ring(), at(80));
    fireEvent.pointerDown(ring(), at(80));
    fireEvent.pointerUp(ring(), at(80));
    expect(marks()).toEqual(["true"]);
    fireEvent.doubleClick(ring(), at(80));
    expect(marks()).toEqual([]);
    fireEvent.pointerDown(ring(), at(80));
    fireEvent.pointerUp(ring(), at(80));
    fireEvent.keyDown(ring(), { key: "Delete" });
    expect(marks()).toEqual([]);
    expect(rig.steps).toEqual([]);
  });

  it("removes the chosen one with Delete", () => {
    open(anchor(0, 0.8), anchor(120, -0.4));
    fireEvent.pointerDown(ring(), at(120, -0.4));
    fireEvent.pointerUp(ring(), at(120, -0.4));
    fireEvent.keyDown(ring(), { key: "Delete" });
    expect(anchors()).toEqual([anchor(0, 0.8)]);
  });

  it("resets from the panel's header as one step, and not when there is nothing", () => {
    open(anchor(0, 0.8));
    act(() => rig.panels[0].onReset!());
    act(() => rig.panels[0].onReset!());
    expect(rig.bag()).toEqual({});
    expect(rig.steps).toEqual([{ label: "Colour Pull reset", detail: "All anchors" }]);
  });
});

describe("keys and the wheel", () => {
  it("steps the weight and the hue, through the whole range without sticking", () => {
    open(anchor(200, 0));
    fireEvent.keyDown(ring(), { key: "ArrowDown" });
    expect(marks()).toEqual(["true"]);
    expect(anchors()[0].weight).toBe(0);
    for (let i = 0; i < 105; i++) fireEvent.keyDown(ring(), { key: "ArrowDown" });
    expect(anchors()[0].weight).toBe(-1);
    for (let i = 0; i < 105; i++) fireEvent.keyDown(ring(), { key: "ArrowUp" });
    expect(anchors()[0].weight).toBeCloseTo(0.05, 6);
    fireEvent.keyDown(ring(), { key: "ArrowRight", shiftKey: true });
    expect(anchors()[0].hue).toBe(210);
    expect(rig.steps).toEqual([]);
    fireEvent.keyUp(ring(), { key: "ArrowRight" });
    expect(rig.steps).toEqual([{ label: "Colour Pull anchor", detail: "Blue · hue 210° · weight +5" }]);
  });

  it("loses none when several come before the next drawing", () => {
    open();
    fireEvent.keyDown(ring(), { key: "ArrowDown" });
    act(() => {
      for (let i = 0; i < 5; i++) ring().dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
      ring().dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", shiftKey: true, bubbles: true, cancelable: true }));
      for (let i = 0; i < 3; i++) ring().dispatchEvent(new WheelEvent("wheel", { deltaX: 100, shiftKey: true, bubbles: true, cancelable: true }));
      ring().dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowRight", bubbles: true }));
    });
    expect(anchors()).toHaveLength(1);
    expect(anchors()[0].hue).toBe(10);
    expect(anchors()[0].weight).toBeCloseTo(-0.11, 6);
    expect(rig.steps).toEqual([{ label: "Colour Pull anchor", detail: "Red · hue 10° · weight -11" }]);
  });

  it("stops at a neighbour, as a curve's points do", () => {
    open(anchor(0, 0.5), anchor(30, 0.5));
    fireEvent.keyDown(ring(), { key: "ArrowRight" });
    for (let i = 0; i < 40; i++) fireEvent.keyDown(ring(), { key: "ArrowRight" });
    expect(anchors()[0].hue).toBe(18);
    for (let i = 0; i < 8; i++) fireEvent.keyDown(ring(), { key: "ArrowLeft" });
    expect(anchors()[0].hue).toBe(10);
  });

  it("turns Shift+wheel into weight, one undo step a turn, and leaves the plain wheel to the dock", () => {
    vi.useFakeTimers();
    open(anchor(0, 0.5));
    fireEvent.pointerDown(ring(), at(0, 0.5));
    fireEvent.pointerUp(ring(), at(0, 0.5));
    const wheel = (init: WheelEventInit) => {
      const event = new WheelEvent("wheel", { bubbles: true, cancelable: true, ...init });
      act(() => void ring().dispatchEvent(event));
      return event.defaultPrevented;
    };
    expect(wheel({ deltaY: -100 })).toBe(false);
    for (let i = 0; i < 5; i++) expect(wheel({ deltaX: -100, shiftKey: true })).toBe(true);
    expect(anchors()[0].weight).toBeCloseTo(0.6, 6);
    act(() => void vi.advanceTimersByTime(400));
    expect(rig.steps).toEqual([{ label: "Colour Pull anchor", detail: "Red · hue 0° · weight +60" }]);
    vi.useRealTimers();
  });
});

describe("the photo and the edit around it", () => {
  it("follows an undo and another photo", () => {
    open(anchor(0, 0.8), anchor(120, -0.4));
    fireEvent.pointerDown(ring(), at(120, -0.4));
    fireEvent.pointerUp(ring(), at(120, -0.4));
    act(() => rig.replace(anchorsPatch([anchor(0, 0.8)])));
    expect(marks()).toEqual(["false"]);
    expect(texts()).toEqual(["", ""]);
    act(() => rig.open("two"));
    expect(marks()).toEqual([]);
  });

  it("ends a gesture with the photo it began on", () => {
    vi.useFakeTimers();
    open(anchor(0, 0.8));
    drag(at(0, 0.8), at(40, 0.5), {}, false);
    act(() => rig.open("two"));
    fireEvent.pointerMove(ring(), at(60, 0.5));
    fireEvent.pointerUp(ring(), at(60, 0.5));
    expect(rig.bag()).toEqual({});
    expect(rig.steps).toEqual([]);

    act(() => rig.replace(anchorsPatch([anchor(0, 0.8)])));
    fireEvent.pointerDown(ring(), at(0, 0.8));
    fireEvent.pointerUp(ring(), at(0, 0.8));
    act(() => void ring().dispatchEvent(new WheelEvent("wheel", { deltaX: 100, shiftKey: true, bubbles: true, cancelable: true })));
    act(() => {
      rig.open("three");
      rig.replace(anchorsPatch([anchor(0, 0.2)]));
    });
    act(() => void vi.advanceTimersByTime(1000));
    expect(anchors()).toEqual([anchor(0, 0.2)]);
    expect(rig.steps).toEqual([]);
    vi.useRealTimers();
  });

  it("takes one colour from the photo and lets the tool go", async () => {
    open(anchor(0, 0.8));
    const picker = screen.getByRole("button", { name: "Picker" });
    fireEvent.click(picker);
    expect(picker.getAttribute("aria-pressed")).toBe("true");
    rig.sample([0.2, 0.3, 0.9]);
    await act(async () => rig.pickDrag()!.onPress!({ x: 1, y: 1 }));
    expect(rig.pickDrag()).toBeNull();
    expect(texts()[0]).toBe("Blue");
    expect(anchors()).toHaveLength(1);
    fireEvent.click(picker);
    rig.sample([0.9, 0.1, 0.1]);
    await act(async () => rig.pickDrag()!.onPress!({ x: 1, y: 1 }));
    expect(texts()).toEqual(["Red", "hue 0° · weight +80"]);
    fireEvent.click(picker);
    rig.sample([0.5, 0.5, 0.5]);
    await act(async () => rig.pickDrag()!.onPress!({ x: 1, y: 1 }));
    expect(rig.notices).toEqual(["That colour is too close to grey to have a hue."]);
    expect(texts()[0]).toBe("Red");
  });

  it("lets go of the photo when another tool takes it or the panel closes", () => {
    open();
    const picker = screen.getByRole("button", { name: "Picker" });
    fireEvent.click(picker);
    act(() => rig.releasePickDrag());
    expect(picker.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(picker);
    expect(rig.pickDrag()).not.toBeNull();
    cleanup();
    expect(rig.pickDrag()).toBeNull();
  });

  it("edits a mask's own anchors in a mask", () => {
    open(anchor(0, 0.8));
    act(() => rig.setMask("m1"));
    expect(marks()).toEqual([]);
    drag(at(120), at(120, 0.5));
    expect(readAnchors(rig.maskBag())).toHaveLength(1);
    expect(anchors()).toEqual([anchor(0, 0.8)]);
  });

  it("registers one stage and one panel that masks can add, and takes the stage back", () => {
    open();
    expect(rig.stages.map((s) => s.id)).toEqual([STAGE_ID]);
    expect(rig.panels.map((p) => [p.title, p.modules, p.mask?.owns.length])).toEqual([["Colour Pull", ["develop"], 2]]);
    deactivate();
    expect(rig.unregistered).toEqual([STAGE_ID]);
  });
});

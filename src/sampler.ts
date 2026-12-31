// What the photo has of every hue before the anchors, for the outline. It is
// measured from a small capture of the view drawn without this extension, after
// every settled frame but the ones the panel's own drags make: another photo, a
// RAW taking its preview's place, another tool's edit. A closed panel costs
// nothing.

import { BYPASS, EXT_ID } from "./params";
import { amountsIn, type Amounts } from "./presence";
import { api } from "./rt";
import type { DevelopState } from "./safelight";

const LONG_EDGE = 256;
const THROTTLE_MS = 200;

type Listener = (had: Amounts | null) => void;

let had: Amounts | null = null;
const listeners = new Set<Listener>();
let stop: (() => void) | null = null;

function publish(next: Amounts | null): void {
  had = next;
  for (const listener of listeners) listener(next);
}

/** The latest measurement and each one after it; the first listener starts the
 *  measuring and the last to leave ends it. */
export function watchPhoto(listener: Listener): () => void {
  listeners.add(listener);
  listener(had);
  stop ??= startSampler();
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    stop?.();
    stop = null;
    had = null;
  };
}

const own = `${EXT_ID}.`;
/** Whether two bags differ in anything but this extension's own values. */
export function othersChanged(a: Readonly<Record<string, unknown>>, b: Readonly<Record<string, unknown>>): boolean {
  if (a === b) return false;
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) if (!key.startsWith(own) && a[key] !== b[key]) return true;
  return false;
}

function pixelsOf(frame: ImageBitmap): Uint8ClampedArray | null {
  // The host answers 1×1 while it has no renderer.
  if (frame.width < 2 || frame.height < 2) return null;
  const scale = Math.min(1, LONG_EDGE / Math.max(frame.width, frame.height));
  const [w, h] = [Math.max(1, Math.round(frame.width * scale)), Math.max(1, Math.round(frame.height * scale))];
  const ctx = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(frame, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h).data;
}

function startSampler(): () => void {
  const develop = api.stores.useDevelopStore;
  let stopped = false;
  /** This extension's values changed, and the frame they make is still to come. */
  let mine = false;
  /** A change came while a capture was under way. */
  let again = false;
  let running = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const measure = async () => {
    timer = null;
    const state = develop.getState();
    if (stopped || !state.photoId) return;
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      const frame = await api.develop.captureFrame(state.previewParams ?? state.params, { paramBag: { ...BYPASS } });
      const pixels = stopped ? null : pixelsOf(frame);
      frame.close?.();
      if (pixels && !stopped && develop.getState().photoId === state.photoId) publish(amountsIn(pixels));
    } catch {
      // No frame to measure yet; the next one that settles asks again.
    } finally {
      running = false;
      if (again) request();
      again = false;
    }
  };
  const request = () => {
    if (timer === null && !stopped) timer = setTimeout(() => void measure(), THROTTLE_MS);
  };

  const unsubscribe = develop.subscribe((state: DevelopState, prev: DevelopState) => {
    if (state.photoId !== prev.photoId) publish(null);
    const edited = state.params !== prev.params || state.previewParams !== prev.previewParams || othersChanged(state.paramBag, prev.paramBag);
    if (edited || state.photoId !== prev.photoId) mine = false;
    else if (state.paramBag !== prev.paramBag) mine = true;
    // The histogram is counted again once a frame has settled.
    if (state.histogram === prev.histogram || !state.photoId) return;
    if (mine) mine = false;
    else request();
  });
  if (develop.getState().histogram) request();

  return () => {
    stopped = true;
    unsubscribe();
    if (timer !== null) clearTimeout(timer);
  };
}

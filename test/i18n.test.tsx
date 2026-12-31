// The panel in the interface's language (Safelight 3.2.11). Text is keyed by
// its English; every locale file translates every key shown and no others.
// Undo's step names stay English, because they are saved with the edit.

import * as React from "react";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import manifest from "../safelight.json";
import { hueName } from "../src/hues";
import { activate, deactivate } from "../src/index";
import { ColourPullPanel } from "../src/Panel";
import { anchorsPatch } from "../src/params";
import { fakeApi, type Rig } from "./support/fake-api";

const LOCALES = join(dirname(fileURLToPath(import.meta.url)), "..", "locales");
const locale = (code: string): Record<string, string> => JSON.parse(readFileSync(join(LOCALES, `${code}.json`), "utf8"));
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const full = Array.from({ length: 8 }, (_, i) => ({ home: i * 45, hue: i * 45, weight: 0.2, grip: 1 }));

function open(messages: Record<string, string> = {}): Rig {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  const rig = fakeApi(anchorsPatch(full), messages);
  activate(rig.api);
  render(<ColourPullPanel />);
  return rig;
}
afterEach(() => {
  cleanup();
  deactivate();
  vi.unstubAllGlobals();
});

async function shownKeys(): Promise<Set<string>> {
  const rig = open();
  for (const rgb of [[0.5, 0.5, 0.5], [0.45, 0.9, 0.2]] as const) {
    fireEvent.click(screen.getByRole("button"));
    rig.sample(rgb);
    await act(async () => rig.pickDrag()!.onPress!({ x: 0, y: 0 }));
  }
  fireEvent.keyDown(screen.getByRole("slider"), { key: "ArrowUp" });
  return new Set([manifest.name, ...rig.panels.map((p) => p.title), ...rig.asked, ...Array.from({ length: 360 }, (_, h) => hueName(h))]);
}

it("declares the languages it ships, and needs the Safelight that reads them", () => {
  expect([...manifest.languages.available].sort()).toEqual(readdirSync(LOCALES).map((f) => f.replace(/\.json$/, "")).sort());
  expect(manifest.minAppVersion).toBe("3.2.11");
});

it("translates every key it shows, in every language, with the same placeholders", async () => {
  const keys = [...(await shownKeys())].sort();
  for (const code of manifest.languages.available) {
    const table = locale(code);
    expect(Object.keys(table).sort(), code).toEqual(keys);
    for (const k of keys) expect(placeholders(table[k]), `${code} ${k}`).toEqual(placeholders(k));
  }
});

it("reads in the language in use, and names undo steps in English", () => {
  const de = locale("de");
  const rig = open(de);
  const ring = screen.getByRole("slider", { name: de["Colour circle"] });
  fireEvent.keyDown(ring, { key: "ArrowUp" });
  fireEvent.keyDown(ring, { key: "ArrowUp" });
  fireEvent.keyUp(ring, { key: "ArrowUp" });
  expect(screen.getByText("Rot")).toBeTruthy();
  expect(screen.getByText("Farbton 0° · Gewicht +21")).toBeTruthy();
  expect(rig.steps).toEqual([{ label: "Colour Pull anchor", detail: "Red · hue 0° · weight +21" }]);
});

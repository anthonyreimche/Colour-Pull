// Colour Pull — Safelight extension (GPL-3.0-or-later).
//
// A colour circle whose outline is pulled out, pushed in and slid round to
// gather, remove and turn the photo's colours. Registers one stage after the
// display transform (stage.ts) and the panel (Panel.tsx), which masks can add
// too.

import { ColourPullPanel } from "./Panel";
import { ALL_KEYS, anchorsPatch, EXT_ID, readAnchors } from "./params";
import { api, initRuntime } from "./rt";
import type { SafelightAPI } from "./safelight";
import { pullStage } from "./stage";

function reset(): void {
  const develop = api.stores.useDevelopStore.getState();
  if (!readAnchors(develop.paramBag).length) return;
  develop.setDynParams(anchorsPatch([]));
  void develop.commitEdit("Colour Pull reset", { detail: "All anchors" });
}

export function activate(host: SafelightAPI): void {
  initRuntime(host);
  host.registerProcessingStage(pullStage);
  host.registerPanel({
    id: `${EXT_ID}.panel`,
    title: "Colour Pull",
    component: ColourPullPanel,
    defaultDock: { module: "develop", direction: "right", order: 7, width: 280 },
    modules: ["develop"],
    onReset: reset,
    // The same ring edits a mask's anchors in the Masking panel's Adjust tab.
    mask: { component: ColourPullPanel, owns: [...ALL_KEYS] },
  });
}

export function deactivate(): void {
  api?.unregisterProcessingStage(pullStage.id);
}

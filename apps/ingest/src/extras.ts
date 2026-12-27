/**
 * What the one tracker tag loads beside itself.
 *
 * `t.js` asks for `/x?k=<key>` and gets the heatmap and replay recorders for
 * whichever of the two the property has switched on: nothing, for most.
 */
import { createHash } from "node:crypto";

export interface Script {
  body: string;
  etag: string;
}

/** The switches live in the project's settings, and are off unless set. */
export function extraFeatures(settings: unknown) {
  const s = (settings ?? {}) as { heatmaps?: unknown; replay?: unknown; replaySample?: unknown };
  const sample = typeof s.replaySample === "number" ? s.replaySample : 1;
  return {
    heatmaps: s.heatmaps === true,
    replay: s.replay === true,
    replaySample: Math.min(1, Math.max(0, sample)),
  };
}

export function extrasScript(
  settings: unknown,
  heatmap: Script | null,
  replay: Script | null,
): Script {
  const on = extraFeatures(settings);
  const parts: string[] = [];
  if (on.heatmaps && heatmap) parts.push(heatmap.body);
  if (on.replay && replay) {
    parts.push(`window.falorbReplaySample=${on.replaySample};`, replay.body);
  }
  const body = parts.join("\n;");
  return { body, etag: `"${createHash("sha256").update(body).digest("hex").slice(0, 16)}"` };
}

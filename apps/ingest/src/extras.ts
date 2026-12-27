/**
 * What the one tracker tag loads beside itself.
 *
 * `t.js` asks for `/x?k=<key>` and gets the heatmap and replay recorders, both
 * unless the property has switched one off.
 */
import { createHash } from "node:crypto";

export interface Script {
  body: string;
  etag: string;
}

/** The switches live in the project's settings, and are on unless switched off. */
export function extraFeatures(settings: unknown) {
  const s = (settings ?? {}) as { heatmaps?: unknown; replay?: unknown; replaySample?: unknown };
  const sample = typeof s.replaySample === "number" ? s.replaySample : 1;
  return {
    heatmaps: s.heatmaps !== false,
    replay: s.replay !== false,
    replaySample: Math.min(1, Math.max(0, sample)),
  };
}

/** `project` is null for an unknown or archived key, which gets nothing. */
export function extrasScript(
  project: { settings: unknown } | null,
  heatmap: Script | null,
  replay: Script | null,
): Script {
  const on = project && extraFeatures(project.settings);
  const parts: string[] = [];
  if (on?.heatmaps && heatmap) parts.push(heatmap.body);
  if (on?.replay && replay) {
    parts.push(`window.falorbReplaySample=${on.replaySample};`, replay.body);
  }
  const body = parts.join("\n;");
  return { body, etag: `"${createHash("sha256").update(body).digest("hex").slice(0, 16)}"` };
}

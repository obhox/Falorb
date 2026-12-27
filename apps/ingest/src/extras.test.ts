import { describe, expect, it } from "vitest";
import { extraFeatures, extrasScript } from "./extras";

const heatmap = { body: "HEATMAP()", etag: '"h"' };
const replay = { body: "REPLAY()", etag: '"s"' };

describe("extrasScript", () => {
  it("sends nothing unless a switch is on", () => {
    for (const settings of [null, {}, { heatmaps: "yes", replay: 1 }]) {
      expect(extrasScript(settings, heatmap, replay).body).toBe("");
    }
  });

  it("sends only what is switched on", () => {
    expect(extrasScript({ heatmaps: true }, heatmap, replay).body).toBe("HEATMAP()");
    const body = extrasScript({ replay: true, replaySample: 0.25 }, heatmap, replay).body;
    expect(body).toContain("window.falorbReplaySample=0.25;");
    expect(body).toContain("REPLAY()");
    expect(body).not.toContain("HEATMAP()");
  });

  it("changes its tag when the settings change", () => {
    const a = extrasScript({ replay: true, replaySample: 0.5 }, heatmap, replay);
    const b = extrasScript({ replay: true, replaySample: 0.6 }, heatmap, replay);
    expect(a.etag).not.toBe(b.etag);
  });

  it("keeps the sample rate between none and all", () => {
    expect(extraFeatures({ replaySample: 5 }).replaySample).toBe(1);
    expect(extraFeatures({ replaySample: -1 }).replaySample).toBe(0);
    expect(extraFeatures({}).replaySample).toBe(1);
  });
});

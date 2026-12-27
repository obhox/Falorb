import { describe, expect, it } from "vitest";
import { extraFeatures, extrasScript } from "./extras";

const heatmap = { body: "HEATMAP()", etag: '"h"' };
const replay = { body: "REPLAY()", etag: '"s"' };

describe("extrasScript", () => {
  it("sends both until a property switches them off", () => {
    for (const settings of [null, {}, { serverSide: true }]) {
      const body = extrasScript({ settings }, heatmap, replay).body;
      expect(body).toContain("HEATMAP()");
      expect(body).toContain("REPLAY()");
    }
    expect(extrasScript({ settings: { heatmaps: false, replay: false } }, heatmap, replay).body).toBe(
      "",
    );
  });

  it("sends nothing for an unknown or archived property", () => {
    expect(extrasScript(null, heatmap, replay).body).toBe("");
  });

  it("sends only what is switched on", () => {
    expect(extrasScript({ settings: { replay: false } }, heatmap, replay).body).toBe("HEATMAP()");
    const settings = { heatmaps: false, replaySample: 0.25 };
    const body = extrasScript({ settings }, heatmap, replay).body;
    expect(body).toContain("window.falorbReplaySample=0.25;");
    expect(body).toContain("REPLAY()");
    expect(body).not.toContain("HEATMAP()");
  });

  it("changes its tag when the settings change", () => {
    const a = extrasScript({ settings: { replaySample: 0.5 } }, heatmap, replay);
    const b = extrasScript({ settings: { replaySample: 0.6 } }, heatmap, replay);
    expect(a.etag).not.toBe(b.etag);
  });

  it("keeps the sample rate between none and all", () => {
    expect(extraFeatures({ replaySample: 5 }).replaySample).toBe(1);
    expect(extraFeatures({ replaySample: -1 }).replaySample).toBe(0);
    expect(extraFeatures({}).replaySample).toBe(1);
  });
});

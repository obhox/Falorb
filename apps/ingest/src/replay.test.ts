import { describe, expect, it } from "vitest";
import { DEFAULT_MASKING } from "@falorb/core";
import { parseReplayBatch, scrubRecording } from "./replay";

const batch = { k: "k", d: "d", s: "s", r: "abc-12345", n: 0, u: "https://a.test/", e: [{ timestamp: 1 }] };

describe("parseReplayBatch", () => {
  it("accepts a well-formed batch", () => {
    expect(parseReplayBatch(batch)).not.toBeNull();
  });

  it("refuses a bad recording id or an empty batch", () => {
    expect(parseReplayBatch({ ...batch, r: "../x" })).toBeNull();
    expect(parseReplayBatch({ ...batch, e: [] })).toBeNull();
  });
});

describe("scrubRecording", () => {
  it("removes addresses and tokens but leaves timestamps alone", () => {
    const out = scrubRecording(
      [
        {
          timestamp: 1798358085845,
          data: { textContent: "Signed in as jo@example.com", href: "https://a.test/x?token=abc&q=1" },
        },
      ],
      DEFAULT_MASKING,
    );
    expect(out).toEqual([
      {
        timestamp: 1798358085845,
        data: { textContent: "Signed in as [redacted]", href: "https://a.test/x?q=1" },
      },
    ]);
  });
});

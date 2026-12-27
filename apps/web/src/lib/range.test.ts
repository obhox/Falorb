import { describe, expect, it } from "vitest";
import { resolveRange } from "./range";
import { parseFilters, withFilter } from "./filters";

const DAY = 86_400_000;
const now = Date.parse("2026-12-15T12:00:00Z");

describe("resolveRange", () => {
  it("treats a date-only end as inclusive", () => {
    const r = resolveRange({ from: "2026-12-01", to: "2026-12-07" }, now);
    expect(r.range.to - r.range.from).toBe(7 * DAY);
    expect(r.label).toBe("2026-12-01 to 2026-12-07");
    expect(r.previous).toEqual({ from: r.range.from - 7 * DAY, to: r.range.from });
  });

  it("can compare with the previous year", () => {
    const r = resolveRange({ range: "7d", compare: "year" }, now);
    expect(r.range.from - r.previous.from).toBe(365 * DAY);
  });

  it("falls back to the default on an inverted or oversized range", () => {
    expect(resolveRange({ from: "2026-12-09", to: "2026-12-01" }, now).key).toBe("30d");
    expect(resolveRange({ from: "1990-01-01", to: "2026-12-01" }, now).key).toBe("30d");
  });
});

describe("URL filters", () => {
  it("keeps separators inside a value and drops unknown fields", () => {
    expect(parseFilters(["path~eq~/a~b", "secret~eq~x", "path~like~x", "junk"])).toEqual([
      { field: "path", op: "eq", value: "/a~b" },
    ]);
  });

  it("replaces the value for a field instead of contradicting it", () => {
    const next = withFilter(new URLSearchParams("range=7d&f=country~eq~GB"), {
      field: "country",
      op: "eq",
      value: "US",
    });
    expect(new URLSearchParams(next).getAll("f")).toEqual(["country~eq~US"]);
  });
});

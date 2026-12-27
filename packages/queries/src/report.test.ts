import { describe, expect, it } from "vitest";
import { parseFilterStrings, toCsv } from "./report";

describe("toCsv", () => {
  it("quotes separators and defuses formulas but keeps negative numbers", () => {
    expect(toCsv([{ value: '=HYPERLINK("x")', n: -2 }])).toBe(
      'value,n\r\n"\'=HYPERLINK(""x"")",-2',
    );
  });
});

describe("parseFilterStrings", () => {
  it("separates acquisition filters", () => {
    expect(parseFilterStrings(["channel~eq~email", "path~eq~/a~b"])).toEqual({
      filters: [{ field: "path", op: "eq", value: "/a~b" }],
      sessionFilters: [{ field: "channel", op: "eq", value: "email" }],
    });
  });

  it("rejects rather than ignores a filter it does not understand", () => {
    expect(parseFilterStrings(["pth~eq~/a"])).toBeNull();
    expect(parseFilterStrings(["path~equals~/a"])).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { parseBlame } from "./blame";

describe("parseBlame", () => {
  it("accepts shares totalling 100", () => {
    expect(parseBlame({ self: "60", ai: "30", developer: "10" })).toEqual({ self: 60, ai: 30, developer: 10 });
    expect(parseBlame({ self: 100, ai: 0, developer: 0 })).toEqual({ self: 100, ai: 0, developer: 0 });
  });
  it("rejects totals other than 100", () => {
    expect(() => parseBlame({ self: 50, ai: 30, developer: 10 })).toThrow(/total 100/);
    expect(() => parseBlame({ self: 50, ai: 40, developer: 20 })).toThrow(/total 100/);
  });
  it("rejects non-integers, negatives, over 100 and junk", () => {
    expect(() => parseBlame({ self: "33.4", ai: "33.3", developer: "33.3" })).toThrow();
    expect(() => parseBlame({ self: -10, ai: 60, developer: 50 })).toThrow();
    expect(() => parseBlame({ self: 101, ai: 0, developer: -1 })).toThrow();
    expect(() => parseBlame({ self: "", ai: "50", developer: "50" })).toThrow();
    expect(() => parseBlame({ self: null, ai: "50", developer: "50" })).toThrow();
    expect(() => parseBlame({ self: "1e2", ai: "0", developer: "0" })).toThrow();
  });
});

import { describe, expect, it } from "vitest";
import { summarize } from "./stats";

describe("summarize", () => {
  it("ignores missing values", () => {
    expect(summarize([1, null, 3, undefined, 5])).toEqual({ n: 3, mean: 3, min: 1, max: 5 });
  });
  it("handles empty input", () => {
    expect(summarize([])).toEqual({ n: 0, mean: null, min: null, max: null });
  });
});

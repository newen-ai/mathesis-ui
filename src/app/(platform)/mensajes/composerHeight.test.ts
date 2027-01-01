import { describe, expect, it } from "vitest";
import { computeComposerHeight } from "./composerHeight";

const box = { lineHeight: 20, paddingTop: 10, paddingBottom: 10, borderTop: 1, borderBottom: 1 };

describe("computeComposerHeight", () => {
  it("fits the content while it is under the max", () => {
    expect(computeComposerHeight({ ...box, scrollHeight: 42 }, 10)).toEqual({ height: 42, overflowY: "hidden" });
  });

  it("caps at maxLines and scrolls beyond it", () => {
    expect(computeComposerHeight({ ...box, scrollHeight: 500 }, 10)).toEqual({ height: 222, overflowY: "auto" });
  });

  it("drops the inline height when the field is hidden and measures 0", () => {
    expect(computeComposerHeight({ ...box, scrollHeight: 0 }, 10)).toEqual({ height: null, overflowY: "hidden" });
  });
});

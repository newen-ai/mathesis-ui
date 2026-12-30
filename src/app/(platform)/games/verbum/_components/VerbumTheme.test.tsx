import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { VerbumTheme } from "./VerbumTheme";

describe("VerbumTheme", () => {
  it("shows the word's theme", () => {
    const { container } = render(<VerbumTheme theme="Negocios" label="Temática" />);
    expect(container.textContent).toBe("Temática: Negocios");
  });

  it("shows nothing when the word has no theme", () => {
    for (const theme of [null, undefined, "", "   "]) {
      const { container, unmount } = render(<VerbumTheme theme={theme} label="Temática" />);
      expect(container.innerHTML).toBe("");
      unmount();
    }
  });
});

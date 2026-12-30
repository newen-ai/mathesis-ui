import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ateneoIconOptions } from "../_lib/mock-data";
import { AteneoGroupHeaderIcon, AteneoGroupIcon, DEFAULT_GROUP_ICON_ID, resolveGroupIconId } from "./AteneoGroupIcon";

function drawnIcon(container: HTMLElement) {
  const svg = container.querySelector("svg");
  return { id: svg?.getAttribute("data-group-icon"), drawing: svg?.innerHTML ?? "" };
}

describe("AteneoGroupIcon", () => {
  it.each(ateneoIconOptions.map((option) => option.id))("draws the chosen icon for %s", (id) => {
    const { container } = render(<AteneoGroupIcon icon={id} />);

    const icon = drawnIcon(container);
    expect(icon.id).toBe(id);
    expect(icon.drawing).not.toBe("");
  });

  it("gives every option its own drawing", () => {
    const drawings = ateneoIconOptions.map((option) => drawnIcon(render(<AteneoGroupIcon icon={option.id} />).container).drawing);

    expect(new Set(drawings).size).toBe(ateneoIconOptions.length);
  });

  it.each(["unknown-id", "", null, undefined])("falls back to the default icon for %s", (id) => {
    const { container } = render(<AteneoGroupIcon icon={id} />);

    expect(drawnIcon(container).id).toBe(DEFAULT_GROUP_ICON_ID);
    expect(resolveGroupIconId(id)).toBe(DEFAULT_GROUP_ICON_ID);
  });

  it("uses the given size classes", () => {
    const { container } = render(<AteneoGroupIcon icon="cafe" className="h-5 w-5" />);

    expect(container.querySelector("svg")?.getAttribute("class")).toBe("h-5 w-5");
  });

  it("shows the group's icon in the header tile", () => {
    const { container } = render(<AteneoGroupHeaderIcon icon="puzzle" />);

    expect(drawnIcon(container).id).toBe("puzzle");
  });
});

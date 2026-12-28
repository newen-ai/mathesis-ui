import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { UnreadBadge } from "./UnreadBadge";

describe("UnreadBadge", () => {
  it("renders nothing when there is nothing unread", () => {
    const { container } = render(<UnreadBadge count={0} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the count centered in a fixed-height badge", () => {
    render(<UnreadBadge count={5} className="absolute" />);
    const badge = screen.getByTestId("unread-badge");
    expect(badge).toHaveTextContent("5");
    expect(badge).toHaveClass("inline-flex", "items-center", "justify-center", "h-[1.125rem]", "absolute");
  });

  it("caps the count at 99+", () => {
    render(<UnreadBadge count={120} />);
    expect(screen.getByTestId("unread-badge")).toHaveTextContent("99+");
  });

  it("uses the on-danger text token so it stays readable in dark mode", () => {
    render(<UnreadBadge count={10} />);
    expect(screen.getByTestId("unread-badge")).toHaveClass("text-[var(--on-danger)]");
  });
});

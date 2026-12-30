import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("./TopBar", () => ({ TopBar: () => <nav /> }));

import { ModulePage } from "./ModulePage";

function renderPage(hideHeader = false) {
  render(
    <ModulePage title="Mensajes" subtitle="Conversaciones privadas" hideHeader={hideHeader}>
      <p>contenido</p>
    </ModulePage>
  );
}

describe("ModulePage header", () => {
  it("uses theme tokens for title and subtitle, never fixed colors", () => {
    renderPage();
    const title = screen.getByRole("heading", { level: 1, name: "Mensajes" });
    const subtitle = screen.getByText("Conversaciones privadas");

    expect(title).toHaveClass("sophium-heading-primary");
    expect(subtitle).toHaveClass("text-[var(--text-secondary)]", "text-scale-2");
    for (const el of [title, subtitle]) {
      expect(el.className).not.toMatch(/text-white|slate-/);
    }
  });

  it("keeps the header card compact on mobile", () => {
    renderPage();
    const card = screen.getByRole("heading", { level: 1 }).parentElement;
    expect(card).toHaveClass("px-4", "py-3", "sm:p-6");
  });

  it("keeps the centered column by default", () => {
    renderPage();
    const main = screen.getByRole("main");
    expect(main).toHaveClass("mx-auto", "max-w-5xl", "px-4", "py-6", "sm:px-6", "lg:px-8");
  });

  it("drops the centered column and its padding from md up when fullWidth", () => {
    render(
      <ModulePage title="Mensajes" subtitle="Conversaciones privadas" hideHeader lockDesktopScroll fullWidth>
        <p>contenido</p>
      </ModulePage>
    );
    const main = screen.getByRole("main");
    expect(main.className).not.toMatch(/max-w-5xl|mx-auto|lg:px-8/);
    // Mobile padding stays as before; md:p-0 removes it on desktop.
    expect(main).toHaveClass("w-full", "px-4", "py-6", "sm:px-6", "md:p-0", "md:flex", "md:overflow-hidden");
  });

  it("hides the header when requested but still renders children", () => {
    renderPage(true);
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    expect(screen.getByText("contenido")).toBeInTheDocument();
  });
});

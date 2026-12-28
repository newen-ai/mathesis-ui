import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/perfil" }));
// Never resolves: the gate stays on the "checking" card for the whole test.
vi.mock("@/lib/api/auth", () => ({ getSessionAccessDecision: () => new Promise(() => {}) }));
vi.mock("@/lib/auth/useSessionRefresh", () => ({ useSessionRefresh: () => {} }));

import { SessionGate } from "./SessionGate";

describe("SessionGate", () => {
  it("colors the checking card with theme text tokens so it reads in light and dark", () => {
    render(
      <SessionGate>
        <p>contenido</p>
      </SessionGate>,
    );

    const title = screen.getByText("Verificando sesión");
    const subtitle = screen.getByText(/validando tu acceso/);

    expect(title.className).toContain("text-[var(--text-primary)]");
    expect(subtitle.className).toContain("text-[var(--text-secondary)]");
    for (const element of [title, subtitle]) {
      expect(element.className).not.toMatch(/text-slate-\d+/);
    }
    expect(screen.queryByText("contenido")).not.toBeInTheDocument();
  });
});

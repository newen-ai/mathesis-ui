import { describe, expect, it, vi } from "vitest";

vi.mock("next/font/google", () => ({ Inter: () => ({ variable: "--font-inter" }) }));

describe("root layout viewport", () => {
  it("draws under the system bars so env(safe-area-inset-*) has real values", async () => {
    const { viewport } = await import("./layout");

    expect(viewport).toMatchObject({ width: "device-width", initialScale: 1, viewportFit: "cover" });
  });
});

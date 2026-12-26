import "@/lib/i18n";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const router = { push: vi.fn(), replace: vi.fn(), back: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../../../_components/TopBar", () => ({ TopBar: () => null }));

const api = vi.hoisted(() => ({ changePassword: vi.fn() }));
vi.mock("@/lib/api/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/auth")>()),
  ...api,
}));

import ChangePasswordPage from "./page";

// The page renders the form twice (mobile and desktop layouts); the first copy is enough.
const field = (label: string) => screen.getAllByLabelText(label)[0] as HTMLInputElement;
const mismatch = () => screen.queryAllByText("Las contraseñas no coinciden.");

function fill(label: string, value: string) {
  fireEvent.change(field(label), { target: { value } });
}

beforeEach(() => {
  api.changePassword.mockReset();
});

describe("ChangePasswordPage", () => {
  it("shows the mismatch when leaving the repeat field and clears it while editing", () => {
    render(<ChangePasswordPage />);
    fill("Contraseña nueva", "Nueva123!");
    fill("Repetir contraseña nueva", "Otra123!");
    expect(mismatch()).toHaveLength(0);

    fireEvent.blur(field("Repetir contraseña nueva"));
    expect(mismatch().length).toBeGreaterThan(0);

    fill("Repetir contraseña nueva", "Nueva123!");
    expect(mismatch()).toHaveLength(0);
    fireEvent.blur(field("Repetir contraseña nueva"));
    expect(mismatch()).toHaveLength(0);
  });

  it("clears the mismatch when the new password is corrected to match the repeated one", () => {
    render(<ChangePasswordPage />);
    fill("Contraseña nueva", "Nueva123!");
    fill("Repetir contraseña nueva", "Otra123!");
    fireEvent.blur(field("Repetir contraseña nueva"));
    expect(mismatch().length).toBeGreaterThan(0);

    fill("Contraseña nueva", "Otra123");
    expect(mismatch().length).toBeGreaterThan(0);
    fill("Contraseña nueva", "Otra123!");
    expect(mismatch()).toHaveLength(0);
    fireEvent.blur(field("Contraseña nueva"));
    expect(mismatch()).toHaveLength(0);
  });

  it("shows the mismatch when leaving the new password field with both filled", () => {
    render(<ChangePasswordPage />);
    fill("Repetir contraseña nueva", "Otra123!");
    fill("Contraseña nueva", "Nueva123!");
    fireEvent.blur(field("Contraseña nueva"));
    expect(mismatch().length).toBeGreaterThan(0);
  });

  it("does not flag an empty repeat field on blur", () => {
    render(<ChangePasswordPage />);
    fill("Contraseña nueva", "Nueva123!");
    fireEvent.blur(field("Repetir contraseña nueva"));
    expect(mismatch()).toHaveLength(0);
  });

  it("shows a translated error under the current password for INVALID_CURRENT_PASSWORD", async () => {
    api.changePassword.mockResolvedValue({
      success: false,
      status: 401,
      message: "Current password is incorrect",
      details: { code: "INVALID_CURRENT_PASSWORD" },
    });
    render(<ChangePasswordPage />);
    fill("Contraseña actual", "Vieja123!");
    fill("Contraseña nueva", "Nueva123!");
    fill("Repetir contraseña nueva", "Nueva123!");
    fireEvent.submit(field("Contraseña actual").closest("form") as HTMLFormElement);

    await waitFor(() => {
      expect(screen.getAllByText("La contraseña actual no es correcta.").length).toBeGreaterThan(0);
    });
    expect(screen.queryByText("Current password is incorrect")).toBeNull();
  });
});

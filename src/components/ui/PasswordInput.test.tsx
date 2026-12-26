import "@/lib/i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PasswordInput } from "./PasswordInput";

describe("PasswordInput", () => {
  it("keeps the visibility toggle in the Tab order, right after the field", () => {
    render(<PasswordInput id="pwd" aria-label="Contraseña" />);
    const toggle = screen.getByRole("button", { name: "Mostrar contraseña" });
    expect(toggle.hasAttribute("tabindex")).toBe(false);
    expect(toggle.tabIndex).toBe(0);
    expect(toggle.getAttribute("aria-controls")).toBe("pwd");
  });

  it("toggles the visibility and its label on click", () => {
    render(<PasswordInput aria-label="Contraseña" />);
    const input = screen.getByLabelText("Contraseña");
    expect(input.getAttribute("type")).toBe("password");

    fireEvent.click(screen.getByRole("button", { name: "Mostrar contraseña" }));
    expect(input.getAttribute("type")).toBe("text");
    expect(screen.getByRole("button", { name: "Ocultar contraseña" })).toBeTruthy();
  });

  it("uses the labels passed by the caller over the default ones", () => {
    render(<PasswordInput aria-label="Contraseña" ariaLabels={{ show: "Ver", hide: "Esconder" }} />);
    expect(screen.getByRole("button", { name: "Ver" })).toBeTruthy();
  });
});

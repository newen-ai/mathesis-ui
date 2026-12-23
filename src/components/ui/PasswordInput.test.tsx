import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PasswordInput } from "./PasswordInput";

describe("PasswordInput", () => {
  it("keeps the visibility toggle out of the Tab order", () => {
    render(<PasswordInput aria-label="Contraseña" />);
    const toggle = screen.getByRole("button", { name: "Mostrar contraseña" });
    expect(toggle.getAttribute("tabindex")).toBe("-1");
  });

  it("still toggles the visibility on click", () => {
    render(<PasswordInput aria-label="Contraseña" />);
    const input = screen.getByLabelText("Contraseña");
    expect(input.getAttribute("type")).toBe("password");

    fireEvent.click(screen.getByRole("button", { name: "Mostrar contraseña" }));
    expect(input.getAttribute("type")).toBe("text");
    expect(screen.getByRole("button", { name: "Ocultar contraseña" }).getAttribute("tabindex")).toBe("-1");
  });
});

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ImgHTMLAttributes } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
  default: (props: ImgHTMLAttributes<HTMLImageElement>) => <img {...props} />
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { AteneoGroupForm } from "./AteneoGroupForm";

const NAME_ERROR = "El nombre debe tener entre 3 y 120 caracteres.";

function renderForm(onSubmit = vi.fn().mockResolvedValue(undefined)) {
  const user = userEvent.setup();
  render(
    <AteneoGroupForm
      title="Nuevo grupo"
      submitLabel="Crear"
      submitErrorMessage="No pudimos crear el grupo."
      backHref="/ateneo"
      backLabel="Volver"
      onSubmit={onSubmit}
    />
  );
  return { user, onSubmit };
}

beforeEach(() => {
  Object.values(toast).forEach((mock) => mock.mockReset());
});

describe("AteneoGroupForm", () => {
  it("shows the length error under the name, focuses it and does not submit a 2-character name", async () => {
    const { user, onSubmit } = renderForm();
    await user.type(screen.getByLabelText("Nombre del grupo"), "ab");
    await user.type(screen.getByLabelText("Descripción"), "Un grupo");
    await user.click(screen.getByRole("button", { name: "Crear" }));

    const name = screen.getByLabelText("Nombre del grupo");
    expect(screen.getByRole("alert")).toHaveTextContent(NAME_ERROR);
    expect(name).toHaveAttribute("aria-invalid", "true");
    expect(name).toHaveAccessibleDescription(NAME_ERROR);
    expect(name).toHaveFocus();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("clears the field error when the user edits it", async () => {
    const { user } = renderForm();
    await user.type(screen.getByLabelText("Nombre del grupo"), "ab");
    await user.click(screen.getByRole("button", { name: "Crear" }));
    expect(screen.getByText(NAME_ERROR)).toBeInTheDocument();

    await user.type(screen.getByLabelText("Nombre del grupo"), "c");
    expect(screen.queryByText(NAME_ERROR)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Nombre del grupo")).toHaveAttribute("aria-invalid", "false");
  });

  it("submits a valid group", async () => {
    const { user, onSubmit } = renderForm();
    await user.type(screen.getByLabelText("Nombre del grupo"), "Lógica");
    await user.type(screen.getByLabelText("Descripción"), "Un grupo");
    await user.click(screen.getByRole("button", { name: "Crear" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ name: "Lógica", description: "Un grupo" });
  });

  it("maps backend 400 details to the field instead of a generic toast", async () => {
    const onSubmit = vi.fn().mockRejectedValue(
      Object.assign(new Error("Validation failed"), { details: [{ code: "too_small", path: ["body", "name"], minimum: 3 }] })
    );
    const { user } = renderForm(onSubmit);
    await user.type(screen.getByLabelText("Nombre del grupo"), "abc");
    await user.type(screen.getByLabelText("Descripción"), "Un grupo");
    await user.click(screen.getByRole("button", { name: "Crear" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(NAME_ERROR);
    expect(screen.getByLabelText("Nombre del grupo")).toHaveFocus();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("toasts errors that do not belong to a field", async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error("Network down"));
    const { user } = renderForm(onSubmit);
    await user.type(screen.getByLabelText("Nombre del grupo"), "Lógica");
    await user.type(screen.getByLabelText("Descripción"), "Un grupo");
    await user.click(screen.getByRole("button", { name: "Crear" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("No pudimos crear el grupo."));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

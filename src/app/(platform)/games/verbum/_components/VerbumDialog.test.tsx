import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MOBILE_FOOTER_LAYER_CLASS, MODAL_LAYER_CLASS } from "@/lib/theme/layers";
import { VerbumDialog } from "./VerbumDialog";

const layerValue = (className: string) => Number(className.match(/^z-\[(\d+)\]$/)?.[1]);

describe("VerbumDialog", () => {
  it("renders in a portal on body, on the modal layer above the mobile footer", () => {
    const { container } = render(
      <div style={{ position: "relative", zIndex: 1 }}>
        <VerbumDialog title="¡Lo lograste!" closeLabel="Cerrar" onClose={() => {}}>
          <button type="button">Compartir</button>
        </VerbumDialog>
      </div>
    );

    const dialog = screen.getByRole("dialog", { name: "¡Lo lograste!" });
    const overlay = dialog.parentElement as HTMLElement;

    expect(container.contains(dialog)).toBe(false);
    expect(overlay.parentElement).toBe(document.body);
    expect(overlay.className).toContain(MODAL_LAYER_CLASS);
    expect(dialog.className).toContain("env(safe-area-inset-bottom)");
    expect(layerValue(MODAL_LAYER_CLASS)).toBeGreaterThan(layerValue(MOBILE_FOOTER_LAYER_CLASS));
  });

  it("centers the result dialog on mobile instead of a bottom sheet", () => {
    render(
      <VerbumDialog title="¡Lo lograste!" closeLabel="Cerrar" onClose={() => {}} variant="centered">
        <p>Contenido</p>
      </VerbumDialog>
    );

    const dialog = screen.getByRole("dialog", { name: "¡Lo lograste!" });
    const overlayClasses = (dialog.parentElement as HTMLElement).className.split(/\s+/);

    expect(overlayClasses).toContain("items-center");
    expect(overlayClasses).not.toContain("items-end");
    expect(overlayClasses.join(" ")).toContain("env(safe-area-inset-bottom)");
    expect(dialog.className.split(/\s+/)).toContain("rounded-3xl");
    expect(dialog.className).not.toContain("rounded-t-3xl");
  });

  it("is a bottom sheet on mobile by default", () => {
    render(
      <VerbumDialog title="Ayuda" closeLabel="Cerrar" onClose={() => {}}>
        <p>Contenido</p>
      </VerbumDialog>
    );

    const overlayClasses = (screen.getByRole("dialog").parentElement as HTMLElement).className.split(/\s+/);
    expect(overlayClasses).toContain("items-end");
  });

  it("closes on overlay click and Escape, not on clicks inside the sheet", () => {
    const onClose = vi.fn();
    render(
      <VerbumDialog title="Ayuda" closeLabel="Cerrar" onClose={onClose}>
        <p>Contenido</p>
      </VerbumDialog>
    );

    fireEvent.click(screen.getByText("Contenido"));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("dialog").parentElement as HTMLElement);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

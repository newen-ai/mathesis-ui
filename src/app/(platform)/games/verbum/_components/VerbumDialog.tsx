"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { MODAL_LAYER_CLASS } from "@/lib/theme/layers";

type VerbumDialogProps = {
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
  // "sheet": bottom sheet on mobile. "centered": centered modal at every width (result dialogs).
  variant?: "sheet" | "centered";
};

// Bottom sheet on mobile (or centered, see `variant`), centered modal from sm up. Rendered in a
// portal on the modal layer so it covers the mobile footer. Escape or a click on the overlay closes it.
export function VerbumDialog({ title, closeLabel, onClose, children, variant = "sheet" }: VerbumDialogProps) {
  const centered = variant === "centered";
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return createPortal(
    <div
      className={`fixed inset-0 ${MODAL_LAYER_CLASS} flex justify-center bg-[var(--accent-overlay)] sm:items-center sm:p-4 ${
        centered ? "items-center p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]" : "items-end p-0"
      }`}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`max-h-[88dvh] w-full overflow-y-auto border border-[var(--line)] bg-[var(--surface)] p-5 shadow-xl sm:max-w-md sm:rounded-3xl sm:p-6 ${
          centered ? "max-w-md rounded-3xl" : "rounded-t-3xl pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
        }`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-display text-scale-4 font-semibold text-[var(--heading-primary)]">{title}</h2>
          <button
            type="button"
            autoFocus
            onClick={onClose}
            aria-label={closeLabel}
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-2)]"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}

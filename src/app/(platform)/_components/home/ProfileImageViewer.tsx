"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { MODAL_LAYER_CLASS } from "@/lib/theme/layers";

export type ProfileImageKind = "avatar" | "banner";

type ProfileImageViewerProps = {
  kind: ProfileImageKind;
  imageUrl: string;
  disabled?: boolean;
  onChangeImage: () => void;
  onClose: () => void;
};

const ICON_PROPS = {
  viewBox: "0 0 24 24",
  className: "h-5 w-5",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

// Icon-only action, optionally with a short hover/focus hint under it; the full label stays as the accessible name.
function ViewerIconButton({
  label,
  hint,
  icon,
  disabled = false,
  onClick,
}: {
  label: string;
  hint?: string;
  icon: ReactNode;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="group relative inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/30 bg-black/45 text-white transition hover:bg-black/65 focus-visible:bg-black/65 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {icon}
      {hint ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-0 top-full z-20 mt-2 whitespace-nowrap rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-scale-1 font-medium text-[var(--text-secondary)] opacity-0 shadow-sm transition group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          {hint}
        </span>
      ) : null}
    </button>
  );
}

/** Full-size, uncropped view of the user's own avatar or banner, with an icon to replace it. */
export function ProfileImageViewer({ kind, imageUrl, disabled = false, onChangeImage, onClose }: ProfileImageViewerProps) {
  const { t } = useTranslation("profile");

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const imageLabel = t(kind === "avatar" ? "profileView.imageViewer.avatarAlt" : "profileView.imageViewer.bannerAlt");

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={imageLabel}
      className={`fixed inset-0 ${MODAL_LAYER_CLASS} flex items-center justify-center bg-black/85 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-[calc(0.75rem+env(safe-area-inset-top))]`}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      {/* The actions sit on the image's own corner, not the screen's, so they read as part of the photo. */}
      <div className="relative inline-block max-w-full">
        {/* eslint-disable-next-line @next/next/no-img-element -- stored URL or data URL shown as-is; next/image would need remote host config */}
        <img
          src={imageUrl}
          alt={imageLabel}
          className="block max-h-[calc(100dvh-1.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] max-w-full rounded-xl object-contain shadow-2xl"
        />
        <div
          role="toolbar"
          aria-label={t("profileView.imageViewer.actions")}
          className="absolute right-2 top-2 flex items-center gap-2 sm:right-3 sm:top-3"
        >
          <ViewerIconButton
            label={t(kind === "avatar" ? "profileView.aria.changeProfileImage" : "profileView.aria.changeBannerImage")}
            hint={t("profileView.imageViewer.changeHint")}
            disabled={disabled}
            onClick={onChangeImage}
            icon={
              <svg {...ICON_PROPS}>
                <path d="M4 7h3l2-2h6l2 2h3v12H4z" />
                <circle cx="12" cy="13" r="3" />
              </svg>
            }
          />
          <ViewerIconButton
            label={t("profileView.imageViewer.close")}
            onClick={onClose}
            icon={
              <svg {...ICON_PROPS}>
                <path d="M6 6l12 12" />
                <path d="M18 6 6 18" />
              </svg>
            }
          />
        </div>
      </div>
    </div>,
    document.body
  );
}

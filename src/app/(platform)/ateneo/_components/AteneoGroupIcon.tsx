import type { ReactNode } from "react";
import { ateneoIconOptions } from "../_lib/mock-data";

/** Icon shown when a group has an id that is not in `ateneoIconOptions`. */
export const DEFAULT_GROUP_ICON_ID = "cube";

// One drawing per id of `ateneoIconOptions` (a test checks that none is missing).
const groupIconPaths: Record<string, ReactNode> = {
  cube: (
    <>
      <path d="m4 9 8-4 8 4-8 4-8-4Z" />
      <path d="M6.8 12.8 12 15.4l5.2-2.6" />
    </>
  ),
  cafe: (
    <>
      <path d="M4 7h11v7a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V7Z" />
      <path d="M15 9h2.5a2 2 0 0 1 0 4H15" />
      <path d="M7 4.6v1.8M10 4.6v1.8" />
    </>
  ),
  community: (
    <>
      <circle cx="8.5" cy="9" r="2.2" />
      <circle cx="15.5" cy="10.5" r="2.2" />
      <path d="M4.5 18.5a4 4 0 0 1 8 0" />
      <path d="M11.5 18.5a4 4 0 0 1 8 0" />
    </>
  ),
  idea: (
    <>
      <path d="M9 17.5h6M10 20.5h4" />
      <path d="M12 3.5a5.5 5.5 0 0 0-3.3 9.9c.8.6 1.3 1.5 1.3 2.5v.1h4v-.1c0-1 .5-1.9 1.3-2.5A5.5 5.5 0 0 0 12 3.5Z" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="3.5" />
      <circle cx="12" cy="12" r="1.2" />
    </>
  ),
  puzzle: <path d="M9 4h4a2 2 0 1 1 4 0h3v5a2 2 0 1 1 0 4v5h-5a2 2 0 1 1-4 0H6v-5a2 2 0 1 1 0-4V4h3a2 2 0 1 1 0 4" />,
  spark: <path d="M12 3.5v3M12 17.5v3M4.5 12h3M16.5 12h3M6.9 6.9l2.1 2.1M15 15l2.1 2.1M17.1 6.9 15 9M9 15l-2.1 2.1" />,
  team: (
    <>
      <circle cx="12" cy="7.5" r="2.4" />
      <circle cx="6" cy="10" r="1.9" />
      <circle cx="18" cy="10" r="1.9" />
      <path d="M8 19a4 4 0 0 1 8 0" />
      <path d="M3 18.5a3 3 0 0 1 4.5-2.6M21 18.5a3 3 0 0 0-4.5-2.6" />
    </>
  ),
  gift: (
    <>
      <rect x="4" y="7" width="16" height="13" rx="2" />
      <path d="M12 7v13M4 11h16" />
    </>
  ),
  building: (
    <>
      <path d="M4.5 20V6.5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1V20" />
      <path d="M14.5 20h5V11.5a1 1 0 0 0-1-1h-4" />
    </>
  ),
  home: (
    <>
      <path d="M4.8 10.8 12 5l7.2 5.8V20H4.8V10.8Z" />
      <path d="M9.5 20v-5h5v5" />
    </>
  ),
  medal: (
    <>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M9 12.5 7.8 20 12 17.5 16.2 20 15 12.5" />
    </>
  ),
};

/** Returns the id that will actually be drawn: the given one if known, the default otherwise. */
export function resolveGroupIconId(icon: string | null | undefined): string {
  const isKnown = ateneoIconOptions.some((option) => option.id === icon);
  return isKnown && icon && groupIconPaths[icon] ? icon : DEFAULT_GROUP_ICON_ID;
}

type AteneoGroupIconProps = {
  /** The group's `icon` id (one of `ateneoIconOptions`). */
  icon: string | null | undefined;
  /** Size classes of the drawing. */
  className?: string;
};

/** The icon chosen for a group, the same everywhere it is shown. */
export function AteneoGroupIcon({ icon, className = "h-6 w-6" }: AteneoGroupIconProps) {
  const resolvedId = resolveGroupIconId(icon);

  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      aria-hidden="true"
      data-group-icon={resolvedId}
    >
      {groupIconPaths[resolvedId]}
    </svg>
  );
}

/** The group icon inside its navy tile, as shown next to the group name in the page headers. */
export function AteneoGroupHeaderIcon({ icon }: { icon: AteneoGroupIconProps["icon"] }) {
  return (
    <div className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--navy-900)] text-[var(--brand-500)]">
      <AteneoGroupIcon icon={icon} />
    </div>
  );
}

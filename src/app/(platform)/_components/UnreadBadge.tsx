import { formatBadgeCount } from "./topbar.shared";

type UnreadBadgeProps = {
  count: number;
  /** Positioning classes; the badge itself only owns its size and shape. */
  className?: string;
};

/**
 * Red unread counter: a fixed-height circle for one digit that widens into a pill for more,
 * with the number centered on both axes. Renders nothing when there is nothing unread.
 */
export function UnreadBadge({ count, className = "" }: UnreadBadgeProps) {
  if (count <= 0) {
    return null;
  }

  return (
    <span
      data-testid="unread-badge"
      className={[
        "pointer-events-none inline-flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full",
        "bg-[var(--danger-500)] px-1 text-[0.62rem] font-bold leading-none tabular-nums text-[var(--on-danger)]",
        "ring-2 ring-[var(--surface)]",
        className,
      ].join(" ")}
    >
      {formatBadgeCount(count)}
    </span>
  );
}

/**
 * Corner placement over a nav icon: anchored by its left edge just inside the icon's right edge, so a
 * wider pill grows outward instead of covering the icon.
 */
export const ICON_CORNER_BADGE_CLASS = "absolute -top-2 left-[calc(100%-0.4rem)]";

export type ComposerBoxMetrics = {
  scrollHeight: number;
  lineHeight: number;
  paddingTop: number;
  paddingBottom: number;
  borderTop: number;
  borderBottom: number;
};

export type ComposerHeight = {
  /** Inline height in px, or null to drop it and let `rows` decide. */
  height: number | null;
  overflowY: "auto" | "hidden";
};

/**
 * Height for the auto-growing composer textarea.
 * A textarea inside a hidden ancestor (the mobile footer while the list is shown)
 * reports scrollHeight 0; fixing that as its height squashed the field once it
 * became visible, so in that case the inline height is dropped.
 */
export function computeComposerHeight(metrics: ComposerBoxMetrics, maxLines: number): ComposerHeight {
  if (metrics.scrollHeight <= 0) {
    return { height: null, overflowY: "hidden" };
  }

  const maxHeight =
    metrics.lineHeight * maxLines +
    metrics.paddingTop +
    metrics.paddingBottom +
    metrics.borderTop +
    metrics.borderBottom;

  return {
    height: Math.min(metrics.scrollHeight, maxHeight),
    overflowY: metrics.scrollHeight > maxHeight ? "auto" : "hidden"
  };
}

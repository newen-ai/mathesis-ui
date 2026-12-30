/**
 * Geometry for the avatar and banner crop editors.
 *
 * At scale 1 the image is drawn at the smallest size that still covers the
 * whole frame ("cover"); zooming only enlarges it. Offsets move the image
 * centre relative to the frame centre and are limited so the image edges
 * never enter the frame, so the crop never shows empty areas.
 */

export type Size = { width: number; height: number };

export type CropState = { scale: number; offsetX: number; offsetY: number };

export type DrawRect = { left: number; top: number; width: number; height: number };

export const MIN_CROP_SCALE = 1;
export const MAX_CROP_SCALE = 3;

export const INITIAL_CROP_STATE: CropState = { scale: MIN_CROP_SCALE, offsetX: 0, offsetY: 0 };

function assertPositiveSize(size: Size, label: string): void {
  if (!(size.width > 0) || !(size.height > 0)) {
    throw new Error(`${label} must have a positive width and height`);
  }
}

/** Image size at scale 1: the smallest size, keeping proportions, that covers the frame. */
export function getCoverSize(image: Size, frame: Size): Size {
  assertPositiveSize(image, "image");
  assertPositiveSize(frame, "frame");
  // The limiting side is set to the frame exactly, so an exact fit leaves no sub-pixel drag room.
  if (frame.width / image.width >= frame.height / image.height) {
    return { width: frame.width, height: (image.height * frame.width) / image.width };
  }
  return { width: (image.width * frame.height) / image.height, height: frame.height };
}

export function clampCropScale(scale: number): number {
  if (!Number.isFinite(scale)) {
    return MIN_CROP_SCALE;
  }
  return Math.min(MAX_CROP_SCALE, Math.max(MIN_CROP_SCALE, scale));
}

function clampAxis(offset: number, drawn: number, frame: number): number {
  const limit = Math.max(0, (drawn - frame) / 2);
  return Math.min(limit, Math.max(-limit, offset));
}

/** Scale and offsets limited so the image always covers the frame. */
export function clampCropState(state: CropState, image: Size, frame: Size): CropState {
  const scale = clampCropScale(state.scale);
  const cover = getCoverSize(image, frame);
  return {
    scale,
    offsetX: clampAxis(state.offsetX, cover.width * scale, frame.width),
    offsetY: clampAxis(state.offsetY, cover.height * scale, frame.height),
  };
}

/** Where the image is drawn inside the frame, after clamping the state. */
export function getCropDrawRect(state: CropState, image: Size, frame: Size): DrawRect {
  const clamped = clampCropState(state, image, frame);
  const cover = getCoverSize(image, frame);
  const width = cover.width * clamped.scale;
  const height = cover.height * clamped.scale;
  return {
    left: (frame.width - width) / 2 + clamped.offsetX,
    top: (frame.height - height) / 2 + clamped.offsetY,
    width,
    height,
  };
}

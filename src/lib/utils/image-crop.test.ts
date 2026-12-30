import { describe, expect, it } from "vitest";
import {
  clampCropScale,
  clampCropState,
  getCoverSize,
  getCropDrawRect,
  INITIAL_CROP_STATE,
  MAX_CROP_SCALE,
  MIN_CROP_SCALE,
  type DrawRect,
  type Size,
} from "./image-crop";

const AVATAR_FRAME: Size = { width: 220, height: 220 };
const BANNER_FRAME: Size = { width: 900, height: 150 };

function expectCovers(rect: DrawRect, frame: Size) {
  const epsilon = 1e-9;
  expect(rect.left).toBeLessThanOrEqual(epsilon);
  expect(rect.top).toBeLessThanOrEqual(epsilon);
  expect(rect.left + rect.width).toBeGreaterThanOrEqual(frame.width - epsilon);
  expect(rect.top + rect.height).toBeGreaterThanOrEqual(frame.height - epsilon);
}

describe("getCoverSize", () => {
  it("fills the banner width with a square image (no side bands)", () => {
    expect(getCoverSize({ width: 1000, height: 1000 }, BANNER_FRAME)).toEqual({ width: 900, height: 900 });
  });

  it("fills the banner height with a very wide image (no top/bottom bands)", () => {
    expect(getCoverSize({ width: 3000, height: 300 }, BANNER_FRAME)).toEqual({ width: 1500, height: 150 });
  });

  it("covers a round avatar frame with a portrait image", () => {
    expect(getCoverSize({ width: 400, height: 800 }, AVATAR_FRAME)).toEqual({ width: 220, height: 440 });
  });

  it("enlarges images smaller than the frame", () => {
    expect(getCoverSize({ width: 50, height: 50 }, AVATAR_FRAME)).toEqual({ width: 220, height: 220 });
  });

  it("rejects empty sizes", () => {
    expect(() => getCoverSize({ width: 0, height: 10 }, AVATAR_FRAME)).toThrow();
    expect(() => getCoverSize({ width: 10, height: 10 }, { width: 10, height: 0 })).toThrow();
  });
});

describe("clampCropScale", () => {
  it("keeps the scale between the limits", () => {
    expect(clampCropScale(0.5)).toBe(MIN_CROP_SCALE);
    expect(clampCropScale(2)).toBe(2);
    expect(clampCropScale(10)).toBe(MAX_CROP_SCALE);
    expect(clampCropScale(Number.NaN)).toBe(MIN_CROP_SCALE);
  });
});

describe("clampCropState", () => {
  const portrait: Size = { width: 400, height: 800 };

  it("stops vertical drag at the image edge (the bug: blue band above the circle)", () => {
    const clamped = clampCropState({ scale: 1, offsetX: 0, offsetY: 500 }, portrait, AVATAR_FRAME);
    expect(clamped.offsetY).toBe(110);
    expect(clamped.offsetX).toBe(0);
  });

  it("does not allow moving along an axis where the image exactly fits", () => {
    const clamped = clampCropState({ scale: 1, offsetX: 40, offsetY: -40 }, portrait, AVATAR_FRAME);
    expect(clamped.offsetX).toBe(0);
    expect(clamped.offsetY).toBe(-40);
  });

  it("allows more movement when zoomed in", () => {
    const clamped = clampCropState({ scale: 2, offsetX: 500, offsetY: -500 }, portrait, AVATAR_FRAME);
    expect(clamped).toEqual({ scale: 2, offsetX: 110, offsetY: -330 });
  });

  it("pulls offsets back when zooming out so the frame stays covered", () => {
    const zoomedIn = clampCropState({ scale: 3, offsetX: 220, offsetY: 0 }, portrait, AVATAR_FRAME);
    expect(zoomedIn.offsetX).toBe(220);
    const zoomedOut = clampCropState({ ...zoomedIn, scale: 0.4 }, portrait, AVATAR_FRAME);
    expect(zoomedOut.scale).toBe(1);
    expect(zoomedOut.offsetX).toBeCloseTo(0);
    expect(zoomedOut.offsetY).toBeCloseTo(0);
  });
});

describe("getCropDrawRect", () => {
  it("centres the image at the initial state", () => {
    expect(getCropDrawRect(INITIAL_CROP_STATE, { width: 1000, height: 1000 }, BANNER_FRAME)).toEqual({
      left: 0,
      top: -375,
      width: 900,
      height: 900,
    });
  });

  it("always covers the frame, whatever the drag, zoom and proportions", () => {
    const images: Size[] = [
      { width: 1000, height: 1000 },
      { width: 3000, height: 300 },
      { width: 300, height: 3000 },
      { width: 64, height: 48 },
    ];
    const states = [
      { scale: 1, offsetX: 9999, offsetY: 9999 },
      { scale: 1, offsetX: -9999, offsetY: -9999 },
      { scale: 2.5, offsetX: 9999, offsetY: -9999 },
      { scale: 0.2, offsetX: -300, offsetY: 300 },
      { scale: 7, offsetX: 0, offsetY: 0 },
    ];

    for (const frame of [AVATAR_FRAME, BANNER_FRAME]) {
      for (const image of images) {
        for (const state of states) {
          expectCovers(getCropDrawRect(state, image, frame), frame);
        }
      }
    }
  });
});

"use client";

import { CSSProperties, PointerEvent, RefObject, useEffect, useRef, useState } from "react";
import {
  clampCropScale,
  clampCropState,
  getCropDrawRect,
  MAX_CROP_SCALE,
  MIN_CROP_SCALE,
  type CropState,
  type Size,
} from "@/lib/utils/image-crop";

const WHEEL_SCALE_STEP = 0.08;

type ImageCropFrameProps = {
  imageSrc: string;
  imageSize: Size;
  value: CropState;
  onChange: (next: CropState) => void;
  /** Size used until the frame is measured (and in tests, where layout is empty). */
  fallbackFrameSize: Size;
  ariaLabel: string;
  className: string;
  style?: CSSProperties;
  frameRef?: RefObject<HTMLDivElement | null>;
};

type Gesture =
  | { mode: "drag"; startX: number; startY: number; start: CropState }
  | { mode: "pinch"; startDistance: number; start: CropState };

type Point = { x: number; y: number };

function distance(first: Point, second: Point): number {
  return Math.hypot(second.x - first.x, second.y - first.y);
}

/** Inner size of the frame (without its border), which is where the image is drawn. */
export function getFrameContentSize(node: HTMLElement): Size {
  const rect = node.getBoundingClientRect();
  return { width: rect.width - node.clientLeft * 2, height: rect.height - node.clientTop * 2 };
}

/**
 * Crop area shared by the avatar and banner editors. Drag (mouse, touch or
 * pen), pinch and wheel zoom go through `clampCropState`, so the image always
 * covers the frame.
 */
export function ImageCropFrame({
  imageSrc,
  imageSize,
  value,
  onChange,
  fallbackFrameSize,
  ariaLabel,
  className,
  style,
  frameRef,
}: ImageCropFrameProps) {
  const ownRef = useRef<HTMLDivElement | null>(null);
  const pointersRef = useRef(new Map<number, Point>());
  const gestureRef = useRef<Gesture | null>(null);
  const [measuredSize, setMeasuredSize] = useState<Size | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const frameSize = measuredSize ?? fallbackFrameSize;

  // Kept in refs so the native wheel listener (registered once) sees fresh values.
  const latest = useRef({ value, onChange, imageSize, frameSize });
  useEffect(() => {
    latest.current = { value, onChange, imageSize, frameSize };
  });

  const setRefs = (node: HTMLDivElement | null) => {
    ownRef.current = node;
    if (frameRef) {
      frameRef.current = node;
    }
  };

  useEffect(() => {
    const node = ownRef.current;
    if (!node || typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(() => {
      const size = getFrameContentSize(node);
      if (size.width > 0 && size.height > 0) {
        setMeasuredSize(size);
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // React's onWheel is passive, so preventDefault (to keep the page from scrolling) needs a native listener.
  useEffect(() => {
    const node = ownRef.current;
    if (!node) {
      return;
    }
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const current = latest.current;
      const step = event.deltaY > 0 ? -WHEEL_SCALE_STEP : WHEEL_SCALE_STEP;
      current.onChange(
        clampCropState({ ...current.value, scale: current.value.scale + step }, current.imageSize, current.frameSize)
      );
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, []);

  const displayed = clampCropState(value, imageSize, frameSize);
  const rect = getCropDrawRect(displayed, imageSize, frameSize);

  const restartGesture = () => {
    const points = [...pointersRef.current.values()];
    if (points.length >= 2) {
      gestureRef.current = { mode: "pinch", startDistance: distance(points[0], points[1]), start: displayed };
    } else if (points.length === 1) {
      gestureRef.current = { mode: "drag", startX: points[0].x, startY: points[0].y, start: displayed };
    } else {
      gestureRef.current = null;
    }
    setIsDragging(points.length > 0);
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    restartGesture();
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) {
      return;
    }
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const gesture = gestureRef.current;
    const points = [...pointersRef.current.values()];
    if (!gesture) {
      return;
    }

    if (gesture.mode === "drag" && points.length === 1) {
      onChange(
        clampCropState(
          {
            ...gesture.start,
            offsetX: gesture.start.offsetX + points[0].x - gesture.startX,
            offsetY: gesture.start.offsetY + points[0].y - gesture.startY,
          },
          imageSize,
          frameSize
        )
      );
      return;
    }

    if (gesture.mode === "pinch" && points.length >= 2 && gesture.startDistance > 0) {
      const ratio = distance(points[0], points[1]) / gesture.startDistance;
      onChange(clampCropState({ ...gesture.start, scale: gesture.start.scale * ratio }, imageSize, frameSize));
    }
  };

  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.delete(event.pointerId)) {
      return;
    }
    restartGesture();
  };

  return (
    <div
      ref={setRefs}
      className={`${className} ${isDragging ? "cursor-grabbing" : "cursor-grab"}`}
      style={{ ...style, touchAction: "none" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- local data URL being cropped; next/image adds nothing here */}
      <img
        src={imageSrc}
        alt={ariaLabel}
        draggable={false}
        className="pointer-events-none absolute max-w-none select-none"
        style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
      />
    </div>
  );
}

type CropZoomSliderProps = {
  value: CropState;
  onChange: (next: CropState) => void;
  ariaLabel: string;
};

/**
 * Visible zoom control. At the minimum zoom the image fits one side of the frame exactly, so it
 * can only move along the other one; zooming in is what frees the other axis.
 * Offsets are clamped by `ImageCropFrame` when drawing and saving.
 */
export function CropZoomSlider({ value, onChange, ariaLabel }: CropZoomSliderProps) {
  return (
    <input
      type="range"
      min={MIN_CROP_SCALE}
      max={MAX_CROP_SCALE}
      step={0.01}
      value={clampCropScale(value.scale)}
      onChange={(event) => onChange({ ...value, scale: Number(event.target.value) })}
      aria-label={ariaLabel}
      className="mt-4 w-full max-w-[420px] accent-[var(--brand-700)]"
    />
  );
}

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MAX_CROP_SCALE, MIN_CROP_SCALE } from "@/lib/utils/image-crop";
import { CropZoomSlider } from "./ImageCropFrame";

describe("CropZoomSlider", () => {
  it("changes only the scale and keeps the offsets", () => {
    const onChange = vi.fn();
    render(<CropZoomSlider value={{ scale: 1, offsetX: 4, offsetY: -7 }} onChange={onChange} ariaLabel="Zoom" />);

    fireEvent.change(screen.getByRole("slider", { name: "Zoom" }), { target: { value: "2.5" } });

    expect(onChange).toHaveBeenCalledWith({ scale: 2.5, offsetX: 4, offsetY: -7 });
  });

  it("spans the editor zoom range and shows an out-of-range scale clamped", () => {
    render(<CropZoomSlider value={{ scale: 9, offsetX: 0, offsetY: 0 }} onChange={() => {}} ariaLabel="Zoom" />);
    const slider = screen.getByRole("slider", { name: "Zoom" });

    expect(slider).toHaveAttribute("min", String(MIN_CROP_SCALE));
    expect(slider).toHaveAttribute("max", String(MAX_CROP_SCALE));
    expect(slider).toHaveValue(String(MAX_CROP_SCALE));
  });
});

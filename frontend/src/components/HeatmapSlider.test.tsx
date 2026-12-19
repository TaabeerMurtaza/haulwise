import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HeatmapSlider } from "./HeatmapSlider";

afterEach(() => {
  cleanup();
});

describe("HeatmapSlider", () => {
  it("shows the selected forecast hour and reports slider changes", () => {
    const onChange = vi.fn();

    render(
      <HeatmapSlider
        hour={0}
        hourCount={18}
        hourLabel="Dec 19, 1:00 PM UTC"
        onChange={onChange}
      />,
    );

    expect(screen.getByLabelText("Forecast hour")).toHaveValue("0");
    expect(screen.getByLabelText("Forecast hour")).toHaveAttribute("max", "17");
    expect(screen.getByText("Hour 0 · Dec 19, 1:00 PM UTC")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Forecast hour"), {
      target: { value: "1" },
    });

    expect(onChange).toHaveBeenCalledWith(1);
  });
});

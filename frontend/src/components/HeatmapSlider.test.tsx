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
    expect(
      screen.getByText(/one hour before departure through one hour after/i),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Forecast hour"), {
      target: { value: "1" },
    });

    expect(onChange).toHaveBeenCalledWith(1);
  });

  it("marks trip start and end on the forecast slider", () => {
    render(
      <HeatmapSlider
        hour={0}
        hourCount={18}
        hourLabel="Dec 19, 1:00 PM UTC"
        startHour={1}
        endHour={16}
        onChange={() => undefined}
      />,
    );

    expect(screen.getByRole("button", { name: "Start" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "End" })).toBeInTheDocument();
    expect(screen.getByTestId("slider-start-tick")).toBeInTheDocument();
    expect(screen.getByTestId("slider-end-tick")).toBeInTheDocument();
  });

  it("jumps to trip start or end when those labels are clicked", () => {
    const onChange = vi.fn();

    render(
      <HeatmapSlider
        hour={4}
        hourCount={18}
        hourLabel="Dec 19, 5:00 PM UTC"
        startHour={1}
        endHour={16}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    fireEvent.click(screen.getByRole("button", { name: "End" }));

    expect(onChange).toHaveBeenNthCalledWith(1, 1);
    expect(onChange).toHaveBeenNthCalledWith(2, 16);
  });

  it("places the end mark at the arrival instant instead of the nearest hour", () => {
    const onChange = vi.fn();

    render(
      <HeatmapSlider
        hour={0}
        hourCount={18}
        hourLabel="Dec 19, 1:00 PM UTC"
        startHour={1}
        endHour={15.95}
        onChange={onChange}
      />,
    );

    expect(screen.getByTestId("slider-end-tick")).toHaveStyle({
      left: `${(15.95 / 17) * 100}%`,
    });
    expect(screen.getByRole("button", { name: "End" })).toHaveStyle({
      left: `${(15.95 / 17) * 100}%`,
    });

    fireEvent.click(screen.getByRole("button", { name: "End" }));
    expect(onChange).toHaveBeenCalledWith(16);
  });
});

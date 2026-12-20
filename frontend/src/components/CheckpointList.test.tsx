import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { Checkpoint } from "../lib/types";
import { CheckpointList } from "./CheckpointList";

const CHECKPOINTS: Checkpoint[] = [
  {
    mile: 0,
    lat: 41.8781,
    lon: -87.6298,
    arrival_at: "2026-12-20T08:00:00-06:00",
    wind_mph: 18.2,
    rain_in_hr: 0,
    snow_in_hr: 0,
    risk: "low",
    risk_drivers: ["wind"],
  },
  {
    mile: 25,
    lat: 41.5,
    lon: -88.1,
    arrival_at: "2026-12-20T08:28:00-06:00",
    wind_mph: 38.4,
    rain_in_hr: 0.12,
    snow_in_hr: 0,
    risk: "high",
    risk_drivers: ["wind"],
  },
];

afterEach(() => {
  cleanup();
});

describe("CheckpointList", () => {
  it("lists checkpoints for the selected route", () => {
    render(
      <CheckpointList
        routeLabel="Route B"
        checkpoints={CHECKPOINTS}
        timeZone="America/Chicago"
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Route B checkpoints" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Mile 0.0")).toBeInTheDocument();
    expect(screen.getByText("Mile 25.0")).toBeInTheDocument();
    expect(screen.getByText("Low")).toBeInTheDocument();
    expect(screen.getByText("High")).toBeInTheDocument();
    expect(screen.getByText("18.2 mph")).toBeInTheDocument();
    expect(screen.getByText("Driven by wind")).toBeInTheDocument();
    expect(screen.getAllByText(/Driven by/)).toHaveLength(1);
    expect(screen.getByText("0.12 in/hr rain")).toBeInTheDocument();
    expect(screen.getByText(/Dec 20, 8:00 AM/)).toBeInTheDocument();
  });
});

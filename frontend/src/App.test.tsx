import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";

const PLAN_RESPONSE = {
  origin: {
    label: "Chicago, Illinois, United States",
    lat: 41.8781,
    lon: -87.6298,
    timezone: "America/Chicago",
  },
  destination: {
    label: "Dallas, Texas, United States",
    lat: 32.7767,
    lon: -96.797,
    timezone: "America/Chicago",
  },
  departure_at: "2026-12-20T08:00:00-06:00",
  load_weight_lb: 36000,
  sample_interval_miles: 25,
  recommended_route_id: "route-2",
  warnings: [],
  routes: [
    {
      id: "route-2",
      label: "Route B",
      geometry: { type: "LineString", coordinates: [] },
      distance_miles: 970.4,
      duration_seconds: 54000,
      eta: "2026-12-20T23:00:00-06:00",
      no_travel_miles: 0,
      severe_miles: 0,
      high_miles: 40,
      moderate_miles: 180,
      low_miles: 750.4,
      average_risk: 1.42,
      checkpoints: [],
    },
    {
      id: "route-1",
      label: "Route A",
      geometry: { type: "LineString", coordinates: [] },
      distance_miles: 979.9,
      duration_seconds: 55000,
      eta: "2026-12-20T23:16:00-06:00",
      no_travel_miles: 0,
      severe_miles: 12.5,
      high_miles: 20,
      moderate_miles: 100,
      low_miles: 847.4,
      average_risk: 1.66,
      checkpoints: [],
    },
  ],
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("App", () => {
  it("renders the Haulwise product heading", () => {
    render(<App />);

    expect(
      screen.getByRole("heading", { name: "Haulwise" }),
    ).toBeInTheDocument();
  });

  it("renders the trip form fields", () => {
    render(<App />);

    expect(screen.getByLabelText("Origin")).toBeInTheDocument();
    expect(screen.getByLabelText("Destination")).toBeInTheDocument();
    expect(screen.getByLabelText("Departure")).toBeInTheDocument();
    expect(screen.getByLabelText("Load weight (lb)")).toBeInTheDocument();
    expect(screen.getByLabelText("Sample interval")).toBeInTheDocument();
  });

  it("submits the trip and shows ranked route cards", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => PLAN_RESPONSE,
      }),
    );

    render(<App />);

    await user.type(screen.getByLabelText("Origin"), "Chicago, IL");
    await user.type(screen.getByLabelText("Destination"), "Dallas, TX");
    await user.type(screen.getByLabelText("Departure"), "2026-12-20T08:00");
    await user.clear(screen.getByLabelText("Load weight (lb)"));
    await user.type(screen.getByLabelText("Load weight (lb)"), "36000");
    await user.click(screen.getByRole("button", { name: "Compare routes" }));

    expect(await screen.findByText("Route B")).toBeInTheDocument();
    expect(screen.getByText("Recommended")).toBeInTheDocument();
    expect(screen.getByText("Route A")).toBeInTheDocument();
    expect(screen.getByText(/Dec 20, 11:00 PM/)).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      "/api/plan",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("shows an error when planning fails", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({ error: "Origin could not be geocoded" }),
      }),
    );

    render(<App />);

    await user.type(screen.getByLabelText("Origin"), "Nowhere");
    await user.type(screen.getByLabelText("Destination"), "Dallas, TX");
    await user.type(screen.getByLabelText("Departure"), "2026-12-20T08:00");
    await user.type(screen.getByLabelText("Load weight (lb)"), "36000");
    await user.click(screen.getByRole("button", { name: "Compare routes" }));

    expect(
      await screen.findByText("Origin could not be geocoded"),
    ).toBeInTheDocument();
  });
});

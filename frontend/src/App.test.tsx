import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";

vi.mock("./components/RouteMap", () => ({
  RouteMap: ({
    selectedRouteId,
    heatmapHour,
    heatmapVisible,
    onSelectRoute,
  }: {
    selectedRouteId: string;
    heatmapHour?: number;
    heatmapVisible?: boolean;
    onSelectRoute?: (routeId: string) => void;
  }) => (
    <div role="region" aria-label="Route map">
      Selected {selectedRouteId}
      {heatmapHour !== undefined ? ` Hour ${heatmapHour}` : ""}
      {heatmapVisible === false ? " Heatmap hidden" : ""}
      <button type="button" onClick={() => onSelectRoute?.("route-1")}>
        Select route on map
      </button>
    </div>
  ),
}));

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
      checkpoints: [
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
      ],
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
      checkpoints: [
        {
          mile: 50,
          lat: 40.1,
          lon: -89.2,
          arrival_at: "2026-12-20T09:10:00-06:00",
          wind_mph: 41.5,
          rain_in_hr: 0.3,
          snow_in_hr: 0,
          risk: "high",
          risk_drivers: ["wind", "rain"],
        },
      ],
    },
  ],
};

const HEATMAP_RESPONSE = {
  generated_at: "2026-12-19T13:00:00Z",
  hour_labels: Array.from({ length: 49 }, (_, hour) =>
    new Date(Date.UTC(2026, 11, 19, 13 + hour)).toISOString().replace(".000Z", "Z"),
  ),
  departure_at: "2026-12-20T08:00:00-06:00",
  arrival_at: "2026-12-20T23:00:00-06:00",
  points: [
    {
      lat: 41.88,
      lon: -87.63,
      risk_by_hour: Array.from({ length: 49 }, (_, hour) =>
        hour === 12 ? "high" : "low",
      ),
      wind_mph_by_hour: Array.from({ length: 49 }, () => 18),
      rain_in_hr_by_hour: Array.from({ length: 49 }, () => 0),
      snow_in_hr_by_hour: Array.from({ length: 49 }, () => 0),
    },
  ],
};

function mockApi(planBody: unknown, ok = true) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo) => {
      const url = String(input);
      if (url.startsWith("/api/places")) {
        return {
          ok: true,
          json: async () => ({ results: [] }),
        };
      }
      if (url === "/api/heatmap") {
        return {
          ok: true,
          json: async () => HEATMAP_RESPONSE,
        };
      }
      return {
        ok,
        json: async () => planBody,
      };
    }),
  );
}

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
    expect(screen.getByLabelText("Departure")).toHaveAttribute("max");
    expect(screen.getByLabelText("Departure")).toHaveAttribute("min");
    expect(screen.getByLabelText("Load weight (lb)")).toBeInTheDocument();
    expect(screen.getByLabelText("Sample interval")).toBeInTheDocument();
  });

  it("sets the departure minimum to the next local minute", () => {
    const pad = (value: number) => String(value).padStart(2, "0");
    const localDateTime = (value: Date) =>
      `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(value.getHours())}:${pad(value.getMinutes())}`;
    const nextLocalMinute = (value: Date) =>
      localDateTime(new Date(value.getTime() + 60 * 1000));

    const before = nextLocalMinute(new Date());
    render(<App />);
    const after = nextLocalMinute(new Date());

    const departure = screen.getByLabelText("Departure");
    expect([before, after]).toContain(departure.getAttribute("min"));
    expect(departure.getAttribute("min")).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/,
    );
  });

  it("submits the trip and shows ranked route cards", async () => {
    const user = userEvent.setup();
    mockApi(PLAN_RESPONSE);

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
    expect(screen.getByRole("region", { name: "Route map" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Route B checkpoints" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Selected route-2/)).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      "/api/plan",
      expect.objectContaining({ method: "POST" }),
    );
    expect(fetch).toHaveBeenCalledWith(
      "/api/heatmap",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining("departure_at"),
      }),
    );
  });

  it("selects a route card and shows that route's checkpoints", async () => {
    const user = userEvent.setup();
    mockApi(PLAN_RESPONSE);

    render(<App />);

    await user.type(screen.getByLabelText("Origin"), "Chicago, IL");
    await user.type(screen.getByLabelText("Destination"), "Dallas, TX");
    await user.type(screen.getByLabelText("Departure"), "2026-12-20T08:00");
    await user.type(screen.getByLabelText("Load weight (lb)"), "36000");
    await user.click(screen.getByRole("button", { name: "Compare routes" }));

    await screen.findByRole("heading", { name: "Route B checkpoints" });
    await user.click(screen.getByRole("button", { name: "Route A" }));

    expect(
      screen.getByRole("heading", { name: "Route A checkpoints" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Mile 50.0")).toBeInTheDocument();
    expect(screen.getByText(/Selected route-1/)).toBeInTheDocument();
  });

  it("selects a route from the map and shows that route's checkpoints", async () => {
    const user = userEvent.setup();
    mockApi(PLAN_RESPONSE);

    render(<App />);

    await user.type(screen.getByLabelText("Origin"), "Chicago, IL");
    await user.type(screen.getByLabelText("Destination"), "Dallas, TX");
    await user.type(screen.getByLabelText("Departure"), "2026-12-20T08:00");
    await user.type(screen.getByLabelText("Load weight (lb)"), "36000");
    await user.click(screen.getByRole("button", { name: "Compare routes" }));

    await screen.findByRole("heading", { name: "Route B checkpoints" });
    await user.click(screen.getByRole("button", { name: "Select route on map" }));

    expect(
      screen.getByRole("heading", { name: "Route A checkpoints" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Selected route-1/)).toBeInTheDocument();
  });

  it("shows corridor weather loading until the heatmap arrives", async () => {
    const user = userEvent.setup();
    let resolveHeatmap: ((value: unknown) => void) | undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo) => {
        const url = String(input);
        if (url.startsWith("/api/places")) {
          return { ok: true, json: async () => ({ results: [] }) };
        }
        if (url === "/api/heatmap") {
          return {
            ok: true,
            json: () =>
              new Promise((resolve) => {
                resolveHeatmap = resolve;
              }),
          };
        }
        return { ok: true, json: async () => PLAN_RESPONSE };
      }),
    );

    render(<App />);

    await user.type(screen.getByLabelText("Origin"), "Chicago, IL");
    await user.type(screen.getByLabelText("Destination"), "Dallas, TX");
    await user.type(screen.getByLabelText("Departure"), "2026-12-20T08:00");
    await user.type(screen.getByLabelText("Load weight (lb)"), "36000");
    await user.click(screen.getByRole("button", { name: "Compare routes" }));

    expect(await screen.findByText("Loading corridor weather…")).toBeInTheDocument();
    resolveHeatmap?.(HEATMAP_RESPONSE);
    expect(await screen.findByLabelText("Forecast hour")).toBeInTheDocument();
  });

  it("loads the corridor heatmap once and updates the hour from the slider", async () => {
    const user = userEvent.setup();
    mockApi(PLAN_RESPONSE);

    render(<App />);

    await user.type(screen.getByLabelText("Origin"), "Chicago, IL");
    await user.type(screen.getByLabelText("Destination"), "Dallas, TX");
    await user.type(screen.getByLabelText("Departure"), "2026-12-20T08:00");
    await user.type(screen.getByLabelText("Load weight (lb)"), "36000");
    await user.click(screen.getByRole("button", { name: "Compare routes" }));

    expect(await screen.findByLabelText("Forecast hour")).toBeInTheDocument();
    expect(screen.getByText("Start")).toBeInTheDocument();
    expect(screen.getByText("End")).toBeInTheDocument();
    expect(screen.getByText(/Hour 0 ·/)).toBeInTheDocument();
    expect(screen.getByText("Selected route-2 Hour 0")).toBeInTheDocument();
    expect(
      vi.mocked(fetch).mock.calls.filter(([url]) => url === "/api/heatmap"),
    ).toHaveLength(1);

    fireEvent.change(screen.getByLabelText("Forecast hour"), {
      target: { value: "1" },
    });

    expect(screen.getByText(/Hour 1 ·/)).toBeInTheDocument();
    expect(screen.getByText("Selected route-2 Hour 1")).toBeInTheDocument();
    expect(
      vi.mocked(fetch).mock.calls.filter(([url]) => url === "/api/heatmap"),
    ).toHaveLength(1);

    await user.click(screen.getByLabelText("Show corridor weather"));
    expect(screen.getByText("Selected route-2 Hour 1 Heatmap hidden")).toBeInTheDocument();
  });

  it("shows an error when planning fails", async () => {
    const user = userEvent.setup();
    mockApi({ error: "Origin could not be geocoded" }, false);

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

  it("clears the previous trip while planning a second one", async () => {
    const user = userEvent.setup();
    let planCalls = 0;
    let resolveSecondPlan: ((value: unknown) => void) | undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo) => {
        const url = String(input);
        if (url.startsWith("/api/places")) {
          return { ok: true, json: async () => ({ results: [] }) };
        }
        if (url === "/api/heatmap") {
          return { ok: true, json: async () => HEATMAP_RESPONSE };
        }
        planCalls += 1;
        if (planCalls === 1) {
          return {
            ok: true,
            json: async () => ({
              ...PLAN_RESPONSE,
              warnings: ["Wind may slow the recommended route."],
            }),
          };
        }
        return {
          ok: true,
          json: () =>
            new Promise((resolve) => {
              resolveSecondPlan = resolve;
            }),
        };
      }),
    );

    render(<App />);

    await user.type(screen.getByLabelText("Origin"), "Cheyenne, WY");
    await user.type(screen.getByLabelText("Destination"), "Denver, CO");
    await user.type(screen.getByLabelText("Departure"), "2026-12-20T08:00");
    await user.clear(screen.getByLabelText("Load weight (lb)"));
    await user.type(screen.getByLabelText("Load weight (lb)"), "36000");
    await user.click(screen.getByRole("button", { name: "Compare routes" }));

    expect(await screen.findByText("Recommended")).toBeInTheDocument();
    expect(await screen.findByLabelText("Forecast hour")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Route B checkpoints" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Wind may slow the recommended route."),
    ).toBeInTheDocument();

    await user.clear(screen.getByLabelText("Origin"));
    await user.type(screen.getByLabelText("Origin"), "Seattle, WA");
    await user.clear(screen.getByLabelText("Destination"));
    await user.type(screen.getByLabelText("Destination"), "Portland, OR");
    await user.click(screen.getByRole("button", { name: "Compare routes" }));

    expect(screen.getByRole("button", { name: "Planning…" })).toBeInTheDocument();
    expect(screen.queryByText("Recommended")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Forecast hour")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Route B checkpoints" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("Wind may slow the recommended route."),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Route map" })).not.toBeInTheDocument();

    resolveSecondPlan?.(PLAN_RESPONSE);
    expect(await screen.findByText("Recommended")).toBeInTheDocument();
    expect(await screen.findByLabelText("Forecast hour")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Route B checkpoints" }),
    ).toBeInTheDocument();
  });

  it("ignores a stale heatmap after a second Compare", async () => {
    const user = userEvent.setup();
    let heatmapCalls = 0;
    let resolveFirstHeatmap: ((value: unknown) => void) | undefined;
    let resolveSecondHeatmap: ((value: unknown) => void) | undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo) => {
        const url = String(input);
        if (url.startsWith("/api/places")) {
          return { ok: true, json: async () => ({ results: [] }) };
        }
        if (url === "/api/heatmap") {
          heatmapCalls += 1;
          if (heatmapCalls === 1) {
            return {
              ok: true,
              json: () =>
                new Promise((resolve) => {
                  resolveFirstHeatmap = resolve;
                }),
            };
          }
          return {
            ok: true,
            json: () =>
              new Promise((resolve) => {
                resolveSecondHeatmap = resolve;
              }),
          };
        }
        return { ok: true, json: async () => PLAN_RESPONSE };
      }),
    );

    render(<App />);

    await user.type(screen.getByLabelText("Origin"), "Cheyenne, WY");
    await user.type(screen.getByLabelText("Destination"), "Denver, CO");
    await user.type(screen.getByLabelText("Departure"), "2026-12-20T08:00");
    await user.clear(screen.getByLabelText("Load weight (lb)"));
    await user.type(screen.getByLabelText("Load weight (lb)"), "36000");
    await user.click(screen.getByRole("button", { name: "Compare routes" }));

    expect(await screen.findByText("Route B")).toBeInTheDocument();
    expect(screen.getByText("Loading corridor weather…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Compare routes" })).toBeEnabled();

    await user.clear(screen.getByLabelText("Origin"));
    await user.type(screen.getByLabelText("Origin"), "Seattle, WA");
    await user.clear(screen.getByLabelText("Destination"));
    await user.type(screen.getByLabelText("Destination"), "Portland, OR");
    await user.click(screen.getByRole("button", { name: "Compare routes" }));

    expect(await screen.findByText("Route B")).toBeInTheDocument();
    expect(screen.getByText("Loading corridor weather…")).toBeInTheDocument();
    expect(heatmapCalls).toBe(2);

    await act(async () => {
      resolveFirstHeatmap?.(HEATMAP_RESPONSE);
    });

    expect(screen.queryByLabelText("Forecast hour")).not.toBeInTheDocument();
    expect(screen.getByText("Loading corridor weather…")).toBeInTheDocument();
    expect(screen.getByText("Route B")).toBeInTheDocument();

    await act(async () => {
      resolveSecondHeatmap?.(HEATMAP_RESPONSE);
    });
    expect(await screen.findByLabelText("Forecast hour")).toBeInTheDocument();
  });

  it("keeps the previous trip cleared when a second plan fails", async () => {
    const user = userEvent.setup();
    let planCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo) => {
        const url = String(input);
        if (url.startsWith("/api/places")) {
          return { ok: true, json: async () => ({ results: [] }) };
        }
        if (url === "/api/heatmap") {
          return { ok: true, json: async () => HEATMAP_RESPONSE };
        }
        planCalls += 1;
        if (planCalls === 1) {
          return { ok: true, json: async () => PLAN_RESPONSE };
        }
        return {
          ok: false,
          json: async () => ({ error: "Origin could not be geocoded" }),
        };
      }),
    );

    render(<App />);

    await user.type(screen.getByLabelText("Origin"), "Cheyenne, WY");
    await user.type(screen.getByLabelText("Destination"), "Denver, CO");
    await user.type(screen.getByLabelText("Departure"), "2026-12-20T08:00");
    await user.clear(screen.getByLabelText("Load weight (lb)"));
    await user.type(screen.getByLabelText("Load weight (lb)"), "36000");
    await user.click(screen.getByRole("button", { name: "Compare routes" }));

    expect(await screen.findByText("Recommended")).toBeInTheDocument();

    await user.clear(screen.getByLabelText("Origin"));
    await user.type(screen.getByLabelText("Origin"), "Nowhere");
    await user.click(screen.getByRole("button", { name: "Compare routes" }));

    expect(
      await screen.findByText("Origin could not be geocoded"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Recommended")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Route B checkpoints" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Route map" })).not.toBeInTheDocument();
  });

  it("keeps a forecast-window error visible after planning fails", async () => {
    const user = userEvent.setup();
    mockApi(
      {
        error:
          "The trip must finish within 15 days from now. Weather outside that window can be inaccurate.",
      },
      false,
    );

    render(<App />);

    await user.type(screen.getByLabelText("Origin"), "Chicago, IL");
    await user.type(screen.getByLabelText("Destination"), "Dallas, TX");
    await user.type(screen.getByLabelText("Departure"), "2026-12-20T08:00");
    await user.type(screen.getByLabelText("Load weight (lb)"), "36000");
    await user.click(screen.getByRole("button", { name: "Compare routes" }));

    expect(
      await screen.findByText(
        "The trip must finish within 15 days from now. Weather outside that window can be inaccurate.",
      ),
    ).toBeInTheDocument();
  });
});

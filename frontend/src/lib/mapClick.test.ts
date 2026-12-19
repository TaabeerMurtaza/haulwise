import { describe, expect, it } from "vitest";
import { routeIdFromClick } from "./mapClick";

describe("routeIdFromClick", () => {
  it("returns the clicked route id from a route line feature", () => {
    expect(
      routeIdFromClick([
        {
          layer: { id: "route-lines-hit" },
          properties: { id: "route-1" },
        },
      ]),
    ).toBe("route-1");
  });

  it("ignores checkpoint clicks", () => {
    expect(
      routeIdFromClick([
        {
          layer: { id: "checkpoint-circles" },
          properties: { mile: 25 },
        },
      ]),
    ).toBeNull();
  });

  it("prefers a different route when the selected route overlaps the click", () => {
    expect(
      routeIdFromClick(
        [
          {
            layer: { id: "checkpoint-circles" },
            properties: { mile: 75 },
          },
          {
            layer: { id: "route-lines-hit" },
            properties: { id: "route-2" },
          },
          {
            layer: { id: "route-lines-hit" },
            properties: { id: "route-3" },
          },
        ],
        "route-2",
      ),
    ).toBe("route-3");
  });
});

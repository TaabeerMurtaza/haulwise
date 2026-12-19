import { describe, expect, it } from "vitest";
import { RISK_COLOR, RISK_LABEL } from "./risk";

describe("risk display", () => {
  it("labels every risk class", () => {
    expect(RISK_LABEL.low).toBe("Low");
    expect(RISK_LABEL.moderate).toBe("Moderate");
    expect(RISK_LABEL.high).toBe("High");
    expect(RISK_LABEL.severe).toBe("Severe");
    expect(RISK_LABEL.no_travel).toBe("No Travel");
  });

  it("assigns a distinct color to every risk class", () => {
    const colors = Object.values(RISK_COLOR);
    expect(new Set(colors).size).toBe(5);
    expect(RISK_COLOR.low).toMatch(/^#/);
    expect(RISK_COLOR.no_travel).toMatch(/^#/);
  });
});

import type { RiskClass } from "./types";

export const RISK_LABEL: Record<RiskClass, string> = {
  low: "Low",
  moderate: "Moderate",
  high: "High",
  severe: "Severe",
  no_travel: "No Travel",
};

export const RISK_COLOR: Record<RiskClass, string> = {
  low: "#2f9e44",
  moderate: "#f08c00",
  high: "#e8590c",
  severe: "#c92a2a",
  no_travel: "#5c1a1a",
};

export const ROUTE_COLOR = ["#1f6feb", "#0f766e", "#b45309"] as const;

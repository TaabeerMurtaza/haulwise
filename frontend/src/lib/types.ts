export type RiskClass = "low" | "moderate" | "high" | "severe" | "no_travel";

export type SampleInterval = 10 | 25 | 50;

export interface Place {
  label: string;
  lat: number;
  lon: number;
  timezone: string;
}

export interface Checkpoint {
  mile: number;
  lat: number;
  lon: number;
  arrival_at: string;
  wind_mph: number;
  rain_in_hr: number;
  snow_in_hr: number;
  risk: RiskClass;
  risk_drivers: string[];
}

export interface RouteResult {
  id: string;
  label: string;
  geometry: {
    type: "LineString";
    coordinates: number[][];
  };
  distance_miles: number;
  duration_seconds: number;
  eta: string;
  no_travel_miles: number;
  severe_miles: number;
  high_miles: number;
  moderate_miles: number;
  low_miles: number;
  average_risk: number;
  checkpoints: Checkpoint[];
}

export interface PlanResponse {
  origin: Place;
  destination: Place;
  departure_at: string;
  load_weight_lb: number;
  sample_interval_miles: SampleInterval;
  recommended_route_id: string;
  warnings: string[];
  routes: RouteResult[];
}

export interface PlaceSuggestion {
  label: string;
  lat: number;
  lon: number;
}

export type PlanLocation = string | PlaceSuggestion;

export interface PlanRequest {
  origin: PlanLocation;
  destination: PlanLocation;
  departure_at: string;
  load_weight_lb: number;
  sample_interval_miles: SampleInterval;
}

export interface HeatmapPoint {
  lat: number;
  lon: number;
  risk_by_hour: RiskClass[];
  wind_mph_by_hour: number[];
  rain_in_hr_by_hour: number[];
  snow_in_hr_by_hour: number[];
}

export interface HeatmapResponse {
  generated_at: string;
  departure_at: string;
  arrival_at: string;
  hour_labels: string[];
  points: HeatmapPoint[];
}

export interface HeatmapRequest {
  load_weight_lb: number;
  departure_at: string;
  routes: Array<{
    id: string;
    eta: string;
    geometry: RouteResult["geometry"];
  }>;
}

export interface ApiError {
  error: string;
  fields?: Record<string, string>;
}

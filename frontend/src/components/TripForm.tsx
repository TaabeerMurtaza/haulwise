import { useState, type FormEvent } from "react";
import type { PlanRequest, SampleInterval } from "../lib/types";

interface TripFormProps {
  disabled: boolean;
  onSubmit: (payload: PlanRequest) => void;
}

export function TripForm({ disabled, onSubmit }: TripFormProps) {
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [departureAt, setDepartureAt] = useState("");
  const [loadWeight, setLoadWeight] = useState("");
  const [interval, setInterval] = useState<SampleInterval>(25);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit({
      origin: origin.trim(),
      destination: destination.trim(),
      departure_at: departureAt,
      load_weight_lb: Number(loadWeight),
      sample_interval_miles: interval,
    });
  }

  return (
    <form className="trip-form" onSubmit={handleSubmit}>
      <label>
        Origin
        <input
          name="origin"
          value={origin}
          onChange={(event) => setOrigin(event.target.value)}
          autoComplete="off"
          required
        />
      </label>
      <label>
        Destination
        <input
          name="destination"
          value={destination}
          onChange={(event) => setDestination(event.target.value)}
          autoComplete="off"
          required
        />
      </label>
      <label>
        Departure
        <input
          name="departure"
          type="datetime-local"
          value={departureAt}
          onChange={(event) => setDepartureAt(event.target.value)}
          required
        />
      </label>
      <label>
        Load weight (lb)
        <input
          name="load"
          type="number"
          min="1"
          step="1"
          value={loadWeight}
          onChange={(event) => setLoadWeight(event.target.value)}
          required
        />
      </label>
      <label>
        Sample interval
        <select
          name="interval"
          value={interval}
          onChange={(event) =>
            setInterval(Number(event.target.value) as SampleInterval)
          }
        >
          <option value={10}>10 miles</option>
          <option value={25}>25 miles</option>
          <option value={50}>50 miles</option>
        </select>
      </label>
      <button type="submit" disabled={disabled}>
        {disabled ? "Planning…" : "Compare routes"}
      </button>
    </form>
  );
}

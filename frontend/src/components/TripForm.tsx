import { useState, type FormEvent } from "react";
import { PlaceField } from "./PlaceField";
import { departureMaxLocal, departureMinLocal, sampleDepartureLocal } from "../lib/format";
import type { PlaceSuggestion, PlanLocation, PlanRequest, SampleInterval } from "../lib/types";

interface TripFormProps {
  disabled: boolean;
  onSubmit: (payload: PlanRequest) => void;
}

function toPlanLocation(
  query: string,
  selected: PlaceSuggestion | null,
): PlanLocation {
  if (selected && selected.label === query.trim()) {
    return selected;
  }
  return query.trim();
}

export function TripForm({ disabled, onSubmit }: TripFormProps) {
  const [origin, setOrigin] = useState("Chicago, IL");
  const [destination, setDestination] = useState("Dallas, TX");
  const [originPlace, setOriginPlace] = useState<PlaceSuggestion | null>(null);
  const [destinationPlace, setDestinationPlace] =
    useState<PlaceSuggestion | null>(null);
  const [departureAt, setDepartureAt] = useState(sampleDepartureLocal);
  const [loadWeight, setLoadWeight] = useState("36000");
  const [interval, setInterval] = useState<SampleInterval>(25);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit({
      origin: toPlanLocation(origin, originPlace),
      destination: toPlanLocation(destination, destinationPlace),
      departure_at: departureAt,
      load_weight_lb: Number(loadWeight),
      sample_interval_miles: interval,
    });
  }

  return (
    <form className="trip-form" onSubmit={handleSubmit}>
      <PlaceField
        label="Origin"
        name="origin"
        value={origin}
        disabled={disabled}
        allowCurrentLocation
        onChange={(value) => {
          setOrigin(value);
          setOriginPlace(null);
        }}
        onSelect={(place) => {
          setOrigin(place.label);
          setOriginPlace(place);
        }}
      />
      <PlaceField
        label="Destination"
        name="destination"
        value={destination}
        disabled={disabled}
        onChange={(value) => {
          setDestination(value);
          setDestinationPlace(null);
        }}
        onSelect={(place) => {
          setDestination(place.label);
          setDestinationPlace(place);
        }}
      />
      <label>
        Departure
        <input
          name="departure"
          type="datetime-local"
          value={departureAt}
          min={departureMinLocal()}
          max={departureMaxLocal()}
          onChange={(event) => setDepartureAt(event.target.value)}
          aria-describedby="departure-hint"
          required
        />
      </label>
      <p id="departure-hint" className="field-hint">
        Departure is interpreted in the origin time zone.
      </p>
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

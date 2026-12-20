/** Place autocomplete with optional current-location origin. */

import { useEffect, useId, useState } from "react";
import { reversePlace, searchPlaces } from "../lib/api";
import type { PlaceSuggestion } from "../lib/types";

interface PlaceFieldProps {
  label: string;
  name: string;
  value: string;
  disabled?: boolean;
  allowCurrentLocation?: boolean;
  onChange: (value: string) => void;
  onSelect: (place: PlaceSuggestion) => void;
}

export function PlaceField({
  label,
  name,
  value,
  disabled = false,
  allowCurrentLocation = false,
  onChange,
  onSelect,
}: PlaceFieldProps) {
  const listId = useId();
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [lockedLabel, setLockedLabel] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const query = value.trim();
  const open =
    focused &&
    !disabled &&
    query.length >= 3 &&
    query !== lockedLabel &&
    suggestions.length > 0;

  useEffect(() => {
    if (disabled || query.length < 3 || query === lockedLabel) {
      return;
    }

    const controller = new AbortController();
    const handle = window.setTimeout(() => {
      void searchPlaces(query, controller.signal)
        .then((results) => {
          setSuggestions(results);
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setSuggestions([]);
          }
        });
    }, 300);

    return () => {
      window.clearTimeout(handle);
      controller.abort();
    };
  }, [disabled, lockedLabel, query]);

  function choose(place: PlaceSuggestion) {
    setLockedLabel(place.label);
    onSelect(place);
    setSuggestions([]);
  }

  function useCurrentLocation() {
    if (!navigator.geolocation) {
      setLocationError("Current location is not available in this browser.");
      return;
    }

    setLocating(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lon = position.coords.longitude;
        void reversePlace(lat, lon)
          .then((place) => {
            choose(place);
          })
          .catch(() => {
            choose({ label: "Current location", lat, lon });
          })
          .finally(() => {
            setLocating(false);
          });
      },
      () => {
        setLocating(false);
        setLocationError("Unable to read the current location.");
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  }

  return (
    <div className="place-field">
      <div className="place-label-row">
        <label htmlFor={name}>{label}</label>
        {allowCurrentLocation ? (
          <button
            type="button"
            className="current-location"
            disabled={disabled || locating}
            onClick={useCurrentLocation}
          >
            {locating ? "Locating…" : "Use current location"}
          </button>
        ) : null}
      </div>
      <span className="place-input">
        <input
          id={name}
          name={name}
          value={value}
          disabled={disabled}
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          required
          onFocus={() => setFocused(true)}
          onBlur={() => {
            window.setTimeout(() => setFocused(false), 150);
          }}
          onChange={(event) => {
            setLockedLabel(null);
            onChange(event.target.value);
          }}
        />
        {open ? (
          <ul id={listId} className="place-suggestions" role="listbox">
            {suggestions.map((place) => (
              <li key={`${place.label}-${place.lat}-${place.lon}`}>
                <button
                  type="button"
                  role="option"
                  onClick={() => choose(place)}
                >
                  {place.label}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </span>
      {locationError ? (
        <p className="status error" role="alert">
          {locationError}
        </p>
      ) : null}
    </div>
  );
}

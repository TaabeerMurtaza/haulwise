import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlaceField } from "./PlaceField";
import type { PlaceSuggestion } from "../lib/types";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function OriginField({
  allowCurrentLocation = false,
  onSelect = () => undefined,
}: {
  allowCurrentLocation?: boolean;
  onSelect?: (place: PlaceSuggestion) => void;
}) {
  const [value, setValue] = useState("");
  return (
    <PlaceField
      label="Origin"
      name="origin"
      value={value}
      allowCurrentLocation={allowCurrentLocation}
      onChange={setValue}
      onSelect={(place) => {
        setValue(place.label);
        onSelect(place);
      }}
    />
  );
}

describe("PlaceField", () => {
  it("shows place suggestions after the user types", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          results: [
            {
              label: "Chicago, Illinois, United States",
              lat: 41.8755616,
              lon: -87.6244212,
            },
          ],
        }),
      }),
    );

    render(<OriginField />);

    await user.type(screen.getByLabelText("Origin"), "Chi");

    expect(
      await screen.findByRole("option", {
        name: "Chicago, Illinois, United States",
      }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith(
        "/api/places?q=Chi",
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
    });

    await user.click(
      screen.getByRole("option", {
        name: "Chicago, Illinois, United States",
      }),
    );
    expect(screen.getByLabelText("Origin")).toHaveValue(
      "Chicago, Illinois, United States",
    );
  });

  it("fills the origin from the current location", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          label: "Chicago, Illinois, United States",
          lat: 41.8781,
          lon: -87.6298,
        }),
      }),
    );
    vi.stubGlobal("navigator", {
      geolocation: {
        getCurrentPosition: (success: PositionCallback) => {
          success({
            coords: { latitude: 41.8781, longitude: -87.6298 },
          } as GeolocationPosition);
        },
      },
    });

    render(<OriginField allowCurrentLocation onSelect={onSelect} />);

    await user.click(screen.getByRole("button", { name: "Use current location" }));

    await waitFor(() => {
      expect(onSelect).toHaveBeenCalledWith({
        label: "Chicago, Illinois, United States",
        lat: 41.8781,
        lon: -87.6298,
      });
    });
  });
});

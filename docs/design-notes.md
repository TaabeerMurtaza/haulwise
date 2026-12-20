# Design notes

These choices keep the recommendation conservative and the map readable. The numeric thresholds and load rules live in [risk-model.md](risk-model.md).

## Ranking

Routes are sorted by fewest No Travel miles first, then Severe, High, average risk, and travel time. A closed or unsafe stretch is worse than a severe stretch, so No Travel is the first sort key. If every route has No Travel miles, Haulwise still recommends the least-bad option and shows a warning.

## Weather classes

Rain and snow tables list overlapping endpoints such as `0.10–0.25` and `0.25–0.50`. Implementation uses the next band at each shared endpoint, so `0.25` in/hr rain is High and `1.00` in/hr rain stays Severe. Only rain above `1.00` and snow above `3.0` are No Travel.

Effective wind is the higher of sustained wind and gusts. A 51 mph gust is treated as 51 mph even when sustained wind is lower.

## Sampling and ETA

Checkpoints sit at mile 0, every 10, 25, or 50 miles, and at the destination. Arrival time uses Mapbox step durations when they are available. Weather is interpolated to that arrival time. A 50-mile interval adds a warning because a short Moderate or Severe stretch can fall between samples.

## Forecast window

Departure must be in the future and within 14 days. The trip must finish within 15 days. Open-Meteo is asked only for the days needed to cover arrival, including the next hour when interpolation needs it.

## Heatmap slider

The slider covers the trip window: one hour before departure through one hour after the latest arrival. If departure is less than one hour away, the window starts at the current hour. That keeps the hours the truck can actually meet on screen. The client caches the hourly series, so moving the slider does not refetch weather.

## Errors

Expected failures return JSON `{ "error": "...", "fields"?: { ... } }`. The UI shows that message, or a short fallback if the body is not JSON.

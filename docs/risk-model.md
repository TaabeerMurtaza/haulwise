# Risk model

Each checkpoint is classified from wind, rain, snow, and load weight. The checkpoint class is the worst of the three weather hazards after load rules are applied to wind.

Severity order: Low < Moderate < High < Severe < No Travel.

## Wind

Wind speed is the higher of sustained wind and gusts, in mph.

| Class | Threshold |
| --- | --- |
| Low | `< 25` |
| Moderate | `25–34` |
| High | `35–44` |
| Severe | `45–54` |
| No Travel | `≥ 55` |

Implementation bounds: `[0, 25)`, `[25, 35)`, `[35, 45)`, `[45, 55)`, `[55, ∞)`.

### Load overrides

Applied after the base wind class:

| Condition | Result |
| --- | --- |
| Wind `≥ 55` mph, any load | No Travel |
| Wind `45–54` mph and load `> 30,000` lb | No Travel |
| Wind `35–44` mph and load `> 40,000` lb | Severe |

Load does not change rain or snow classes. A load of exactly 30,000 lb or 40,000 lb does not trigger an override.

## Rain

Rain rate is rain plus showers, in inches per hour.

| Class | Threshold |
| --- | --- |
| Low | `< 0.10` |
| Moderate | `0.10–0.25` |
| High | `0.25–0.50` |
| Severe | `0.50–1.00` |
| No Travel | `> 1.00` |

`1.00` in/hr is Severe. Only rates above `1.00` are No Travel.

## Snow

Snowfall is measured in inches per hour.

| Class | Threshold |
| --- | --- |
| Low | `< 0.5` |
| Moderate | `0.5–1.0` |
| High | `1.0–2.0` |
| Severe | `2.0–3.0` |
| No Travel | `> 3.0` |

`3.0` in/hr is Severe. Only rates above `3.0` are No Travel.

## Route metrics

Each segment between consecutive checkpoints inherits the worse of the two endpoint classes. Segment length is added to that class’s mile total.

Average risk is the distance-weighted mean of Low=1, Moderate=2, High=3, Severe=4, No Travel=5.

## Recommendation

Routes are sorted by:

1. Fewest No Travel miles
2. Fewest Severe miles
3. Fewest High miles
4. Lowest average risk
5. Shortest travel time

The first route is recommended. If every route contains No Travel miles, Haulwise still recommends the least-bad option and shows a warning.

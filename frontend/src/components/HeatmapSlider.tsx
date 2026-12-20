/** Trip-window forecast slider with start and end marks. */

interface HeatmapSliderProps {
  hour: number;
  hourCount: number;
  hourLabel: string;
  startHour?: number;
  endHour?: number;
  onChange: (hour: number) => void;
}

function markOffset(hour: number, hourCount: number): string {
  const max = Math.max(hourCount - 1, 1);
  return `${(hour / max) * 100}%`;
}

export function HeatmapSlider({
  hour,
  hourCount,
  hourLabel,
  startHour,
  endHour,
  onChange,
}: HeatmapSliderProps) {
  const showMarks = startHour !== undefined && endHour !== undefined;

  return (
    <section className="heatmap-slider" aria-label="Corridor heatmap">
      <div className="heatmap-slider-header">
        <h2>Corridor weather</h2>
        <p>
          Hour {hour} · {hourLabel}
        </p>
      </div>
      <p className="heatmap-window-note">
        The slider covers the trip window, from one hour before departure
        through one hour after the latest arrival.
      </p>
      <label>
        Forecast hour
        <span className="heatmap-slider-control">
          <input
            type="range"
            min={0}
            max={Math.max(hourCount - 1, 0)}
            step={1}
            value={hour}
            onChange={(event) => onChange(Number(event.target.value))}
          />
          {showMarks ? (
            <>
              <span
                className="heatmap-slider-tick"
                data-testid="slider-start-tick"
                style={{ left: markOffset(startHour, hourCount) }}
              />
              <span
                className="heatmap-slider-tick"
                data-testid="slider-end-tick"
                style={{ left: markOffset(endHour, hourCount) }}
              />
            </>
          ) : null}
        </span>
      </label>
      {showMarks ? (
        <div className="heatmap-slider-marks">
          <button
            type="button"
            style={{ left: markOffset(startHour, hourCount) }}
            onClick={() => onChange(Math.round(startHour))}
          >
            Start
          </button>
          <button
            type="button"
            style={{ left: markOffset(endHour, hourCount) }}
            onClick={() => onChange(Math.round(endHour))}
          >
            End
          </button>
        </div>
      ) : null}
      <ul className="heatmap-legend">
        <li>
          <span className="risk-dot" style={{ background: "#2f9e44" }} />
          Low
        </li>
        <li>
          <span className="risk-dot" style={{ background: "#f08c00" }} />
          Moderate
        </li>
        <li>
          <span className="risk-dot" style={{ background: "#e8590c" }} />
          High
        </li>
        <li>
          <span className="risk-dot" style={{ background: "#c92a2a" }} />
          Severe
        </li>
        <li>
          <span className="risk-dot" style={{ background: "#5c1a1a" }} />
          No Travel
        </li>
      </ul>
    </section>
  );
}

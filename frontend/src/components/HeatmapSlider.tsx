interface HeatmapSliderProps {
  hour: number;
  hourCount: number;
  hourLabel: string;
  onChange: (hour: number) => void;
}

export function HeatmapSlider({
  hour,
  hourCount,
  hourLabel,
  onChange,
}: HeatmapSliderProps) {
  return (
    <section className="heatmap-slider" aria-label="Corridor heatmap">
      <div className="heatmap-slider-header">
        <h2>Corridor weather</h2>
        <p>
          Hour {hour} · {hourLabel}
        </p>
      </div>
      <label>
        Forecast hour
        <input
          type="range"
          min={0}
          max={Math.max(hourCount - 1, 0)}
          step={1}
          value={hour}
          onChange={(event) => onChange(Number(event.target.value))}
        />
      </label>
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

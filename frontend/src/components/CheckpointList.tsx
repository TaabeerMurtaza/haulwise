import { formatDateTime } from "../lib/format";
import { RISK_COLOR, RISK_LABEL } from "../lib/risk";
import type { Checkpoint } from "../lib/types";

interface CheckpointListProps {
  routeLabel: string;
  checkpoints: Checkpoint[];
  timeZone: string;
}

export function CheckpointList({
  routeLabel,
  checkpoints,
  timeZone,
}: CheckpointListProps) {
  return (
    <section className="checkpoint-list" aria-label={`${routeLabel} checkpoints`}>
      <h2>{routeLabel} checkpoints</h2>
      <ol>
        {checkpoints.map((checkpoint) => (
          <li key={`${checkpoint.mile}-${checkpoint.arrival_at}`}>
            <span
              className="risk-dot"
              style={{ background: RISK_COLOR[checkpoint.risk] }}
              aria-hidden="true"
            />
            <div>
              <p className="checkpoint-mile">
                Mile {checkpoint.mile.toFixed(1)}
              </p>
              <p>
                <span>{RISK_LABEL[checkpoint.risk]}</span>
                {" · "}
                {formatDateTime(checkpoint.arrival_at, timeZone)}
              </p>
              {checkpoint.risk !== "low" && checkpoint.risk_drivers.length ? (
                <p>Driven by {checkpoint.risk_drivers.join(", ")}</p>
              ) : null}
              <p>
                <span>{checkpoint.wind_mph.toFixed(1)} mph</span>
                {" · "}
                <span>{checkpoint.rain_in_hr.toFixed(2)} in/hr rain</span>
                {" · "}
                <span>{checkpoint.snow_in_hr.toFixed(2)} in/hr snow</span>
              </p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

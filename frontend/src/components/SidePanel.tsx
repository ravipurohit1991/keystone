import type { Graph } from "../api/types";
import { percent, timeAgo } from "../lib/utils";
import { statusColor, stressColor } from "../theme";
import type { Selection } from "./StructureCanvas";

interface Props {
  graph: Graph;
  onSelect: (selection: Selection) => void;
}

const ATTENTION_THRESHOLD = 0.25;

export function SidePanel({ graph, onSelect }: Props) {
  const stressed = graph.decisions
    .filter((d) => d.state === "active" && d.stress >= ATTENTION_THRESHOLD)
    .sort((a, b) => b.stress - a.stress);

  return (
    <aside className="side-panel">
      <section>
        <h2 className="panel-heading">Under stress</h2>
        {stressed.length === 0 ? (
          <p style={{ color: "#7E94B5", fontSize: 13, margin: 0 }}>
            Nothing under stress. The structure is sound.
          </p>
        ) : (
          stressed.map((decision) => (
            <div
              key={decision.id}
              className="stressed-row"
              onClick={() => onSelect({ kind: "decision", id: decision.id })}
            >
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <span style={{ color: "#DCE7F7", fontSize: 13, fontWeight: 600 }}>
                  {decision.title}
                </span>
                <span
                  className="mono-label"
                  style={{ color: stressColor(decision.stress), fontWeight: 700 }}
                >
                  {percent(decision.stress)}
                </span>
              </div>
              <div className="stress-meter">
                <div
                  style={{
                    width: `${decision.stress * 100}%`,
                    background: stressColor(decision.stress),
                  }}
                />
              </div>
            </div>
          ))
        )}
      </section>
      <section>
        <h2 className="panel-heading">Tremor log</h2>
        {graph.tremors.length === 0 ? (
          <p style={{ color: "#7E94B5", fontSize: 13, margin: 0 }}>
            No tremors yet. When an assumption's status changes, it is recorded here.
          </p>
        ) : (
          graph.tremors.map((tremor) => (
            <div
              key={tremor.id}
              className="tremor-entry"
              style={{ borderLeftColor: statusColor[tremor.new_status] }}
            >
              <div className="mono-label" style={{ color: "#7E94B5" }}>
                {timeAgo(tremor.created_at)}
              </div>
              <div
                style={{ color: "#DCE7F7", fontSize: 13, fontWeight: 600, cursor: "pointer" }}
                onClick={() => onSelect({ kind: "assumption", id: tremor.assumption_id })}
              >
                {tremor.assumption_title}
              </div>
              <div className="mono-label" style={{ margin: "3px 0" }}>
                <span style={{ color: statusColor[tremor.old_status] }}>
                  {tremor.old_status.toUpperCase()}
                </span>
                <span style={{ color: "#7E94B5" }}> → </span>
                <span style={{ color: statusColor[tremor.new_status] }}>
                  {tremor.new_status.toUpperCase()}
                </span>
              </div>
              {tremor.note && (
                <div style={{ color: "#A9BCD8", fontSize: 12, lineHeight: 1.45 }}>
                  {tremor.note}
                </div>
              )}
            </div>
          ))
        )}
      </section>
    </aside>
  );
}

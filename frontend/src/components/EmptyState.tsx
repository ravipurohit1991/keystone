import { Button, Spinner } from "@fluentui/react-components";

interface Props {
  onLoadDemo: () => void;
  demoLoading: boolean;
  onNewAssumption: () => void;
}

export function EmptyState({ onLoadDemo, demoLoading, onNewAssumption }: Props) {
  return (
    <div className="empty-overlay">
      <div className="empty-card">
        <div className="brand-mark" style={{ margin: "0 auto 16px", width: 40, height: 40 }} />
        <h2 style={{ color: "#DCE7F7", margin: "0 0 8px", letterSpacing: "0.08em" }}>
          An empty blueprint
        </h2>
        <p style={{ color: "#A9BCD8", fontSize: 13.5, lineHeight: 1.6, margin: "0 0 24px" }}>
          Keystone maps what your decisions <em>rest on</em>. Lay assumptions as foundations, build
          decisions on top of them, and when reality shifts an assumption, watch the stress travel
          through everything you built.
        </p>
        <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
          <Button appearance="primary" onClick={onLoadDemo} disabled={demoLoading}>
            {demoLoading ? <Spinner size="tiny" /> : "Load demo structure"}
          </Button>
          <Button onClick={onNewAssumption}>Lay the first foundation</Button>
        </div>
      </div>
    </div>
  );
}

import { Button, Switch, Tooltip } from "@fluentui/react-components";
import { AddRegular, ArrowMaximizeRegular } from "@fluentui/react-icons";

import { stressColor } from "../theme";

interface Props {
  integrity: number | null;
  supersededCount: number;
  showSuperseded: boolean;
  onToggleSuperseded: (checked: boolean) => void;
  onFit: () => void;
  onNewAssumption: () => void;
  onNewDecision: () => void;
}

export function TopBar({
  integrity,
  supersededCount,
  showSuperseded,
  onToggleSuperseded,
  onFit,
  onNewAssumption,
  onNewDecision,
}: Props) {
  return (
    <header className="top-bar">
      <div className="brand">
        <div className="brand-mark" />
        <div>
          <div className="brand-name">KEYSTONE</div>
          <div className="brand-tag">belief-dependency engineering</div>
        </div>
      </div>
      <div className="top-spacer" />
      {integrity !== null && (
        <Tooltip
          content="Average structural soundness of your active decisions: 100% means every foundation still holds."
          relationship="description"
        >
          <div className="integrity-chip">
            <span className="mono-label" style={{ color: "#7E94B5" }}>
              INTEGRITY
            </span>
            <span
              className="mono-label"
              style={{ color: stressColor(1 - integrity), fontSize: 14, fontWeight: 700 }}
            >
              {Math.round(integrity * 100)}%
            </span>
          </div>
        </Tooltip>
      )}
      {supersededCount > 0 && (
        <Switch
          label={`Superseded (${supersededCount})`}
          checked={showSuperseded}
          onChange={(_, data) => onToggleSuperseded(data.checked)}
        />
      )}
      <Tooltip content="Fit the structure to the window" relationship="label">
        <Button appearance="subtle" icon={<ArrowMaximizeRegular />} onClick={onFit} />
      </Tooltip>
      <Button icon={<AddRegular />} onClick={onNewAssumption}>
        Assumption
      </Button>
      <Button appearance="primary" icon={<AddRegular />} onClick={onNewDecision}>
        Decision
      </Button>
    </header>
  );
}

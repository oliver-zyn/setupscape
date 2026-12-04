import type { CSSProperties, FocusEvent } from "react";
import type { SlotGroupId } from "@/lib/scene/slots";
import {
  MARKER_ACCENT,
  type LabelPoints,
  type SlotMarkerModel,
} from "./markers";
import styles from "./SlotLabels.module.css";

/** Leva a cor dos discos ao CSS dos rótulos, sem repetir o valor. */
const LAYER_STYLE = { "--marker-accent": MARKER_ACCENT } as CSSProperties;

interface SlotLabelsProps {
  markers: readonly SlotMarkerModel[];
  points: LabelPoints;
  /** Painel que mostra o grupo escolhido. */
  panelId: string;
  selectedGroup: SlotGroupId | null;
  isActive: (groupId: SlotGroupId) => boolean;
  onHoverChange: (groupId: SlotGroupId, hovered: boolean) => void;
  onFocusChange: (groupId: SlotGroupId, focused: boolean) => void;
  onSelect: (groupId: SlotGroupId) => void;
}

/** Rótulos clicáveis sobre o canvas, na ponta da haste de cada marcador. */
export function SlotLabels({
  markers,
  points,
  panelId,
  selectedGroup,
  isActive,
  onHoverChange,
  onFocusChange,
  onSelect,
}: SlotLabelsProps) {
  return (
    <div className={styles.layer} style={LAYER_STYLE}>
      {markers.map(({ groupId, label, actionLabel, filled }) => {
        const point = points[groupId];
        if (!point) {
          return null;
        }
        // O clique também foca o botão; só o foco de teclado destaca o disco.
        function handleFocus(event: FocusEvent<HTMLButtonElement>) {
          if (event.currentTarget.matches(":focus-visible")) {
            onFocusChange(groupId, true);
          }
        }
        return (
          <button
            key={groupId}
            type="button"
            className={styles.label}
            style={{ left: point.x, top: point.y }}
            data-active={isActive(groupId)}
            data-filled={filled}
            aria-label={actionLabel}
            aria-current={groupId === selectedGroup ? "true" : undefined}
            aria-controls={panelId}
            onClick={() => onSelect(groupId)}
            onPointerEnter={() => onHoverChange(groupId, true)}
            onPointerLeave={() => onHoverChange(groupId, false)}
            onFocus={handleFocus}
            onBlur={() => onFocusChange(groupId, false)}
          >
            <span className={styles.icon} aria-hidden="true">
              {filled ? "✓" : "+"}
            </span>
            <span className={styles.text}>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

"use client";

import { useMemo, useRef, type CSSProperties, type FocusEvent } from "react";
import type { SlotGroupId } from "@/lib/scene/slots";
import { NO_INSETS, type StageInsets } from "@/lib/ui/stage-insets";
import { useSceneStore } from "@/store/SceneStoreProvider";
import type { ScreenPoint } from "./camera";
import { useLayerBox, useMediaQuery } from "./marker-hooks";
import {
  COMPACT_SCENE_WIDTH,
  coveredRects,
  freeSceneWidth,
  LABEL_ICON,
  LABEL_ICON_GAP,
  MARKER_METRICS,
  markerSize,
  openShift,
  placeMarkers,
  restingDisplay,
  shownDisplay,
  type MarkerMetrics,
  type MarkerRequest,
  type MarkerSpot,
  type MarkerSpots,
} from "./marker-layout";
import {
  MARKER_ACCENT,
  MARKER_TEXTS,
  groupProductNames,
  markerAccessibleName,
  type MarkerProjections,
  type SlotMarkerModel,
} from "./markers";
import styles from "./SlotLabels.module.css";

/** A cor e as medidas dos marcadores no CSS: as mesmas do cálculo do lugar. */
function layerStyleOf(metrics: MarkerMetrics): CSSProperties {
  return {
    "--marker-accent": MARKER_ACCENT,
    "--marker-dot": `${metrics.dot}px`,
    "--marker-pip": `${metrics.pip}px`,
    "--marker-plus": `${metrics.plus}px`,
    "--marker-label-height": `${metrics.labelHeight}px`,
    "--marker-pad-start": `${metrics.padStart}px`,
    "--marker-pad-end": `${metrics.padEnd}px`,
    "--marker-hit": `${metrics.hit}px`,
    "--marker-icon": `${LABEL_ICON}px`,
    "--marker-icon-gap": `${LABEL_ICON_GAP}px`,
  } as CSSProperties;
}

const NO_SHIFT: ScreenPoint = { x: 0, y: 0 };

/** Lugar em repouso e, aberta perto da borda, o quanto a etiqueta anda para caber. */
function markerStyleOf(spot: MarkerSpot, shift: ScreenPoint): CSSProperties {
  return {
    left: spot.x,
    top: spot.y,
    "--marker-open-x": `${shift.x}px`,
    "--marker-open-y": `${shift.y}px`,
  } as CSSProperties;
}

interface SlotLabelsProps {
  markers: readonly SlotMarkerModel[];
  projections: MarkerProjections;
  /** Faixas do canvas cobertas pela interface: os marcadores ficam fora delas. */
  insets?: StageInsets;
  /** Painel que mostra o grupo escolhido. */
  panelId: string;
  selectedGroup: SlotGroupId | null;
  isActive: (groupId: SlotGroupId) => boolean;
  onHoverChange: (groupId: SlotGroupId, hovered: boolean) => void;
  onFocusChange: (groupId: SlotGroupId, focused: boolean) => void;
  /** O rótulo clicado vai junto: recebe o foco de volta quando o seletor fecha. */
  onSelect: (groupId: SlotGroupId, opener: HTMLElement) => void;
}

/**
 * Marcadores clicáveis sobre o canvas, fora da silhueta das peças e da
 * interface por cima do palco (cabeçalho, painéis, gaveta). O grupo
 * preenchido recolhe num indicador pequeno, que abre o nome no hover, no foco
 * e quando está escolhido; o vazio convida a adicionar, ligado ao encaixe por
 * uma linha. O nome acessível é sempre o completo.
 */
export function SlotLabels({
  markers,
  projections,
  insets = NO_INSETS,
  panelId,
  selectedGroup,
  isActive,
  onHoverChange,
  onFocusChange,
  onSelect,
}: SlotLabelsProps) {
  const layerRef = useRef<HTMLDivElement>(null);
  const layer = useLayerBox(layerRef, MARKER_TEXTS);
  const coarse = useMediaQuery("(pointer: coarse)");
  const scene = useSceneStore((state) => state.scene);
  const products = useSceneStore((state) => state.products);
  const metrics = MARKER_METRICS[coarse ? "coarse" : "fine"];
  const compact = freeSceneWidth(insets, layer) < COMPACT_SCENE_WIDTH;

  // Lugar calculado com o marcador em repouso: abrir no hover não empurra os outros.
  const spots = useMemo<MarkerSpots>(() => {
    if (layer.width === 0) {
      return {};
    }
    const requests = markers.flatMap((marker): MarkerRequest[] => {
      const projection = projections[marker.groupId];
      if (!projection) {
        return [];
      }
      const selected = marker.groupId === selectedGroup;
      const display = restingDisplay({ filled: marker.filled, selected, compact });
      const textWidth = layer.textWidths.get(marker.label) ?? 0;
      return [
        {
          groupId: marker.groupId,
          projection,
          size: markerSize(display, metrics, textWidth),
          hit: metrics.hit,
          priority: selected ? 0 : display === "label" ? 1 : 2,
        },
      ];
    });
    return placeMarkers(requests, layer, [...layer.blocked, ...coveredRects(insets, layer)]);
  }, [markers, projections, selectedGroup, compact, metrics, layer, insets]);

  const layerStyle = useMemo(() => layerStyleOf(metrics), [metrics]);

  const accessibleNames = useMemo(
    () =>
      new Map(
        markers.map((marker) => [
          marker.groupId,
          markerAccessibleName(
            marker,
            groupProductNames(marker.groupId, scene, (id) => products.get(id)),
          ),
        ]),
      ),
    [markers, scene, products],
  );

  const shown = markers.flatMap((marker) => {
    const spot = spots[marker.groupId];
    if (!spot) {
      return [];
    }
    const active = isActive(marker.groupId);
    const display = shownDisplay({
      filled: marker.filled,
      selected: marker.groupId === selectedGroup,
      highlighted: active,
      compact,
    });
    const openSize = markerSize("label", metrics, layer.textWidths.get(marker.label) ?? 0);
    const shift = display === "label" ? openShift(spot, openSize, layer, insets) : NO_SHIFT;
    return [{ marker, spot, active, display, shift }];
  });

  return (
    <div ref={layerRef} className={styles.layer} style={layerStyle}>
      <svg className={styles.leaders} aria-hidden="true">
        {shown.map(({ marker, spot, active, shift }) => {
          const base = projections[marker.groupId]?.base;
          if (marker.filled || !base) {
            return null;
          }
          const end = { x: spot.x + shift.x, y: spot.y + shift.y };
          return (
            // O começo da haste é o encaixe projetado pela câmera: os testes de ponta a ponta o leem.
            <g key={marker.groupId} data-active={active} data-testid={`haste-${marker.groupId}`}>
              <line className={styles.leaderShade} x1={base.x} y1={base.y} x2={end.x} y2={end.y} />
              <line className={styles.leader} x1={base.x} y1={base.y} x2={end.x} y2={end.y} />
            </g>
          );
        })}
      </svg>
      {shown.map(({ marker, spot, active, display, shift }) => {
        const { groupId, label, filled } = marker;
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
            className={styles.marker}
            style={markerStyleOf(spot, shift)}
            data-display={display}
            data-side={spot.side}
            data-active={active}
            aria-label={accessibleNames.get(groupId)}
            aria-current={groupId === selectedGroup ? "true" : undefined}
            aria-controls={panelId}
            onClick={(event) => onSelect(groupId, event.currentTarget)}
            onPointerEnter={() => onHoverChange(groupId, true)}
            onPointerLeave={() => onHoverChange(groupId, false)}
            onFocus={handleFocus}
            onBlur={() => onFocusChange(groupId, false)}
          >
            <span className={styles.icon} aria-hidden="true">
              {filled ? <span className={styles.pip} /> : "+"}
            </span>
            <span className={styles.text}>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

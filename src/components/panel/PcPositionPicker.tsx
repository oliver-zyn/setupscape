"use client";

import { useId, useMemo } from "react";
import {
  PC_POSITION_OPTIONS,
  isDeskPosition,
  pcBlockedReason,
  pcPositionChoice,
  pcPositionOf,
  pcRefusedNotice,
  type PcPositionChoice,
} from "@/lib/panel/pc-position";
import { pcDeskFit, type PcBlocker } from "@/lib/scene/assembly";
import type { PcDeskPosition, PcPosition } from "@/lib/scene/slots";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { useModelManifest } from "./manifest-context";
import panel from "./panel.module.css";
import styles from "./PcPositionPicker.module.css";
import picker from "./picker.module.css";

type DeskBlockers = Readonly<Record<PcDeskPosition, PcBlocker | null>> | null;

interface PcPositionPickerProps {
  posicao: PcPosition | undefined;
}

/**
 * "Posição do gabinete": automático, no chão ou na mesa, à direita ou à
 * esquerda. O lado da mesa que não cabe na cena fica com `aria-disabled`,
 * focável e com o motivo em texto logo abaixo. Se a escolha gravada deixa de
 * caber (outro monitor, o braço, outra mesa ou outro gabinete), ela continua
 * marcada e o aviso (uma região de status) diz que o gabinete ficou no
 * automático.
 */
export function PcPositionPicker({ posicao }: PcPositionPickerProps) {
  const name = useId();
  const reasonId = useId();
  const blockers = useDeskBlockers();
  const setPcPosition = useSceneStore((state) => state.setPcPosition);
  const current = pcPositionChoice(posicao);
  const blockedOf = (value: PcPositionChoice): string | null =>
    value !== current && isDeskPosition(value)
      ? reasonOf(value, blockers)
      : null;
  const reasons = PC_POSITION_OPTIONS.flatMap(({ value }) => {
    const reason = blockedOf(value);
    return reason === null ? [] : [{ value, reason }];
  });
  // Um id por motivo: cada opção bloqueada aponta só para o dela.
  const reasonIdOf = (value: PcPositionChoice) => `${reasonId}-${value}`;
  const refused = isDeskPosition(posicao)
    ? (blockers?.[posicao] ?? null)
    : null;

  return (
    <fieldset className={picker.picker}>
      <legend className={picker.legend}>Posição do gabinete</legend>
      <div className={picker.options}>
        {PC_POSITION_OPTIONS.map(({ value, label }) => {
          const disabled = blockedOf(value) !== null;
          return (
            <label
              key={value}
              className={picker.choice}
              data-disabled={disabled || undefined}
            >
              <input
                type="radio"
                name={name}
                value={value}
                checked={value === current}
                aria-disabled={disabled || undefined}
                aria-describedby={disabled ? reasonIdOf(value) : undefined}
                onChange={() => {
                  if (!disabled) setPcPosition(pcPositionOf(value));
                }}
              />
              {label}
            </label>
          );
        })}
      </div>
      {reasons.length > 0 && (
        <p className={picker.reason}>
          {reasons.map(({ value, reason }, index) => (
            <span key={value} id={reasonIdOf(value)}>
              {index > 0 && " "}
              {reason}
            </span>
          ))}
        </p>
      )}
      <p
        role="status"
        className={refused ? `${panel.notice} ${styles.notice}` : undefined}
      >
        {refused && isDeskPosition(posicao)
          ? pcRefusedNotice(posicao, refused)
          : null}
      </p>
    </fieldset>
  );
}

/** Por que o gabinete da cena não cabe em cada lado da mesa, com as peças do cache do store. */
function useDeskBlockers(): DeskBlockers {
  const scene = useSceneStore((state) => state.scene);
  const products = useSceneStore((state) => state.products);
  const manifest = useModelManifest();
  return useMemo(
    () => pcDeskFit(scene, (id) => products.get(id), manifest),
    [scene, products, manifest],
  );
}

function reasonOf(
  posicao: PcDeskPosition,
  blockers: DeskBlockers,
): string | null {
  const blocker = blockers?.[posicao] ?? null;
  return blocker === null ? null : pcBlockedReason(posicao, blocker);
}

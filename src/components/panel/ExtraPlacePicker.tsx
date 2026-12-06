"use client";

import { useId, type ReactNode } from "react";
import { SURFACE_LABELS, extraBlockedReason } from "@/lib/panel/extras";
import type { ExtraPlaceOption } from "@/lib/scene/extra-fit";
import type { SceneSurface } from "@/lib/scene/slots";
import picker from "./picker.module.css";

interface ExtraPlacePickerProps {
  /** As superfícies que a categoria aceita, com o motivo das que não cabem. */
  options: readonly ExtraPlaceOption[];
  /** A escolhida; `null` se nenhuma cabe. */
  value: SceneSurface | null;
  /** Complemento da legenda só para o leitor de tela ("de Luminária X"). */
  spokenSuffix?: ReactNode;
  onChange: (superficie: SceneSurface) => void;
}

/**
 * "Onde fica": uma pílula por superfície que a categoria aceita. A que não
 * cabe fica com `aria-disabled`, focável e com o motivo em texto logo
 * abaixo; a escolhida nunca fica bloqueada (se ela deixou de caber, quem
 * mostra o aviso é o item).
 */
export function ExtraPlacePicker({ options, value, spokenSuffix, onChange }: ExtraPlacePickerProps) {
  const name = useId();
  const reasonId = useId();
  const reasonIdOf = (superficie: SceneSurface) => `${reasonId}-${superficie}`;
  const blocked = options.filter((option) => option.superficie !== value && option.blocker !== null);

  return (
    <fieldset className={picker.picker}>
      <legend className={picker.legend}>
        Onde fica
        {spokenSuffix && <span className="visually-hidden"> {spokenSuffix}</span>}
      </legend>
      <div className={picker.options}>
        {options.map(({ superficie }) => {
          const disabled = blocked.some((option) => option.superficie === superficie);
          return (
            <label key={superficie} className={picker.choice} data-disabled={disabled || undefined}>
              <input
                type="radio"
                name={name}
                value={superficie}
                checked={superficie === value}
                aria-disabled={disabled || undefined}
                aria-describedby={disabled ? reasonIdOf(superficie) : undefined}
                onChange={() => {
                  if (!disabled) onChange(superficie);
                }}
              />
              {SURFACE_LABELS[superficie]}
            </label>
          );
        })}
      </div>
      {blocked.length > 0 && (
        <p className={picker.reason}>
          {blocked.map(({ superficie, blocker }, index) => (
            <span key={superficie} id={reasonIdOf(superficie)}>
              {index > 0 && " "}
              {SURFACE_LABELS[superficie]}: {blocker && extraBlockedReason(superficie, blocker)}
            </span>
          ))}
        </p>
      )}
    </fieldset>
  );
}

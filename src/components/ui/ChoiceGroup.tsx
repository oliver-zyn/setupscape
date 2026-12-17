"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { blockedChoices, fullReason, shortReasons, type BlockReason, type Choice } from "./choice";
import { FieldHead, FieldNote } from "./Field";
import { CheckIcon } from "./icons";
import styles from "./controls.module.css";

interface ChoiceGroupProps<T extends string | number> {
  label: string;
  /** Complemento do nome só para o leitor de tela ("do monitor 2"). */
  spokenSuffix?: string;
  /** Rótulo fora da vista, mas ainda no nome do grupo. */
  hideLabel?: boolean;
  /** A escolha da vez por extenso, à direita do rótulo; sem ela, nada. */
  valueLabel?: ReactNode;
  choices: readonly Choice<T>[];
  value: T;
  onChange: (value: T) => void;
}

interface ChoiceCardsProps<T extends string | number> extends ChoiceGroupProps<T> {
  /** A miniatura de cada opção, desenhada ou em imagem. */
  art: (value: T) => ReactNode;
  /** Colunas da grade. */
  columns?: number;
  /** Miniatura maior (cadeira) ou de tela (imagem 16:10). */
  size?: "normal" | "large" | "screen";
}

/**
 * O que os dois controles de escolha única têm em comum: o grupo de rádios
 * da Base UI (setas trocam a escolha), o rótulo e o motivo de bloqueio. A
 * opção bloqueada continua focável, com `aria-disabled`, e não muda nada; o
 * motivo curto fica à mostra embaixo e, com o foco ou o mouse nela, o
 * detalhe também. Cada uma leva o texto inteiro na descrição.
 */
function useChoiceGroup<T extends string | number>(choices: readonly Choice<T>[], value: T) {
  const labelId = useId();
  const reasonId = useId();
  const blocked = blockedChoices(choices, value);
  const [pointed, setPointed] = useState<BlockReason | null>(null);
  const note = pointed ? fullReason(pointed) : shortReasons(blocked).join(" ");

  function optionProps(choice: Choice<T>, index: number) {
    const reason = blocked.includes(choice) ? choice.blocked : null;
    if (!reason) return { "aria-label": choice.spoken };
    const show = () => setPointed(reason);
    const hide = () => setPointed((current) => (current === reason ? null : current));
    return {
      "aria-label": choice.spoken,
      "aria-disabled": true,
      "aria-describedby": `${reasonId}-${index}`,
      "data-blocked": "",
      onFocus: show,
      onBlur: hide,
      onPointerEnter: show,
      onPointerLeave: hide,
    } as const;
  }

  function accept(next: unknown, onChange: (value: T) => void) {
    const choice = choices.find((option) => option.value === next);
    if (choice && !blocked.includes(choice)) onChange(choice.value);
  }

  const reasons = blocked.map((choice) => {
    const index = choices.indexOf(choice);
    return (
      <span key={index} id={`${reasonId}-${index}`} hidden>
        {choice.blocked ? fullReason(choice.blocked) : ""}
      </span>
    );
  });

  return { labelId, note, optionProps, accept, reasons };
}

/** Escolha entre até 4 opções curtas, em pílulas lado a lado. Acima disso, `ChoiceCards`. */
export function ChoicePills<T extends string | number>({
  label,
  spokenSuffix,
  hideLabel,
  valueLabel,
  choices,
  value,
  onChange,
}: ChoiceGroupProps<T>) {
  const group = useChoiceGroup(choices, value);
  return (
    <div className={styles.field}>
      <FieldHead
        labelId={group.labelId}
        label={label}
        spokenSuffix={spokenSuffix}
        value={valueLabel}
        hideLabel={hideLabel}
      />
      <RadioGroup
        aria-labelledby={group.labelId}
        className={styles.pills}
        value={value}
        onValueChange={(next) => group.accept(next, onChange)}
      >
        {choices.map((choice, index) => (
          <Radio.Root
            key={choice.value}
            value={choice.value}
            className={styles.pill}
            {...group.optionProps(choice, index)}
          >
            {choice.measure ? <span className={styles.measure}>{choice.label}</span> : choice.label}
          </Radio.Root>
        ))}
      </RadioGroup>
      {group.reasons}
      {group.note && <FieldNote>{group.note}</FieldNote>}
    </div>
  );
}

/** Escolha com miniatura, numa grade de cartões (gabinete, mesa, formato do monitor). */
export function ChoiceCards<T extends string | number>({
  label,
  spokenSuffix,
  hideLabel,
  valueLabel,
  choices,
  value,
  onChange,
  art,
  columns = 4,
  size = "normal",
}: ChoiceCardsProps<T>) {
  const group = useChoiceGroup(choices, value);
  return (
    <div className={styles.field}>
      <FieldHead
        labelId={group.labelId}
        label={label}
        spokenSuffix={spokenSuffix}
        value={valueLabel}
        hideLabel={hideLabel}
      />
      <RadioGroup
        aria-labelledby={group.labelId}
        className={styles.cards}
        data-size={size}
        style={{ "--columns": columns } as CSSProperties}
        value={value}
        onValueChange={(next) => group.accept(next, onChange)}
      >
        {choices.map((choice, index) => (
          <Radio.Root
            key={choice.value}
            value={choice.value}
            className={styles.card}
            {...group.optionProps(choice, index)}
          >
            <span className={styles.art} aria-hidden="true">
              {art(choice.value)}
            </span>
            <span className={styles.cardLabel}>{choice.label}</span>
            <span className={styles.tick} aria-hidden="true">
              <CheckIcon />
            </span>
          </Radio.Root>
        ))}
      </RadioGroup>
      {group.reasons}
      {group.note && <FieldNote>{group.note}</FieldNote>}
    </div>
  );
}

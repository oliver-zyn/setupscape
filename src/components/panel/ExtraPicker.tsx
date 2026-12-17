"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/Button";
import { editErrorMessage } from "@/lib/panel/errors";
import { placeText } from "@/lib/panel/extras";
import { EXTRA_TYPE_INFO, EXTRA_TYPES, hasVariants, type ExtraType } from "@/lib/pieces/options";
import { extraRule, type ExtraChoice } from "@/lib/scene/edit";
import type { AccentZone } from "@/store/accent-zone";
import styles from "./ExtraPicker.module.css";
import { listTarget } from "./list-keys";
import panel from "./panel.module.css";

/** Marca os botões da lista que as setas percorrem (os tipos e as variantes à mostra). */
const OPTION_ATTRIBUTE = "data-opcao";

interface ExtraPickerProps {
  /** A zona do grupo que abriu: o foco e a tinta acendem na cor dele. */
  zone: AccentZone;
  /** Ação do store; `SceneEditError` vira mensagem aqui e a lista fica aberta. */
  onChoose: (extra: ExtraChoice) => void;
  onClose: () => void;
}

/**
 * "Adicionar extra", na coluna ao lado do painel (ou na gaveta, no celular):
 * um item por tipo, com onde ele pode ficar; o tipo com variantes (estilo da
 * luminária, tipo da planta, tamanho do pôster) abre a lista delas. Escolher
 * põe o extra no primeiro lugar em que ele cabe (o padrão primeiro) e fecha;
 * não cabendo em lugar nenhum, o motivo aparece aqui. Abre com o foco no
 * primeiro tipo; as setas, Home e End passam de um item a outro e Esc fecha.
 */
export function ExtraPicker({ zone, onChoose, onClose }: ExtraPickerProps) {
  const titleId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listRef.current?.querySelector<HTMLButtonElement>(`[${OPTION_ATTRIBUTE}]`)?.focus();
  }, []);

  function choose(extra: ExtraChoice) {
    try {
      onChoose(extra);
    } catch (caught) {
      setError(editErrorMessage(caught));
      return;
    }
    onClose();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    // As variantes de um tipo fechado não contam.
    const options = [
      ...event.currentTarget.querySelectorAll<HTMLButtonElement>(`[${OPTION_ATTRIBUTE}]`),
    ].filter((option) => option.closest("[hidden]") === null);
    const index = options.indexOf(event.target as HTMLButtonElement);
    if (index === -1) return;
    const target = listTarget(event.key, index, options.length);
    if (target === null) return;
    event.preventDefault();
    options[target]?.focus();
  }

  return (
    <section className={styles.picker} data-accent={zone} aria-labelledby={titleId} onKeyDown={handleKeyDown}>
      <div className={styles.header}>
        <h2 id={titleId} className={styles.title}>
          Adicionar extra
        </h2>
        <Button variant="ghost" size="compact" onClick={onClose}>
          Fechar
        </Button>
      </div>
      {error && (
        <p className={panel.error} role="alert">
          {error}
        </p>
      )}
      <div className={styles.results}>
        <ul ref={listRef} className={styles.list} aria-label="Tipos de extra">
          {EXTRA_TYPES.map((tipo) => (
            <li key={tipo}>
              {hasVariants(tipo) ? (
                <VariantsDisclosure tipo={tipo} onChoose={choose} />
              ) : (
                <button
                  type="button"
                  data-opcao=""
                  className={styles.result}
                  onClick={() => choose({ tipo })}
                >
                  <span className={styles.resultName}>{EXTRA_TYPE_INFO[tipo].label}</span>
                  <span className={styles.resultDetails}>{placeText(extraRule({ tipo }).permitidas)}</span>
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

interface VariantsDisclosureProps {
  tipo: ExtraType;
  onChoose: (extra: ExtraChoice) => void;
}

/** O tipo com `aria-expanded` e, logo abaixo, uma opção por variante. */
function VariantsDisclosure({ tipo, onChoose }: VariantsDisclosureProps) {
  const optionsId = useId();
  const [open, setOpen] = useState(false);
  const { label, variantLabel, variants } = EXTRA_TYPE_INFO[tipo];
  return (
    <div className={styles.group}>
      <button
        type="button"
        data-opcao=""
        className={styles.result}
        aria-expanded={open}
        aria-controls={optionsId}
        onClick={() => setOpen((value) => !value)}
      >
        <span className={styles.resultName}>{label}</span>
        <span className={styles.resultDetails}>{variants.map((variant) => variant.label).join(", ")}</span>
        <span className={styles.groupHint} aria-hidden="true">
          {open ? "Esconder opções" : `Ver ${variants.length} opções`}
        </span>
      </button>
      <ul
        id={optionsId}
        className={styles.options}
        aria-label={`${variantLabel ?? "Opções"}: ${label.toLowerCase()}`}
        hidden={!open}
      >
        {variants.map((variant) => (
          <li key={variant.id}>
            <button
              type="button"
              data-opcao=""
              className={`${styles.result} ${styles.option}`}
              aria-label={`${variant.label}, ${label}`}
              aria-describedby={`${optionsId}-${variant.id}`}
              onClick={() => onChoose({ tipo, variante: variant.id })}
            >
              <span className={styles.resultName}>{variant.label}</span>
              <span id={`${optionsId}-${variant.id}`} className={styles.resultDetails}>
                {placeText(extraRule({ tipo, variante: variant.id }).permitidas)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

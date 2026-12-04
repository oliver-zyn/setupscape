"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
} from "react";
import {
  QUALITY_PREFERENCE_LABELS,
  QUALITY_PREFERENCES,
  type QualityLevel,
  type QualityPreference,
} from "@/lib/scene/quality";
import styles from "./QualityMenu.module.css";
import { closesOnFocusLeave, qualityTriggerLabel } from "./quality-menu";

interface QualityMenuProps {
  preference: QualityPreference;
  /** O nível que vale agora, dito no rótulo da engrenagem. */
  level: QualityLevel;
  /** O nível que o automático escolhe neste aparelho, mostrado ao lado dele. */
  deviceLevel: QualityLevel;
  /** Os efeitos falharam e a cena caiu para o baixo. */
  effectsFailed: boolean;
  onChange: (preference: QualityPreference) => void;
}

/**
 * Engrenagem discreta abaixo dos botões de luz que abre um grupo de rádio
 * "Qualidade": Automática (com o nível escolhido), Alta, Média e Baixa. Ao
 * abrir, o foco vai para a opção marcada (as setas trocam). Esc fecha e
 * devolve o foco à engrenagem; clique ou foco fora também fecham.
 */
export function QualityMenu({
  preference,
  level,
  deviceLevel,
  effectsFailed,
  onChange,
}: QualityMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const groupName = useId();

  useEffect(() => {
    if (!open) {
      return;
    }
    rootRef.current?.querySelector<HTMLInputElement>("input:checked")?.focus();
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [open]);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && open) {
      event.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    }
  }

  function handleBlur(event: FocusEvent<HTMLDivElement>) {
    const root = event.currentTarget;
    if (open && closesOnFocusLeave(event.relatedTarget, (target) => root.contains(target as Node))) {
      setOpen(false);
    }
  }

  return (
    <div ref={rootRef} className={styles.root} onKeyDown={handleKeyDown} onBlur={handleBlur}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={qualityTriggerLabel(preference, level)}
        title="Qualidade da cena"
        onClick={() => setOpen((current) => !current)}
      >
        <GearIcon />
      </button>
      <div id={panelId} className={styles.panel} hidden={!open}>
        <fieldset className={styles.group}>
          <legend className={styles.legend}>Qualidade</legend>
          {QUALITY_PREFERENCES.map((option) => (
            <label key={option} className={styles.option}>
              <input
                type="radio"
                name={groupName}
                value={option}
                checked={option === preference}
                onChange={() => onChange(option)}
              />
              <span>
                {QUALITY_PREFERENCE_LABELS[option]}
                {option === "auto" && (
                  <span className={styles.hint}> ({QUALITY_PREFERENCE_LABELS[deviceLevel]})</span>
                )}
              </span>
            </label>
          ))}
        </fieldset>
        {effectsFailed && (
          <p className={styles.note} role="status">
            Os efeitos falharam neste navegador; a cena está na qualidade baixa.
          </p>
        )}
      </div>
    </div>
  );
}

function GearIcon() {
  return (
    <svg
      className={styles.icon}
      viewBox="0 0 24 24"
      width="18"
      height="18"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  );
}

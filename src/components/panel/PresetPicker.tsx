"use client";

import { useId, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { closeDialog, dialogKeyAction, isBackdropClick, openDialog } from "@/components/auth/login-dialog";
import { Button } from "@/components/ui/Button";
import type { ResolvedPreset } from "@/lib/presets/schema";
import { SceneEditError } from "@/lib/scene/edit";
import { applyPreset } from "@/store/apply-preset";
import { useSceneStoreApi } from "@/store/SceneStoreProvider";
import { useViewStore } from "@/store/view-store";
import styles from "./PresetPicker.module.css";

/** O que recebe foco por Tab dentro do diálogo. */
const FOCUSABLE = "button:not([disabled])";

interface PresetPickerProps {
  presets: readonly ResolvedPreset[];
  /** Depois de aplicar: quem usa anuncia `message` e leva o foco ao painel. */
  onApplied(message: string): void;
}

/**
 * "Começar de um modelo", no editor vazio: abre por cima da página
 * escurecida a lista dos modelos (nome, descrição e a amostra de cores
 * tirada da cena de cada um). Um clique aplica a cena inteira e a vista do
 * modelo; Esc, "Fechar" e o clique no véu fecham e devolvem o foco ao botão.
 */
export function PresetPicker({ presets, onApplied }: PresetPickerProps) {
  const store = useSceneStoreApi();
  const setLighting = useViewStore((state) => state.setLighting);
  const titleId = useId();
  const leadId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const pressedOnBackdrop = useRef(false);
  /** Fechando para aplicar: o foco vai ao painel, não volta ao botão (que some). */
  const applying = useRef(false);
  const [error, setError] = useState<string | null>(null);

  function open() {
    const dialog = dialogRef.current;
    if (dialog === null) return;
    setError(null);
    openDialog(dialog, dialog.querySelector<HTMLButtonElement>("[data-preset]"));
  }

  function close() {
    if (dialogRef.current) closeDialog(dialogRef.current, triggerRef.current);
  }

  function choose(preset: ResolvedPreset) {
    try {
      applying.current = true;
      dialogRef.current?.close();
      onApplied(applyPreset(store, setLighting, preset));
    } catch (failure) {
      applying.current = false;
      if (!(failure instanceof SceneEditError)) throw failure;
      dialogRef.current?.showModal();
      setError(`Não deu para aplicar o modelo ${preset.nome}. Tente outro.`);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    // Os atalhos da página (como o `\` dos painéis) não valem com o diálogo aberto.
    event.stopPropagation();
    const focusables = [...event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const action = dialogKeyAction(event, focusables, document.activeElement);
    if (action === null) return;
    event.preventDefault();
    if (action.type === "close") close();
    else action.target.focus();
  }

  function onPointerDown(event: PointerEvent<HTMLDialogElement>) {
    pressedOnBackdrop.current = event.target === event.currentTarget;
  }

  function onClick(event: MouseEvent<HTMLDialogElement>) {
    if (isBackdropClick(event, pressedOnBackdrop.current)) close();
    pressedOnBackdrop.current = false;
  }

  function onClose() {
    if (applying.current) {
      applying.current = false;
      return;
    }
    // Falha ao aplicar: o diálogo já reabriu e o foco fica nele.
    if (dialogRef.current?.open) return;
    // Fechado por outro caminho (o voltar do Android), o foco também volta ao botão.
    triggerRef.current?.focus();
  }

  return (
    <>
      <Button ref={triggerRef} variant="secondary" aria-haspopup="dialog" onClick={open}>
        Começar de um modelo
      </Button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={leadId}
        className={styles.dialog}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onClick={onClick}
        onClose={onClose}
      >
        <div className={styles.sheet}>
          <div className={styles.top}>
            <h2 id={titleId} className={styles.title}>
              Começar de um modelo
            </h2>
            <Button variant="ghost" size="compact" onClick={close}>
              Fechar
            </Button>
          </div>
          <p id={leadId} className={styles.lead}>
            Um clique monta o setup inteiro. Depois, troque o que quiser.
          </p>
          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
          <ul className={styles.list}>
            {presets.map((preset) => (
              <li key={preset.id}>
                <PresetOption preset={preset} onChoose={() => choose(preset)} />
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </>
  );
}

function PresetOption({ preset, onChoose }: { preset: ResolvedPreset; onChoose(): void }) {
  const nameId = useId();
  const descriptionId = useId();
  return (
    <button
      type="button"
      className={styles.option}
      data-preset={preset.id}
      aria-labelledby={nameId}
      aria-describedby={descriptionId}
      onClick={onChoose}
    >
      <span className={styles.swatch} aria-hidden="true">
        {preset.amostra.map((color) => (
          <span key={color} className={styles.chip} style={{ "--swatch": color } as CSSProperties} />
        ))}
      </span>
      <span id={nameId} className={styles.name}>
        {preset.nome}
      </span>
      <span id={descriptionId} className={styles.description}>
        {preset.descricao} {preset.luz === "noite" ? "Vista de noite." : "Vista de dia."}
      </span>
    </button>
  );
}

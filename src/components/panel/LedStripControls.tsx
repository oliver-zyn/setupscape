"use client";

import { useId } from "react";
import { DEFAULT_ROOM_LIGHT_COLOR, ROOM_LIGHT_SWATCHES } from "@/lib/panel/colors";
import { monitorItems } from "@/lib/scene/monitors";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ColorPicker } from "./ColorPicker";
import styles from "./LedStripControls.module.css";
import picker from "./picker.module.css";

/** Por que a fita atrás do monitor não liga: lido junto do interruptor. */
export const NO_MONITOR_REASON = "Sem monitor na cena: escolha um monitor para acender a fita atrás dele.";
/** A fita atrás do monitor acesa, mas o monitor saiu: ela fica guardada sem aparecer. */
export const HIDDEN_STRIP_NOTE = "Sem monitor na cena: esta fita não aparece.";
/** Por que a fita da prateleira não liga: lido junto do interruptor. */
export const NO_SHELF_REASON = "Sem prateleira na cena: ponha a prateleira para acender a fita na borda dela.";
/** A fita da prateleira acesa numa cena sem prateleira (vinda de fora): ela fica guardada sem aparecer. */
export const HIDDEN_SHELF_STRIP_NOTE = "Sem prateleira na cena: a fita da prateleira não aparece.";

/**
 * "Fitas de LED": interruptores "Sob a mesa", "Atrás do monitor" e "Na
 * prateleira" e, com alguma fita acesa, "Cor das fitas" ("Seguir a luz do
 * quarto", a paleta da luz do quarto e a cor livre). Sem monitor (ou sem
 * prateleira), a fita de trás dele (ou da borda dela) fica com
 * `aria-disabled` e o motivo ligado a ela; continua focável. Se o monitor
 * sair com a fita acesa, ela ainda apaga.
 */
export function LedStripControls() {
  const monitorReasonId = useId();
  const shelfReasonId = useId();
  const strips = useSceneStore((state) => state.scene.fitas);
  const roomColor = useSceneStore((state) => state.scene.ambiente?.cor);
  const hasMonitor = useSceneStore((state) => monitorItems(state.scene).length > 0);
  const hasShelf = useSceneStore((state) => state.scene.prateleira !== undefined);
  const setStrip = useSceneStore((state) => state.setLedStrip);
  const setColor = useSceneStore((state) => state.setLedStripColor);
  const followRoomLight = useSceneStore((state) => state.followRoomLightWithStrips);
  const deskOn = strips?.mesa === true;
  const monitorOn = strips?.monitor === true;
  const shelfOn = strips?.prateleira === true;
  const monitorBlocked = !hasMonitor && !monitorOn;
  const shelfBlocked = !hasShelf && !shelfOn;
  const monitorNote = monitorBlocked ? NO_MONITOR_REASON : !hasMonitor && monitorOn ? HIDDEN_STRIP_NOTE : null;
  const shelfNote = shelfBlocked ? NO_SHELF_REASON : !hasShelf && shelfOn ? HIDDEN_SHELF_STRIP_NOTE : null;

  return (
    <div className={styles.setting}>
      <fieldset className={picker.picker}>
        <legend className={picker.legend}>Fitas de LED</legend>
        <div className={picker.options}>
          <ToggleChoice label="Sob a mesa" checked={deskOn} onChange={(on) => setStrip("mesa", on)} />
          <ToggleChoice
            label="Atrás do monitor"
            checked={monitorOn}
            blocked={monitorBlocked}
            describedBy={monitorNote === null ? undefined : monitorReasonId}
            onChange={(on) => setStrip("monitor", on)}
          />
          <ToggleChoice
            label="Na prateleira"
            checked={shelfOn}
            blocked={shelfBlocked}
            describedBy={shelfNote === null ? undefined : shelfReasonId}
            onChange={(on) => setStrip("prateleira", on)}
          />
        </div>
        {monitorNote !== null && (
          <p id={monitorReasonId} className={picker.reason}>
            {monitorNote}
          </p>
        )}
        {shelfNote !== null && (
          <p id={shelfReasonId} className={picker.reason}>
            {shelfNote}
          </p>
        )}
      </fieldset>
      {(deskOn || monitorOn || shelfOn) && (
        <ColorPicker
          legend="Cor das fitas"
          value={strips?.cor ?? null}
          original={roomColor ?? DEFAULT_ROOM_LIGHT_COLOR}
          swatches={ROOM_LIGHT_SWATCHES}
          onChange={setColor}
          onReset={followRoomLight}
          resetLabel="Seguir a luz do quarto"
        />
      )}
    </div>
  );
}

interface ToggleChoiceProps {
  label: string;
  checked: boolean;
  /** Bloqueado: o interruptor continua focável, mas não muda nada. */
  blocked?: boolean;
  /** Id do texto ligado ao interruptor (o motivo do bloqueio ou o aviso). */
  describedBy?: string;
  onChange: (on: boolean) => void;
}

/**
 * Caixa de seleção nativa com papel de interruptor, na pílula das opções do
 * painel (as fitas e a prateleira).
 */
export function ToggleChoice({ label, checked, blocked = false, describedBy, onChange }: ToggleChoiceProps) {
  return (
    <label className={picker.choice} data-disabled={blocked || undefined}>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        aria-disabled={blocked || undefined}
        aria-describedby={describedBy}
        onChange={(event) => {
          if (!blocked) onChange(event.target.checked);
        }}
      />
      <span className={styles.switch} aria-hidden="true" />
      {label}
    </label>
  );
}

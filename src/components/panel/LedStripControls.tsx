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

/**
 * "Fitas de LED": interruptores "Sob a mesa" e "Atrás do monitor" e, com
 * alguma fita acesa, "Cor das fitas" ("Seguir a luz do quarto", a paleta da
 * luz do quarto e a cor livre). Sem monitor, a fita de trás dele fica com
 * `aria-disabled` e o motivo ligado a ela; continua focável. Se o monitor
 * sair com a fita acesa, ela ainda apaga.
 */
export function LedStripControls() {
  const reasonId = useId();
  const strips = useSceneStore((state) => state.scene.fitas);
  const roomColor = useSceneStore((state) => state.scene.ambiente?.cor);
  const hasMonitor = useSceneStore((state) => monitorItems(state.scene).length > 0);
  const setStrip = useSceneStore((state) => state.setLedStrip);
  const setColor = useSceneStore((state) => state.setLedStripColor);
  const followRoomLight = useSceneStore((state) => state.followRoomLightWithStrips);
  const deskOn = strips?.mesa === true;
  const monitorOn = strips?.monitor === true;
  const monitorBlocked = !hasMonitor && !monitorOn;
  const monitorHidden = !hasMonitor && monitorOn;
  const note = monitorBlocked ? NO_MONITOR_REASON : monitorHidden ? HIDDEN_STRIP_NOTE : null;

  return (
    <div className={styles.setting}>
      <fieldset className={picker.picker}>
        <legend className={picker.legend}>Fitas de LED</legend>
        <div className={picker.options}>
          <StripSwitch label="Sob a mesa" checked={deskOn} onChange={(on) => setStrip("mesa", on)} />
          <StripSwitch
            label="Atrás do monitor"
            checked={monitorOn}
            blocked={monitorBlocked}
            describedBy={note === null ? undefined : reasonId}
            onChange={(on) => setStrip("monitor", on)}
          />
        </div>
        {note !== null && (
          <p id={reasonId} className={picker.reason}>
            {note}
          </p>
        )}
      </fieldset>
      {(deskOn || monitorOn) && (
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

interface StripSwitchProps {
  label: string;
  checked: boolean;
  /** Bloqueado: o interruptor continua focável, mas não muda nada. */
  blocked?: boolean;
  /** Id do texto ligado ao interruptor (o motivo do bloqueio ou o aviso). */
  describedBy?: string;
  onChange: (on: boolean) => void;
}

/** Caixa de seleção nativa com papel de interruptor, na pílula das opções do painel. */
function StripSwitch({ label, checked, blocked = false, describedBy, onChange }: StripSwitchProps) {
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

"use client";

import { useId, type CSSProperties } from "react";
import { DEFAULT_ROOM_LIGHT_COLOR, ROOM_LIGHT_SWATCHES } from "@/lib/panel/colors";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ColorPicker } from "./ColorPicker";
import styles from "./RoomLight.module.css";

/** Passo do controle de intensidade, em pontos percentuais. */
const INTENSITY_STEP = 5;

/**
 * "Cor da luz do quarto": "Sem luz colorida" (tira o campo da cena), a paleta
 * pronta e a cor livre; com uma cor escolhida, a intensidade logo abaixo.
 */
export function RoomLight() {
  const ambient = useSceneStore((state) => state.scene.ambiente);
  const setColor = useSceneStore((state) => state.setRoomLightColor);
  const setIntensity = useSceneStore((state) => state.setRoomLightIntensity);
  const remove = useSceneStore((state) => state.removeRoomLight);

  return (
    <div className={styles.setting}>
      <ColorPicker
        legend="Cor da luz do quarto"
        value={ambient?.cor ?? null}
        original={DEFAULT_ROOM_LIGHT_COLOR}
        swatches={ROOM_LIGHT_SWATCHES}
        onChange={setColor}
        onReset={remove}
        resetLabel="Sem luz colorida"
      />
      {ambient && <IntensitySlider value={ambient.intensidade} onChange={setIntensity} />}
    </div>
  );
}

interface IntensitySliderProps {
  /** De 0 a 1, como a cena guarda. */
  value: number;
  onChange: (intensidade: number) => void;
}

/**
 * Controle deslizante nativo, de 0 a 100 %: setas e Page Up/Down pelo
 * teclado, o valor falado em porcentagem e escrito ao lado do rótulo (só
 * para quem vê: o leitor de tela já ouve o do controle).
 */
function IntensitySlider({ value, onChange }: IntensitySliderProps) {
  const inputId = useId();
  const percent = Math.round(value * 100);
  return (
    <div className={styles.intensity}>
      <div className={styles.header}>
        <label htmlFor={inputId} className={styles.label}>
          Intensidade
        </label>
        <span className={styles.value} aria-hidden="true">
          {percent}%
        </span>
      </div>
      <input
        id={inputId}
        type="range"
        className={styles.range}
        min={0}
        max={100}
        step={INTENSITY_STEP}
        value={percent}
        aria-valuetext={`${percent}%`}
        style={{ "--fill": `${percent}%` } as CSSProperties}
        onChange={(event) => onChange(Number(event.target.value) / 100)}
      />
    </div>
  );
}

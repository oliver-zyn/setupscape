"use client";

import { DEFAULT_ROOM_LIGHT_COLOR, ROOM_LIGHT_SWATCHES } from "@/lib/panel/colors";
import { DEFAULT_LIGHT_BAR_COLOR } from "@/lib/scene/light-bar";
import { LIGHT_BAR_FOLLOWS_ROOM } from "@/lib/scene/schema";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ColorPicker } from "./ColorPicker";
import { ToggleChoice } from "./LedStripControls";
import { FOLLOW_ROOM_LIGHT_LABEL } from "./PcRgbPicker";
import panel from "./panel.module.css";
import picker from "./picker.module.css";

/** Com dois monitores, onde a barra fica. */
export const LIGHT_BAR_PAIRED_NOTE = "Fica no monitor 1.";

interface LightBarControlsProps {
  /** Há dois monitores: a nota diz em qual a barra fica. */
  paired: boolean;
}

/**
 * No grupo do monitor: o interruptor "Barra de luz" e, ligado, "Cor da
 * barra de luz" ("Padrão", a branca quente sem o campo; "Seguir a luz do
 * quarto"; a paleta da luz do quarto e a cor livre). Só aparece com monitor
 * na cena; tirar o último monitor tira a barra.
 */
export function LightBarControls({ paired }: LightBarControlsProps) {
  const bar = useSceneStore((state) => state.scene.barra_luz);
  const roomColor = useSceneStore((state) => state.scene.ambiente?.cor);
  const setLightBar = useSceneStore((state) => state.setLightBar);
  const setColor = useSceneStore((state) => state.setLightBarColor);
  const on = bar !== undefined;
  const following = bar?.cor === LIGHT_BAR_FOLLOWS_ROOM;

  return (
    <>
      <div className={picker.options}>
        <ToggleChoice label="Barra de luz" checked={on} onChange={setLightBar} />
      </div>
      {on && paired && <p className={panel.notice}>{LIGHT_BAR_PAIRED_NOTE}</p>}
      {on && (
        <ColorPicker
          legend="Cor da barra de luz"
          value={bar.cor === undefined || following ? null : bar.cor}
          original={following ? (roomColor ?? DEFAULT_ROOM_LIGHT_COLOR) : DEFAULT_LIGHT_BAR_COLOR}
          swatches={ROOM_LIGHT_SWATCHES}
          onChange={setColor}
          onReset={() => setColor(null)}
          resetLabel="Padrão"
          choices={[
            { label: FOLLOW_ROOM_LIGHT_LABEL, pressed: following, onSelect: () => setColor(LIGHT_BAR_FOLLOWS_ROOM) },
          ]}
        />
      )}
    </>
  );
}

"use client";

import { DEFAULT_PC_RGB_COLOR, DEFAULT_ROOM_LIGHT_COLOR, ROOM_LIGHT_SWATCHES } from "@/lib/panel/colors";
import { PC_RGB_FOLLOWS_ROOM, type PcRgb } from "@/lib/scene/schema";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ColorPicker } from "./ColorPicker";

/** Texto da escolha que segue a luz do quarto (`ambiente`). */
export const FOLLOW_ROOM_LIGHT_LABEL = "Seguir a luz do quarto";

interface PcRgbPickerProps {
  /** A cor do RGB do PC, como a cena guarda; ausente, o azul padrão. */
  rgb: PcRgb | undefined;
}

/**
 * "Cor do RGB" das ventoinhas e das faixas do gabinete: "Padrão" (o azul de
 * sempre, sem o campo), "Seguir a luz do quarto" (`ambiente`), a paleta da
 * luz do quarto e a cor livre. A cor livre parte da que acende agora.
 */
export function PcRgbPicker({ rgb }: PcRgbPickerProps) {
  const roomColor = useSceneStore((state) => state.scene.ambiente?.cor);
  const setPcRgb = useSceneStore((state) => state.setPcRgb);
  const following = rgb === PC_RGB_FOLLOWS_ROOM;

  return (
    <ColorPicker
      legend="Cor do RGB"
      value={rgb === undefined || following ? null : rgb}
      original={following ? (roomColor ?? DEFAULT_ROOM_LIGHT_COLOR) : DEFAULT_PC_RGB_COLOR}
      swatches={ROOM_LIGHT_SWATCHES}
      onChange={setPcRgb}
      onReset={() => setPcRgb(null)}
      resetLabel="Padrão"
      choices={[
        { label: FOLLOW_ROOM_LIGHT_LABEL, pressed: following, onSelect: () => setPcRgb(PC_RGB_FOLLOWS_ROOM) },
      ]}
    />
  );
}

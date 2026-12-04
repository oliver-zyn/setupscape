"use client";

import { useId } from "react";
import { WALL_SWATCHES } from "@/lib/panel/colors";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ColorPicker } from "./ColorPicker";
import panel from "./panel.module.css";

/** Cor da parede, mostrada quando nenhum grupo está aberto. */
export function RoomColors() {
  const headingId = useId();
  const wallColor = useSceneStore((state) => state.scene.quarto.cor_parede);
  const setWallColor = useSceneStore((state) => state.setWallColor);

  return (
    <section className={panel.card} aria-labelledby={headingId}>
      <h3 id={headingId} className={panel.cardTitle}>
        Cores do quarto
      </h3>
      <ColorPicker
        legend="Parede"
        value={wallColor}
        original={wallColor}
        swatches={WALL_SWATCHES}
        onChange={setWallColor}
      />
    </section>
  );
}

"use client";

import { useId } from "react";
import { DESK_SWATCHES, WALL_SWATCHES } from "@/lib/panel/colors";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ColorPicker } from "./ColorPicker";
import panel from "./panel.module.css";

/** Cores da parede e da mesa, mostradas quando nenhum grupo está aberto. */
export function RoomColors() {
  const headingId = useId();
  const wallColor = useSceneStore((state) => state.scene.quarto.cor_parede);
  const deskColor = useSceneStore((state) => state.scene.mesa.cor);
  const setWallColor = useSceneStore((state) => state.setWallColor);
  const setDeskColor = useSceneStore((state) => state.setDeskColor);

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
      <ColorPicker
        legend="Mesa"
        value={deskColor}
        original={deskColor}
        swatches={DESK_SWATCHES}
        onChange={setDeskColor}
      />
    </section>
  );
}

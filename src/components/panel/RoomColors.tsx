"use client";

import { useId } from "react";
import { WALL_SWATCHES } from "@/lib/panel/colors";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ColorPicker } from "./ColorPicker";
import { LedStripControls } from "./LedStripControls";
import { RoomDecorControls } from "./RoomDecorControls";
import { RoomLight } from "./RoomLight";
import styles from "./ScenePanel.module.css";
import { WallShelfControls } from "./WallShelfControls";

/**
 * Seção QUARTO do painel da cena: a cor da parede, a luz colorida do quarto,
 * as fitas de LED, a prateleira e a decoração (tapete, banquinho, painel ripado).
 */
export function RoomColors() {
  const headingId = useId();
  const wallColor = useSceneStore((state) => state.scene.quarto.cor_parede);
  const setWallColor = useSceneStore((state) => state.setWallColor);

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles.label}>
        Quarto
      </h3>
      <ColorPicker
        legend="Parede"
        value={wallColor}
        original={wallColor}
        swatches={WALL_SWATCHES}
        onChange={setWallColor}
      />
      <RoomLight />
      <LedStripControls />
      <WallShelfControls />
      <RoomDecorControls />
    </section>
  );
}

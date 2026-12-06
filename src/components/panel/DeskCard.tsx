"use client";

import { useId } from "react";
import { DESK_SWATCHES } from "@/lib/panel/colors";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ColorPicker } from "./ColorPicker";
import { DeskModelPicker } from "./DeskModelPicker";
import { DrawerSidePicker } from "./DrawerSidePicker";
import styles from "./ScenePanel.module.css";

/**
 * Seção MESA do painel da cena: o modelo, o lado do gaveteiro (só na mesa
 * com ele) e a cor da estrutura.
 */
export function DeskCard() {
  const headingId = useId();
  const deskColor = useSceneStore((state) => state.scene.mesa.cor);
  const setDeskColor = useSceneStore((state) => state.setDeskColor);

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles.label}>
        Mesa
      </h3>
      <DeskModelPicker />
      <DrawerSidePicker />
      <ColorPicker
        legend="Cor da estrutura"
        value={deskColor}
        original={deskColor}
        swatches={DESK_SWATCHES}
        onChange={setDeskColor}
      />
    </section>
  );
}

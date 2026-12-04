"use client";

import { useId } from "react";
import { DESK_SWATCHES } from "@/lib/panel/colors";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ColorPicker } from "./ColorPicker";
import { DeskModelPicker } from "./DeskModelPicker";
import panel from "./panel.module.css";

/** A mesa: o modelo e a cor da estrutura, mostrados quando nenhum grupo está aberto. */
export function DeskCard() {
  const headingId = useId();
  const deskColor = useSceneStore((state) => state.scene.mesa.cor);
  const setDeskColor = useSceneStore((state) => state.setDeskColor);

  return (
    <section className={panel.card} aria-labelledby={headingId}>
      <h3 id={headingId} className={panel.cardTitle}>
        Mesa
      </h3>
      <DeskModelPicker />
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

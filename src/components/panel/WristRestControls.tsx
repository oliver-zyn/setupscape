"use client";

import { useId, useMemo } from "react";
import { ITEM_SWATCHES, originalItemColor } from "@/lib/panel/colors";
import { wristRestFit } from "@/lib/scene/assembly";
import { WRIST_REST_PRODUCT_ID, type WristRestBlocker } from "@/lib/scene/wrist-rest";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ColorPicker } from "./ColorPicker";
import { ToggleChoice } from "./LedStripControls";
import { useModelManifest } from "./manifest-context";
import panel from "./panel.module.css";
import picker from "./picker.module.css";

/** Por que o apoio de pulso não cabe: lido junto do interruptor. */
export const WRIST_REST_BLOCKED_REASONS: Readonly<Record<WristRestBlocker, string>> = {
  sem_teclado: "O apoio de pulso aparece quando o teclado estiver na cena.",
  espaco: "Sem espaço na frente do teclado: o apoio passaria da borda da frente da mesa.",
};

/**
 * No grupo do teclado: o interruptor "Apoio de pulso" e, ligado, a cor
 * dele. Se não cabe na mesa, o interruptor fica com `aria-disabled`, focável
 * e com o motivo ligado a ele. Se o apoio gravado deixa de caber (outra mesa,
 * outro teclado), ele continua ligado (dá para tirar) e o aviso, numa região
 * de status, diz que não aparece e por quê.
 */
export function WristRestControls() {
  const reasonId = useId();
  const request = useSceneStore(
    (state) => state.scene.itens.find((item) => item.slot === "teclado")?.apoio_pulso,
  );
  const product = useSceneStore((state) => state.products.get(WRIST_REST_PRODUCT_ID));
  const setWristRest = useSceneStore((state) => state.setWristRest);
  const setColor = useSceneStore((state) => state.setWristRestColor);
  const resetColor = useSceneStore((state) => state.resetWristRestColor);
  const blocker = useWristRestBlocker();
  const on = request !== undefined;
  const reason = blocker === null ? null : WRIST_REST_BLOCKED_REASONS[blocker];
  const blocked = !on && reason !== null;
  const notice = on && reason !== null ? `O apoio de pulso não aparece. ${reason}` : "";

  return (
    <>
      <div className={picker.options}>
        <ToggleChoice
          label="Apoio de pulso"
          checked={on}
          blocked={blocked}
          describedBy={blocked ? reasonId : undefined}
          onChange={setWristRest}
        />
      </div>
      {blocked && (
        <p id={reasonId} className={picker.reason}>
          {reason}
        </p>
      )}
      {on && (
        <ColorPicker
          legend="Cor do apoio de pulso"
          value={request.cor ?? null}
          original={originalItemColor(product)}
          swatches={ITEM_SWATCHES}
          onChange={setColor}
          onReset={resetColor}
        />
      )}
      <p role="status" className={notice === "" ? undefined : panel.notice}>
        {notice}
      </p>
    </>
  );
}

/** Por que o apoio não caberia na cena como ela está; `null` se cabe. */
function useWristRestBlocker(): WristRestBlocker | null {
  const scene = useSceneStore((state) => state.scene);
  const products = useSceneStore((state) => state.products);
  const manifest = useModelManifest();
  return useMemo(
    () => wristRestFit(scene, (id) => products.get(id), manifest).blocker,
    [scene, products, manifest],
  );
}

"use client";

import { useId } from "react";
import { DESK_OPTIONS } from "@/lib/panel/desk-models";
import { resolveDeskModel } from "@/lib/scene/desks";
import { useSceneStore } from "@/store/SceneStoreProvider";
import styles from "./DeskModelPicker.module.css";
import { useSecondMonitorHidden } from "./monitor-fit";
import panel from "./panel.module.css";
import picker from "./picker.module.css";

const SECOND_HIDDEN = "O segundo monitor não cabe nesta mesa e saiu da cena.";

/**
 * O modelo da mesa: trocar leva as peças para os encaixes da mesa nova. Uma
 * cena com mesa que o site não conhece mostra a de 120 cm, a desenhada. A
 * troca nunca é bloqueada: se o par de monitores não cabe na mesa nova, o
 * segundo sai da cena, e o aviso (uma região de status) diz isso.
 */
export function DeskModelPicker() {
  const name = useId();
  const current = useSceneStore((state) => resolveDeskModel(state.scene.mesa.modelo));
  const setDeskModel = useSceneStore((state) => state.setDeskModel);
  const secondHidden = useSecondMonitorHidden();
  return (
    <fieldset className={picker.picker}>
      <legend className={picker.legend}>Modelo da mesa</legend>
      <div className={`${picker.options} ${styles.list}`}>
        {DESK_OPTIONS.map((option) => (
          <label key={option.id} className={picker.choice}>
            <input
              type="radio"
              name={name}
              value={option.id}
              checked={option.id === current}
              onChange={() => setDeskModel(option.id)}
            />
            {option.label}
          </label>
        ))}
      </div>
      <p role="status" className={secondHidden ? `${panel.notice} ${styles.notice}` : undefined}>
        {secondHidden ? SECOND_HIDDEN : null}
      </p>
    </fieldset>
  );
}

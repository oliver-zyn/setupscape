"use client";

import { useId } from "react";
import { DESK_OPTIONS } from "@/lib/panel/desk-models";
import { resolveDeskModel } from "@/lib/scene/desks";
import { useSceneStore } from "@/store/SceneStoreProvider";
import styles from "./DeskModelPicker.module.css";
import picker from "./picker.module.css";

/**
 * O modelo da mesa: trocar leva as peças para os encaixes da mesa nova. Uma
 * cena com mesa que o site não conhece mostra a de 120 cm, a desenhada.
 */
export function DeskModelPicker() {
  const name = useId();
  const current = useSceneStore((state) => resolveDeskModel(state.scene.mesa.modelo));
  const setDeskModel = useSceneStore((state) => state.setDeskModel);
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
    </fieldset>
  );
}

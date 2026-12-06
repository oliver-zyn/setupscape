"use client";

import { useId } from "react";
import { DRAWER_SIDE_OPTIONS } from "@/lib/panel/pc-position";
import { DRAWERS_DESK, resolveDeskModel } from "@/lib/scene/desks";
import { useSceneStore } from "@/store/SceneStoreProvider";
import picker from "./picker.module.css";

/**
 * "Lado do gaveteiro", só com a mesa que tem gaveteiro: à esquerda (como o
 * modelo, sem o campo) ou à direita (a mesa espelhada). Nas outras mesas
 * não aparece.
 */
export function DrawerSidePicker() {
  const name = useId();
  const hasDrawers = useSceneStore(
    (state) => resolveDeskModel(state.scene.mesa.modelo) === DRAWERS_DESK,
  );
  const side = useSceneStore(
    (state) => state.scene.mesa.gaveteiro ?? "esquerda",
  );
  const setDrawerSide = useSceneStore((state) => state.setDrawerSide);
  if (!hasDrawers) {
    return null;
  }
  return (
    <fieldset className={picker.picker}>
      <legend className={picker.legend}>Lado do gaveteiro</legend>
      <div className={picker.options}>
        {DRAWER_SIDE_OPTIONS.map((option) => (
          <label key={option.value} className={picker.choice}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === side}
              onChange={() => setDrawerSide(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

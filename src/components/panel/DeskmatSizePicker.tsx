"use client";

import { useId, useMemo } from "react";
import type { PublicProduct } from "@/lib/catalog/api";
import { deskmatSizeKey, deskmatSizes, productForSize } from "@/lib/panel/deskmat";
import { useSceneStore } from "@/store/SceneStoreProvider";
import styles from "./picker.module.css";
import { useCatalogSearch } from "./useCatalogSearch";

interface DeskmatSizePickerProps {
  /** O tapete da cena, se já carregado. */
  current: PublicProduct | undefined;
}

/**
 * Os tamanhos de tapete do catálogo (mousepad e desk mats). Trocar o tamanho
 * troca a peça pela do mesmo tamanho na mesma cor, mantendo a cor escolhida.
 * Enquanto a busca não chega, ou com um tamanho só, não aparece: "Trocar"
 * continua escolhendo pela busca.
 */
export function DeskmatSizePicker({ current }: DeskmatSizePickerProps) {
  const name = useId();
  const { grupos } = useCatalogSearch("deskmat", "");
  const setDeskmatSize = useSceneStore((state) => state.setDeskmatSize);
  const sizes = useMemo(
    () => deskmatSizes(grupos.flatMap((grupo) => grupo.options.map((option) => option.product))),
    [grupos],
  );
  if (sizes.length < 2) {
    return null;
  }
  const currentKey = current ? deskmatSizeKey(current) : null;
  return (
    <fieldset className={styles.picker}>
      <legend className={styles.legend}>Tamanho do tapete</legend>
      <div className={styles.options}>
        {sizes.map((size) => (
          <label key={size.key} className={styles.choice}>
            <input
              type="radio"
              name={name}
              value={size.key}
              checked={size.key === currentKey}
              onChange={() => setDeskmatSize(productForSize(size, current))}
            />
            <span className={styles.measure}>{size.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

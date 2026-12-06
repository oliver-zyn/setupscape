"use client";

import { useEffect, useId, useRef } from "react";
import type { PublicProduct } from "@/lib/catalog/api";
import { boxSizeOf } from "@/lib/scene/assembly-body";
import { DESKMAT_PATTERN_LABELS, drawDeskmatPattern, normalizeDeskmatColor } from "@/lib/scene/deskmat-pattern";
import { DESKMAT_PATTERNS, type DeskmatPattern } from "@/lib/scene/slots";
import { useSceneStore } from "@/store/SceneStoreProvider";
import styles from "./DeskmatPatternPicker.module.css";
import options from "./MonitorWallpaperPicker.module.css";
import picker from "./picker.module.css";

/** A miniatura tem o dobro da largura em que aparece, para ficar nítida. */
const THUMBNAIL_WIDTH = 128;

interface DeskmatPatternPickerProps {
  /** O desenho da cena; sem ele, liso. */
  value: DeskmatPattern | undefined;
  /** A cor escolhida para o tapete, se houver. */
  color: string | undefined;
  /** O tapete da cena, se já carregado (a cor e o tamanho das miniaturas). */
  product: PublicProduct | undefined;
}

/**
 * O desenho da face de cima do tapete: "Liso", "Lua e estrelas" e
 * "Geométrico", cada um com uma miniatura feita pelo mesmo desenho da cena,
 * na cor e na proporção do tapete. São rádios nativos (as setas andam entre
 * as opções), no grupo "Desenho" ("Desenho do tapete" para o leitor de tela).
 */
export function DeskmatPatternPicker({ value, color, product }: DeskmatPatternPickerProps) {
  const name = useId();
  const setDeskmatPattern = useSceneStore((state) => state.setDeskmatPattern);
  const current: DeskmatPattern = value ?? "liso";
  const mat = { color: normalizeDeskmatColor(color ?? product?.params_3d.cor), ...matSize(product) };
  return (
    <fieldset className={picker.picker}>
      <legend className={picker.legend}>
        Desenho<span className="visually-hidden"> do tapete</span>
      </legend>
      <div className={options.options}>
        {DESKMAT_PATTERNS.map((choice) => (
          <label key={choice} className={options.choice}>
            <input
              type="radio"
              name={name}
              value={choice}
              checked={choice === current}
              onChange={() => setDeskmatPattern(choice)}
            />
            <PatternThumbnail choice={choice} {...mat} />
            {DESKMAT_PATTERN_LABELS[choice]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Largura e fundo reais do tapete: o modelo-base com a escala do catálogo. */
function matSize(product: PublicProduct | undefined): { width: number; depth: number } {
  const [width, , depth] = boxSizeOf("deskmat");
  const escala = product?.params_3d.escala;
  return { width: width * (escala?.x ?? 1), depth: depth * (escala?.z ?? 1) };
}

interface PatternThumbnailProps {
  choice: DeskmatPattern;
  color: string;
  width: number;
  depth: number;
}

/** Miniatura decorativa: o nome da opção já está no texto. */
function PatternThumbnail({ choice, color, width, depth }: PatternThumbnailProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const height = Math.max(1, Math.round((THUMBNAIL_WIDTH * depth) / width));
  useEffect(() => {
    const context = canvasRef.current?.getContext("2d");
    if (!context) {
      return;
    }
    if (choice === "liso") {
      context.fillStyle = color;
      context.fillRect(0, 0, THUMBNAIL_WIDTH, height);
    } else {
      drawDeskmatPattern(context, { theme: choice, color, width, depth }, THUMBNAIL_WIDTH, height);
    }
  }, [choice, color, width, depth, height]);
  return (
    <canvas
      ref={canvasRef}
      className={styles.thumbnail}
      width={THUMBNAIL_WIDTH}
      height={height}
      aria-hidden="true"
    />
  );
}

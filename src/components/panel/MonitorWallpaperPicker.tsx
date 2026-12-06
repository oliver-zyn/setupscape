"use client";

import { useEffect, useId, useRef } from "react";
import { MONITOR_WALLPAPERS, type MonitorWallpaper } from "@/lib/scene/slots";
import { drawDefaultScreen, drawWallpaper, WALLPAPER_LABELS } from "@/lib/scene/wallpaper";
import styles from "./MonitorWallpaperPicker.module.css";
import picker from "./picker.module.css";

/** "Padrão" é a tela sem papel (sem o campo na cena). */
type WallpaperChoice = MonitorWallpaper | "padrao";

const CHOICES: readonly WallpaperChoice[] = ["padrao", ...MONITOR_WALLPAPERS];

const LABELS: Readonly<Record<WallpaperChoice, string>> = { padrao: "Padrão", ...WALLPAPER_LABELS };

/** A miniatura é desenhada no dobro do tamanho em que aparece, para ficar nítida. */
const THUMBNAIL_WIDTH = 128;
const THUMBNAIL_HEIGHT = 72;

interface MonitorWallpaperPickerProps {
  /** Nome do monitor na legenda ("Monitor 1"), para os dois grupos não terem o mesmo nome. */
  monitorLabel: string;
  value: MonitorWallpaper | undefined;
  /** `null` volta à tela padrão. */
  onChange: (papel: MonitorWallpaper | null) => void;
}

/**
 * O papel de parede da tela de um monitor: "Padrão" e os temas, cada um com
 * uma miniatura feita pelo mesmo desenho da cena. São rádios nativos (as
 * setas andam entre as opções); o nome do grupo para o leitor de tela é
 * "Tela do monitor" (ou "Tela do monitor 1" e "Tela do monitor 2").
 */
export function MonitorWallpaperPicker({ monitorLabel, value, onChange }: MonitorWallpaperPickerProps) {
  const name = useId();
  const current: WallpaperChoice = value ?? "padrao";
  return (
    <fieldset className={picker.picker}>
      <legend className={picker.legend}>
        Tela<span className="visually-hidden"> do {monitorLabel.toLowerCase()}</span>
      </legend>
      <div className={styles.options}>
        {CHOICES.map((choice) => (
          <label key={choice} className={styles.choice}>
            <input
              type="radio"
              name={name}
              value={choice}
              checked={choice === current}
              onChange={() => onChange(choice === "padrao" ? null : choice)}
            />
            <WallpaperThumbnail choice={choice} />
            {LABELS[choice]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Miniatura decorativa: o nome da opção já está no texto. */
function WallpaperThumbnail({ choice }: { choice: WallpaperChoice }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvasRef.current?.getContext("2d");
    if (!context) {
      return;
    }
    if (choice === "padrao") {
      drawDefaultScreen(context, THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT);
    } else {
      drawWallpaper(context, { theme: choice, portrait: false }, THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT);
    }
  }, [choice]);
  return (
    <canvas
      ref={canvasRef}
      className={styles.thumbnail}
      width={THUMBNAIL_WIDTH}
      height={THUMBNAIL_HEIGHT}
      aria-hidden="true"
    />
  );
}

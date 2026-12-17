"use client";

import { Dialog } from "@base-ui/react/dialog";
import Image from "next/image";
import type { CSSProperties } from "react";
import { usePresets } from "@/components/groups/presets-context";
import { CloseIcon, PlusIcon } from "@/components/ui/icons";
import type { EditorPreset } from "@/lib/presets/schema";
import { EMPTY_THUMBNAIL_ID, presetThumbnail, THUMBNAIL_SIZE } from "@/lib/presets/thumbnails";
import styles from "./PresetGallery.module.css";

/** A largura da miniatura na grade: 5 colunas no computador, 3 no tablet, 2 no celular. */
const THUMBNAIL_SIZES = "(width < 720px) 50vw, (width < 900px) 33vw, 224px";

interface PresetGalleryProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Cena vazia: o título chama para começar; com peças, trocar avisa que substitui. */
  sceneEmpty: boolean;
  /** Erro ao aplicar o último escolhido, dentro do diálogo. */
  error: string | null;
  onChoose: (preset: EditorPreset) => void;
  onStartEmpty: () => void;
}

/**
 * A galeria de setups prontos: "Montar do zero" e uma miniatura de cada
 * setup pronto, com o nome, as cores e a descrição. Abre sozinha na
 * primeira visita e pelo "Setups prontos" do cabeçalho; Esc, ✕ e o clique
 * fora fecham.
 */
export function PresetGallery({ open, onOpenChange, sceneEmpty, error, onChoose, onStartEmpty }: PresetGalleryProps) {
  const presets = usePresets();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className={styles.backdrop} />
        <Dialog.Popup className={styles.popup}>
          <div className={styles.head}>
            <div>
              <Dialog.Title className={styles.title}>
                {sceneEmpty ? "Comece por um setup pronto" : "Setups prontos"}
              </Dialog.Title>
              <Dialog.Description className={styles.lead}>
                {sceneEmpty
                  ? "Escolha um estilo e mude o que quiser depois, peça por peça."
                  : "Trocar substitui o setup atual. Dá para desfazer logo depois."}
              </Dialog.Description>
            </div>
            <Dialog.Close className={styles.close} aria-label="Fechar">
              <CloseIcon />
            </Dialog.Close>
          </div>
          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
          <ul className={styles.grid}>
            <li>
              <button type="button" className={styles.tile} onClick={onStartEmpty}>
                <span className={styles.art}>
                  <Image
                    loading="eager"
                    src={presetThumbnail(EMPTY_THUMBNAIL_ID)}
                    alt=""
                    width={THUMBNAIL_SIZE.width}
                    height={THUMBNAIL_SIZE.height}
                    sizes={THUMBNAIL_SIZES}
                  />
                  <span className={styles.plus} aria-hidden="true">
                    <PlusIcon />
                  </span>
                </span>
                <span className={styles.name}>Montar do zero</span>
                <span className={styles.description}>O quarto vazio. Começa pela mesa.</span>
              </button>
            </li>
            {presets.map((preset) => (
              <li key={preset.id}>
                <button
                  type="button"
                  className={styles.tile}
                  data-preset={preset.id}
                  onClick={() => onChoose(preset)}
                >
                  <span className={styles.art}>
                    <Image
                      loading="eager"
                      src={presetThumbnail(preset.id)}
                      alt=""
                      width={THUMBNAIL_SIZE.width}
                      height={THUMBNAIL_SIZE.height}
                      sizes={THUMBNAIL_SIZES}
                    />
                  </span>
                  <span className={styles.name}>
                    {preset.nome}
                    <span className={styles.dots} aria-hidden="true">
                      {preset.amostra.map((color) => (
                        <i key={color} style={{ "--dot": color } as CSSProperties} />
                      ))}
                    </span>
                  </span>
                  <span className={styles.description}>
                    {preset.descricao} {preset.luz === "noite" ? "De noite." : "De dia."}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

"use client";

import { useId, useMemo } from "react";
import { ITEM_SWATCHES, originalItemColor } from "@/lib/panel/colors";
import { roomDecorFit } from "@/lib/scene/assembly";
import { ROOM_DECOR_PRODUCT_IDS, type RoomDecorLayout } from "@/lib/scene/room-decor";
import { ROOM_DECOR_PIECES, type RoomDecorPiece } from "@/lib/scene/schema";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ColorPicker } from "./ColorPicker";
import { ToggleChoice } from "./LedStripControls";
import styles from "./LedStripControls.module.css";
import { useModelManifest } from "./manifest-context";
import panel from "./panel.module.css";
import picker from "./picker.module.css";

/** O interruptor e a legenda da cor de cada peça. */
const PIECE_TEXT: Readonly<Record<RoomDecorPiece, { label: string; color: string; name: string }>> = {
  tapete: { label: "Tapete felpudo", color: "Cor do tapete felpudo", name: "O tapete felpudo" },
  banquinho: { label: "Banquinho sob a mesa", color: "Cor do banquinho", name: "O banquinho" },
  painel_ripado: { label: "Painel ripado", color: "Cor do painel ripado", name: "O painel ripado" },
};

/** Por que a peça não cabe na cena (o tapete sempre cabe): lido junto do interruptor. */
export const DECOR_BLOCKED_REASONS: Readonly<Record<Exclude<RoomDecorPiece, "tapete">, string>> = {
  banquinho: "Sem espaço sob a mesa: o gaveteiro, o gabinete no chão e o que está embaixo dela ocupam o vão.",
  painel_ripado: "Sem espaço na parede atrás da mesa: o que encosta nela sobe demais para o painel ripado.",
};

/** A peça pedida (ou a pedir) não tem lugar na cena como ela está; o motivo, ou `null` se cabe. */
export function decorBlockedReason(piece: RoomDecorPiece, layout: RoomDecorLayout): string | null {
  if (piece === "banquinho" && layout.stool === null) return DECOR_BLOCKED_REASONS.banquinho;
  if (piece === "painel_ripado" && layout.slatPanel === null) return DECOR_BLOCKED_REASONS.painel_ripado;
  return null;
}

/** O aviso de quando a escolha gravada deixa de caber (outra mesa, o gabinete no chão, um monitor alto). */
export function decorHiddenNotice(piece: RoomDecorPiece, reason: string): string {
  return `${PIECE_TEXT[piece].name} não aparece. ${reason}`;
}

/**
 * "Decoração", na seção QUARTO: os interruptores "Tapete felpudo",
 * "Banquinho sob a mesa" e "Painel ripado" e, com cada um ligado, a cor
 * dele. O que não cabe fica com `aria-disabled`, focável e com o motivo
 * ligado a ele. Se a escolha gravada deixa de caber, ela continua ligada (dá
 * para apagar) e o aviso, numa região de status, diz que não aparece e por
 * quê.
 */
export function RoomDecorControls() {
  const decor = useSceneStore((state) => state.scene.decoracao);
  const layout = useRoomDecorFit();
  const notices = ROOM_DECOR_PIECES.flatMap((piece) => {
    const reason = decor?.[piece] === undefined ? null : decorBlockedReason(piece, layout);
    return reason === null ? [] : [decorHiddenNotice(piece, reason)];
  });

  return (
    <fieldset className={`${picker.picker} ${styles.setting}`}>
      <legend className={picker.legend}>Decoração</legend>
      {ROOM_DECOR_PIECES.map((piece) => (
        <DecorPieceControl key={piece} piece={piece} reason={decorBlockedReason(piece, layout)} />
      ))}
      <p role="status" className={notices.length === 0 ? undefined : panel.notice}>
        {notices.join(" ")}
      </p>
    </fieldset>
  );
}

interface DecorPieceControlProps {
  piece: RoomDecorPiece;
  /** Por que a peça não cabe; `null` se cabe. */
  reason: string | null;
}

function DecorPieceControl({ piece, reason }: DecorPieceControlProps) {
  const reasonId = useId();
  const request = useSceneStore((state) => state.scene.decoracao?.[piece]);
  const product = useSceneStore((state) => state.products.get(ROOM_DECOR_PRODUCT_IDS[piece]));
  const setRoomDecor = useSceneStore((state) => state.setRoomDecor);
  const setColor = useSceneStore((state) => state.setRoomDecorColor);
  const resetColor = useSceneStore((state) => state.resetRoomDecorColor);
  const on = request !== undefined;
  const blocked = !on && reason !== null;
  const text = PIECE_TEXT[piece];

  return (
    <>
      <div className={picker.options}>
        <ToggleChoice
          label={text.label}
          checked={on}
          blocked={blocked}
          describedBy={blocked ? reasonId : undefined}
          onChange={(next) => setRoomDecor(piece, next)}
        />
      </div>
      {blocked && (
        <p id={reasonId} className={picker.reason}>
          {reason}
        </p>
      )}
      {on && (
        <ColorPicker
          legend={text.color}
          value={request.cor ?? null}
          original={originalItemColor(product)}
          swatches={ITEM_SWATCHES}
          onChange={(cor) => setColor(piece, cor)}
          onReset={() => resetColor(piece)}
        />
      )}
    </>
  );
}

/** Onde o quarto vestido caberia na cena, com as peças do cache do store e o manifesto da cena. */
function useRoomDecorFit(): RoomDecorLayout {
  const scene = useSceneStore((state) => state.scene);
  const products = useSceneStore((state) => state.products);
  const manifest = useModelManifest();
  return useMemo(() => roomDecorFit(scene, (id) => products.get(id), manifest), [scene, products, manifest]);
}

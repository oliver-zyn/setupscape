"use client";

import type { AssembledWallPiece } from "@/lib/scene/wall-shelf";
import { ItemBodyView } from "./items/ItemBodyView";

interface SceneFixedPiecesProps {
  /** Saída de `assembleScene` (`wallShelf.shelf`, `wallShelf.panel` e as peças de `roomDecor`). */
  pieces: readonly (AssembledWallPiece | null)[];
}

/**
 * As peças que a cena põe sozinha, sem giro: a prateleira, o painel hexagonal e as do quarto vestido (sem o GLB, a
 * caixa da categoria). Não são peças escolhidas: não reagem ao ponteiro nem animam ao entrar.
 */
export function SceneFixedPieces({ pieces }: SceneFixedPiecesProps) {
  return (
    <>
      {pieces.map(
        (piece) =>
          piece && (
            <group key={piece.key} name={piece.key} position={piece.position}>
              <ItemBodyView body={piece.body} />
            </group>
          ),
      )}
    </>
  );
}

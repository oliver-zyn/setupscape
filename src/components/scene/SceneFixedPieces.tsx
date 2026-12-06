"use client";

import type { AssembledWallPiece } from "@/lib/scene/wall-shelf";
import { ItemBodyView } from "./items/ItemBodyView";

interface SceneFixedPiecesProps {
  /** Saída de `assembleScene` (`wallShelf.shelf`, `wallShelf.panel` e as peças de `roomDecor`). */
  pieces: readonly (AssembledWallPiece | null)[];
}

/**
 * As peças que a cena põe sozinha, sem giro e com a origem no lugar delas:
 * a prateleira na parede e o painel hexagonal sob ela (o `wall_shelf` e o
 * `hex_panel`), e as peças do quarto vestido (o tapete e o banquinho no
 * chão, o painel ripado na parede). Sem o GLB, a caixa da categoria. As
 * faces do painel hexagonal acendem pelo `emissive_hex` (a luz da cena põe
 * a cor). Não são peças escolhidas, então não reagem ao ponteiro nem animam
 * ao entrar.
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

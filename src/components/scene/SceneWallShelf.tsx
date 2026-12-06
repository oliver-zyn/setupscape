"use client";

import type { AssembledWallPiece } from "@/lib/scene/wall-shelf";
import { ItemBodyView } from "./items/ItemBodyView";

interface SceneWallShelfProps {
  /** Saída de `assembleScene` (`wallShelf.shelf` e `wallShelf.panel`). */
  pieces: readonly (AssembledWallPiece | null)[];
}

/**
 * A prateleira na parede e o painel hexagonal sob ela, cada um com a origem
 * no plano da parede, sem giro: o `wall_shelf` e o `hex_panel` ou, sem o GLB,
 * a caixa da categoria. As faces do painel acendem pelo `emissive_hex` (a luz
 * da cena põe a cor); não são peças escolhidas, então não reagem ao ponteiro
 * nem animam ao entrar.
 */
export function SceneWallShelf({ pieces }: SceneWallShelfProps) {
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

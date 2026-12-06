"use client";

import { useId, useMemo } from "react";
import {
  DEFAULT_ROOM_LIGHT_COLOR,
  ITEM_SWATCHES,
  originalItemColor,
  ROOM_LIGHT_SWATCHES,
} from "@/lib/panel/colors";
import { wallShelfFit } from "@/lib/scene/assembly";
import { HEX_PANEL_FOLLOWS_ROOM } from "@/lib/scene/schema";
import { WALL_SHELF_PRODUCT_ID, type HexPanelBlocker, type WallShelfBlocker } from "@/lib/scene/wall-shelf";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ColorPicker } from "./ColorPicker";
import { ToggleChoice } from "./LedStripControls";
import styles from "./LedStripControls.module.css";
import { useModelManifest } from "./manifest-context";
import panel from "./panel.module.css";
import picker from "./picker.module.css";

/** Por que a prateleira não cabe na parede: lido junto do interruptor. */
export const SHELF_BLOCKED_REASONS: Readonly<Record<WallShelfBlocker, string>> = {
  poster: "Sem espaço na parede: o pôster ocupa o lugar da prateleira acima da mesa.",
  altura: "Os monitores sobem demais: não sobra parede para a prateleira acima deles.",
};

/** Por que o painel não cabe sob a prateleira (ela cabe). */
export const PANEL_BLOCKED_REASON =
  "Sem espaço sob a prateleira: os monitores, o braço e o pôster ocupam a parede dos dois lados.";

/** O aviso de quando a escolha gravada deixa de caber (outro monitor, outra mesa, um pôster). */
export function shelfHiddenNotice(blocker: WallShelfBlocker): string {
  return `A prateleira não aparece. ${SHELF_BLOCKED_REASONS[blocker]}`;
}

export const PANEL_HIDDEN_NOTICE = `O painel hexagonal não aparece. ${PANEL_BLOCKED_REASON}`;

const FOLLOW_ROOM_LIGHT_LABEL = "Seguir a luz do quarto";

/**
 * "Prateleira": o interruptor "Prateleira na parede" e, com ela, "Cor da
 * prateleira", o interruptor "Painel hexagonal de LED" e, com ele, "Cor do
 * painel" ("Seguir a luz do quarto", a paleta da luz do quarto e a cor
 * livre). O interruptor do que não cabe na parede fica com `aria-disabled`,
 * focável e com o motivo ligado a ele. Se a escolha gravada deixa de caber,
 * ela continua ligada (dá para apagar) e o aviso, numa região de status, diz
 * que não aparece e por quê.
 */
export function WallShelfControls() {
  const shelfReasonId = useId();
  const panelReasonId = useId();
  const shelf = useSceneStore((state) => state.scene.prateleira);
  const roomColor = useSceneStore((state) => state.scene.ambiente?.cor);
  const shelfProduct = useSceneStore((state) => state.products.get(WALL_SHELF_PRODUCT_ID));
  const setWallShelf = useSceneStore((state) => state.setWallShelf);
  const setShelfColor = useSceneStore((state) => state.setWallShelfColor);
  const resetShelfColor = useSceneStore((state) => state.resetWallShelfColor);
  const setHexPanel = useSceneStore((state) => state.setHexPanel);
  const setPanelColor = useSceneStore((state) => state.setHexPanelColor);
  const followRoomLight = useSceneStore((state) => state.followRoomLightWithHexPanel);
  const { shelfBlocker, panelBlocker } = useWallShelfFit();
  const shelfOn = shelf !== undefined;
  const panelOn = shelf?.painel === true;
  const shelfBlocked = !shelfOn && shelfBlocker !== null;
  const panelBlocked = !panelOn && panelBlocker === "espaco";
  const ownPanelColor = shelf?.cor_painel === HEX_PANEL_FOLLOWS_ROOM ? undefined : shelf?.cor_painel;
  const notice = hiddenNotice(shelfOn, panelOn, shelfBlocker, panelBlocker);

  return (
    <fieldset className={`${picker.picker} ${styles.setting}`}>
      <legend className={picker.legend}>Prateleira</legend>
      <div className={picker.options}>
        <ToggleChoice
          label="Prateleira na parede"
          checked={shelfOn}
          blocked={shelfBlocked}
          describedBy={shelfBlocked ? shelfReasonId : undefined}
          onChange={setWallShelf}
        />
      </div>
      {shelfBlocked && shelfBlocker !== null && (
        <p id={shelfReasonId} className={picker.reason}>
          {SHELF_BLOCKED_REASONS[shelfBlocker]}
        </p>
      )}
      {shelfOn && (
        <ColorPicker
          legend="Cor da prateleira"
          value={shelf.cor ?? null}
          original={originalItemColor(shelfProduct)}
          swatches={ITEM_SWATCHES}
          onChange={setShelfColor}
          onReset={resetShelfColor}
        />
      )}
      {shelfOn && (
        <div className={picker.options}>
          <ToggleChoice
            label="Painel hexagonal de LED"
            checked={panelOn}
            blocked={panelBlocked}
            describedBy={panelBlocked ? panelReasonId : undefined}
            onChange={setHexPanel}
          />
        </div>
      )}
      {panelBlocked && (
        <p id={panelReasonId} className={picker.reason}>
          {PANEL_BLOCKED_REASON}
        </p>
      )}
      {panelOn && (
        <ColorPicker
          legend="Cor do painel"
          value={ownPanelColor ?? null}
          original={roomColor ?? DEFAULT_ROOM_LIGHT_COLOR}
          swatches={ROOM_LIGHT_SWATCHES}
          onChange={setPanelColor}
          onReset={followRoomLight}
          resetLabel={FOLLOW_ROOM_LIGHT_LABEL}
        />
      )}
      <p role="status" className={notice === null ? undefined : panel.notice}>
        {notice}
      </p>
    </fieldset>
  );
}

/** Onde a prateleira e o painel caberiam na cena, com as peças do cache do store e o manifesto da cena. */
function useWallShelfFit() {
  const scene = useSceneStore((state) => state.scene);
  const products = useSceneStore((state) => state.products);
  const manifest = useModelManifest();
  return useMemo(() => wallShelfFit(scene, (id) => products.get(id), manifest), [scene, products, manifest]);
}

function hiddenNotice(
  shelfOn: boolean,
  panelOn: boolean,
  shelfBlocker: WallShelfBlocker | null,
  panelBlocker: HexPanelBlocker | null,
): string | null {
  if (shelfOn && shelfBlocker !== null) return shelfHiddenNotice(shelfBlocker);
  if (panelOn && panelBlocker === "espaco") return PANEL_HIDDEN_NOTICE;
  return null;
}

"use client";

import { useModelManifest } from "@/components/groups/manifest-context";
import { ChoiceCards, ChoicePills } from "@/components/ui/ChoiceGroup";
import { ColorSwatches } from "@/components/ui/ColorSwatches";
import { FieldNote } from "@/components/ui/Field";
import { MoreOptions } from "@/components/ui/MoreOptions";
import { Fields } from "@/components/ui/Piece";
import { DESK_PALETTE } from "@/lib/panel/colors";
import { DESK_OPTIONS, deskOption } from "@/lib/panel/desk-models";
import { DRAWER_SIDE_OPTIONS } from "@/lib/panel/pc-position";
import { monitorsFit } from "@/lib/scene/assembly";
import { DRAWERS_DESK, resolveDeskModel, type DeskModelId } from "@/lib/scene/desks";
import { monitorItems } from "@/lib/scene/monitors";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { DeskArt } from "./art";

/** O aviso de quando a mesa nova não tem lugar para o segundo monitor. */
export const SECOND_MONITOR_HIDDEN = "O segundo monitor não cabe nesta mesa e saiu da cena.";

const DESK_CHOICES = DESK_OPTIONS.map((option) => ({ value: option.id, label: option.label }));

/**
 * Grupo Mesa: o tipo (cartões), a cor e, na mesa com gaveteiro, o lado dele
 * em "Mais opções". Trocar de mesa leva as peças para os encaixes da nova e
 * nunca é bloqueado: se o par de monitores não cabe, o segundo sai da cena,
 * e o aviso (uma região de status) diz isso.
 */
export function MesaGroup() {
  const manifest = useModelManifest();
  const model = useSceneStore((state) => resolveDeskModel(state.scene.mesa.modelo));
  const color = useSceneStore((state) => state.scene.mesa.cor);
  const side = useSceneStore((state) => state.scene.mesa.gaveteiro ?? "esquerda");
  const secondHidden = useSceneStore(
    (state) => monitorItems(state.scene).length > 1 && !monitorsFit(state.scene, manifest),
  );
  const setDeskModel = useSceneStore((state) => state.setDeskModel);
  const setDeskColor = useSceneStore((state) => state.setDeskColor);
  const setDrawerSide = useSceneStore((state) => state.setDrawerSide);
  const sideLabel = DRAWER_SIDE_OPTIONS.find((option) => option.value === side)?.label ?? "";

  return (
    <Fields>
      <div>
        <ChoiceCards<DeskModelId>
          label="Tipo"
          spokenSuffix="de mesa"
          valueLabel={deskOption(model).full}
          choices={DESK_CHOICES}
          value={model}
          onChange={setDeskModel}
          art={(id) => <DeskArt model={id} />}
          columns={3}
        />
        <div role="status">{secondHidden ? <FieldNote>{SECOND_MONITOR_HIDDEN}</FieldNote> : null}</div>
      </div>
      <ColorSwatches
        label="Cor"
        spokenSuffix="da mesa"
        palette={DESK_PALETTE}
        value={color}
        defaultColor={color}
        onChange={setDeskColor}
      />
      {model === DRAWERS_DESK && (
        <MoreOptions summary={`Gaveteiro à ${sideLabel.toLowerCase()}`} spokenSuffix="da mesa">
          <ChoicePills
            label="Lado do gaveteiro"
            choices={DRAWER_SIDE_OPTIONS}
            value={side}
            onChange={setDrawerSide}
          />
        </MoreOptions>
      )}
    </Fields>
  );
}

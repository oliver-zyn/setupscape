"use client";

import { ChoiceCards } from "@/components/ui/ChoiceGroup";
import type { Choice } from "@/components/ui/choice";
import { ColorSwatches } from "@/components/ui/ColorSwatches";
import { EmptyPiece, Piece } from "@/components/ui/Piece";
import { defaultItemColor, ITEM_PALETTE } from "@/lib/panel/colors";
import { describeChair } from "@/lib/pieces/describe";
import { CHAIR_TYPE_LABELS, CHAIR_TYPES, type ChairType } from "@/lib/pieces/options";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ChairArt } from "./art";

const CHAIR_CHOICES: readonly Choice<ChairType>[] = CHAIR_TYPES.map((value) => ({
  value,
  label: CHAIR_TYPE_LABELS[value],
}));

/** Grupo Cadeira: o tipo, em cartões grandes, e a cor. */
export function CadeiraGroup() {
  const chair = useSceneStore((state) => {
    const item = state.scene.itens.find((candidate) => candidate.slot === "cadeira");
    return item?.slot === "cadeira" ? item : null;
  });
  const addSlotItem = useSceneStore((state) => state.addSlotItem);
  const removeSlotItem = useSceneStore((state) => state.removeSlotItem);
  const setChairType = useSceneStore((state) => state.setChairType);
  const setSlotColor = useSceneStore((state) => state.setSlotColor);

  if (!chair) {
    return (
      <EmptyPiece
        title="Ainda sem cadeira"
        text="Gamer ou ergonômica, na frente da mesa."
        addLabel="Adicionar cadeira"
        onAdd={() => addSlotItem("cadeira")}
      />
    );
  }
  return (
    <Piece name="Cadeira" summary={describeChair(chair).name} onRemove={() => removeSlotItem("cadeira")}>
      <ChoiceCards<ChairType>
        label="Tipo"
        spokenSuffix="de cadeira"
        choices={CHAIR_CHOICES}
        value={chair.tipo}
        onChange={setChairType}
        art={(tipo) => <ChairArt type={tipo} />}
        columns={2}
        size="large"
      />
      <ColorSwatches
        label="Cor"
        spokenSuffix="da cadeira"
        palette={ITEM_PALETTE}
        value={chair.cor ?? null}
        defaultColor={defaultItemColor(chair)}
        onChange={(cor) => setSlotColor("cadeira", cor)}
        onReset={() => setSlotColor("cadeira", null)}
      />
    </Piece>
  );
}

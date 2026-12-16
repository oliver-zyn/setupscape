"use client";

import { categoryName, SLOT_CATEGORY } from "@/lib/panel/categories";
import { defaultItemColor, ITEM_SWATCHES } from "@/lib/panel/colors";
import { CATEGORIES } from "@/lib/pieces/categories";
import { describeItem } from "@/lib/pieces/describe";
import { CHAIR_TYPE_LABELS, CHAIR_TYPES } from "@/lib/pieces/options";
import type { MainSlotId } from "@/lib/scene/edit";
import type { SceneItem } from "@/lib/scene/schema";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { CaseOptions } from "./CaseOptions";
import { ChoiceCard } from "./ChoiceCard";
import { ColorPicker } from "./ColorPicker";
import { DeskmatPatternPicker } from "./DeskmatPatternPicker";
import { DeskmatSizePicker } from "./DeskmatSizePicker";
import { KeyboardFormatPicker } from "./KeyboardFormatPicker";
import { MonitorCards } from "./MonitorCards";
import { OptionPicker } from "./OptionPicker";
import { PcPositionPicker } from "./PcPositionPicker";
import { PcRgbPicker } from "./PcRgbPicker";
import { WristRestControls } from "./WristRestControls";

interface SlotCardProps {
  slot: MainSlotId;
  /** Título do grupo: se o cartão teria o mesmo título, ele fica só para leitores de tela. */
  groupLabel: string;
}

/** O tapete é opcional: o cartão vazio diz para que serve. */
const DESKMAT_EMPTY_TEXT = "Opcional: mousepad sob o mouse ou desk mat sob o teclado e o mouse.";

/** O "Remover" do gabinete avisa que a placa de vídeo sai junto. */
export const PC_REMOVE_NOTICE = "Remover o gabinete tira também a placa de vídeo.";

const CHAIR_OPTIONS = CHAIR_TYPES.map((value) => ({ value, label: CHAIR_TYPE_LABELS[value] }));

/**
 * Um slot de item único: a peça atual com as opções dela e remover, ou
 * adicionar. O monitor tem um cartão por monitor e o botão do segundo
 * (`MonitorCards`).
 */
export function SlotCard({ slot, groupLabel }: SlotCardProps) {
  return slot === "monitor" ? <MonitorCards /> : <SingleSlotCard slot={slot} groupLabel={groupLabel} />;
}

type SingleSlotId = Exclude<MainSlotId, "monitor">;
type SingleSlotItem = Exclude<SceneItem, { slot: "monitor" | "extra" }>;

function SingleSlotCard({ slot, groupLabel }: { slot: SingleSlotId; groupLabel: string }) {
  const item = useSceneStore((state) =>
    state.scene.itens.find((entry): entry is SingleSlotItem => entry.slot === slot),
  );
  const addSlotItem = useSceneStore((state) => state.addSlotItem);
  const removeSlotItem = useSceneStore((state) => state.removeSlotItem);
  // A categoria ("Gabinete" no slot do PC) diz o que entra aqui.
  const categoria = SLOT_CATEGORY[slot];

  return (
    <ChoiceCard
      categoria={categoria}
      hideLabel={CATEGORIES[categoria].label === groupLabel}
      text={item ? describeItem(item) : undefined}
      emptyText={slot === "tapete" ? DESKMAT_EMPTY_TEXT : undefined}
      onAdd={() => addSlotItem(slot)}
      onRemove={() => removeSlotItem(slot)}
      removeNotice={item?.slot === "pc" && item.placa_de_video ? PC_REMOVE_NOTICE : null}
    >
      {item && <SlotOptions item={item} name={categoryName(categoria)} />}
    </ChoiceCard>
  );
}

interface SlotOptionsProps {
  item: SingleSlotItem;
  /** Nome do item em minúsculas, para a legenda da cor. */
  name: string;
}

/**
 * As opções do item: tamanho, estilo, lateral, ventoinhas, posição e RGB no
 * gabinete; formato e apoio de pulso no teclado; tamanho e desenho no tapete;
 * o tipo na cadeira; e a cor em todos. A placa de vídeo tem cartão próprio
 * (`PcConfig`).
 */
function SlotOptions({ item, name }: SlotOptionsProps) {
  const setSlotColor = useSceneStore((state) => state.setSlotColor);
  const setChairType = useSceneStore((state) => state.setChairType);
  const { slot } = item;
  const color = (
    <ColorPicker
      legend={`Cor ${slot === "cadeira" ? "da" : "do"} ${name}`}
      value={item.cor ?? null}
      original={defaultItemColor(item)}
      swatches={ITEM_SWATCHES}
      onChange={(cor) => setSlotColor(slot, cor)}
      onReset={() => setSlotColor(slot, null)}
    />
  );

  switch (item.slot) {
    case "pc":
      return (
        <>
          <CaseOptions item={item} />
          <PcPositionPicker posicao={item.posicao} />
          {color}
          <PcRgbPicker rgb={item.rgb} />
        </>
      );
    case "teclado":
      return (
        <>
          <KeyboardFormatPicker formato={item.formato} />
          {color}
          <WristRestControls />
        </>
      );
    case "tapete":
      return (
        <>
          <DeskmatSizePicker tamanho={item.tamanho} />
          {color}
          <DeskmatPatternPicker value={item.desenho} item={item} />
        </>
      );
    case "cadeira":
      return (
        <>
          <OptionPicker
            legend="Tipo"
            spokenSuffix="da cadeira"
            options={CHAIR_OPTIONS}
            value={item.tipo}
            onChange={setChairType}
          />
          {color}
        </>
      );
    case "mouse":
      return color;
  }
}

"use client";

import type { PublicProduct } from "@/lib/catalog/api";
import { CATEGORIES } from "@/lib/catalog/categories";
import { categoryName, mainSlotCategory } from "@/lib/panel/categories";
import { ITEM_SWATCHES, originalItemColor } from "@/lib/panel/colors";
import { pcRemoveNotice } from "@/lib/panel/pc-config";
import type { MainSlotId } from "@/lib/scene/edit";
import type { SceneItem } from "@/lib/scene/schema";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ChoiceCard } from "./ChoiceCard";
import { ColorPicker } from "./ColorPicker";
import { DeskmatPatternPicker } from "./DeskmatPatternPicker";
import { DeskmatSizePicker } from "./DeskmatSizePicker";
import { KeyboardFormatPicker } from "./KeyboardFormatPicker";
import { MonitorCards } from "./MonitorCards";
import { PcPositionPicker } from "./PcPositionPicker";
import { PcRgbPicker } from "./PcRgbPicker";
import { WristRestControls } from "./WristRestControls";

interface SlotCardProps {
  slot: MainSlotId;
  /** Título do grupo: se o cartão teria o mesmo título, ele fica só para leitores de tela. */
  groupLabel: string;
  /** As peças da cena ainda estão chegando do catálogo. */
  productsLoading: boolean;
}

/** O tapete é opcional: o cartão vazio diz para que serve. */
const DESKMAT_EMPTY_TEXT = "Opcional: mousepad sob o mouse ou desk mat sob o teclado e o mouse.";

/**
 * Um slot de item único: a peça atual com trocar, remover e ajustes, ou
 * escolher. No PC, o "Remover" avisa que as peças de dentro saem junto. O
 * monitor tem um cartão por monitor e o botão do segundo (`MonitorCards`).
 */
export function SlotCard({ slot, groupLabel, productsLoading }: SlotCardProps) {
  return slot === "monitor" ? (
    <MonitorCards productsLoading={productsLoading} />
  ) : (
    <SingleSlotCard slot={slot} groupLabel={groupLabel} productsLoading={productsLoading} />
  );
}

type SingleSlotId = Exclude<MainSlotId, "monitor">;
type SingleSlotItem = Exclude<SceneItem, { slot: "monitor" }>;

function SingleSlotCard({
  slot,
  groupLabel,
  productsLoading,
}: Omit<SlotCardProps, "slot"> & { slot: SingleSlotId }) {
  const item = useSceneStore((state) =>
    state.scene.itens.find((entry): entry is SingleSlotItem => entry.slot === slot),
  );
  const product = useSceneStore((state) => (item ? state.products.get(item.produto_id) : undefined));
  const removeSlotItem = useSceneStore((state) => state.removeSlotItem);
  // A categoria ("Gabinete" no slot do PC) diz o que se escolhe aqui.
  const categoria = mainSlotCategory(slot);

  return (
    <ChoiceCard
      categoria={categoria}
      pickerKey={`slot:${slot}`}
      hideLabel={CATEGORIES[categoria].label === groupLabel}
      produtoId={item?.produto_id}
      productsLoading={productsLoading}
      emptyText={slot === "tapete" ? DESKMAT_EMPTY_TEXT : undefined}
      onRemove={() => removeSlotItem(slot)}
      removeNotice={item?.slot === "pc" ? pcRemoveNotice(item.config) : null}
    >
      {item && <SlotOptions item={item} product={product} name={categoryName(categoria)} />}
    </ChoiceCard>
  );
}

interface SlotOptionsProps {
  item: SingleSlotItem;
  product: PublicProduct | undefined;
  /** Nome do item em minúsculas, para a legenda da cor. */
  name: string;
}

/**
 * Ajustes do item: tamanho e desenho no tapete, formato e apoio de pulso
 * no teclado, posição do gabinete e cor do RGB no PC e cor nos que aceitam
 * (no PC, a do gabinete).
 * As peças de dentro do PC têm cartões próprios (`PcConfig`).
 */
function SlotOptions({ item, product, name }: SlotOptionsProps) {
  const setSlotColor = useSceneStore((state) => state.setSlotColor);

  switch (item.slot) {
    case "pc":
    case "teclado":
    case "mouse":
    case "tapete":
    case "cadeira": {
      const { slot } = item;
      const color = (
        <ColorPicker
          legend={`Cor ${slot === "cadeira" ? "da" : "do"} ${name}`}
          value={(item.slot === "pc" ? item.config.cor : item.cor) ?? null}
          original={originalItemColor(product)}
          swatches={ITEM_SWATCHES}
          onChange={(cor) => setSlotColor(slot, cor)}
          onReset={() => setSlotColor(slot, null)}
        />
      );
      if (item.slot === "pc") {
        return (
          <>
            <PcPositionPicker posicao={item.posicao} />
            {color}
            <PcRgbPicker rgb={item.config.rgb} />
          </>
        );
      }
      if (item.slot === "teclado") {
        return (
          <>
            <KeyboardFormatPicker formato={item.formato} product={product} />
            {color}
            <WristRestControls />
          </>
        );
      }
      return item.slot === "tapete" ? (
        <>
          <DeskmatSizePicker current={product} />
          {color}
          <DeskmatPatternPicker value={item.desenho} color={item.cor} product={product} />
        </>
      ) : (
        color
      );
    }
    case "extra":
      return null;
  }
}

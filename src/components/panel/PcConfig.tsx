"use client";

import { PC_CONFIG_HINT, PC_CONFIG_PARTS } from "@/lib/panel/pc-config";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ChoiceCard } from "./ChoiceCard";
import panel from "./panel.module.css";
import { StorageCard } from "./StorageCard";

interface PcConfigProps {
  productsLoading: boolean;
}

/**
 * As peças de dentro do PC, um cartão cada, depois do cartão do gabinete.
 * Sem gabinete não há onde guardá-las: fica só a dica.
 */
export function PcConfig({ productsLoading }: PcConfigProps) {
  const pc = useSceneStore((state) => state.scene.itens.find((item) => item.slot === "pc"));
  const setPcPart = useSceneStore((state) => state.setPcPart);
  if (pc?.slot !== "pc") {
    return <p className={panel.muted}>{PC_CONFIG_HINT}</p>;
  }
  const { config } = pc;

  return PC_CONFIG_PARTS.map(({ key, categoria }) =>
    key === "armazenamento" ? (
      <StorageCard
        key={key}
        drives={config.armazenamento ?? []}
        productsLoading={productsLoading}
      />
    ) : (
      <ChoiceCard
        key={key}
        categoria={categoria}
        pickerKey={`pc:${key}`}
        size="ui"
        produtoId={config[key]}
        productsLoading={productsLoading}
        onRemove={() => setPcPart(key, null)}
      />
    ),
  );
}

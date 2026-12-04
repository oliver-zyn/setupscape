"use client";

import { PC_CONFIG_HINT, PC_CONFIG_PARTS } from "@/lib/panel/pc-config";
import { useSceneStore } from "@/store/SceneStoreProvider";
import panel from "./panel.module.css";
import { PcPartCard } from "./PcPartCard";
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
  if (pc?.slot !== "pc") {
    return <p className={panel.muted}>{PC_CONFIG_HINT}</p>;
  }
  const { config } = pc;

  return PC_CONFIG_PARTS.map((part) =>
    part.key === "armazenamento" ? (
      <StorageCard
        key={part.key}
        drives={config.armazenamento ?? []}
        productsLoading={productsLoading}
      />
    ) : (
      <PcPartCard
        key={part.key}
        partKey={part.key}
        categoria={part.categoria}
        produtoId={config[part.key]}
        productsLoading={productsLoading}
      />
    ),
  );
}

"use client";

import { ITEM_SWATCHES } from "@/lib/panel/colors";
import { describeGpu } from "@/lib/pieces/describe";
import { GPU_KIND_LABELS, GPU_KINDS, GPU_MOUNT_LABELS, GPU_MOUNTS, gpuKindOf, gpuMountBlocker, interiorRules } from "@/lib/pieces/interior";
import { caseHasSideChoice, GPU_DEFAULT_COLOR } from "@/lib/pieces/options";
import type { ItemOf } from "@/lib/scene/schema";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ChoiceCard } from "./ChoiceCard";
import { ColorPicker } from "./ColorPicker";
import { OptionPicker } from "./OptionPicker";
import panel from "./panel.module.css";
import { PcInterior } from "./PcInterior";

/** Sem gabinete, não há onde pôr a placa de vídeo. */
export const PC_CONFIG_HINT = "Ponha um gabinete para adicionar a placa de vídeo.";

/** A placa aparece pela lateral de vidro: com a lateral fechada, ela fica escondida. */
export const GPU_HIDDEN_HINT = "Com a lateral fechada, a placa de vídeo não aparece na cena.";

const KIND_OPTIONS = GPU_KINDS.map((value) => ({ value, label: GPU_KIND_LABELS[value] }));

const RGB_OPTIONS = [
  { value: "aceso", label: "Aceso" },
  { value: "apagado", label: "Apagado" },
] as const;

/**
 * O interior do PC, depois do cartão do gabinete (`PcInterior`): a placa de
 * vídeo (adicionar ou remover, o tipo, a montagem, a cor e o RGB) e as
 * outras peças de dentro. Sem gabinete, fica só a dica.
 */
export function PcConfig() {
  const pc = useSceneStore((state) => state.scene.itens.find((item) => item.slot === "pc"));
  if (pc?.slot !== "pc") {
    return <p className={panel.muted}>{PC_CONFIG_HINT}</p>;
  }
  return <PcInterior pc={pc} gpuCard={<GpuCard pc={pc} />} />;
}

function GpuCard({ pc }: { pc: ItemOf<"pc"> }) {
  const setGpu = useSceneStore((state) => state.setGpu);
  const setGpuKind = useSceneStore((state) => state.setGpuKind);
  const setGpuMount = useSceneStore((state) => state.setGpuMount);
  const setGpuColor = useSceneStore((state) => state.setGpuColor);
  const setGpuRgb = useSceneStore((state) => state.setGpuRgb);
  const gpu = pc.placa_de_video;
  const hidden = gpu !== undefined && caseHasSideChoice(pc) && pc.lateral === "fechada";
  const rules = interiorRules(pc);

  return (
    <ChoiceCard
      categoria="gpu"
      size="ui"
      headingLevel="h4"
      text={gpu ? describeGpu(gpu) : undefined}
      emptyText="Sem placa de vídeo."
      cardNotice={hidden ? GPU_HIDDEN_HINT : null}
      onAdd={() => setGpu(true)}
      onRemove={() => setGpu(false)}
    >
      {gpu && (
        <>
          <OptionPicker
            legend="Tipo"
            spokenSuffix="da placa de vídeo"
            options={KIND_OPTIONS}
            value={gpuKindOf(gpu)}
            onChange={setGpuKind}
          />
          <OptionPicker
            legend="Montagem"
            spokenSuffix="da placa de vídeo"
            options={GPU_MOUNTS.map((value) => ({
              value,
              label: GPU_MOUNT_LABELS[value],
              blocked: gpuMountBlocker(value, rules),
            }))}
            value={gpu.montagem ?? "slot"}
            onChange={setGpuMount}
          />
          <ColorPicker
            legend="Cor da placa de vídeo"
            value={gpu.cor ?? null}
            original={GPU_DEFAULT_COLOR}
            swatches={ITEM_SWATCHES}
            onChange={setGpuColor}
            onReset={() => setGpuColor(null)}
          />
          <OptionPicker
            legend="RGB"
            spokenSuffix="da placa de vídeo"
            options={RGB_OPTIONS}
            value={gpu.rgb === false ? "apagado" : "aceso"}
            onChange={(value) => setGpuRgb(value === "aceso")}
          />
        </>
      )}
    </ChoiceCard>
  );
}

"use client";

import { ITEM_SWATCHES } from "@/lib/panel/colors";
import { describeGpu } from "@/lib/pieces/describe";
import { caseHasSideChoice, GPU_DEFAULT_COLOR, GPU_FAN_COUNTS } from "@/lib/pieces/options";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ChoiceCard } from "./ChoiceCard";
import { ColorPicker } from "./ColorPicker";
import { OptionPicker } from "./OptionPicker";
import panel from "./panel.module.css";

/** Sem gabinete, não há onde pôr a placa de vídeo. */
export const PC_CONFIG_HINT = "Ponha um gabinete para adicionar a placa de vídeo.";

/** A placa aparece pela lateral de vidro: com a lateral fechada, ela fica escondida. */
export const GPU_HIDDEN_HINT = "Com a lateral fechada, a placa de vídeo não aparece na cena.";

const FAN_OPTIONS = GPU_FAN_COUNTS.map((value) => ({ value, label: String(value), measure: true }));

/**
 * A placa de vídeo, depois do cartão do gabinete: adicionar ou remover, as
 * ventoinhas (2 ou 3) e a cor. Sem gabinete, fica só a dica.
 */
export function PcConfig() {
  const pc = useSceneStore((state) => state.scene.itens.find((item) => item.slot === "pc"));
  const setGpu = useSceneStore((state) => state.setGpu);
  const setGpuFans = useSceneStore((state) => state.setGpuFans);
  const setGpuColor = useSceneStore((state) => state.setGpuColor);
  if (pc?.slot !== "pc") {
    return <p className={panel.muted}>{PC_CONFIG_HINT}</p>;
  }
  const gpu = pc.placa_de_video;
  const hidden = gpu !== undefined && caseHasSideChoice(pc) && pc.lateral === "fechada";

  return (
    <ChoiceCard
      categoria="gpu"
      size="ui"
      text={gpu ? describeGpu(gpu) : undefined}
      emptyText="Sem placa de vídeo."
      cardNotice={hidden ? GPU_HIDDEN_HINT : null}
      onAdd={() => setGpu(true)}
      onRemove={() => setGpu(false)}
    >
      {gpu && (
        <>
          <OptionPicker
            legend="Ventoinhas"
            spokenSuffix="da placa de vídeo"
            options={FAN_OPTIONS}
            value={gpu.ventoinhas}
            onChange={setGpuFans}
          />
          <ColorPicker
            legend="Cor da placa de vídeo"
            value={gpu.cor ?? null}
            original={GPU_DEFAULT_COLOR}
            swatches={ITEM_SWATCHES}
            onChange={setGpuColor}
            onReset={() => setGpuColor(null)}
          />
        </>
      )}
    </ChoiceCard>
  );
}

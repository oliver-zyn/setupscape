"use client";

import { ChoicePills } from "@/components/ui/ChoiceGroup";
import { blockReason } from "@/components/ui/choice";
import { ColorSwatches } from "@/components/ui/ColorSwatches";
import { FieldNote } from "@/components/ui/Field";
import { MoreOptions } from "@/components/ui/MoreOptions";
import { RemoveButton, SoftButton } from "@/components/ui/Piece";
import { PlusIcon } from "@/components/ui/icons";
import { Row, Rows, RowTools } from "@/components/ui/Rows";
import { SwitchRow } from "@/components/ui/SwitchRow";
import { INTERIOR_PALETTE } from "@/lib/panel/colors";
import { describeGpu } from "@/lib/pieces/describe";
import {
  countedName,
  describeBoard,
  describeCables,
  describeCooler,
  describeFans,
  describeMemory,
  describePsu,
  fanTotal,
} from "@/lib/pieces/describe-interior";
import {
  BOARD_COLOR_HEX,
  BOARD_COLOR_LABELS,
  BOARD_COLORS,
  BOARD_SIZE_LABELS,
  BOARD_SIZES,
  boardColorOf,
  COOLER_TYPE_LABELS,
  COOLER_TYPES,
  coolerTypeBlocker,
  FAN_PLACES,
  GPU_KIND_LABELS,
  GPU_KINDS,
  GPU_MOUNT_LABELS,
  GPU_MOUNTS,
  gpuKindOf,
  gpuMountBlocker,
  INTERIOR_DEFAULT_COLORS,
  PUMP_FACE_LABELS,
  PUMP_FACES,
  RADIATOR_PLACE_LABELS,
  RADIATOR_PLACES,
  RADIATOR_SIZES,
  radiatorBlocker,
  RAM_COUNTS,
  ramCountBlocker,
  resolveInterior,
  type FanPlace,
  type ResolvedInterior,
} from "@/lib/pieces/interior";
import { caseHasSideChoice, GPU_DEFAULT_COLOR } from "@/lib/pieces/options";
import type { ItemOf } from "@/lib/scene/schema";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { DOES_NOT_FIT_CASE, fanCountChoices, PcLedColor, usePc } from "./PcGroup";

type PcItem = ItemOf<"pc">;

/** A placa aparece pela lateral de vidro: com a lateral fechada, ela fica escondida. */
export const GPU_HIDDEN_HINT = "Com a lateral fechada, a placa de vídeo não aparece na cena.";

const FAN_PLACE_TITLES: Readonly<Record<FanPlace, string>> = {
  frente: "Na frente",
  topo: "No topo",
  traseira: "Atrás",
  piso: "No piso",
};

/** Cor de uma peça de dentro: a padrão dela vem marcada e escolhê-la tira o campo. */
function PartColor({
  of,
  value,
  defaultColor,
  onChange,
}: {
  of: string;
  value: string;
  defaultColor: string;
  onChange: (cor: string | null) => void;
}) {
  return (
    <ColorSwatches
      label="Cor"
      spokenSuffix={of}
      palette={INTERIOR_PALETTE}
      value={value === defaultColor ? null : value}
      defaultColor={defaultColor}
      onChange={onChange}
      onReset={() => onChange(null)}
    />
  );
}

/** "Luz colorida" de uma peça de dentro, na cor do RGB do PC. */
function PartLight({ off, on, onChange }: { off: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <SwitchRow label="Luz colorida" hint={on ? "Na cor do LED do PC" : off} checked={on} onChange={onChange} />
  );
}

/**
 * "Por dentro": as peças do interior numa lista que abre uma de cada vez
 * (placa-mãe, cooler, memória, placa de vídeo, fonte, ventoinhas e cabos),
 * e a cor do LED em "Mais opções". O que não cabe no gabinete fica
 * bloqueado com o motivo curto; trocar de gabinete ajusta o resto.
 */
export function PcInside() {
  const pc = usePc();
  if (!pc) return null;
  const interior = resolveInterior(pc);
  return (
    <>
      <Rows>
        <BoardRow interior={interior} />
        <CoolerRow interior={interior} />
        <MemoryRow interior={interior} />
        <GpuRow pc={pc} interior={interior} />
        <PsuRow interior={interior} />
        <FansRow interior={interior} />
        <CablesRow interior={interior} />
      </Rows>
      <MoreOptions summary={pc.rgb === "ambiente" ? "LED na luz do quarto" : "LED na cor própria"} spokenSuffix="do PC">
        <PcLedColor rgb={pc.rgb} />
      </MoreOptions>
    </>
  );
}

function BoardRow({ interior }: { interior: ResolvedInterior }) {
  const setBoardSize = useSceneStore((state) => state.setBoardSize);
  const setBoardColor = useSceneStore((state) => state.setBoardColor);
  const { rules, board } = interior;
  return (
    <Row value="placa" name="Placa-mãe" summary={describeBoard(interior).name} dot={board.color}>
      <ChoicePills
        label="Tamanho"
        spokenSuffix="da placa-mãe"
        choices={BOARD_SIZES.map((value) => ({
          value,
          label: BOARD_SIZE_LABELS[value],
          blocked: blockReason(
            DOES_NOT_FIT_CASE,
            rules.boards.includes(value) ? null : "Esta placa-mãe não cabe neste gabinete.",
          ),
        }))}
        value={board.size}
        onChange={setBoardSize}
      />
      <ChoicePills
        label="Cor"
        spokenSuffix="da placa-mãe"
        choices={BOARD_COLORS.map((value) => ({ value, label: BOARD_COLOR_LABELS[value] }))}
        value={boardColorOf(board.color)}
        onChange={(value) => setBoardColor(value === "preta" ? null : BOARD_COLOR_HEX[value])}
      />
    </Row>
  );
}

function CoolerRow({ interior }: { interior: ResolvedInterior }) {
  const setCoolerType = useSceneStore((state) => state.setCoolerType);
  const setRadiatorSize = useSceneStore((state) => state.setRadiatorSize);
  const setRadiatorPlace = useSceneStore((state) => state.setRadiatorPlace);
  const setPumpFace = useSceneStore((state) => state.setPumpFace);
  const setCoolerColor = useSceneStore((state) => state.setCoolerColor);
  const setCoolerRgb = useSceneStore((state) => state.setCoolerRgb);
  const { rules, cooler } = interior;
  const radiator = cooler.radiator;
  return (
    <Row value="cooler" name="Cooler" summary={describeCooler(interior).name} dot={cooler.color}>
      <ChoicePills
        label="Tipo"
        spokenSuffix="do cooler"
        choices={COOLER_TYPES.map((value) => ({
          value,
          label: COOLER_TYPE_LABELS[value],
          blocked: blockReason(DOES_NOT_FIT_CASE, coolerTypeBlocker(value, rules)),
        }))}
        value={cooler.type}
        onChange={setCoolerType}
      />
      {radiator && (
        <>
          <ChoicePills
            label="Radiador"
            spokenSuffix="do water cooler"
            valueLabel={`${radiator.size} mm`}
            choices={RADIATOR_SIZES.map((value) => ({
              value,
              label: String(value),
              spoken: `${value} milímetros`,
              measure: true,
              blocked: blockReason(DOES_NOT_FIT_CASE, radiatorBlocker(radiator.place, value, rules)),
            }))}
            value={radiator.size}
            onChange={setRadiatorSize}
          />
          <ChoicePills
            label="Onde fica"
            spokenSuffix="o radiador"
            choices={RADIATOR_PLACES.map((value) => ({
              value,
              label: RADIATOR_PLACE_LABELS[value],
              blocked: blockReason("Sem lugar neste gabinete", radiatorBlocker(value, null, rules)),
            }))}
            value={radiator.place}
            onChange={setRadiatorPlace}
          />
          <ChoicePills
            label="Bomba"
            spokenSuffix="do water cooler"
            choices={PUMP_FACES.map((value) => ({ value, label: PUMP_FACE_LABELS[value] }))}
            value={cooler.pump}
            onChange={setPumpFace}
          />
        </>
      )}
      <PartColor of="do cooler" value={cooler.color} defaultColor={INTERIOR_DEFAULT_COLORS.cooler} onChange={setCoolerColor} />
      <PartLight off="Apagada no cooler" on={cooler.rgb} onChange={setCoolerRgb} />
    </Row>
  );
}

function MemoryRow({ interior }: { interior: ResolvedInterior }) {
  const setRamCount = useSceneStore((state) => state.setRamCount);
  const setRamColor = useSceneStore((state) => state.setRamColor);
  const setRamRgb = useSceneStore((state) => state.setRamRgb);
  const { ram, board } = interior;
  return (
    <Row
      value="memoria"
      name="Memória"
      summary={countedName(describeMemory(interior).name, ram.count)}
      dot={ram.color}
    >
      <ChoicePills
        label="Pentes"
        spokenSuffix="de memória"
        choices={RAM_COUNTS.map((value) => ({
          value,
          label: String(value),
          measure: true,
          blocked: blockReason("Só 2 slots nesta placa", ramCountBlocker(value, board.size)),
        }))}
        value={ram.count}
        onChange={setRamCount}
      />
      <PartColor of="da memória" value={ram.color} defaultColor={INTERIOR_DEFAULT_COLORS.ram} onChange={setRamColor} />
      <PartLight off="Apagada nos pentes" on={ram.rgb} onChange={setRamRgb} />
    </Row>
  );
}

function GpuRow({ pc, interior }: { pc: PcItem; interior: ResolvedInterior }) {
  const setGpu = useSceneStore((state) => state.setGpu);
  const setGpuKind = useSceneStore((state) => state.setGpuKind);
  const setGpuMount = useSceneStore((state) => state.setGpuMount);
  const setGpuColor = useSceneStore((state) => state.setGpuColor);
  const setGpuRgb = useSceneStore((state) => state.setGpuRgb);
  const gpu = pc.placa_de_video;
  if (!gpu) {
    return (
      <Row value="gpu" name="Placa de vídeo" summary="Sem placa de vídeo">
        <SoftButton icon={<PlusIcon />} onClick={() => setGpu(true)}>
          Adicionar placa de vídeo
        </SoftButton>
      </Row>
    );
  }
  const hidden = caseHasSideChoice(pc) && pc.lateral === "fechada";
  const color = gpu.cor ?? GPU_DEFAULT_COLOR;
  return (
    <Row value="gpu" name="Placa de vídeo" summary={describeGpu(gpu).name} dot={color}>
      {hidden && <FieldNote>{GPU_HIDDEN_HINT}</FieldNote>}
      <ChoicePills
        label="Tipo"
        spokenSuffix="da placa de vídeo"
        choices={GPU_KINDS.map((value) => ({ value, label: GPU_KIND_LABELS[value] }))}
        value={gpuKindOf(gpu)}
        onChange={setGpuKind}
      />
      <ChoicePills
        label="Montagem"
        spokenSuffix="da placa de vídeo"
        choices={GPU_MOUNTS.map((value) => ({
          value,
          label: GPU_MOUNT_LABELS[value],
          blocked: blockReason("Sem suporte neste gabinete", gpuMountBlocker(value, interior.rules)),
        }))}
        value={gpu.montagem ?? "slot"}
        onChange={setGpuMount}
      />
      <PartColor of="da placa de vídeo" value={color} defaultColor={GPU_DEFAULT_COLOR} onChange={setGpuColor} />
      <PartLight off="Apagada na placa" on={gpu.rgb !== false} onChange={setGpuRgb} />
      <RowTools>
        <RemoveButton label="Remover placa de vídeo" onClick={() => setGpu(false)} />
      </RowTools>
    </Row>
  );
}

function PsuRow({ interior }: { interior: ResolvedInterior }) {
  const setPsuColor = useSceneStore((state) => state.setPsuColor);
  const text = describePsu(interior);
  if (!text || !interior.psu) return null;
  return (
    <Row value="fonte" name="Fonte" summary={text.name} dot={interior.psu.color}>
      <PartColor of="da fonte" value={interior.psu.color} defaultColor={INTERIOR_DEFAULT_COLORS.psu} onChange={setPsuColor} />
    </Row>
  );
}

function FansRow({ interior }: { interior: ResolvedInterior }) {
  const setFanCount = useSceneStore((state) => state.setFanCount);
  const setFansColor = useSceneStore((state) => state.setFansColor);
  const setFansRgb = useSceneStore((state) => state.setFansRgb);
  const { rules, fans } = interior;
  const places = FAN_PLACES.filter((place) => rules.fanSockets[place] !== undefined);
  if (places.length === 0) return null;
  const text = describeFans(interior);
  const summary = text ? countedName(text.name, fanTotal(interior)) : "Nenhuma à mostra";
  return (
    <Row value="ventoinhas" name="Ventoinhas" summary={summary} dot={fans.color}>
      {places.map((place) => (
        <ChoicePills
          key={place}
          label={FAN_PLACE_TITLES[place]}
          spokenSuffix="(ventoinhas do gabinete)"
          choices={fanCountChoices(place, interior)}
          value={fans.sockets[place].length as 0 | 1 | 2 | 3}
          onChange={(count) => setFanCount(place, count)}
        />
      ))}
      <PartColor of="das ventoinhas" value={fans.color} defaultColor={INTERIOR_DEFAULT_COLORS.fans} onChange={setFansColor} />
      <PartLight off="Apagada nas ventoinhas" on={fans.rgb} onChange={setFansRgb} />
    </Row>
  );
}

function CablesRow({ interior }: { interior: ResolvedInterior }) {
  const setCables = useSceneStore((state) => state.setCables);
  const setCablesColor = useSceneStore((state) => state.setCablesColor);
  const { cables } = interior;
  return (
    <Row
      value="cabos"
      name="Cabos"
      summary={describeCables(interior)?.name ?? "Sem extensores"}
      dot={cables ? cables.color : null}
    >
      <SwitchRow
        label="Cabos extensores"
        hint="Os cabos trançados da fonte à placa"
        checked={cables !== null}
        onChange={setCables}
      />
      {cables && (
        <PartColor
          of="dos cabos"
          value={cables.color}
          defaultColor={INTERIOR_DEFAULT_COLORS.cables}
          onChange={setCablesColor}
        />
      )}
    </Row>
  );
}

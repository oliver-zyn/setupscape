"use client";

import { useId, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { ITEM_SWATCHES } from "@/lib/panel/colors";
import type { PieceText } from "@/lib/pieces/describe";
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
  FAN_COUNTS,
  FAN_PLACE_LABELS,
  FAN_PLACES,
  fanCountBlocker,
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
  type FanCount,
  type ResolvedInterior,
} from "@/lib/pieces/interior";
import type { ItemOf } from "@/lib/scene/schema";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ColorPicker } from "./ColorPicker";
import { ItemSummary } from "./ItemSummary";
import { OptionPicker } from "./OptionPicker";
import panel from "./panel.module.css";
import styles from "./PcInterior.module.css";

/** Texto do botão que abre o "Ver por dentro". */
export const INTERIOR_OPEN_LABEL = "Ver por dentro";

const RGB_OPTIONS = [
  { value: "aceso", label: "Aceso" },
  { value: "apagado", label: "Apagado" },
] as const;

type RgbOption = (typeof RGB_OPTIONS)[number]["value"];

/** Aceso ou apagado, no par de pílulas do painel. */
function RgbPicker({ of, on, onChange }: { of: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <OptionPicker<RgbOption>
      legend="RGB"
      spokenSuffix={of}
      options={RGB_OPTIONS}
      value={on ? "aceso" : "apagado"}
      onChange={(value) => onChange(value === "aceso")}
    />
  );
}

/** O nome do cartão com a quantidade na frente ("2× Pente de memória preto"). */
function counted(text: PieceText, quantity: number): PieceText {
  return { ...text, name: countedName(text.name, quantity) };
}

/** Um cartão de peça de dentro: o título, o nome da peça e as opções dela. */
function InteriorCard({ title, text, children }: { title: string; text: PieceText; children: ReactNode }) {
  const headingId = useId();
  return (
    <section className={panel.card} aria-labelledby={headingId}>
      <h4 id={headingId} className={panel.cardTitle}>
        {title}
      </h4>
      <ItemSummary text={text} size="ui" />
      {children}
    </section>
  );
}

/**
 * O "Ver por dentro" e as peças de dentro do PC: placa-mãe, cooler,
 * memória, ventoinhas, fonte (onde ela aparece) e cabos. O que não cabe no
 * gabinete fica bloqueado com o motivo; trocar de gabinete ajusta o resto.
 */
export function PcInterior({ pc, gpuCard }: { pc: ItemOf<"pc">; gpuCard: ReactNode }) {
  const headingId = useId();
  const interiorOpen = useSceneStore((state) => state.interiorView);
  const setInteriorView = useSceneStore((state) => state.setInteriorView);
  const interior = resolveInterior(pc);
  return (
    <section className={styles.interior} aria-labelledby={headingId}>
      <div className={styles.header}>
        <h3 id={headingId} className={styles.title}>
          Interior
        </h3>
        <Button
          size="compact"
          className={styles.toggle}
          aria-pressed={interiorOpen}
          onClick={() => setInteriorView(!interiorOpen)}>
          {INTERIOR_OPEN_LABEL}
        </Button>
      </div>
      {gpuCard}
      <BoardCard interior={interior} />
      <CoolerCard interior={interior} />
      <MemoryCard interior={interior} />
      <FansCard interior={interior} />
      <PsuCard interior={interior} />
      <CablesCard interior={interior} />
    </section>
  );
}

function BoardCard({ interior }: { interior: ResolvedInterior }) {
  const setBoardSize = useSceneStore((state) => state.setBoardSize);
  const setBoardColor = useSceneStore((state) => state.setBoardColor);
  const { rules, board } = interior;
  const sizes = BOARD_SIZES.map((value) => ({
    value,
    label: BOARD_SIZE_LABELS[value],
    blocked: rules.boards.includes(value) ? null : "Esta placa-mãe não cabe neste gabinete.",
  }));
  const colors = BOARD_COLORS.map((value) => ({ value, label: BOARD_COLOR_LABELS[value] }));
  return (
    <InteriorCard title="Placa-mãe" text={describeBoard(interior)}>
      <OptionPicker legend="Tamanho" spokenSuffix="da placa-mãe" options={sizes} value={board.size} onChange={setBoardSize} />
      <OptionPicker
        legend="Cor"
        spokenSuffix="da placa-mãe"
        options={colors}
        value={boardColorOf(board.color)}
        onChange={(value) => setBoardColor(value === "preta" ? null : BOARD_COLOR_HEX[value])}
      />
    </InteriorCard>
  );
}

function CoolerCard({ interior }: { interior: ResolvedInterior }) {
  const setCoolerType = useSceneStore((state) => state.setCoolerType);
  const setRadiatorSize = useSceneStore((state) => state.setRadiatorSize);
  const setRadiatorPlace = useSceneStore((state) => state.setRadiatorPlace);
  const setPumpFace = useSceneStore((state) => state.setPumpFace);
  const setCoolerColor = useSceneStore((state) => state.setCoolerColor);
  const setCoolerRgb = useSceneStore((state) => state.setCoolerRgb);
  const { rules, cooler } = interior;
  const types = COOLER_TYPES.map((value) => ({
    value,
    label: COOLER_TYPE_LABELS[value],
    blocked: coolerTypeBlocker(value, rules),
  }));
  const radiator = cooler.radiator;
  return (
    <InteriorCard title="Cooler" text={describeCooler(interior)}>
      <OptionPicker legend="Tipo" spokenSuffix="do cooler" options={types} value={cooler.type} onChange={setCoolerType} />
      {radiator && (
        <>
          <OptionPicker
            legend="Radiador"
            spokenSuffix="do water cooler"
            options={RADIATOR_SIZES.map((value) => ({
              value,
              label: `${value} mm`,
              measure: true,
              blocked: radiatorBlocker(radiator.place, value, rules),
            }))}
            value={radiator.size}
            onChange={setRadiatorSize}
          />
          <OptionPicker
            legend="Lugar do radiador"
            options={RADIATOR_PLACES.map((value) => ({
              value,
              label: RADIATOR_PLACE_LABELS[value],
              blocked: radiatorBlocker(value, null, rules),
            }))}
            value={radiator.place}
            onChange={setRadiatorPlace}
          />
          <OptionPicker
            legend="Bomba"
            spokenSuffix="do water cooler"
            options={PUMP_FACES.map((value) => ({ value, label: PUMP_FACE_LABELS[value] }))}
            value={cooler.pump}
            onChange={setPumpFace}
          />
        </>
      )}
      <ColorPicker
        legend="Cor do cooler"
        value={interior.cooler.color === INTERIOR_DEFAULT_COLORS.cooler ? null : interior.cooler.color}
        original={INTERIOR_DEFAULT_COLORS.cooler}
        swatches={ITEM_SWATCHES}
        onChange={setCoolerColor}
        onReset={() => setCoolerColor(null)}
      />
      <RgbPicker of="do cooler" on={cooler.rgb} onChange={setCoolerRgb} />
    </InteriorCard>
  );
}

function MemoryCard({ interior }: { interior: ResolvedInterior }) {
  const setRamCount = useSceneStore((state) => state.setRamCount);
  const setRamColor = useSceneStore((state) => state.setRamColor);
  const setRamRgb = useSceneStore((state) => state.setRamRgb);
  const { ram, board } = interior;
  return (
    <InteriorCard title="Memória" text={counted(describeMemory(interior), ram.count)}>
      <OptionPicker
        legend="Pentes"
        spokenSuffix="de memória"
        options={RAM_COUNTS.map((value) => ({
          value,
          label: String(value),
          measure: true,
          blocked: ramCountBlocker(value, board.size),
        }))}
        value={ram.count}
        onChange={setRamCount}
      />
      <ColorPicker
        legend="Cor da memória"
        value={ram.color === INTERIOR_DEFAULT_COLORS.ram ? null : ram.color}
        original={INTERIOR_DEFAULT_COLORS.ram}
        swatches={ITEM_SWATCHES}
        onChange={setRamColor}
        onReset={() => setRamColor(null)}
      />
      <RgbPicker of="da memória" on={ram.rgb} onChange={setRamRgb} />
    </InteriorCard>
  );
}

function FansCard({ interior }: { interior: ResolvedInterior }) {
  const setFanCount = useSceneStore((state) => state.setFanCount);
  const setFansColor = useSceneStore((state) => state.setFansColor);
  const setFansRgb = useSceneStore((state) => state.setFansRgb);
  const { rules, fans, cooler } = interior;
  const places = FAN_PLACES.filter((place) => rules.fanSockets[place] !== undefined);
  if (places.length === 0) return null;
  const fansText = describeFans(interior);
  const text = fansText
    ? counted(fansText, fanTotal(interior))
    : { label: "Ventoinhas", name: "Sem ventoinhas", measure: null, details: [] };
  return (
    <InteriorCard title="Ventoinhas" text={text}>
      {places.map((place) => {
        const all = rules.fanSockets[place]?.length ?? 0;
        return (
          <OptionPicker
            key={place}
            legend={FAN_PLACE_LABELS[place]}
            spokenSuffix="(ventoinhas do gabinete)"
            options={FAN_COUNTS.filter((count) => count <= all).map((value) => ({
              value,
              label: String(value),
              measure: true,
              blocked: fanCountBlocker(place, value, rules, cooler.radiator),
            }))}
            value={fans.sockets[place].length as FanCount}
            onChange={(count) => setFanCount(place, count)}
          />
        );
      })}
      <ColorPicker
        legend="Cor das ventoinhas"
        value={fans.color === INTERIOR_DEFAULT_COLORS.fans ? null : fans.color}
        original={INTERIOR_DEFAULT_COLORS.fans}
        swatches={ITEM_SWATCHES}
        onChange={setFansColor}
        onReset={() => setFansColor(null)}
      />
      <RgbPicker of="das ventoinhas" on={fans.rgb} onChange={setFansRgb} />
    </InteriorCard>
  );
}

function PsuCard({ interior }: { interior: ResolvedInterior }) {
  const setPsuColor = useSceneStore((state) => state.setPsuColor);
  const text = describePsu(interior);
  if (!text || !interior.psu) return null;
  return (
    <InteriorCard title="Fonte" text={text}>
      <ColorPicker
        legend="Cor da fonte"
        value={interior.psu.color === INTERIOR_DEFAULT_COLORS.psu ? null : interior.psu.color}
        original={INTERIOR_DEFAULT_COLORS.psu}
        swatches={ITEM_SWATCHES}
        onChange={setPsuColor}
        onReset={() => setPsuColor(null)}
      />
    </InteriorCard>
  );
}

const CABLE_OPTIONS = [
  { value: "sem", label: "Sem" },
  { value: "com", label: "Com" },
] as const;

function CablesCard({ interior }: { interior: ResolvedInterior }) {
  const setCables = useSceneStore((state) => state.setCables);
  const setCablesColor = useSceneStore((state) => state.setCablesColor);
  const { cables } = interior;
  const text = describeCables(interior) ?? { label: "Cabos", name: "Sem cabos extensores", measure: null, details: [] };
  return (
    <InteriorCard title="Cabos extensores" text={text}>
      <OptionPicker
        legend="Cabos extensores"
        options={CABLE_OPTIONS}
        value={cables ? "com" : "sem"}
        onChange={(value) => setCables(value === "com")}
      />
      {cables && (
        <ColorPicker
          legend="Cor dos cabos"
          value={cables.color === INTERIOR_DEFAULT_COLORS.cables ? null : cables.color}
          original={INTERIOR_DEFAULT_COLORS.cables}
          swatches={ITEM_SWATCHES}
          onChange={setCablesColor}
          onReset={() => setCablesColor(null)}
        />
      )}
    </InteriorCard>
  );
}

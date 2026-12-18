"use client";

import { useMemo } from "react";
import { useModelManifest } from "@/components/groups/manifest-context";
import { ChoiceCards, ChoicePills } from "@/components/ui/ChoiceGroup";
import { blockReason, type Choice } from "@/components/ui/choice";
import { ColorSwatches } from "@/components/ui/ColorSwatches";
import { FieldNote } from "@/components/ui/Field";
import { MoreOptions } from "@/components/ui/MoreOptions";
import { EmptyPiece, Piece } from "@/components/ui/Piece";
import { SwitchRow } from "@/components/ui/SwitchRow";
import { DEFAULT_PC_RGB_COLOR, ITEM_PALETTE } from "@/lib/panel/colors";
import { caseFitsWithSide, sideFreeingCase } from "@/lib/panel/monitor-side";
import { isDeskPosition, pcBlockedReason, pcRefusedNotice } from "@/lib/panel/pc-position";
import { describeCase } from "@/lib/pieces/describe";
import {
  FAN_COUNTS,
  fanCountBlocker,
  pcLightsOn,
  resolveInterior,
  type FanCount,
  type FanPlace,
  type ResolvedInterior,
} from "@/lib/pieces/interior";
import { CASE_DEFAULT_COLOR, caseHasSideChoice, type CaseStyle } from "@/lib/pieces/options";
import { pcDeskFit, type PcBlocker } from "@/lib/scene/assembly";
import { PC_RGB_FOLLOWS_ROOM, type ItemOf, type PcRgb } from "@/lib/scene/schema";
import type { PcDeskPosition, PcPosition } from "@/lib/scene/slots";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { CaseArt, type CaseArtKind } from "./art";
import { OwnLightColor } from "./OwnLightColor";

type PcItem = ItemOf<"pc">;

/** As abas do grupo PC; "Por dentro" leva a câmera para o interior. */
export const PC_TABS = [
  { value: "fora", label: "Por fora" },
  { value: "dentro", label: "Por dentro" },
] as const;

export type PcTab = (typeof PC_TABS)[number]["value"];

/** O motivo curto de tudo o que não cabe no gabinete (a frase inteira vem com o foco). */
export const DOES_NOT_FIT_CASE = "Não cabe neste gabinete";

/** O que tem a mesma cara para o leitor de tela e o rótulo do resumo. */
const CASE_KINDS: readonly { value: CaseArtKind; label: string; full: string }[] = [
  { value: "compacto", label: "Compacto", full: "Compacto" },
  { value: "mini", label: "Mini torre", full: "Mini torre" },
  { value: "classico", label: "Clássico", full: "Torre média clássica" },
  { value: "malha", label: "Malha", full: "Torre média, frente de malha" },
  { value: "madeira", label: "Madeira", full: "Torre média, frente de madeira" },
  { value: "vidro", label: "Vidro", full: "Torre média, frente de vidro" },
  { value: "panoramico", label: "Panorâmico", full: "Torre média panorâmica" },
  { value: "grande", label: "Torre grande", full: "Torre grande" },
];

const CASE_CHOICES: readonly Choice<CaseArtKind>[] = CASE_KINDS.map(({ value, label }) => ({ value, label }));

/** O cartão do gabinete: o tamanho e, na torre média, o estilo da frente. */
export function caseKindOf(pc: Pick<PcItem, "tamanho" | "estilo">): CaseArtKind {
  return pc.tamanho === "medio" ? (pc.estilo ?? "classico") : pc.tamanho;
}

function isMidStyle(kind: CaseArtKind): kind is CaseStyle {
  return kind !== "compacto" && kind !== "mini" && kind !== "grande";
}

const FAN_PLACE_PHRASES: Readonly<Record<FanPlace, string>> = {
  frente: "na frente",
  topo: "no topo",
  traseira: "atrás",
  piso: "no piso",
};

/** O motivo curto de quando não cabem tantas ventoinhas num lugar. */
export function fanCountReason(
  place: FanPlace,
  count: number,
  interior: ResolvedInterior,
): ReturnType<typeof blockReason> {
  const detail = fanCountBlocker(place, count, interior.rules, interior.cooler.radiator);
  const all = interior.rules.fanSockets[place]?.length ?? 0;
  return blockReason(count <= all ? "O radiador ocupa o lugar" : DOES_NOT_FIT_CASE, detail);
}

/** As ventoinhas de um lugar, de 0 até o que o gabinete tem, com o motivo das que não cabem. */
export function fanCountChoices(place: FanPlace, interior: ResolvedInterior): Choice<FanCount>[] {
  const all = interior.rules.fanSockets[place]?.length ?? 0;
  return FAN_COUNTS.filter((count) => count <= all).map((count) => ({
    value: count,
    label: String(count),
    measure: true,
    blocked: fanCountReason(place, count, interior),
  }));
}

const POSITION_LABELS: Readonly<Record<PcPosition, string>> = {
  chao: "No chão, ao lado da mesa",
  mesa_direita: "Na mesa, à direita",
  mesa_esquerda: "Na mesa, à esquerda",
};

const POSITION_SHORT: Readonly<Record<PcPosition, string>> = {
  chao: "no chão",
  mesa_direita: "na mesa",
  mesa_esquerda: "na mesa",
};

type DeskBlockers = Readonly<Record<PcDeskPosition, PcBlocker | null>> | null;

/**
 * Onde o gabinete está de fato: o lugar pedido, se dá; senão (ou sem pedido)
 * o automático, na mesa à direita se couber, senão no chão.
 */
export function shownPcPosition(posicao: PcPosition | undefined, blockers: DeskBlockers): PcPosition {
  if (posicao === "chao") return posicao;
  if (posicao !== undefined && !blockers?.[posicao]) return posicao;
  return blockers?.mesa_direita ? "chao" : "mesa_direita";
}

function positionChoices(blockers: DeskBlockers): Choice<PcPosition>[] {
  const desk = (value: PcDeskPosition, label: string): Choice<PcPosition> => {
    const blocker = blockers?.[value] ?? null;
    return {
      value,
      label,
      spoken: POSITION_LABELS[value],
      blocked: blockReason("Não cabe nesta mesa", blocker === null ? null : pcBlockedReason(value, blocker)),
    };
  };
  return [
    { value: "chao", label: "Chão", spoken: "No chão" },
    desk("mesa_direita", "À direita"),
    desk("mesa_esquerda", "À esquerda"),
  ];
}

/** O grupo sem PC: o que ele é e o botão de pôr. */
function NoPc() {
  const addSlotItem = useSceneStore((state) => state.addSlotItem);
  return (
    <EmptyPiece
      title="Ainda sem PC"
      text="O gabinete, com a placa de vídeo e as peças de dentro, na mesa ou no chão."
      addLabel="Adicionar PC"
      onAdd={() => addSlotItem("pc")}
    />
  );
}

/** O PC da cena, se houver. */
export function usePc(): PcItem | null {
  return useSceneStore((state) => {
    const pc = state.scene.itens.find((item) => item.slot === "pc");
    return pc?.slot === "pc" ? pc : null;
  });
}

/**
 * "Por fora": o gabinete (tamanho e estilo nos 8 cartões, a cor, a lateral
 * de vidro e a luz) e, em "Mais opções", as ventoinhas da frente, a posição
 * e a cor própria do LED.
 */
export function PcOutside() {
  const pc = usePc();
  return pc ? <CaseFields pc={pc} /> : <NoPc />;
}

function CaseFields({ pc }: { pc: PcItem }) {
  const manifest = useModelManifest();
  const scene = useSceneStore((state) => state.scene);
  const blockers = useMemo(() => pcDeskFit(scene, manifest), [scene, manifest]);
  const setCaseSize = useSceneStore((state) => state.setCaseSize);
  const setCaseStyle = useSceneStore((state) => state.setCaseStyle);
  const setCaseSide = useSceneStore((state) => state.setCaseSide);
  const setSlotColor = useSceneStore((state) => state.setSlotColor);
  const setPcLights = useSceneStore((state) => state.setPcLights);
  const setFanCount = useSceneStore((state) => state.setFanCount);
  const setPcPosition = useSceneStore((state) => state.setPcPosition);
  const removeSlotItem = useSceneStore((state) => state.removeSlotItem);
  const interior = resolveInterior(pc);
  const kind = caseKindOf(pc);
  const kindFull = CASE_KINDS.find((option) => option.value === kind)?.full;
  const sideChoice = caseHasSideChoice(pc);
  const glass = !sideChoice || pc.lateral !== "fechada";
  const lit = pcLightsOn(interior);
  const following = pc.rgb === PC_RGB_FOLLOWS_ROOM;
  const fanPlace = interior.rules.partFanPlace;
  const fans = fanPlace ? interior.fans.sockets[fanPlace].length : null;
  const position = shownPcPosition(pc.posicao, blockers);
  const refused = isDeskPosition(pc.posicao) ? (blockers?.[pc.posicao] ?? null) : null;
  // Com o gabinete fora do lugar pedido, o aviso diz se trocar o lado do segundo monitor resolve.
  const freeingSide = useMemo(
    () => (refused ? sideFreeingCase(scene, manifest) : null),
    [refused, scene, manifest],
  );
  const moreSummary = [
    fans === null ? null : `${fans} ${fans === 1 ? "ventoinha" : "ventoinhas"}`,
    POSITION_SHORT[position],
  ]
    .filter(Boolean)
    .join(", ");

  function chooseKind(next: CaseArtKind) {
    if (isMidStyle(next)) {
      setCaseSize("medio");
      setCaseStyle(next);
    } else {
      setCaseSize(next);
    }
  }

  return (
    <Piece name="Gabinete" summary={describeCase(pc).name} onRemove={() => removeSlotItem("pc")}>
      <ChoiceCards<CaseArtKind>
        label="Tamanho e estilo"
        spokenSuffix="do gabinete"
        valueLabel={kindFull}
        choices={CASE_CHOICES}
        value={kind}
        onChange={chooseKind}
        art={(value) => <CaseArt kind={value} />}
        columns={4}
      />
      <ColorSwatches
        label="Cor"
        spokenSuffix="do gabinete"
        palette={ITEM_PALETTE}
        value={pc.cor ?? null}
        defaultColor={CASE_DEFAULT_COLOR}
        onChange={(hex) => setSlotColor("pc", hex)}
        onReset={() => setSlotColor("pc", null)}
      />
      <div>
        <SwitchRow
          label="Lateral de vidro"
          hint={glass ? "Mostra as peças por dentro" : "Fechada, as peças de dentro não aparecem"}
          checked={glass}
          onChange={(on) => setCaseSide(on ? "vidro" : "fechada")}
          blocked={sideChoice ? null : "O panorâmico é todo de vidro"}
        />
        <SwitchRow
          label="Luz colorida"
          hint={lit ? (following ? "Na cor da luz do quarto" : "Na cor própria do PC") : "Apagada no gabinete"}
          checked={lit}
          onChange={setPcLights}
        />
      </div>
      <MoreOptions summary={moreSummary} spokenSuffix="do gabinete">
        {fanPlace ? (
          <ChoicePills<FanCount>
            label={`Ventoinhas ${FAN_PLACE_PHRASES[fanPlace]}`}
            spokenSuffix="do gabinete"
            choices={fanCountChoices(fanPlace, interior)}
            value={fans as FanCount}
            onChange={(count) => setFanCount(fanPlace, count)}
          />
        ) : (
          <FieldNote>Este gabinete não mostra ventoinhas na frente.</FieldNote>
        )}
        <ChoicePills<PcPosition>
          label="Posição"
          spokenSuffix="do gabinete"
          valueLabel={POSITION_LABELS[position]}
          choices={positionChoices(blockers)}
          // A escolha gravada continua marcada (bloqueada, com o motivo) enquanto
          // não cabe: o lugar em que o gabinete está agora fica livre para escolher.
          value={refused && isDeskPosition(pc.posicao) ? pc.posicao : position}
          onChange={setPcPosition}
        />
        <PcLedColor rgb={pc.rgb} />
      </MoreOptions>
      <div role="status">
        {refused && isDeskPosition(pc.posicao) ? (
          <FieldNote>
            {pcRefusedNotice(pc.posicao, refused, position)}
            {freeingSide ? ` ${caseFitsWithSide(freeingSide)}` : null}
          </FieldNote>
        ) : null}
      </div>
    </Piece>
  );
}

/**
 * "Cor de LED própria": desligado, o RGB do PC segue a luz do quarto
 * (`ambiente`); ligado, uma cor só dele (sem o campo, o azul padrão).
 */
export function PcLedColor({ rgb }: { rgb: PcRgb | undefined }) {
  const setPcRgb = useSceneStore((state) => state.setPcRgb);
  const own = rgb !== PC_RGB_FOLLOWS_ROOM;
  return (
    <OwnLightColor
      label="Cor de LED própria"
      of="do PC"
      own={own}
      color={own ? (rgb ?? null) : null}
      defaultColor={DEFAULT_PC_RGB_COLOR}
      onOwnChange={(on) => setPcRgb(on ? null : PC_RGB_FOLLOWS_ROOM)}
      onChange={setPcRgb}
      onReset={() => setPcRgb(null)}
    />
  );
}

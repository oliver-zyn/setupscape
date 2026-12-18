"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useModelManifest } from "@/components/groups/manifest-context";
import { useMonitorFit, useSecondMonitorHidden } from "@/components/groups/monitor-fit";
import { ChoiceCards, ChoicePills } from "@/components/ui/ChoiceGroup";
import { blockReason, type Choice } from "@/components/ui/choice";
import { ColorSwatches } from "@/components/ui/ColorSwatches";
import { FieldNote } from "@/components/ui/Field";
import { PlusIcon } from "@/components/ui/icons";
import { MoreOptions } from "@/components/ui/MoreOptions";
import { EmptyPiece, Piece, SoftButton } from "@/components/ui/Piece";
import { SwitchRow } from "@/components/ui/SwitchRow";
import { defaultItemColor, ITEM_PALETTE } from "@/lib/panel/colors";
import { CASE_WOULD_MOVE, SECOND_SIDE_LABELS, secondSideBlock, secondSideBlockedReason } from "@/lib/panel/monitor-side";
import { describeMonitor } from "@/lib/pieces/describe";
import {
  formatAllowsPortrait,
  MONITOR_FORMAT_LABELS,
  MONITOR_FORMATS,
  MONITOR_SIZES,
  type MonitorFormat,
} from "@/lib/pieces/options";
import * as edit from "@/lib/scene/edit";
import { DEFAULT_LIGHT_BAR_COLOR } from "@/lib/scene/light-bar";
import { monitorItems, secondMonitorSide, type MonitorIndex, type MonitorItem } from "@/lib/scene/monitors";
import { LIGHT_BAR_FOLLOWS_ROOM, type Scene } from "@/lib/scene/schema";
import {
  MONITOR_STANDS,
  MONITOR_WALLPAPERS,
  SECOND_MONITOR_SIDES,
  type MonitorOrientation,
  type MonitorStand,
  type MonitorWallpaper,
  type SecondMonitorSide,
} from "@/lib/scene/slots";
import { drawDefaultScreen, drawWallpaper, WALLPAPER_LABELS } from "@/lib/scene/wallpaper";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { MonitorArt } from "./art";
import groupStyles from "./groups.module.css";
import { OwnLightColor } from "./OwnLightColor";

/** O motivo curto do que deixaria os monitores fora do tampo. */
export const DOES_NOT_FIT_DESK = "Não cabe nesta mesa";

const PAIR_SIZE_REASON = "Maior do que cabe ao lado do outro monitor nesta mesa.";
const SINGLE_SIZE_REASON = "Maior do que cabe nesta mesa.";
const PAIR_REASON = "Os dois monitores não cabem lado a lado nesta mesa.";
/** Por que o segundo monitor não entra. */
export const SECOND_REASON = "Um segundo monitor igual não cabe ao lado nesta mesa.";
/**
 * O segundo que chegou sem caber (a mesa trocada) e não aparece na cena. O
 * encaixe do par não depende do lado: trocar o lado não o faz caber.
 */
export const SECOND_HIDDEN =
  "O segundo monitor não cabe ao lado do principal nesta mesa e não aparece na cena. Troque o formato, o tamanho ou a mesa, ou remova este.";

const FORMAT_CHOICES: readonly Choice<MonitorFormat>[] = MONITOR_FORMATS.map((value) => ({
  value,
  label: MONITOR_FORMAT_LABELS[value],
}));

const STAND_CHOICES: readonly Choice<MonitorStand>[] = MONITOR_STANDS.map((value) => ({
  value,
  label: value === "pe" ? "Pé" : "Braço",
}));

/** "Padrão" é a tela sem papel (sem o campo na cena). */
type WallpaperChoice = MonitorWallpaper | "padrao";

const WALLPAPER_CHOICES: readonly Choice<WallpaperChoice>[] = [
  { value: "padrao", label: "Padrão" },
  ...MONITOR_WALLPAPERS.map((value) => ({ value, label: WALLPAPER_LABELS[value] })),
];

const MONITOR_NAMES: Readonly<Record<MonitorIndex, string>> = { 0: "Principal", 1: "Segundo" };

/**
 * Grupo Monitor: com dois, a escolha de qual editar; o monitor (no segundo,
 * o lado; formato, polegadas, cor e a imagem da tela); em "Mais opções", a
 * orientação (só no plano), o suporte e a barra de luz; e "Adicionar segundo
 * monitor". O que deixaria os monitores fora do tampo fica bloqueado com o
 * motivo curto.
 */
export function MonitorGroup() {
  const scene = useSceneStore((state) => state.scene);
  const addSlotItem = useSceneStore((state) => state.addSlotItem);
  const addSecondMonitor = useSceneStore((state) => state.addSecondMonitor);
  const fits = useMonitorFit();
  const secondHidden = useSecondMonitorHidden();
  const reasonId = useId();
  const [chosen, setChosen] = useState<MonitorIndex>(0);
  const [focusAdd, setFocusAdd] = useState(0);
  const addRef = useRef<HTMLDivElement>(null);
  const monitors = monitorItems(scene);
  const paired = monitors.length > 1;
  const index: MonitorIndex = paired ? chosen : 0;
  const item = monitors[index];

  // Tirado o segundo, o foco volta para "Adicionar segundo monitor".
  useEffect(() => {
    if (focusAdd > 0) addRef.current?.querySelector("button")?.focus();
  }, [focusAdd]);

  if (!item) {
    return (
      <EmptyPiece
        title="Ainda sem monitor"
        text="Plano, curvo ou ultrawide, com até dois lado a lado."
        addLabel="Adicionar monitor"
        onAdd={() => addSlotItem("monitor")}
      />
    );
  }

  const secondFits = fits(edit.addSecondMonitor(scene));

  return (
    <>
      {paired && (
        <div className={groupStyles.switcher}>
          <ChoicePills<MonitorIndex>
            label="Qual monitor"
            hideLabel
            choices={[
              { value: 0, label: MONITOR_NAMES[0] },
              { value: 1, label: MONITOR_NAMES[1] },
            ]}
            value={index}
            onChange={setChosen}
          />
        </div>
      )}
      <MonitorPiece
        key={index}
        index={index}
        item={item}
        paired={paired}
        notice={index === 1 && secondHidden ? SECOND_HIDDEN : null}
        onRemoved={() => {
          setChosen(0);
          setFocusAdd((count) => count + 1);
        }}
      />
      {!paired && (
        <div ref={addRef}>
          <SoftButton
            icon={<PlusIcon />}
            wide
            aria-disabled={!secondFits || undefined}
            aria-describedby={secondFits ? undefined : reasonId}
            onClick={() => {
              if (!secondFits) return;
              addSecondMonitor();
              setChosen(1);
            }}
          >
            Adicionar segundo monitor
          </SoftButton>
          {!secondFits && (
            <FieldNote id={reasonId}>
              {DOES_NOT_FIT_DESK}. {SECOND_REASON}
            </FieldNote>
          )}
        </div>
      )}
    </>
  );
}

interface MonitorPieceProps {
  index: MonitorIndex;
  item: MonitorItem;
  paired: boolean;
  notice: string | null;
  onRemoved: () => void;
}

function MonitorPiece({ index, item, paired, notice, onRemoved }: MonitorPieceProps) {
  const scene = useSceneStore((state) => state.scene);
  const removeMonitor = useSceneStore((state) => state.removeMonitor);
  const setFormat = useSceneStore((state) => state.setMonitorFormat);
  const setSize = useSceneStore((state) => state.setMonitorSize);
  const setColor = useSceneStore((state) => state.setMonitorColor);
  const setOrientation = useSceneStore((state) => state.setMonitorOrientation);
  const setWallpaper = useSceneStore((state) => state.setMonitorWallpaper);
  const setStand = useSceneStore((state) => state.setMonitorStand);
  const setSide = useSceneStore((state) => state.setSecondMonitorSide);
  const manifest = useModelManifest();
  const fits = useMonitorFit();
  const name = paired ? (index === 0 ? "Monitor principal" : "Segundo monitor") : "Monitor";
  const spoken = `do ${name.toLowerCase()}`;
  const sizes = MONITOR_SIZES[item.formato];

  /** O motivo de uma opção que deixaria os monitores sem caber; `null` se cabe. */
  function blockedBy(next: Scene) {
    return blockReason(DOES_NOT_FIT_DESK, fits(next) ? null : paired ? PAIR_SIZE_REASON : SINGLE_SIZE_REASON);
  }

  function orientationBlock(orientacao: MonitorOrientation) {
    if (orientacao === item.orientacao) return null;
    return blockReason(DOES_NOT_FIT_DESK, fits(edit.setMonitorOrientation(scene, index, orientacao)) ? null : PAIR_REASON);
  }

  // O lado do segundo que não dá: o par não cabe ou o gabinete na mesa ficaria sem lugar.
  const sideChoices = useMemo(
    () =>
      index === 1
        ? SECOND_MONITOR_SIDES.map((lado) => {
            const block = secondSideBlock(scene, lado, manifest);
            const reason = block?.kind === "par" ? DOES_NOT_FIT_DESK : CASE_WOULD_MOVE;
            return {
              value: lado,
              label: SECOND_SIDE_LABELS[lado],
              blocked: block ? blockReason(reason, secondSideBlockedReason(lado, block)) : null,
            };
          })
        : [],
    [index, scene, manifest],
  );

  const portrait = formatAllowsPortrait(item.formato);
  const stand = item.suporte ?? "pe";
  const moreSummary = [
    portrait ? (item.orientacao === "retrato" ? "Retrato" : "Paisagem") : null,
    stand === "pe" ? "no pé" : "no braço",
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <Piece
      name={name}
      summary={describeMonitor(item).name}
      onRemove={() => {
        removeMonitor(index);
        if (index === 1) onRemoved();
      }}
      removeLabel={index === 1 ? "Remover segundo monitor" : undefined}
    >
      {notice && (
        <div role="status">
          <FieldNote>{notice}</FieldNote>
        </div>
      )}
      {index === 1 && (
        <ChoicePills<SecondMonitorSide>
          label="Lado"
          spokenSuffix={spoken}
          choices={sideChoices}
          value={secondMonitorSide(scene)}
          onChange={setSide}
        />
      )}
      <ChoiceCards<MonitorFormat>
        label="Formato"
        spokenSuffix={spoken}
        valueLabel={MONITOR_FORMAT_LABELS[item.formato]}
        choices={FORMAT_CHOICES.map((choice) => ({
          ...choice,
          blocked: blockedBy(edit.setMonitorFormat(scene, index, choice.value)),
        }))}
        value={item.formato}
        onChange={(formato) => setFormat(index, formato)}
        art={(formato) => <MonitorArt format={formato} />}
        columns={3}
      />
      {sizes.length > 1 && (
        <ChoicePills<number>
          label="Tamanho"
          spokenSuffix={spoken}
          choices={sizes.map((tamanho) => ({
            value: tamanho,
            label: `${tamanho}″`,
            spoken: `${tamanho} polegadas`,
            measure: true,
            blocked: blockedBy(edit.setMonitorSize(scene, index, tamanho)),
          }))}
          value={item.tamanho}
          onChange={(tamanho) => setSize(index, tamanho)}
        />
      )}
      <ColorSwatches
        label="Cor"
        spokenSuffix={spoken}
        palette={ITEM_PALETTE}
        value={item.cor ?? null}
        defaultColor={defaultItemColor(item)}
        onChange={(cor) => setColor(index, cor)}
        onReset={() => setColor(index, null)}
      />
      <ChoiceCards<WallpaperChoice>
        label="Imagem da tela"
        spokenSuffix={spoken}
        choices={WALLPAPER_CHOICES}
        value={item.papel_de_parede ?? "padrao"}
        onChange={(papel) => setWallpaper(index, papel === "padrao" ? null : papel)}
        art={(papel) => <WallpaperThumbnail choice={papel} />}
        columns={3}
        size="screen"
      />
      <MoreOptions summary={moreSummary} spokenSuffix={spoken}>
        {portrait && (
          <ChoicePills<MonitorOrientation>
            label="Orientação"
            spokenSuffix={spoken}
            choices={[
              { value: "paisagem", label: "Paisagem", blocked: orientationBlock("paisagem") },
              { value: "retrato", label: "Retrato", blocked: orientationBlock("retrato") },
            ]}
            value={item.orientacao}
            onChange={(orientacao) => setOrientation(index, orientacao)}
          />
        )}
        <div>
          <ChoicePills<MonitorStand>
            label="Suporte"
            spokenSuffix={spoken}
            choices={STAND_CHOICES}
            value={stand}
            onChange={setStand}
          />
          {paired && <FieldNote>Vale para os dois monitores.</FieldNote>}
        </div>
        {index === 0 && <LightBar />}
      </MoreOptions>
    </Piece>
  );
}

/**
 * A barra de luz no topo do monitor principal. Ligada, ela segue a luz do
 * quarto (`ambiente`); a cor própria (sem o campo, a branca quente) fica no
 * interruptor de baixo.
 */
function LightBar() {
  const bar = useSceneStore((state) => state.scene.barra_luz);
  const setLightBar = useSceneStore((state) => state.setLightBar);
  const setColor = useSceneStore((state) => state.setLightBarColor);
  const on = bar !== undefined;
  const own = on && bar.cor !== LIGHT_BAR_FOLLOWS_ROOM;
  return (
    <>
      <SwitchRow
        label="Barra de luz"
        hint={on ? "No topo do monitor principal" : "Uma luz no topo do monitor principal"}
        checked={on}
        onChange={(next) => {
          setLightBar(next);
          if (next) setColor(LIGHT_BAR_FOLLOWS_ROOM);
        }}
      />
      {on && (
        <OwnLightColor
          label="Cor própria da barra"
          of="da barra de luz"
          own={own}
          color={own ? (bar.cor ?? null) : null}
          defaultColor={DEFAULT_LIGHT_BAR_COLOR}
          onOwnChange={(next) => setColor(next ? null : LIGHT_BAR_FOLLOWS_ROOM)}
          onChange={setColor}
          onReset={() => setColor(null)}
        />
      )}
    </>
  );
}

/** A miniatura é desenhada no dobro do tamanho em que aparece, para ficar nítida. */
const THUMBNAIL_WIDTH = 128;
const THUMBNAIL_HEIGHT = 80;

/** Miniatura decorativa da tela, feita pelo mesmo desenho da cena: o nome já está no texto. */
function WallpaperThumbnail({ choice }: { choice: WallpaperChoice }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvasRef.current?.getContext("2d");
    if (!context) return;
    if (choice === "padrao") {
      drawDefaultScreen(context, THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT);
    } else {
      drawWallpaper(context, { theme: choice, portrait: false }, THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT);
    }
  }, [choice]);
  return <canvas ref={canvasRef} width={THUMBNAIL_WIDTH} height={THUMBNAIL_HEIGHT} />;
}

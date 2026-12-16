"use client";

import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { Button } from "@/components/ui/Button";
import { defaultItemColor, ITEM_SWATCHES } from "@/lib/panel/colors";
import { describeMonitor } from "@/lib/pieces/describe";
import { MONITOR_FORMAT_LABELS, MONITOR_FORMATS, MONITOR_SIZES } from "@/lib/pieces/options";
import * as edit from "@/lib/scene/edit";
import {
  monitorItems,
  portraitBlock,
  type MonitorIndex,
  type MonitorItem,
  type PortraitBlock,
} from "@/lib/scene/monitors";
import type { Scene } from "@/lib/scene/schema";
import type { MonitorOrientation } from "@/lib/scene/slots";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ChoiceCard } from "./ChoiceCard";
import { ColorPicker } from "./ColorPicker";
import { LightBarControls } from "./LightBarControls";
import { useMonitorFit, useSecondMonitorHidden } from "./monitor-fit";
import { MonitorOrientationPicker } from "./MonitorOrientationPicker";
import { MonitorStandPicker } from "./MonitorStandPicker";
import { MonitorWallpaperPicker } from "./MonitorWallpaperPicker";
import { OptionPicker } from "./OptionPicker";
import panel from "./panel.module.css";

const PORTRAIT_REASONS: Readonly<Record<PortraitBlock, string>> = {
  ultrawide: "Monitor ultrawide não fica em retrato.",
  curvo: "Monitor curvo não fica em retrato.",
};
const PAIR_REASON = "Os dois monitores não cabem lado a lado nesta mesa.";
const SECOND_REASON = "Um segundo monitor igual não cabe ao lado nesta mesa.";
const SECOND_HIDDEN =
  "Não cabe ao lado do Monitor 1 nesta mesa e não aparece na cena. Troque o formato, o tamanho ou a orientação de um dos monitores, ou a mesa, ou remova este.";
/** Formato ou tamanho que deixaria o par fora do tampo (ou o monitor sozinho fora das paredes). */
const PAIR_SIZE_REASON = "Maior do que cabe ao lado do outro monitor nesta mesa.";
const SINGLE_SIZE_REASON = "Maior do que cabe nesta mesa.";

/** Para onde o foco vai depois de pôr ou tirar o segundo monitor. */
type FocusTarget = "second" | "add";

/**
 * O monitor principal e, com ele, "Adicionar segundo monitor"; com dois, os
 * cartões "Monitor 1" e "Monitor 2". Cada um escolhe o formato, as
 * polegadas, a cor, a orientação e o papel de parede da tela; o suporte (pé
 * ou braço) e a barra de luz ficam no primeiro cartão (o suporte vale para
 * os dois; a barra vai no monitor 1). As opções que deixariam um monitor
 * fora do tampo ficam bloqueadas com o motivo. Um par que já chega sem
 * caber (a mesa trocada) fica na cena só com o principal, e o cartão
 * "Monitor 2" avisa.
 */
export function MonitorCards() {
  const scene = useSceneStore((state) => state.scene);
  const addSecondMonitor = useSceneStore((state) => state.addSecondMonitor);
  const setStand = useSceneStore((state) => state.setMonitorStand);
  const fits = useMonitorFit();
  const reasonId = useId();
  const addRef = useRef<HTMLButtonElement>(null);
  const secondRef = useRef<HTMLElement>(null);
  const [focusRequest, setFocusRequest] = useState<{ target: FocusTarget } | null>(null);
  const [first, second] = monitorItems(scene);
  const secondFits = first !== undefined && fits(edit.addSecondMonitor(scene));
  const secondHidden = useSecondMonitorHidden();

  // O foco só se move depois que o React aplica a mudança (o cartão novo existe, o botão voltou).
  useEffect(() => {
    if (!focusRequest) return;
    if (focusRequest.target === "add") {
      addRef.current?.focus();
    } else {
      secondRef.current?.querySelector("button")?.focus();
    }
  }, [focusRequest]);

  function add() {
    addSecondMonitor();
    setFocusRequest({ target: "second" });
  }

  return (
    <>
      <MonitorCard index={0} item={first} paired={second !== undefined}>
        {first && (
          <MonitorStandPicker value={first.suporte ?? "pe"} paired={second !== undefined} onChange={setStand} />
        )}
        {first && <LightBarControls paired={second !== undefined} />}
        {first && !second && (
          <div className={panel.actions}>
            <Button
              ref={addRef}
              variant="secondary"
              aria-disabled={!secondFits || undefined}
              aria-describedby={secondFits ? undefined : reasonId}
              onClick={secondFits ? add : undefined}
            >
              Adicionar segundo monitor
            </Button>
            {!secondFits && (
              <p id={reasonId} className={panel.notice}>
                {SECOND_REASON}
              </p>
            )}
          </div>
        )}
      </MonitorCard>
      {second && (
        <MonitorCard
          index={1}
          item={second}
          paired
          notice={secondHidden ? SECOND_HIDDEN : null}
          sectionRef={secondRef}
          onRemoved={() => setFocusRequest({ target: "add" })}
        />
      )}
    </>
  );
}

interface MonitorCardProps {
  index: MonitorIndex;
  item: MonitorItem | undefined;
  /** Há dois monitores: os cartões viram "Monitor 1" e "Monitor 2". */
  paired: boolean;
  /** Aviso sobre o monitor inteiro (o segundo que não aparece na cena). */
  notice?: string | null;
  sectionRef?: RefObject<HTMLElement | null>;
  /** Depois de remover: o cartão some, e quem o mostra cuida do foco. */
  onRemoved?: () => void;
  children?: ReactNode;
}

function MonitorCard({ index, item, paired, notice = null, sectionRef, onRemoved, children }: MonitorCardProps) {
  const scene = useSceneStore((state) => state.scene);
  const addSlotItem = useSceneStore((state) => state.addSlotItem);
  const removeMonitor = useSceneStore((state) => state.removeMonitor);
  const setFormat = useSceneStore((state) => state.setMonitorFormat);
  const setSize = useSceneStore((state) => state.setMonitorSize);
  const setColor = useSceneStore((state) => state.setMonitorColor);
  const setOrientation = useSceneStore((state) => state.setMonitorOrientation);
  const setWallpaper = useSceneStore((state) => state.setMonitorWallpaper);
  const fits = useMonitorFit();
  // Com um monitor só, o cartão tem o nome do grupo ("Monitor") e o título fica para leitores de tela.
  const label = paired ? `Monitor ${index + 1}` : "Monitor";
  const spoken = `do ${label.toLowerCase()}`;

  /** O motivo de uma opção que deixaria os monitores sem caber; `null` se cabe. */
  function blockedBy(next: Scene): string | null {
    if (fits(next)) return null;
    return paired ? PAIR_SIZE_REASON : SINGLE_SIZE_REASON;
  }

  function remove() {
    removeMonitor(index);
    onRemoved?.();
  }

  function blockedOrientations(current: MonitorItem): Partial<Record<MonitorOrientation, string>> {
    const other: MonitorOrientation = current.orientacao === "paisagem" ? "retrato" : "paisagem";
    const block = other === "retrato" ? portraitBlock(current.formato) : null;
    if (block) {
      return { retrato: PORTRAIT_REASONS[block] };
    }
    return fits(edit.setMonitorOrientation(scene, index, other)) ? {} : { [other]: PAIR_REASON };
  }

  return (
    <ChoiceCard
      categoria="monitor"
      title={label}
      hideLabel={!paired}
      text={item ? describeMonitor(item) : undefined}
      onAdd={() => addSlotItem("monitor")}
      onRemove={remove}
      removeLabel={index === 1 ? "Remover segundo monitor" : undefined}
      cardNotice={notice}
      sectionRef={sectionRef}
    >
      {item && (
        <OptionPicker
          legend="Formato"
          spokenSuffix={spoken}
          options={MONITOR_FORMATS.map((formato) => ({
            value: formato,
            label: MONITOR_FORMAT_LABELS[formato],
            blocked: blockedBy(edit.setMonitorFormat(scene, index, formato)),
          }))}
          value={item.formato}
          onChange={(formato) => setFormat(index, formato)}
        />
      )}
      {item && MONITOR_SIZES[item.formato].length > 1 && (
        <OptionPicker
          legend="Tamanho"
          spokenSuffix={spoken}
          options={MONITOR_SIZES[item.formato].map((tamanho) => ({
            value: tamanho,
            label: `${tamanho}"`,
            measure: true,
            blocked: blockedBy(edit.setMonitorSize(scene, index, tamanho)),
          }))}
          value={item.tamanho}
          onChange={(tamanho) => setSize(index, tamanho)}
        />
      )}
      {item && (
        <ColorPicker
          legend={
            <>
              Cor<span className="visually-hidden"> {spoken}</span>
            </>
          }
          value={item.cor ?? null}
          original={defaultItemColor(item)}
          swatches={ITEM_SWATCHES}
          onChange={(cor) => setColor(index, cor)}
          onReset={() => setColor(index, null)}
        />
      )}
      {item && (
        <MonitorOrientationPicker
          monitorLabel={label}
          value={item.orientacao}
          blocked={blockedOrientations(item)}
          onChange={(orientacao) => setOrientation(index, orientacao)}
        />
      )}
      {item && (
        <MonitorWallpaperPicker
          monitorLabel={label}
          value={item.papel_de_parede}
          onChange={(papel) => setWallpaper(index, papel)}
        />
      )}
      {children}
    </ChoiceCard>
  );
}

"use client";

import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { Button } from "@/components/ui/Button";
import type { PublicProduct } from "@/lib/catalog/api";
import * as edit from "@/lib/scene/edit";
import {
  monitorItems,
  portraitBlock,
  type MonitorIndex,
  type MonitorItem,
  type PortraitBlock,
} from "@/lib/scene/monitors";
import type { MonitorOrientation } from "@/lib/scene/slots";
import { placeMonitor } from "@/store/scene-store";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ChoiceCard } from "./ChoiceCard";
import { LightBarControls } from "./LightBarControls";
import { useMonitorFit, useSecondMonitorHidden } from "./monitor-fit";
import { MonitorOrientationPicker } from "./MonitorOrientationPicker";
import { MonitorStandPicker } from "./MonitorStandPicker";
import { MonitorWallpaperPicker } from "./MonitorWallpaperPicker";
import panel from "./panel.module.css";

interface MonitorCardsProps {
  productsLoading: boolean;
}

const PORTRAIT_REASONS: Readonly<Record<PortraitBlock, string>> = {
  ultrawide: "Monitor ultrawide não fica em retrato.",
  curvo: "Monitor curvo não fica em retrato.",
};
const PAIR_REASON = "Os dois monitores não cabem lado a lado nesta mesa.";
const SECOND_REASON = "Um segundo monitor igual não cabe ao lado nesta mesa.";
const SECOND_HIDDEN =
  "Não cabe ao lado do Monitor 1 nesta mesa e não aparece na cena. Troque um dos monitores, a orientação ou a mesa, ou remova este.";
const CHOICE_REFUSED =
  "Esse monitor não cabe ao lado do outro nesta mesa: escolha um menor ou ponha um em retrato.";

/** Para onde o foco vai depois de pôr ou tirar o segundo monitor. */
type FocusTarget = "second" | "add";

/**
 * O monitor principal e, com ele, "Adicionar segundo monitor"; com dois, os
 * cartões "Monitor 1" e "Monitor 2". Cada um escolhe a peça, a orientação e
 * o papel de parede da tela; o suporte (pé ou braço) e a barra de luz ficam
 * no primeiro cartão (o suporte vale para os dois; a barra vai no monitor 1).
 * As edições que deixariam um monitor fora do tampo ficam bloqueadas com o
 * motivo. Um par que já chega sem caber (a mesa trocada ou um link antigo)
 * fica na cena só com o principal, e o cartão "Monitor 2" avisa.
 */
export function MonitorCards({ productsLoading }: MonitorCardsProps) {
  const scene = useSceneStore((state) => state.scene);
  const addSecondMonitor = useSceneStore((state) => state.addSecondMonitor);
  const setStand = useSceneStore((state) => state.setMonitorStand);
  const { fits, known } = useMonitorFit();
  const reasonId = useId();
  const addRef = useRef<HTMLButtonElement>(null);
  const secondRef = useRef<HTMLElement>(null);
  const [focusRequest, setFocusRequest] = useState<{ target: FocusTarget } | null>(null);
  const [first, second] = monitorItems(scene);
  // Antes de a peça chegar não dá para saber se o segundo cabe: o botão espera, bloqueado.
  const secondKnown = known(scene);
  const secondFits = first !== undefined && secondKnown && fits(edit.addSecondMonitor(scene));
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
      <MonitorCard index={0} item={first} paired={second !== undefined} productsLoading={productsLoading}>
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
              aria-describedby={secondKnown && !secondFits ? reasonId : undefined}
              onClick={secondFits ? add : undefined}
            >
              Adicionar segundo monitor
            </Button>
            {secondKnown && !secondFits && (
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
          productsLoading={productsLoading}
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
  productsLoading: boolean;
  /** Aviso sobre o monitor inteiro (o segundo que não aparece na cena). */
  notice?: string | null;
  sectionRef?: RefObject<HTMLElement | null>;
  /** Depois de remover: o cartão some, e quem o mostra cuida do foco. */
  onRemoved?: () => void;
  children?: ReactNode;
}

function MonitorCard({
  index,
  item,
  paired,
  productsLoading,
  notice = null,
  sectionRef,
  onRemoved,
  children,
}: MonitorCardProps) {
  const scene = useSceneStore((state) => state.scene);
  const product = useSceneStore((state) => (item ? state.products.get(item.produto_id) : undefined));
  const setMonitor = useSceneStore((state) => state.setMonitor);
  const removeMonitor = useSceneStore((state) => state.removeMonitor);
  const setOrientation = useSceneStore((state) => state.setMonitorOrientation);
  const setWallpaper = useSceneStore((state) => state.setMonitorWallpaper);
  const { fits } = useMonitorFit();
  // Com um monitor só, o cartão tem o nome do grupo ("Monitor") e o título fica para leitores de tela.
  const label = paired ? `Monitor ${index + 1}` : "Monitor";

  function choose(chosen: PublicProduct) {
    if (!fits(placeMonitor(scene, index, chosen), chosen)) {
      throw new edit.SceneEditError(CHOICE_REFUSED);
    }
    setMonitor(index, chosen);
  }

  function remove() {
    removeMonitor(index);
    onRemoved?.();
  }

  function blockedOrientations(current: MonitorItem): Partial<Record<MonitorOrientation, string>> {
    const other: MonitorOrientation = current.orientacao === "paisagem" ? "retrato" : "paisagem";
    const block = other === "retrato" && product ? portraitBlock(product) : null;
    if (block) {
      return { retrato: PORTRAIT_REASONS[block] };
    }
    return fits(edit.setMonitorOrientation(scene, index, other)) ? {} : { [other]: PAIR_REASON };
  }

  return (
    <ChoiceCard
      categoria="monitor"
      pickerKey={`monitor:${index}`}
      title={label}
      hideLabel={!paired}
      produtoId={item?.produto_id}
      productsLoading={productsLoading}
      onChoose={choose}
      onRemove={remove}
      removeLabel={index === 1 ? "Remover segundo monitor" : undefined}
      cardNotice={notice}
      sectionRef={sectionRef}
    >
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

"use client";

import { Tabs } from "@base-ui/react/tabs";
import { useCallback, useEffect, useRef, type ComponentType, type ReactNode, type Ref } from "react";
import { CadeiraGroup } from "@/components/groups/CadeiraGroup";
import { DecoracaoGroup } from "@/components/groups/DecoracaoGroup";
import { MesaGroup } from "@/components/groups/MesaGroup";
import { MonitorGroup } from "@/components/groups/MonitorGroup";
import { PC_TABS, PcOutside, usePc, type PcTab } from "@/components/groups/PcGroup";
import { PcInside } from "@/components/groups/PcInside";
import { PerifericosGroup } from "@/components/groups/PerifericosGroup";
import { QuartoGroup } from "@/components/groups/QuartoGroup";
import { ChevronRightIcon, CloseIcon } from "@/components/ui/icons";
import { PieceArrivalContext } from "@/components/ui/Piece";
import { editorGroup, nextGroup, type EditorGroupId } from "@/lib/editor/groups";
import styles from "./GroupCard.module.css";

/** O conteúdo de cada grupo, menos o PC (que tem as abas). */
const GROUP_BODIES: Readonly<Record<Exclude<EditorGroupId, "pc">, ComponentType>> = {
  mesa: MesaGroup,
  monitor: MonitorGroup,
  perifericos: PerifericosGroup,
  cadeira: CadeiraGroup,
  quarto: QuartoGroup,
  decoracao: DecoracaoGroup,
};

interface GroupCardProps {
  group: EditorGroupId;
  /** Id do título: o cartão (ou a folha) é rotulado por ele. */
  titleId: string;
  /** O título recebe o foco ao chegar pelo "Próximo". */
  titleRef?: Ref<HTMLHeadingElement>;
  /** A aba do PC: "Por dentro" é o modo interior. */
  pcTab: PcTab;
  onPcTabChange: (tab: PcTab) => void;
  onClose: () => void;
  onNext: (group: EditorGroupId) => void;
  /** Antes do cabeçalho: a alça da folha, no celular. */
  top?: ReactNode;
  /**
   * A parte que rola, embaixo do cabeçalho. Na folha do celular é o
   * `Drawer.Content`: o mouse arrasta a folha pela alça e pelo cabeçalho, e
   * dentro do conteúdo seleciona e rola, sem arrastar.
   */
  scrollArea?: ScrollArea;
}

/** O elemento da parte que rola do cartão. */
export type ScrollArea = ComponentType<{ className?: string; children: ReactNode }>;

function PlainScrollArea({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={className}>{children}</div>;
}

/**
 * O cartão de um grupo: o cabeçalho fixo (nome, abas do PC e ✕) e, rolando
 * por baixo, as peças do grupo e o "Próximo: <grupo>" (no último, nada).
 * Mora no cartão flutuante do computador e na folha do celular.
 */
export function GroupCard(props: GroupCardProps) {
  // O que o cartão já mostrava no último quadro (o grupo e, no PC, a aba): a
  // peça que monta com ele igual acabou de entrar. Os efeitos dos filhos rodam
  // antes deste, então, ao abrir ou trocar de grupo, a resposta é "não".
  const view = props.group === "pc" ? `pc:${props.pcTab}` : props.group;
  const showing = useRef<string | null>(null);
  useEffect(() => {
    showing.current = view;
  });
  const wasShowing = useCallback(() => showing.current === view, [view]);
  return (
    <PieceArrivalContext value={wasShowing}>
      <GroupCardBody {...props} />
    </PieceArrivalContext>
  );
}

function GroupCardBody({
  group,
  titleId,
  titleRef,
  pcTab,
  onPcTabChange,
  onClose,
  onNext,
  top,
  scrollArea: Scroll = PlainScrollArea,
}: GroupCardProps) {
  const pc = usePc();
  const label = editorGroup(group).label;
  const head = (tabs: ReactNode) => (
    <div className={styles.head}>
      {top}
      <div className={styles.titleRow}>
        <h2 ref={titleRef} id={titleId} className={styles.title} tabIndex={-1}>
          {label}
        </h2>
        <button type="button" className={styles.close} aria-label={`Fechar ${label}`} onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      {tabs}
    </div>
  );
  const next = <NextGroup group={group} onNext={onNext} />;

  if (group === "pc" && pc !== null) {
    return (
      <Tabs.Root
        className={styles.card}
        value={pcTab}
        onValueChange={(value) => onPcTabChange(value as PcTab)}
      >
        {head(
          <Tabs.List className={styles.tabs} aria-label="Partes do PC">
            {PC_TABS.map((tab) => (
              <Tabs.Tab key={tab.value} value={tab.value} className={styles.tab}>
                {tab.label}
              </Tabs.Tab>
            ))}
          </Tabs.List>,
        )}
        <Scroll className={styles.scroll}>
          <Tabs.Panel value="fora" className={styles.body}>
            <PcOutside />
          </Tabs.Panel>
          <Tabs.Panel value="dentro" className={styles.body}>
            <PcInside />
          </Tabs.Panel>
          {next}
        </Scroll>
      </Tabs.Root>
    );
  }

  const Body = group === "pc" ? PcOutside : GROUP_BODIES[group];
  return (
    <div className={styles.card}>
      {head(null)}
      <Scroll className={styles.scroll}>
        <div className={styles.body}>
          <Body />
        </div>
        {next}
      </Scroll>
    </div>
  );
}

function NextGroup({ group, onNext }: { group: EditorGroupId; onNext: (group: EditorGroupId) => void }) {
  const next = nextGroup(group);
  if (next === null) return null;
  return (
    <button type="button" className={styles.next} onClick={() => onNext(next.id)}>
      <span>
        Próximo: <b>{next.label}</b>
      </span>
      <ChevronRightIcon />
    </button>
  );
}

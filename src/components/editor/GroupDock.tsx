"use client";

import type { ComponentType, Ref } from "react";
import {
  ChairIcon,
  DecorIcon,
  DeskIcon,
  MonitorIcon,
  PcIcon,
  PeripheralsIcon,
  RoomIcon,
} from "@/components/ui/icons";
import { EDITOR_GROUPS, type EditorGroupId } from "@/lib/editor/groups";
import styles from "./GroupDock.module.css";

const GROUP_ICONS: Readonly<Record<EditorGroupId, ComponentType>> = {
  mesa: DeskIcon,
  pc: PcIcon,
  monitor: MonitorIcon,
  perifericos: PeripheralsIcon,
  cadeira: ChairIcon,
  quarto: RoomIcon,
  decoracao: DecorIcon,
};

interface GroupDockProps {
  /** O grupo com o cartão aberto; `null` com o cartão fechado. */
  open: EditorGroupId | null;
  /** Id do cartão (ou da folha) que os botões abrem. */
  cardId: string;
  onToggle: (group: EditorGroupId) => void;
  ref?: Ref<HTMLElement>;
}

/**
 * A doca dos grupos, na ordem de montagem. Um clique abre o cartão do
 * grupo; outro clique no mesmo grupo fecha. No computador, ícone e nome
 * numa pílula de vidro; no celular, os 7 em colunas iguais, com o ícone
 * sobre o nome, todos à vista.
 */
export function GroupDock({ open, cardId, onToggle, ref }: GroupDockProps) {
  return (
    <nav ref={ref} className={styles.dock} aria-label="Grupos">
      {EDITOR_GROUPS.map((group) => {
        const Icon = GROUP_ICONS[group.id];
        const current = group.id === open;
        return (
          <button
            key={group.id}
            type="button"
            className={styles.group}
            data-accent={group.zone}
            data-group={group.id}
            aria-expanded={current}
            aria-controls={current ? cardId : undefined}
            onClick={() => onToggle(group.id)}
          >
            <Icon />
            <span>{group.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

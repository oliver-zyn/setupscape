"use client";

import { useId, useMemo, type KeyboardEvent, type RefObject } from "react";
import type { SlotGroupId } from "@/lib/scene/slots";
import { zoneOfGroup } from "@/store/accent-zone";
import { useSceneStore } from "@/store/SceneStoreProvider";
import styles from "./GroupRows.module.css";
import { listTarget } from "./list-keys";
import { useSecondMonitorHidden } from "./monitor-fit";
import { useOpenPicker } from "./PartPicker";
import { FIRST_PICKER_OF_GROUP } from "./picker-keys";
import { describeRow, slotRows, type SlotRowModel } from "./slot-rows";

interface GroupRowsProps {
  selectedGroup: SlotGroupId | null;
  /** As peças da cena já chegaram do catálogo (a que falta vira aviso). */
  productsReady: boolean;
  /** As linhas, por grupo, para quem precisa devolver o foco a uma delas. */
  rowsRef: RefObject<Map<SlotGroupId, HTMLButtonElement>>;
  /** Id da região do detalhe, que a linha do grupo aberto controla. */
  detailId: string;
}

/**
 * A lista "Peças": uma linha por grupo, com o ponto de estado na cor da zona
 * dele (anel vazio, cheio com peça, triângulo âmbar com aviso), o rótulo, a
 * contagem ou medida em mono à direita e, embaixo, os nomes curtos das peças.
 *
 * Clicar abre o grupo (o detalhe vem abaixo da lista) e, de novo, fecha.
 * Num grupo vazio, abre também o seletor da primeira peça dele, na coluna ao
 * lado: Esc ou "Fechar" devolvem o foco à linha. As setas passam de uma
 * linha a outra.
 */
export function GroupRows({ selectedGroup, productsReady, rowsRef, detailId }: GroupRowsProps) {
  const headingId = useId();
  const descriptionId = useId();
  const scene = useSceneStore((state) => state.scene);
  const products = useSceneStore((state) => state.products);
  const selectGroup = useSceneStore((state) => state.selectGroup);
  const secondMonitorHidden = useSecondMonitorHidden();
  const openPicker = useOpenPicker();
  const rows = useMemo(
    () => slotRows(scene, { lookup: (id) => products.get(id), productsReady, secondMonitorHidden }),
    [scene, products, productsReady, secondMonitorHidden],
  );

  function toggle(row: SlotRowModel, element: HTMLButtonElement) {
    if (row.id === selectedGroup) {
      selectGroup(null);
      return;
    }
    selectGroup(row.id);
    if (row.state === "vazio") {
      openPicker(FIRST_PICKER_OF_GROUP[row.id], element);
    }
  }

  function moveWithArrows(event: KeyboardEvent<HTMLUListElement>) {
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>(":scope > li > button")];
    const index = buttons.indexOf(event.target as HTMLButtonElement);
    if (index === -1) return;
    const target = listTarget(event.key, index, buttons.length);
    if (target === null) return;
    event.preventDefault();
    buttons[Math.max(target, 0)]?.focus();
  }

  return (
    <div className={styles.groups}>
      <h2 id={headingId} className={styles.label}>
        Peças
      </h2>
      <ul className={styles.list} aria-labelledby={headingId} onKeyDown={moveWithArrows}>
        {rows.map((row) => (
          <li key={row.id}>
            <button
              ref={(element) => {
                if (element) {
                  rowsRef.current.set(row.id, element);
                } else {
                  rowsRef.current.delete(row.id);
                }
              }}
              type="button"
              className={styles.row}
              data-accent={zoneOfGroup(row.id)}
              data-estado={row.state}
              aria-expanded={row.id === selectedGroup}
              aria-controls={row.id === selectedGroup ? detailId : undefined}
              aria-describedby={`${descriptionId}-${row.id}`}
              title={row.summary ?? undefined}
              onClick={(event) => toggle(row, event.currentTarget)}
            >
              <span className={styles.dot} aria-hidden="true" />
              <span className={styles.name}>{row.label}</span>
              {row.meta && (
                <span className={styles.meta} aria-hidden="true">
                  {row.meta.text}
                </span>
              )}
              {row.summary && (
                <span className={styles.summary} aria-hidden="true">
                  {row.summary}
                </span>
              )}
            </button>
            {/* Fora do botão, para o nome da linha ser só o rótulo; escondida, mas lida pela descrição. */}
            <span id={`${descriptionId}-${row.id}`} hidden>
              {describeRow(row)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

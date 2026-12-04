import { useId, useRef } from "react";
import { flushSync } from "react-dom";
import { GroupPanel } from "@/components/panel/GroupPanel";
import type { SceneProductsLoad } from "@/components/panel/useSceneProducts";
import { SLOT_GROUPS, type SlotGroupId } from "@/lib/scene/slots";
import { zoneOfGroup } from "@/store/accent-zone";
import { useSceneStore } from "@/store/SceneStoreProvider";
import styles from "./SlotPanel.module.css";

interface SlotPanelProps {
  selectedGroup: SlotGroupId | null;
  /** Carga das peças da cena inicial (nome e specs dos itens). */
  products: SceneProductsLoad;
}

/**
 * Conteúdo do painel esquerdo: a lista dos grupos de peças e, abaixo dela, o
 * grupo aberto (pela lista ou por um marcador da cena) ou o convite para
 * abrir um. A mesa e o quarto ficam no painel da cena, à direita.
 *
 * Cada linha mora na zona do próprio grupo (`data-accent`): o ponto de estado
 * é sempre da cor dela, e a linha aberta ganha a tinta e o ponto cheio. Na
 * gaveta do celular, com um grupo aberto, só ele aparece (o título leva o
 * ponto da zona) e "Fechar grupo" volta à lista.
 */
export function SlotPanel({ selectedGroup, products }: SlotPanelProps) {
  const group = SLOT_GROUPS.find((candidate) => candidate.id === selectedGroup);
  const selectGroup = useSceneStore((state) => state.selectGroup);
  const headingId = useId();
  const rows = useRef(new Map<SlotGroupId, HTMLButtonElement>());

  function closeGroup(groupId: SlotGroupId) {
    // Já renderizado, para a linha estar à mostra também na gaveta do celular.
    flushSync(() => selectGroup(null));
    // O foco vai para a linha do grupo e não se perde com o botão que some.
    rows.current.get(groupId)?.focus();
  }

  return (
    <div className={group ? `${styles.panel} ${styles.withGroup}` : styles.panel}>
      <div className={styles.groups}>
        <h2 id={headingId} className={styles.label}>
          Peças
        </h2>
        <ul className={styles.groupList} aria-labelledby={headingId}>
          {SLOT_GROUPS.map(({ id, label }) => (
            <li key={id}>
              <button
                ref={(element) => {
                  if (element) {
                    rows.current.set(id, element);
                  } else {
                    rows.current.delete(id);
                  }
                }}
                type="button"
                className={styles.row}
                data-accent={zoneOfGroup(id)}
                aria-pressed={id === selectedGroup}
                onClick={() => selectGroup(id === selectedGroup ? null : id)}
              >
                <span className={styles.dot} aria-hidden="true" />
                {label}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className={styles.detail}>
        {group && (
          <div className={styles.header}>
            <h2 className={styles.panelTitle} data-accent={zoneOfGroup(group.id)}>
              <span className={styles.dot} aria-hidden="true" />
              {group.label}
            </h2>
            <button
              type="button"
              className={styles.backButton}
              onClick={() => closeGroup(group.id)}
            >
              Fechar grupo
            </button>
          </div>
        )}
        <p className={styles.status} role="status">
          {group ? `Painel mostrando: ${group.label}` : ""}
        </p>
        {products.status === "error" && (
          <div className={styles.loadError}>
            <p role="alert">{products.error}</p>
            <button type="button" className={styles.backButton} onClick={products.retry}>
              Tentar de novo
            </button>
          </div>
        )}
        {/* Outra chave a cada grupo: o conteúdo novo entra com a transição curta do CSS. */}
        <div key={group?.id ?? "nenhum"} className={styles.content}>
          {group ? (
            <GroupPanel group={group} productsLoading={products.status === "loading"} />
          ) : (
            <p className={styles.hint}>
              Abra um grupo acima ou um marcador da cena para escolher as peças.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

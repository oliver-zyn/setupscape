import { useRef } from "react";
import { GroupPanel } from "@/components/panel/GroupPanel";
import type { SceneProductsLoad } from "@/components/panel/useSceneProducts";
import { SLOT_GROUPS, type SlotGroupId } from "@/lib/scene/slots";
import { useSceneStore } from "@/store/SceneStoreProvider";
import styles from "./SlotPanel.module.css";

interface SlotPanelProps {
  selectedGroup: SlotGroupId | null;
  /** Carga das peças da cena inicial (nome e specs dos itens). */
  products: SceneProductsLoad;
}

/**
 * Conteúdo do painel esquerdo: o grupo escolhido na cena ou, sem grupo, o
 * convite para escolher um marcador. A mesa e o quarto ficam no painel da
 * cena, à direita.
 */
export function SlotPanel({ selectedGroup, products }: SlotPanelProps) {
  const group = SLOT_GROUPS.find((candidate) => candidate.id === selectedGroup);
  const selectGroup = useSceneStore((state) => state.selectGroup);
  const titleRef = useRef<HTMLHeadingElement>(null);

  function closeGroup() {
    selectGroup(null);
    // O título continua no lugar (muda o texto): o foco não se perde.
    titleRef.current?.focus();
  }

  return (
    <div className={styles.panel}>
      <div className={styles.header}>
        <h2 ref={titleRef} className={styles.panelTitle} tabIndex={-1}>
          {group ? group.label : "Monte seu setup"}
        </h2>
        {group && (
          <button type="button" className={styles.backButton} onClick={closeGroup}>
            Fechar grupo
          </button>
        )}
      </div>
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
            Clique em um marcador da cena para escolher o que vai em cada lugar.
          </p>
        )}
      </div>
    </div>
  );
}

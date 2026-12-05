import { useRef } from "react";
import { flushSync } from "react-dom";
import { GroupPanel } from "@/components/panel/GroupPanel";
import { GroupRows } from "@/components/panel/GroupRows";
import { PartPickerProvider } from "@/components/panel/PartPicker";
import type { SceneProductsLoad } from "@/components/panel/useSceneProducts";
import { Button } from "@/components/ui/Button";
import { SLOT_GROUPS, type SlotGroupId } from "@/lib/scene/slots";
import { zoneOfGroup } from "@/store/accent-zone";
import { useSceneStore } from "@/store/SceneStoreProvider";
import styles from "./SlotPanel.module.css";

interface SlotPanelProps {
  selectedGroup: SlotGroupId | null;
  /** Carga das peças da cena inicial (nome e specs dos itens). */
  products: SceneProductsLoad;
  /** A coluna do seletor de peça, posta pela casca ao lado do painel; sem ela, o seletor não abre. */
  pickerHost: HTMLElement | null;
}

/**
 * Conteúdo do painel esquerdo: a lista "Peças" (um grupo por linha) e,
 * depois da única divisória do painel, o detalhe do grupo aberto (pela linha
 * ou por um marcador da cena): cada peça com trocar, remover, os ajustes e os
 * avisos. Escolher ou trocar abre o seletor na coluna ao lado. A mesa e o
 * quarto ficam no painel da cena, à direita.
 *
 * Na gaveta do celular, com um grupo aberto, só ele aparece (o título leva o
 * ponto da zona) e "Fechar grupo" volta à lista.
 */
export function SlotPanel({ selectedGroup, products, pickerHost }: SlotPanelProps) {
  const group = SLOT_GROUPS.find((candidate) => candidate.id === selectedGroup);
  const selectGroup = useSceneStore((state) => state.selectGroup);
  const sceneIsEmpty = useSceneStore((state) => state.scene.itens.length === 0);
  const rows = useRef(new Map<SlotGroupId, HTMLButtonElement>());

  function closeGroup(groupId: SlotGroupId) {
    // Já renderizado, para a linha estar à mostra também na gaveta do celular.
    flushSync(() => selectGroup(null));
    // O foco vai para a linha do grupo e não se perde com o botão que some.
    rows.current.get(groupId)?.focus();
  }

  return (
    <PartPickerProvider host={pickerHost}>
      <div className={group ? `${styles.panel} ${styles.withGroup}` : styles.panel}>
        <GroupRows
          selectedGroup={selectedGroup}
          productsReady={products.status === "ready"}
          rowsRef={rows}
        />
        <div className={styles.detail}>
          {group && (
            <div className={styles.header}>
              <h2 className={styles.title} data-accent={zoneOfGroup(group.id)}>
                <span className={styles.dot} aria-hidden="true" />
                {group.label}
              </h2>
              <Button variant="ghost" size="compact" onClick={() => closeGroup(group.id)}>
                Fechar grupo
              </Button>
            </div>
          )}
          <p className={styles.status} role="status">
            {group ? `Painel mostrando: ${group.label}` : ""}
          </p>
          {products.status === "error" && (
            <div className={styles.loadError}>
              <p role="alert">{products.error}</p>
              <Button variant="secondary" size="compact" onClick={products.retry}>
                Tentar de novo
              </Button>
            </div>
          )}
          {/* Outra chave a cada grupo: o conteúdo novo entra com a transição curta do CSS. */}
          <div key={group?.id ?? "nenhum"} className={styles.content}>
            {group ? (
              <GroupPanel group={group} productsLoading={products.status === "loading"} />
            ) : (
              <p className={styles.hint}>
                {sceneIsEmpty
                  ? "Nenhuma peça ainda. Escolha um grupo para começar."
                  : "Abra um grupo para trocar as peças ou mudar a cor."}
              </p>
            )}
          </div>
        </div>
      </div>
    </PartPickerProvider>
  );
}

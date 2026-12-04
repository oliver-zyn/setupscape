"use client";

import { useId } from "react";
import { CATEGORIES } from "@/lib/catalog/categories";
import { categoryName } from "@/lib/panel/categories";
import { storageDrives, storageStatus } from "@/lib/panel/pc-config";
import { useSceneStore } from "@/store/SceneStoreProvider";
import panel from "./panel.module.css";
import { ProductSearch } from "./ProductSearch";
import { StorageDriveItem } from "./StorageDriveItem";
import { useSearchToggle } from "./useSearchToggle";

interface StorageCardProps {
  /** Ids das unidades no `config` do PC, na ordem; o mesmo id pode repetir. */
  drives: readonly string[];
  productsLoading: boolean;
}

/** A mesma unidade pode entrar de novo: nenhum resultado fica como "atual". */
const NO_IDS: ReadonlySet<string> = new Set();
const LABEL = CATEGORIES.storage.label;
const NAME = categoryName("storage");

/** As unidades de armazenamento do PC, com a contagem e "adicionar" até o limite. */
export function StorageCard({ drives, productsLoading }: StorageCardProps) {
  const headingId = useId();
  const countId = useId();
  const chooseProduct = useSceneStore((state) => state.chooseProduct);
  const removePcStorage = useSceneStore((state) => state.removePcStorage);
  const { open, triggerRef, openSearch, closeSearch } = useSearchToggle();
  const status = storageStatus(drives.length);

  function remove(index: number) {
    removePcStorage(index);
    // A linha some; "adicionar" continua no lugar e volta a valer.
    triggerRef.current?.focus();
  }

  return (
    <section className={panel.card} aria-labelledby={headingId}>
      <h3 id={headingId} className={panel.cardTitle}>
        {LABEL}
      </h3>
      <p id={countId} className={panel.muted}>
        {status.text}
      </p>
      {drives.length > 0 && (
        <ul className={panel.itemList}>
          {storageDrives(drives).map((drive) => (
            <li key={drive.key}>
              <StorageDriveItem
                drive={drive}
                productsLoading={productsLoading}
                onRemove={remove}
              />
            </li>
          ))}
        </ul>
      )}
      {open ? (
        <ProductSearch
          title={`Adicionar ${NAME}`}
          categories={["storage"]}
          initialCategory="storage"
          chosenIds={NO_IDS}
          onChoose={chooseProduct}
          onClose={closeSearch}
        />
      ) : (
        <div className={panel.actions}>
          {/* `aria-disabled` em vez de `disabled`: o foco que volta da busca não se perde. */}
          <button
            ref={triggerRef}
            type="button"
            className={panel.button}
            aria-disabled={!status.canAdd || undefined}
            aria-describedby={countId}
            onClick={status.canAdd ? openSearch : undefined}
          >
            Adicionar
            <span className={panel.visuallyHidden}> {NAME}</span>
          </button>
        </div>
      )}
    </section>
  );
}

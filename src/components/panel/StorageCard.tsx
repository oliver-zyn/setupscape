"use client";

import { useId } from "react";
import { Button } from "@/components/ui/Button";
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

const LABEL = CATEGORIES.storage.label;
const NAME = categoryName("storage");

/** As unidades de armazenamento do PC, com a contagem e "adicionar" até o limite. */
export function StorageCard({ drives, productsLoading }: StorageCardProps) {
  const headingId = useId();
  const countId = useId();
  const chooseProduct = useSceneStore((state) => state.chooseProduct);
  const removePcStorage = useSceneStore((state) => state.removePcStorage);
  const { open, triggerRef, fieldRef, openSearch, closeSearch, focusAfterChange } =
    useSearchToggle();
  const status = storageStatus(drives.length);

  function remove(index: number) {
    removePcStorage(index);
    // A linha some: o foco vai para "Adicionar" (ou para a busca, se aberta).
    focusAfterChange();
  }

  return (
    <section className={panel.card} aria-labelledby={headingId}>
      <h3 id={headingId} className={panel.cardTitle}>
        {LABEL}
      </h3>
      <p id={countId} className={panel.muted} aria-live="polite">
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
        // Sem `chosenIds`: a mesma unidade pode entrar de novo.
        <ProductSearch
          title={`Adicionar ${NAME}`}
          categories={["storage"]}
          initialCategory="storage"
          fieldRef={fieldRef}
          onChoose={chooseProduct}
          onClose={closeSearch}
        />
      ) : (
        <div className={panel.actions}>
          {/* `aria-disabled` em vez de `disabled`: o foco que volta da busca não se perde. */}
          <Button
            ref={triggerRef}
            variant="secondary"
            aria-disabled={!status.canAdd || undefined}
            aria-describedby={countId}
            onClick={status.canAdd ? openSearch : undefined}
          >
            Adicionar
            <span className={panel.visuallyHidden}> {NAME}</span>
          </Button>
        </div>
      )}
    </section>
  );
}

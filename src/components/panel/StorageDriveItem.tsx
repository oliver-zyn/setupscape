"use client";

import { Button } from "@/components/ui/Button";
import type { StorageDrive } from "@/lib/panel/pc-config";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ItemSummary } from "./ItemSummary";
import panel from "./panel.module.css";

interface StorageDriveItemProps {
  drive: StorageDrive;
  productsLoading: boolean;
  onRemove: (index: number) => void;
}

/** Uma unidade de armazenamento: número, resumo e remover. */
export function StorageDriveItem({ drive, productsLoading, onRemove }: StorageDriveItemProps) {
  const product = useSceneStore((state) => state.products.get(drive.produtoId));

  return (
    <div className={panel.itemBox}>
      <p className={panel.tag}>{drive.label}</p>
      <ItemSummary product={product} loading={productsLoading} size="ui" />
      <div className={panel.actions}>
        <Button variant="ghost" onClick={() => onRemove(drive.index)}>
          Remover
          <span className={panel.visuallyHidden}> {drive.label.toLowerCase()}</span>
        </Button>
      </div>
    </div>
  );
}

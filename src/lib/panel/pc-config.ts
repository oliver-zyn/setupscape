import {
  CATEGORIES,
  CATEGORY_IDS,
  type CategoryId,
  type PcConfigKey,
} from "@/lib/catalog/categories";
import { PC_MAX_STORAGE_DRIVES } from "@/lib/scene/slots";
import { categoryName } from "./categories";

/** Uma peça do `config` do PC e a categoria que a busca dela oferece. */
export interface PcConfigPart {
  key: PcConfigKey;
  categoria: CategoryId;
}

/**
 * As peças do PC na ordem do catálogo (processador, placa de vídeo, memória,
 * armazenamento, fonte), a mesma da lista de peças.
 */
export const PC_CONFIG_PARTS: readonly PcConfigPart[] = CATEGORY_IDS.flatMap((categoria) => {
  const key = CATEGORIES[categoria].pcConfigKey;
  return key ? [{ key, categoria }] : [];
});

const list = new Intl.ListFormat("pt-BR", { type: "conjunction" });

/** O que o painel diz enquanto não há gabinete (sem ele o PC não guarda peças). */
export const PC_CONFIG_HINT = `Escolha um gabinete para configurar ${list.format(
  PC_CONFIG_PARTS.map((part) => categoryName(part.categoria)),
)}.`;

/** Uma unidade de armazenamento do PC, na posição que `removePcStorage` usa. */
export interface StorageDrive {
  /** Chave da linha no React: o mesmo id pode repetir. */
  key: string;
  produtoId: string;
  index: number;
  /** "Unidade 1", "Unidade 2"… */
  label: string;
}

export function storageDrives(ids: readonly string[]): StorageDrive[] {
  return ids.map((produtoId, index) => ({
    key: `${index}:${produtoId}`,
    produtoId,
    index,
    label: `Unidade ${index + 1}`,
  }));
}

export interface StorageStatus {
  /** Contagem para mostrar, com o limite. */
  text: string;
  /** Falso no limite: "adicionar" fica bloqueado. */
  canAdd: boolean;
}

/** Contagem das unidades de armazenamento e se ainda cabe mais uma. */
export function storageStatus(count: number): StorageStatus {
  const max = PC_MAX_STORAGE_DRIVES;
  if (count <= 0) {
    return { text: `Nenhuma unidade escolhida. Cabem até ${max}.`, canAdd: true };
  }
  if (count >= max) {
    return { text: `${count} de ${max} unidades: o PC não aceita mais.`, canAdd: false };
  }
  return { text: `${count} de ${max} unidades.`, canAdd: true };
}

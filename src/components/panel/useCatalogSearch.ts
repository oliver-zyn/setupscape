"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PublicProduct } from "@/lib/catalog/api";
import type { CategoryId } from "@/lib/catalog/categories";
import { groupProducts, type ProductGroup } from "@/lib/catalog/display";
import { DEFAULT_SEARCH_ORDER, orderFacetIds, type SearchOrder } from "@/lib/catalog/facets";
import { catalogErrorMessage } from "@/lib/panel/errors";
import {
  appendPage,
  normalizeSearchText,
  SEARCH_DEBOUNCE_MS,
  searchKey,
} from "@/lib/panel/search";
import { searchCatalog } from "@/store/catalog-client";
import { useSceneStoreApi } from "@/store/SceneStoreProvider";

/** Resultado da última busca concluída. */
interface SearchResult {
  key: string;
  attempt: number;
  categoria: CategoryId;
  produtos: readonly PublicProduct[];
  total: number;
  /** Contagem de cada chip; vazio nas categorias sem chips. */
  facetas: ReadonlyMap<string, number>;
  error: string | null;
  loadingMore: boolean;
  moreError: string | null;
}

export interface CatalogSearch {
  status: "loading" | "error" | "empty" | "ready";
  /** Variantes da mesma peça juntas: a API pagina por grupo e nunca parte um. */
  grupos: readonly ProductGroup<PublicProduct>[];
  /** Total de grupos que casam. */
  total: number;
  /**
   * Quantos grupos cada chip daria junto dos ligados. Enquanto a busca nova
   * chega, ficam as contagens da anterior (da mesma categoria); `null` antes
   * da primeira resposta e depois de um erro.
   */
  facetas: ReadonlyMap<string, number> | null;
  /** Erro da primeira página. */
  error: string | null;
  loadingMore: boolean;
  /** Erro ao carregar mais (a lista já carregada continua). */
  moreError: string | null;
  hasMore: boolean;
  loadMore(): void;
  retry(): void;
}

const MORE_ACTION = "carregar mais peças";
const NO_COUNTS: ReadonlyMap<string, number> = new Map();

/** Chips ligados e ordem da lista. */
export interface SearchRefinement {
  filtros: readonly string[];
  ordem: SearchOrder;
}

const NO_REFINEMENT: SearchRefinement = { filtros: [], ordem: DEFAULT_SEARCH_ORDER };

function countsOf(facetas: readonly { id: string; total: number }[] | undefined): ReadonlyMap<string, number> {
  return facetas ? new Map(facetas.map(({ id, total }) => [id, total])) : NO_COUNTS;
}

/**
 * Busca no catálogo com espera de 250 ms depois da última tecla (ou do
 * último chip). Cada busca nova cancela a anterior (e o "carregar mais"
 * dela) com AbortController; o cancelamento não vira erro.
 */
export function useCatalogSearch(
  categoria: CategoryId,
  texto: string,
  refinement: SearchRefinement = NO_REFINEMENT,
): CatalogSearch {
  const store = useSceneStoreApi();
  const query = normalizeSearchText(texto);
  const { ordem } = refinement;
  // Texto estável para as dependências: os chips na ordem da tela.
  const filterIds = orderFacetIds(categoria, refinement.filtros).join(",");
  const key = `${searchKey(categoria, query)}|${filterIds}|${ordem}`;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<SearchResult | null>(null);
  /** Controller da busca atual, também usado pelo "carregar mais". */
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    const base = { key, attempt, categoria, loadingMore: false, moreError: null };
    const request = { categoria, texto: query || undefined, filtros: splitIds(filterIds), ordem };
    const timer = setTimeout(() => {
      searchCatalog(store, request, { signal: controller.signal })
        .then((page) => {
          if (controller.signal.aborted) return;
          setResult({
            ...base,
            produtos: page.produtos,
            total: page.total,
            facetas: countsOf(page.facetas),
            error: null,
          });
        })
        .catch((error: unknown) => {
          const message = catalogErrorMessage(error, "buscar as peças");
          if (message === null || controller.signal.aborted) return;
          setResult({ ...base, produtos: [], total: 0, facetas: NO_COUNTS, error: message });
        });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [store, categoria, query, filterIds, ordem, key, attempt]);

  const current = result?.key === key && result.attempt === attempt ? result : null;
  // Enquanto o texto muda, a lista anterior da mesma categoria fica visível.
  const shown = current ?? (result?.categoria === categoria ? result : null);
  const produtos = shown?.produtos;
  const grupos = useMemo(() => groupProducts(produtos ?? []), [produtos]);

  function loadMore() {
    const controller = controllerRef.current;
    if (!current || current.loadingMore || !controller) return;
    const update = (change: Partial<SearchResult>) =>
      setResult((previous) => (previous?.key === key ? { ...previous, ...change } : previous));
    update({ loadingMore: true, moreError: null });
    searchCatalog(
      store,
      { categoria, texto: query || undefined, filtros: splitIds(filterIds), ordem, offset: grupos.length },
      { signal: controller.signal },
    )
      .then((page) => {
        if (controller.signal.aborted) return;
        setResult((previous) =>
          previous?.key === key
            ? {
                ...previous,
                produtos: appendPage(previous.produtos, page.produtos),
                // Página vazia: o catálogo mudou; para de oferecer mais.
                total:
                  page.produtos.length === 0
                    ? groupProducts(previous.produtos).length
                    : page.total,
                loadingMore: false,
              }
            : previous,
        );
      })
      .catch((error: unknown) => {
        const message = catalogErrorMessage(error, MORE_ACTION);
        if (message === null || controller.signal.aborted) return;
        update({ loadingMore: false, moreError: message });
      });
  }

  return {
    status: !current ? "loading" : current.error ? "error" : grupos.length === 0 ? "empty" : "ready",
    grupos,
    total: shown?.total ?? 0,
    facetas: shown && !shown.error ? shown.facetas : null,
    error: current?.error ?? null,
    loadingMore: current?.loadingMore ?? false,
    moreError: current?.moreError ?? null,
    hasMore: current !== null && current.error === null && grupos.length < current.total,
    loadMore,
    retry: () => setAttempt((value) => value + 1),
  };
}

function splitIds(ids: string): string[] {
  return ids === "" ? [] : ids.split(",");
}

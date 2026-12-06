"use client";

import { useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import type { PublicProduct } from "@/lib/catalog/api";
import type { CategoryId } from "@/lib/catalog/categories";
import { searchCategoriesForSlot } from "@/lib/panel/categories";
import { sceneExtras } from "@/lib/panel/extras";
import { assembleScene } from "@/lib/scene/assembly";
import { isExtraCategory, type ExtraCategoryId } from "@/lib/scene/edit";
import {
  extraPlaceOptions,
  hasPlaceChoice,
  nominalExtra,
  placementRuleOf,
  type ExtraPlaceOption,
} from "@/lib/scene/extra-fit";
import { SLOTS, type SceneSurface } from "@/lib/scene/slots";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ExtraItem } from "./ExtraItem";
import { ExtraPlacePicker } from "./ExtraPlacePicker";
import { useModelManifest } from "./manifest-context";
import panel from "./panel.module.css";
import { usePartPicker } from "./PartPicker";
import { ProductSearch } from "./ProductSearch";
import { useFitScene } from "./useFitScene";

const EXTRA_CATEGORIES = searchCategoriesForSlot("extra").filter(isExtraCategory);

interface ExtrasCardProps {
  productsLoading: boolean;
}

/**
 * Os extras da cena (cada um com "Onde fica", cor e remover) e o seletor para
 * adicionar, com o "Onde fica" da categoria aberta: a superfície que não cabe
 * fica bloqueada com o motivo. As opções de lugar só são simuladas com o
 * seletor aberto, para a aba que aparece (e a inicial), e só quando a forma
 * da cena muda.
 */
export function ExtrasCard({ productsLoading }: ExtrasCardProps) {
  const headingId = useId();
  const scene = useSceneStore((state) => state.scene);
  const fitScene = useFitScene();
  const products = useSceneStore((state) => state.products);
  const addExtra = useSceneStore((state) => state.addExtra);
  const removeExtra = useSceneStore((state) => state.removeExtra);
  const manifest = useModelManifest();
  const { open, triggerRef, fieldRef, controls, zone, toggle, close, closeOnEscape, focusAfterChange, portal } =
    usePartPicker("extras");
  const extras = sceneExtras(scene, products);
  const [chosen, setChosen] = useState<Partial<Record<ExtraCategoryId, SceneSurface>>>({});

  const outcomes = useMemo(
    () => assembleScene(fitScene, (id) => products.get(id), manifest).extras,
    [fitScene, products, manifest],
  );
  const optionsFor = useMemo(
    () =>
      cachedByCategory((categoria) =>
        extraPlaceOptions(fitScene, nominalExtra(categoria), (id) => products.get(id), manifest),
      ),
    [fitScene, products, manifest],
  );
  // Só a busca aberta lê a aba inicial: fechada, nada a simular.
  const initialCategory = open
    ? (EXTRA_CATEGORIES.find((categoria) => firstFree(optionsFor(categoria)) !== null) ?? EXTRA_CATEGORIES[0])
    : undefined;

  /** A superfície escolhida para a categoria, se ainda cabe; senão a primeira que cabe. */
  function surfaceFor(categoria: ExtraCategoryId): SceneSurface | null {
    const options = optionsFor(categoria);
    const wanted = options.find((option) => option.superficie === chosen[categoria] && option.blocker === null);
    return wanted?.superficie ?? firstFree(options);
  }

  function choose(product: PublicProduct) {
    // Com uma superfície só, a montagem decide (e explica se não cabe). O
    // modelo pode ter regra própria (a planta pendente, só na prateleira): a
    // escolha da aba só vale se ele aceita.
    const rule = placementRuleOf(product);
    const wanted = isExtraCategory(product.categoria) && hasPlaceChoice(product) ? surfaceFor(product.categoria) : null;
    const superficie = wanted !== null && rule?.permitidas.includes(wanted) ? wanted : undefined;
    addExtra(product, superficie, manifest);
  }

  function remove(produtoId: string) {
    removeExtra(produtoId);
    // O foco vai para "Adicionar extra".
    focusAfterChange();
  }

  function placeControls(categoria: CategoryId) {
    if (!isExtraCategory(categoria) || !hasPlaceChoice(nominalExtra(categoria))) return null;
    return (
      <ExtraPlacePicker
        options={optionsFor(categoria)}
        value={surfaceFor(categoria)}
        onChange={(superficie) => setChosen((current) => ({ ...current, [categoria]: superficie }))}
      />
    );
  }

  return (
    <section className={panel.card} aria-labelledby={headingId}>
      {/* O grupo já se chama "Extras": o título do cartão fica para leitores de tela. */}
      <h3 id={headingId} className="visually-hidden">
        Extras
      </h3>
      <p className={panel.muted}>
        Até {SLOTS.extra.maxItems}: vários na mesa e na prateleira, até 2 no chão e 3 na parede.
      </p>
      {extras.length === 0 ? (
        <p className={panel.muted}>Nenhum extra escolhido.</p>
      ) : (
        <ul className={panel.itemList}>
          {extras.map((extra) => (
            <li key={extra.produtoId}>
              <ExtraItem
                produtoId={extra.produtoId}
                productsLoading={productsLoading}
                outcome={outcomes.find((outcome) => outcome.produtoId === extra.produtoId)}
                onRemove={remove}
              />
            </li>
          ))}
        </ul>
      )}
      <div className={panel.actions}>
        <Button
          ref={triggerRef}
          variant="secondary"
          aria-expanded={open}
          aria-controls={open ? controls : undefined}
          onClick={toggle}
          onKeyDown={closeOnEscape}
        >
          Adicionar extra
        </Button>
      </div>
      {initialCategory &&
        portal(
          <ProductSearch
            title="Adicionar extra"
            zone={zone}
            categories={EXTRA_CATEGORIES}
            initialCategory={initialCategory}
            chosenIds={new Set(extras.map((extra) => extra.produtoId))}
            fieldRef={fieldRef}
            controlsFor={placeControls}
            onChoose={choose}
            onClose={close}
          />,
        )}
    </section>
  );
}

function firstFree(options: readonly ExtraPlaceOption[]): SceneSurface | null {
  return options.find((option) => option.blocker === null)?.superficie ?? null;
}

/** As opções de cada categoria, simuladas só na primeira vez que alguém pede. */
function cachedByCategory(
  simulate: (categoria: ExtraCategoryId) => ExtraPlaceOption[],
): (categoria: ExtraCategoryId) => ExtraPlaceOption[] {
  const cache = new Map<ExtraCategoryId, ExtraPlaceOption[]>();
  return (categoria) => {
    const cached = cache.get(categoria);
    if (cached) return cached;
    const options = simulate(categoria);
    cache.set(categoria, options);
    return options;
  };
}

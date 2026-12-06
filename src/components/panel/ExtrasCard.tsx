"use client";

import { useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import type { PublicProduct } from "@/lib/catalog/api";
import type { CategoryId } from "@/lib/catalog/categories";
import { searchCategoriesForSlot } from "@/lib/panel/categories";
import { sceneExtras } from "@/lib/panel/extras";
import { assembleScene } from "@/lib/scene/assembly";
import { isExtraCategory, type ExtraCategoryId } from "@/lib/scene/edit";
import { extraPlaceOptions, nominalExtra, type ExtraPlaceOption } from "@/lib/scene/extra-fit";
import { SLOTS, type SceneSurface } from "@/lib/scene/slots";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ExtraItem } from "./ExtraItem";
import { ExtraPlacePicker } from "./ExtraPlacePicker";
import { useModelManifest } from "./manifest-context";
import panel from "./panel.module.css";
import { usePartPicker } from "./PartPicker";
import { ProductSearch } from "./ProductSearch";

const EXTRA_CATEGORIES = searchCategoriesForSlot("extra").filter(isExtraCategory);

interface ExtrasCardProps {
  productsLoading: boolean;
}

/**
 * Os extras da cena (cada um com "Onde fica", cor e remover) e o seletor para
 * adicionar, com o "Onde fica" da categoria aberta: a superfície que não cabe
 * fica bloqueada com o motivo.
 */
export function ExtrasCard({ productsLoading }: ExtrasCardProps) {
  const headingId = useId();
  const scene = useSceneStore((state) => state.scene);
  const products = useSceneStore((state) => state.products);
  const addExtra = useSceneStore((state) => state.addExtra);
  const removeExtra = useSceneStore((state) => state.removeExtra);
  const manifest = useModelManifest();
  const { open, triggerRef, fieldRef, controls, zone, toggle, close, closeOnEscape, focusAfterChange, portal } =
    usePartPicker("extras");
  const extras = sceneExtras(scene, products);
  const [chosen, setChosen] = useState<Partial<Record<ExtraCategoryId, SceneSurface>>>({});

  const outcomes = useMemo(
    () => assembleScene(scene, (id) => products.get(id), manifest).extras,
    [scene, products, manifest],
  );
  const optionsByCategory = useMemo(
    () =>
      new Map(
        EXTRA_CATEGORIES.map((categoria) => [
          categoria,
          extraPlaceOptions(scene, nominalExtra(categoria), (id) => products.get(id), manifest),
        ]),
      ),
    [scene, products, manifest],
  );
  const initialCategory =
    EXTRA_CATEGORIES.find((categoria) => firstFree(optionsByCategory.get(categoria)) !== null) ?? EXTRA_CATEGORIES[0];

  /** A superfície escolhida para a categoria, se ainda cabe; senão a primeira que cabe. */
  function surfaceFor(categoria: ExtraCategoryId): SceneSurface | null {
    const options = optionsByCategory.get(categoria) ?? [];
    const wanted = options.find((option) => option.superficie === chosen[categoria] && option.blocker === null);
    return wanted?.superficie ?? firstFree(options);
  }

  function choose(product: PublicProduct) {
    const superficie = isExtraCategory(product.categoria) ? surfaceFor(product.categoria) : null;
    addExtra(product, superficie ?? undefined, manifest);
  }

  function remove(produtoId: string) {
    removeExtra(produtoId);
    // O foco vai para "Adicionar extra".
    focusAfterChange();
  }

  function placeControls(categoria: CategoryId) {
    const options = isExtraCategory(categoria) ? optionsByCategory.get(categoria) : undefined;
    if (!isExtraCategory(categoria) || !options || options.length < 2) return null;
    return (
      <ExtraPlacePicker
        options={options}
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

function firstFree(options: readonly ExtraPlaceOption[] | undefined): SceneSurface | null {
  return options?.find((option) => option.blocker === null)?.superficie ?? null;
}

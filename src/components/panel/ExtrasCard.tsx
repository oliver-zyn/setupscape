"use client";

import { useId, useMemo } from "react";
import { Button } from "@/components/ui/Button";
import { assembleScene } from "@/lib/scene/assembly";
import { extraItems, type ExtraChoice } from "@/lib/scene/edit";
import type { ItemOf } from "@/lib/scene/schema";
import { SLOTS } from "@/lib/scene/slots";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { ExtraItem } from "./ExtraItem";
import { ExtraPicker } from "./ExtraPicker";
import { useModelManifest } from "./manifest-context";
import panel from "./panel.module.css";
import { usePartPicker } from "./PartPicker";
import { useFitScene } from "./useFitScene";

/**
 * Os extras da cena (cada um com a variante, "Onde fica", cor e remover) e
 * "Adicionar extra", que abre a lista de tipos na coluna ao lado. O mesmo
 * tipo pode entrar mais de uma vez. Onde cada extra ficou (ou por que não
 * aparece) vem da cena montada, refeita só quando a forma da cena muda.
 */
export function ExtrasCard() {
  const headingId = useId();
  const scene = useSceneStore((state) => state.scene);
  const fitScene = useFitScene();
  const addExtra = useSceneStore((state) => state.addExtra);
  const removeExtra = useSceneStore((state) => state.removeExtra);
  const manifest = useModelManifest();
  const { open, triggerRef, controls, zone, toggle, close, closeOnEscape, focusAfterChange, portal } =
    usePartPicker("extras");
  const extras = extraItems(scene);
  const outcomes = useMemo(() => assembleScene(fitScene, manifest).extras, [fitScene, manifest]);

  function remove(index: number) {
    removeExtra(index);
    // O foco vai para "Adicionar extra".
    focusAfterChange();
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
          {extras.map((extra, index) => (
            <li key={extraKey(extras, index)}>
              <ExtraItem
                index={index}
                outcome={outcomes.find((outcome) => outcome.index === index)}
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
      {portal(
        <ExtraPicker
          zone={zone}
          onChoose={(extra: ExtraChoice) => addExtra(extra, undefined, manifest)}
          onClose={close}
        />,
      )}
    </section>
  );
}

/**
 * Chave do React: o `id` do extra, que não muda quando outro sai. Sem id
 * (cenas de antes dele), o tipo e quantos dele vêm antes: tirar um extra não
 * mexe na chave dos outros tipos, e os do mesmo tipo que vêm depois herdam a dele.
 */
function extraKey(extras: readonly ItemOf<"extra">[], index: number): string {
  const extra = extras[index];
  if (extra?.id !== undefined) return `id-${extra.id}`;
  const before = extras.slice(0, index).filter((other) => other.tipo === extra?.tipo).length;
  return `${extra?.tipo ?? "extra"}-${before + 1}`;
}

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PublicProduct } from "@/lib/catalog/api";
import { KEYBOARD_FORMATS, type KeyboardFormat } from "@/lib/models/keyboard-layouts";
import { createEmptyScene, type SceneItem } from "@/lib/scene/schema";
import { SceneStoreProvider } from "@/store/SceneStoreProvider";
import {
  autoFormatHint,
  autoFormatLabel,
  KeyboardFormatPicker,
  UNKNOWN_FORMAT_HINT,
} from "./KeyboardFormatPicker";
import { SlotCard } from "./SlotCard";

function keyboard(id: string, specs: PublicProduct["specs"]): PublicProduct {
  return {
    id,
    categoria: "keyboard",
    nome: `Teclado ${id}`,
    marca: "Marca",
    specs,
    modelo_3d_id: "keyboard_full",
    params_3d: {},
  };
}

const FULL = keyboard("completo", { formato: "Completo", layout: "full" });
const UNCLASSIFIED = keyboard("sem-formato", { formato: "Completo" });
const SIXTY_FIVE = keyboard("65", { formato: "65%", layout: "65" });
const NINETY_SIX = keyboard("96", { formato: "96%", layout: "full" });

function render(formato: KeyboardFormat | undefined, product: PublicProduct | undefined): string {
  return renderToStaticMarkup(
    <SceneStoreProvider scene={createEmptyScene()}>
      <KeyboardFormatPicker formato={formato} product={product} />
    </SceneStoreProvider>,
  );
}

function radios(html: string): string[] {
  return [...html.matchAll(/<input\b[^>]*>/g)].map(([tag]) => tag);
}

/** Os valores dos rádios marcados, na ordem do HTML. */
function checkedValues(html: string): string[] {
  return radios(html)
    .filter((tag) => /\schecked(=""|\s|>|\/)/.test(tag))
    .map((tag) => /value="([^"]*)"/.exec(tag)?.[1] ?? "");
}

/** Os rótulos das opções, na ordem. */
function labels(html: string): string[] {
  return [...html.matchAll(/<label\b[^>]*><input\b[^>]*\/>([^<]*)<\/label>/g)].map(([, label]) => label ?? "");
}

describe("KeyboardFormatPicker", () => {
  it("é um radiogroup chamado pela legenda, com o Auto e os seis formatos, todos com o mesmo name", () => {
    const html = render(undefined, FULL);
    const legendId = /<legend id="([^"]+)"[^>]*>Formato do teclado<\/legend>/.exec(html)?.[1];
    expect(legendId).toBeDefined();
    expect(html).toMatch(new RegExp(`^<fieldset role="radiogroup" aria-labelledby="${legendId}"`));
    expect(labels(html)).toEqual(["Auto: completo", "60%", "65%", "75%", "TKL", "96%", "Completo"]);
    const tags = radios(html);
    expect(tags).toHaveLength(1 + KEYBOARD_FORMATS.length);
    expect(tags.every((tag) => tag.includes('type="radio"'))).toBe(true);
    expect(new Set(tags.map((tag) => /name="([^"]+)"/.exec(tag)?.[1])).size).toBe(1);
  });

  it("sem formato na cena, marca o Auto", () => {
    expect(checkedValues(render(undefined, FULL))).toEqual(["auto"]);
  });

  it.each(KEYBOARD_FORMATS)("com o formato %s na cena, só ele fica marcado", (formato) => {
    expect(checkedValues(render(formato, FULL))).toEqual([formato]);
  });

  it.each<[string, PublicProduct | undefined, string]>([
    ["inferido como 65%", SIXTY_FIVE, "Auto: 65%"],
    ["inferido como 96%", NINETY_SIX, "Auto: 96%"],
    ["inferido como completo", FULL, "Auto: completo"],
    ["sem formato inferido (desenhado como completo)", UNCLASSIFIED, "Auto: completo"],
    ["ainda não carregado", undefined, "Auto"],
  ])("o Auto diz o formato da peça: %s", (_label, product, expected) => {
    expect(autoFormatLabel(product)).toBe(expected);
    expect(labels(render(undefined, product))[0]).toBe(expected);
  });

  it("formato desconhecido: a dica aparece em texto e descreve o Auto", () => {
    const html = render(undefined, UNCLASSIFIED);
    expect(autoFormatHint(UNCLASSIFIED)).toBe(UNKNOWN_FORMAT_HINT);
    const hintId = new RegExp(`<p id="([^"]+)"[^>]*>${UNKNOWN_FORMAT_HINT}</p>`).exec(html)?.[1];
    expect(hintId).toBeDefined();
    const described = radios(html).filter((tag) => tag.includes(`aria-describedby="${hintId}"`));
    expect(described).toHaveLength(1);
    expect(described[0]).toContain('value="auto"');
    // Com outro formato escolhido, a dica continua: o catálogo segue sem saber.
    expect(render("60", UNCLASSIFIED)).toContain(UNKNOWN_FORMAT_HINT);
  });

  it.each<[string, PublicProduct | undefined]>([
    ["inferido como completo", FULL],
    ["inferido como 65%", SIXTY_FIVE],
    ["ainda não carregado", undefined],
  ])("sem dica quando o formato é %s", (_label, product) => {
    expect(autoFormatHint(product)).toBeNull();
    const html = render(undefined, product);
    expect(html).not.toContain(UNKNOWN_FORMAT_HINT);
    expect(html).not.toContain("aria-describedby");
  });

  it("aparece no cartão do teclado, antes da cor, e não no do mouse", () => {
    const itens: SceneItem[] = [
      { slot: "teclado", produto_id: SIXTY_FIVE.id, formato: "tkl" },
      { slot: "mouse", produto_id: "mouse" },
    ];
    const card = (slot: "teclado" | "mouse") =>
      renderToStaticMarkup(
        <SceneStoreProvider scene={{ ...createEmptyScene(), itens }} products={[SIXTY_FIVE]}>
          <SlotCard slot={slot} groupLabel="Teclado e mouse" productsLoading={false} />
        </SceneStoreProvider>,
      );
    const html = card("teclado");
    expect(html.indexOf("Formato do teclado")).toBeGreaterThan(-1);
    expect(html.indexOf("Formato do teclado")).toBeLessThan(html.indexOf("Cor do teclado"));
    expect(html).toContain(">Auto: 65%</label>");
    expect(checkedValues(html.slice(0, html.indexOf("Cor do teclado")))).toEqual(["tkl"]);
    expect(card("mouse")).not.toContain("Formato do teclado");
  });
});

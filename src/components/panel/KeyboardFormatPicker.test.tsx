import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { KEYBOARD_FORMATS, type KeyboardFormat } from "@/lib/models/keyboard-layouts";
import { createEmptyScene, type SceneItem } from "@/lib/scene/schema";
import { SceneStoreProvider } from "@/store/SceneStoreProvider";
import { KeyboardFormatPicker } from "./KeyboardFormatPicker";
import { SlotCard } from "./SlotCard";

function render(formato: KeyboardFormat): string {
  return renderToStaticMarkup(
    <SceneStoreProvider scene={createEmptyScene()}>
      <KeyboardFormatPicker formato={formato} />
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
  it("é um grupo chamado Formato do teclado, com os seis formatos, todos com o mesmo name", () => {
    const html = render("full");
    expect(html).toMatch(/^<fieldset[^>]*><legend[^>]*>Formato do teclado<\/legend>/);
    expect(labels(html)).toEqual(["60%", "65%", "75%", "TKL", "96%", "Completo"]);
    const tags = radios(html);
    expect(tags).toHaveLength(KEYBOARD_FORMATS.length);
    expect(tags.every((tag) => tag.includes('type="radio"'))).toBe(true);
    expect(new Set(tags.map((tag) => /name="([^"]+)"/.exec(tag)?.[1])).size).toBe(1);
  });

  it.each(KEYBOARD_FORMATS)("com o formato %s na cena, só ele fica marcado", (formato) => {
    expect(checkedValues(render(formato))).toEqual([formato]);
  });

  it("aparece no cartão do teclado, antes da cor, e não no do mouse", () => {
    const itens: SceneItem[] = [
      { slot: "teclado", formato: "tkl" },
      { slot: "mouse" },
    ];
    const card = (slot: "teclado" | "mouse") =>
      renderToStaticMarkup(
        <SceneStoreProvider scene={{ ...createEmptyScene(), itens }}>
          <SlotCard slot={slot} groupLabel="Teclado e mouse" />
        </SceneStoreProvider>,
      );
    const html = card("teclado");
    expect(html.indexOf("Formato do teclado")).toBeGreaterThan(-1);
    expect(html.indexOf("Formato do teclado")).toBeLessThan(html.indexOf("Cor do teclado"));
    expect(checkedValues(html.slice(0, html.indexOf("Cor do teclado")))).toEqual(["tkl"]);
    expect(card("mouse")).not.toContain("Formato do teclado");
  });
});

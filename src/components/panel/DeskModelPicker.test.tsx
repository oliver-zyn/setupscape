import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DESK_OPTIONS } from "@/lib/panel/desk-models";
import { DESK_MODEL_IDS } from "@/lib/scene/desks";
import { createEmptyScene } from "@/lib/scene/schema";
import { SceneStoreProvider } from "@/store/SceneStoreProvider";
import { DeskModelPicker } from "./DeskModelPicker";

function render(modelo: string): string {
  const empty = createEmptyScene();
  return renderToStaticMarkup(
    <SceneStoreProvider scene={{ ...empty, mesa: { ...empty.mesa, modelo } }}>
      <DeskModelPicker />
    </SceneStoreProvider>,
  );
}

/** Os valores dos rádios marcados, na ordem do HTML. */
function checkedValues(html: string): string[] {
  return [...html.matchAll(/<input\b[^>]*>/g)]
    .map(([tag]) => tag)
    .filter((tag) => /\schecked(=""|\s|>|\/)/.test(tag))
    .map((tag) => /value="([^"]*)"/.exec(tag)?.[1] ?? "");
}

describe("DeskModelPicker", () => {
  it("é um grupo de rádios chamado Modelo da mesa, um por mesa, todos com o mesmo name", () => {
    const html = render("desk_120");
    expect(html).toMatch(/^<fieldset[^>]*><legend[^>]*>Modelo da mesa<\/legend>/);
    const radios = [...html.matchAll(/<input\b[^>]*>/g)].map(([tag]) => tag);
    expect(radios).toHaveLength(DESK_OPTIONS.length);
    expect(radios.every((tag) => tag.includes('type="radio"'))).toBe(true);
    expect(new Set(radios.map((tag) => /name="([^"]+)"/.exec(tag)?.[1])).size).toBe(1);
    for (const option of DESK_OPTIONS) {
      expect(html).toContain(`value="${option.id}"/>${option.label}</label>`);
    }
  });

  it.each(DESK_MODEL_IDS)("com a %s na cena, só ela fica marcada", (id) => {
    expect(checkedValues(render(id))).toEqual([id]);
  });

  it.each(["desk_l_160", "desk_200"])(
    "com a mesa desconhecida %s, marca a desk_120, a mesma que a cena desenha",
    (modelo) => {
      expect(checkedValues(render(modelo))).toEqual(["desk_120"]);
    },
  );
});

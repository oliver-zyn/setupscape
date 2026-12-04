import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DESK_OPTIONS } from "@/lib/panel/desk-models";
import { DESK_MODEL_IDS } from "@/lib/scene/desks";
import type { PublicProduct } from "@/lib/catalog/api";
import { setDeskModel } from "@/lib/scene/edit";
import { createEmptyScene, type Scene } from "@/lib/scene/schema";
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

const M43: PublicProduct = {
  id: "m43",
  categoria: "monitor",
  nome: "Monitor 43",
  marca: "Marca",
  specs: {},
  modelo_3d_id: "monitor_27_flat",
  params_3d: { escala: { x: 1.59, y: 1.59 } },
};

const SECOND_HIDDEN = "O segundo monitor não cabe nesta mesa e saiu da cena.";

/** Dois 43" lado a lado: cabem na desk_160, não na desk_140. Sem o manifesto, valem as caixas, de mesma medida. */
function renderPair(scene: Scene): string {
  return renderToStaticMarkup(
    <SceneStoreProvider scene={scene} products={[M43]}>
      <DeskModelPicker />
    </SceneStoreProvider>,
  );
}

function pairOn(modelo: string): Scene {
  const empty = createEmptyScene();
  const monitor = { slot: "monitor", produto_id: "m43", orientacao: "paisagem" } as const;
  return { ...empty, mesa: { ...empty.mesa, modelo }, itens: [monitor, monitor] };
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

  it("trocar para uma mesa onde o par não cabe não é bloqueado: a região de status avisa", () => {
    const wide = renderPair(pairOn("desk_160"));
    expect(wide).toContain('<p role="status"></p>');
    const narrow = renderPair(setDeskModel(pairOn("desk_160"), "desk_140"));
    expect(checkedValues(narrow)).toEqual(["desk_140"]);
    expect(narrow).toMatch(new RegExp(`<p role="status" class="[^"]*">${SECOND_HIDDEN}</p>`));
    expect(narrow).not.toContain("disabled");
  });
});

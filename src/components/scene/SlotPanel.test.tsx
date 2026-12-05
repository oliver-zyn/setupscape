import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PublicProduct } from "@/lib/catalog/api";
import { createEmptyScene, type Scene } from "@/lib/scene/schema";
import { SLOT_GROUPS, type SlotGroupId } from "@/lib/scene/slots";
import { SceneStoreProvider } from "@/store/SceneStoreProvider";
import { SlotPanel } from "./SlotPanel";

const CHAIR: PublicProduct = {
  id: "cadeira",
  categoria: "chair",
  nome: "Corsair TC100 RELAXED Gaming Chair - Leatherette Black/Black",
  marca: "Corsair",
  specs: {},
  modelo_3d_id: null,
  params_3d: {},
};

function render(
  selectedGroup: SlotGroupId | null,
  scene: Scene = createEmptyScene(),
  products: PublicProduct[] = [],
): string {
  return renderToStaticMarkup(
    <SceneStoreProvider scene={scene} products={products}>
      <SlotPanel
        selectedGroup={selectedGroup}
        products={{ status: "ready", error: null, retry: () => {} }}
        pickerHost={null}
      />
    </SceneStoreProvider>,
  );
}

/** As linhas da lista "Peças", na ordem: zona, estado do ponto e se está aberta. */
function rows(html: string): { zone: string; state: string; pressed: string }[] {
  return [
    ...html.matchAll(
      /<button\b[^>]*data-accent="([a-z]+)"[^>]*data-estado="([a-z]+)"[^>]*aria-pressed="(true|false)"/g,
    ),
  ].map(([, zone, state, pressed]) => ({ zone: zone ?? "", state: state ?? "", pressed: pressed ?? "" }));
}

/** O texto da descrição ligada à linha do grupo (fora do botão). */
function description(html: string, label: string): string {
  const button = new RegExp(`<button\\b[^>]*aria-describedby="([^"]+)"[^>]*>(?:(?!</button>).)*>${label}</span>`).exec(
    html,
  );
  const id = button?.[1] ?? "";
  return new RegExp(`<span id="${id}" hidden="">([^<]*)</span>`).exec(html)?.[1] ?? "";
}

describe("SlotPanel", () => {
  it("lista os grupos na ordem, cada um na zona dele, vazios e nenhum aberto", () => {
    const html = render(null);
    expect(rows(html)).toEqual(
      SLOT_GROUPS.map((group) => ({ zone: group.id, state: "vazio", pressed: "false" })),
    );
    expect(html).toMatch(/<ul\b[^>]*aria-labelledby="[^"]+"/);
    expect(html).not.toContain("Fechar grupo");
    expect(html).toContain("Nenhuma peça ainda. Escolha um grupo para começar.");
    expect(description(html, "Cadeira")).toBe("Nenhuma peça escolhida.");
  });

  it.each(SLOT_GROUPS.map((group) => group.id))("com %s aberto, só a linha dele fica pressionada", (id) => {
    const html = render(id);
    expect(rows(html).map((row) => row.pressed)).toEqual(
      SLOT_GROUPS.map((group) => String(group.id === id)),
    );
    expect(html).toContain("Fechar grupo");
  });

  it("a linha com peça mostra o ponto cheio e o nome curto embaixo; o nome do botão continua o rótulo", () => {
    const scene: Scene = { ...createEmptyScene(), itens: [{ slot: "cadeira", produto_id: "cadeira" }] };
    const html = render(null, scene, [CHAIR]);
    expect(rows(html).find((row) => row.zone === "cadeira")?.state).toBe("escolhido");
    expect(html).toMatch(/<span class="[^"]*">Cadeira<\/span><span class="[^"]*" aria-hidden="true">Corsair TC100 RELAXED<\/span>/);
    expect(description(html, "Cadeira")).toBe("Corsair TC100 RELAXED.");
    expect(html).toContain("Abra um grupo para trocar as peças ou mudar a cor.");
  });

  it("peça que o catálogo não tem mais vira o triângulo de aviso, com o motivo na descrição", () => {
    const scene: Scene = { ...createEmptyScene(), itens: [{ slot: "cadeira", produto_id: "sumiu" }] };
    const html = render(null, scene);
    expect(rows(html).find((row) => row.zone === "cadeira")?.state).toBe("aviso");
    expect(description(html, "Cadeira")).toBe("Aviso: Peça fora do catálogo.");
  });
});

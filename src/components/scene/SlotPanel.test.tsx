import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createEmptyScene, type Scene } from "@/lib/scene/schema";
import { SLOT_GROUPS, type SlotGroupId } from "@/lib/scene/slots";
import { SceneStoreProvider } from "@/store/SceneStoreProvider";
import { SlotPanel } from "./SlotPanel";

function render(selectedGroup: SlotGroupId | null, scene: Scene = createEmptyScene()): string {
  return renderToStaticMarkup(
    <SceneStoreProvider scene={scene}>
      <SlotPanel selectedGroup={selectedGroup} />
    </SceneStoreProvider>,
  );
}

/** As linhas da lista "Peças", na ordem: zona, estado do ponto e se está aberta. */
function rows(html: string): { zone: string; state: string; pressed: string }[] {
  return [
    ...html.matchAll(
      /<button\b[^>]*data-accent="([a-z]+)"[^>]*data-estado="([a-z]+)"[^>]*aria-expanded="(true|false)"/g,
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

  it("a linha com peça mostra o ponto cheio e a descrição embaixo; o nome do botão continua o rótulo", () => {
    const scene: Scene = { ...createEmptyScene(), itens: [{ slot: "cadeira", tipo: "ergonomica", cor: "#f1f1f1" }] };
    const html = render(null, scene);
    expect(rows(html).find((row) => row.zone === "cadeira")?.state).toBe("escolhido");
    expect(html).toMatch(/<span class="[^"]*">Cadeira<\/span><span class="[^"]*" aria-hidden="true">Cadeira ergonômica branca<\/span>/);
    expect(description(html, "Cadeira")).toBe("Cadeira ergonômica branca.");
    expect(html).toContain("Abra um grupo para mudar o formato, o tamanho ou a cor das peças.");
  });

  it("o segundo monitor que não cabe vira o triângulo de aviso, com o motivo na descrição", () => {
    const monitor = { slot: "monitor", formato: "superwide_curvo", tamanho: 49, orientacao: "paisagem" } as const;
    const scene: Scene = { ...createEmptyScene(), itens: [monitor, monitor] };
    const html = render(null, scene);
    expect(rows(html).find((row) => row.zone === "monitor")?.state).toBe("aviso");
    expect(description(html, "Monitor")).toBe(
      "Monitor superwide curvo de 49&quot; preto, 49 polegadas. Aviso: O segundo monitor não cabe nesta mesa e não aparece na cena.",
    );
  });
});

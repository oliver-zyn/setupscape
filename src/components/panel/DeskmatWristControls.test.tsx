import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createEmptyScene, type Scene } from "@/lib/scene/schema";
import { SceneStoreProvider } from "@/store/SceneStoreProvider";
import { DeskmatPatternPicker } from "./DeskmatPatternPicker";
import { WRIST_REST_BLOCKED_REASONS, WristRestControls } from "./WristRestControls";

function render(scene: Scene, node: React.ReactNode): string {
  return renderToStaticMarkup(
    <SceneStoreProvider scene={scene}>
      {node}
    </SceneStoreProvider>,
  );
}

function radios(html: string): { label: string; checked: boolean }[] {
  return [...html.matchAll(/<label[^>]*><input type="radio"([^>]*)\/><canvas[^>]*><\/canvas>([^<]*)<\/label>/g)].map(
    ([, attributes, label]) => ({ label: label!, checked: attributes!.includes("checked") }),
  );
}

describe("DeskmatPatternPicker", () => {
  const mat = { slot: "tapete", tamanho: "90x40" } as const;
  const scene: Scene = { ...createEmptyScene(), itens: [mat] };

  it("é o grupo Desenho (do tapete, para o leitor de tela) com Liso, Lua e estrelas e Geométrico", () => {
    const html = render(scene, <DeskmatPatternPicker value={undefined} item={mat} />);
    expect(html).toMatch(/<legend[^>]*>Desenho<span class="visually-hidden"> do tapete<\/span><\/legend>/);
    expect(radios(html)).toEqual([
      { label: "Liso", checked: true },
      { label: "Lua e estrelas", checked: false },
      { label: "Geométrico", checked: false },
    ]);
  });

  it("marca o desenho da cena e desenha as miniaturas na proporção do tapete", () => {
    const html = render(scene, <DeskmatPatternPicker value="geometrico" item={{ ...mat, cor: "#7b2cbf" }} />);
    expect(radios(html).find((radio) => radio.checked)?.label).toBe("Geométrico");
    expect(html).toContain('width="128" height="57" aria-hidden="true"');
  });
});

describe("WristRestControls", () => {
  const withKeyboard = (apoio?: { cor?: string }): Scene => ({
    ...createEmptyScene(),
    itens: [{ slot: "teclado", formato: "full", ...(apoio ? { apoio_pulso: apoio } : {}) }],
  });

  it("desligado: o interruptor Apoio de pulso, sem a cor", () => {
    const html = render(withKeyboard(), <WristRestControls />);
    expect(html).toMatch(/<input type="checkbox" role="switch"\/>.*Apoio de pulso/);
    expect(html).not.toContain("Cor do apoio de pulso");
    expect(html).not.toContain("aria-disabled");
  });

  it("ligado: o interruptor marcado e a Cor do apoio de pulso", () => {
    const html = render(withKeyboard({ cor: "#7b2cbf" }), <WristRestControls />);
    expect(html).toMatch(/<input type="checkbox" role="switch" checked=""\/>/);
    expect(html).toContain("Cor do apoio de pulso");
  });

  it("sem teclado na cena: bloqueado, com o motivo ligado ao interruptor", () => {
    const html = render(createEmptyScene(), <WristRestControls />);
    const describedBy = /aria-disabled="true" aria-describedby="([^"]+)"/.exec(html)?.[1];
    expect(describedBy).toBeTruthy();
    expect(html).toContain(`id="${describedBy}"`);
    expect(html).toContain(WRIST_REST_BLOCKED_REASONS.sem_teclado);
  });

  it("ligado e cabendo: a região de status fica vazia", () => {
    const html = render(withKeyboard({}), <WristRestControls />);
    expect(html).not.toContain("aria-disabled");
    expect(html).toContain('<p role="status"></p>');
  });
});

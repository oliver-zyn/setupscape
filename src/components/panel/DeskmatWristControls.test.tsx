import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PublicProduct } from "@/lib/catalog/api";
import { createEmptyScene, type Scene } from "@/lib/scene/schema";
import { SceneStoreProvider } from "@/store/SceneStoreProvider";
import { DeskmatPatternPicker } from "./DeskmatPatternPicker";
import { WRIST_REST_BLOCKED_REASONS, WristRestControls } from "./WristRestControls";

const KEYBOARD: PublicProduct = {
  id: "teclado-a",
  categoria: "keyboard",
  nome: "Teclado",
  marca: "Genérica",
  specs: {},
  modelo_3d_id: "keyboard_full",
  params_3d: {},
};

function render(scene: Scene, node: React.ReactNode, products: PublicProduct[] = [KEYBOARD]): string {
  return renderToStaticMarkup(
    <SceneStoreProvider scene={scene} products={products}>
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
  const scene: Scene = { ...createEmptyScene(), itens: [{ slot: "tapete", produto_id: "desk-mat-90x40-preto" }] };

  it("é o grupo Desenho (do tapete, para o leitor de tela) com Liso, Lua e estrelas e Geométrico", () => {
    const html = render(scene, <DeskmatPatternPicker value={undefined} color={undefined} product={undefined} />);
    expect(html).toMatch(/<legend[^>]*>Desenho<span class="visually-hidden"> do tapete<\/span><\/legend>/);
    expect(radios(html)).toEqual([
      { label: "Liso", checked: true },
      { label: "Lua e estrelas", checked: false },
      { label: "Geométrico", checked: false },
    ]);
  });

  it("marca o desenho da cena e desenha as miniaturas na proporção do tapete", () => {
    const html = render(scene, <DeskmatPatternPicker value="geometrico" color="#7b2cbf" product={undefined} />);
    expect(radios(html).find((radio) => radio.checked)?.label).toBe("Geométrico");
    expect(html).toContain('width="128" height="57" aria-hidden="true"');
  });
});

describe("WristRestControls", () => {
  const withKeyboard = (apoio?: { cor?: string }): Scene => ({
    ...createEmptyScene(),
    itens: [{ slot: "teclado", produto_id: KEYBOARD.id, ...(apoio ? { apoio_pulso: apoio } : {}) }],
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

  it("sem o teclado carregado: bloqueado, com o motivo ligado ao interruptor", () => {
    const html = render(withKeyboard(), <WristRestControls />, []);
    const describedBy = /aria-disabled="true" aria-describedby="([^"]+)"/.exec(html)?.[1];
    expect(describedBy).toBeTruthy();
    expect(html).toContain(`id="${describedBy}"`);
    expect(html).toContain(WRIST_REST_BLOCKED_REASONS.sem_teclado);
  });

  it("ligado e sem lugar: continua ligado (dá para tirar) e o aviso diz que não aparece", () => {
    const html = render(withKeyboard({}), <WristRestControls />, []);
    expect(html).not.toContain("aria-disabled");
    expect(html).toContain(`O apoio de pulso não aparece. ${WRIST_REST_BLOCKED_REASONS.sem_teclado}`);
  });
});

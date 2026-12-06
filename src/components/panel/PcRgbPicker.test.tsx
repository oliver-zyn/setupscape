import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_PC_RGB_COLOR, DEFAULT_ROOM_LIGHT_COLOR } from "@/lib/panel/colors";
import { LIGHTING_PRESETS } from "@/lib/scene/lighting";
import { createEmptyScene, type PcRgb, type Scene } from "@/lib/scene/schema";
import { SceneStoreProvider } from "@/store/SceneStoreProvider";
import { PcRgbPicker } from "./PcRgbPicker";

function render(rgb: PcRgb | undefined, ambiente?: Scene["ambiente"]): string {
  const scene: Scene = {
    ...createEmptyScene(),
    ...(ambiente ? { ambiente } : {}),
    itens: [{ slot: "pc", produto_id: "gabinete", config: rgb === undefined ? {} : { rgb } }],
  };
  return renderToStaticMarkup(
    <SceneStoreProvider scene={scene}>
      <PcRgbPicker rgb={rgb} />
    </SceneStoreProvider>,
  );
}

/** Os nomes dos botões marcados (texto ou `aria-label`), na ordem do HTML. */
function pressed(html: string): string[] {
  return [...html.matchAll(/<button\b([^>]*)>([^<]*)<\/button>/g)]
    .filter(([, attributes]) => attributes!.includes('aria-pressed="true"'))
    .map(([, attributes, text]) => /aria-label="([^"]*)"/.exec(attributes!)?.[1] ?? text!);
}

function colorInputValue(html: string): string | undefined {
  return /<input\b[^>]*type="color"[^>]*value="([^"]*)"/.exec(html)?.[1];
}

describe("PcRgbPicker", () => {
  it("é o grupo Cor do RGB, com Padrão, Seguir a luz do quarto e a paleta da luz do quarto", () => {
    const html = render(undefined);
    expect(html).toMatch(/^<fieldset[^>]*><legend[^>]*>Cor do RGB<\/legend>/);
    expect(html).toContain(">Padrão</button>");
    expect(html).toContain(">Seguir a luz do quarto</button>");
    expect(html).toContain('aria-label="Vermelho"');
  });

  it("sem escolha, só o Padrão marcado e a cor livre no azul padrão (o mesmo da luz da cena)", () => {
    const html = render(undefined);
    expect(pressed(html)).toEqual(["Padrão"]);
    expect(colorInputValue(html)).toBe(DEFAULT_PC_RGB_COLOR);
    expect(LIGHTING_PRESETS.night.emissive.rgb.color).toBe(DEFAULT_PC_RGB_COLOR);
  });

  it("uma cor da paleta marca só ela", () => {
    expect(pressed(render("#ff3d3d"))).toEqual(["Vermelho"]);
  });

  it("seguindo a luz do quarto, só essa escolha marcada, mesmo com a cor do quarto na paleta", () => {
    const html = render("ambiente", { cor: "#ff3d3d", intensidade: 1 });
    expect(pressed(html)).toEqual(["Seguir a luz do quarto"]);
    expect(colorInputValue(html)).toBe("#ff3d3d");
    expect(colorInputValue(render("ambiente"))).toBe(DEFAULT_ROOM_LIGHT_COLOR);
  });

  it("uma cor livre não marca nenhum botão", () => {
    const html = render("#123456");
    expect(pressed(html)).toEqual([]);
    expect(colorInputValue(html)).toBe("#123456");
  });
});

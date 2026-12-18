import type { Scene } from "@/lib/scene/schema";

/** Quantas cores a amostra do modelo mostra. */
const SWATCH_SIZE = 4;

const HEX = /^#[0-9a-f]{6}$/;

/** Amostra de cores tirada da própria cena: parede, luz do quarto, mesa e o primeiro destaque com cor, sem repetir. */
export function presetSwatch(scene: Scene): string[] {
  const pc = scene.itens.find((item) => item.slot === "pc");
  const chair = scene.itens.find((item) => item.slot === "cadeira");
  const accent = [
    pc?.rgb,
    scene.fitas?.cor,
    scene.prateleira?.cor_painel,
    scene.barra_luz?.cor,
    chair?.cor,
    scene.itens.find((item) => item.slot === "tapete")?.cor,
  ];
  const colors = [scene.quarto.cor_parede, scene.ambiente?.cor, scene.mesa.cor, ...accent];
  const unique = [...new Set(colors.filter((color): color is string => color !== undefined && HEX.test(color)))];
  return unique.slice(0, SWATCH_SIZE);
}

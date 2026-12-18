import { describe, expect, it } from "vitest";
import { buildPartsList } from "@/lib/parts/parts-list";
import { createEmptyScene, parseScene, type Scene } from "@/lib/scene/schema";
import { cardParts, MAX_CARD_PARTS } from "./card-parts";

function sceneWith(itens: unknown[]): Scene {
  const result = parseScene({ ...createEmptyScene(), itens });
  if (!result.ok) throw new Error(result.error);
  return result.scene;
}

const MONITOR_27 = { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" };

const FULL = sceneWith([
  { slot: "extra", tipo: "planta" },
  { slot: "cadeira", tipo: "gamer" },
  { slot: "mouse" },
  { slot: "teclado", formato: "65" },
  MONITOR_27,
  MONITOR_27,
  { slot: "pc", tamanho: "medio", estilo: "vidro", placa_de_video: { ventoinhas: 3 } },
  { slot: "extra", tipo: "headset" },
]);

const labels = (parts: { label: string }[]) => parts.map((part) => part.label);

describe("cardParts", () => {
  it("destaca gabinete, placa de vídeo, monitor, teclado e mouse, na ordem da lista de peças, pelas opções", () => {
    const [gabinete, ...rest] = cardParts(FULL);
    expect(gabinete).toMatchObject({ label: "Gabinete", group: "pc" });
    expect(rest).toEqual([
      { label: "Placa de vídeo", group: "pc", name: "Placa de vídeo preta com 3 ventoinhas" },
      { label: "Monitor", group: "monitor", name: '2× Monitor plano de 27" preto' },
      { label: "Teclado", group: "perifericos", name: "Teclado 65% preto" },
      { label: "Mouse", group: "perifericos", name: "Mouse preto" },
    ]);
    expect(MAX_CARD_PARTS).toBe(5);
  });

  it("quando o limite deixa, mostra tudo na ordem da lista de peças: gabinete primeiro", () => {
    const expected = [
      "Gabinete",
      "Placa de vídeo",
      "Placa-mãe",
      "Cooler",
      "Memória",
      "Ventoinhas",
      "Fonte",
      "Monitor",
      "Teclado",
      "Mouse",
      "Cadeira",
      "Planta",
      "Headset",
    ];
    expect(labels(cardParts(FULL, 20))).toEqual(expected);
    const listed = buildPartsList(FULL).flatMap((group) => group.lines.map((line) => line.categoryLabel));
    expect(listed).toEqual(expected);
  });

  it("os nomes do card são os da lista de peças", () => {
    const listed = buildPartsList(FULL).flatMap((group) =>
      group.lines.map((line) => (line.quantity > 1 ? `${line.quantity}× ${line.name}` : line.name)),
    );
    expect(cardParts(FULL, 20).map((part) => part.name)).toEqual(listed);
  });

  it("com menos espaço, entram as de maior destaque, ainda na ordem da lista", () => {
    expect(labels(cardParts(FULL, 3))).toEqual(["Gabinete", "Placa de vídeo", "Monitor"]);
    // O gabinete e o monitor antes do mouse.
    expect(labels(cardParts(FULL, 4))).toEqual(["Gabinete", "Placa de vídeo", "Monitor", "Teclado"]);
    expect(labels(cardParts(FULL, 8))).toEqual([
      "Gabinete",
      "Placa de vídeo",
      "Cooler",
      "Monitor",
      "Teclado",
      "Mouse",
      "Cadeira",
      "Planta",
    ]);
  });

  it("completa com as próximas peças quando faltam as principais", () => {
    const scene = sceneWith([
      { slot: "cadeira", tipo: "ergonomica" },
      { slot: "pc", tamanho: "compacto" },
      { slot: "extra", tipo: "planta" },
    ]);
    // O cooler antes dos extras; as outras peças de dentro só depois deles.
    expect(labels(cardParts(scene))).toEqual(["Gabinete", "Placa-mãe", "Cooler", "Cadeira", "Planta"]);
    expect(labels(cardParts(scene, 4))).toEqual(["Gabinete", "Cooler", "Cadeira", "Planta"]);
  });

  it("devolve lista vazia para cena vazia ou limite zero", () => {
    expect(cardParts(createEmptyScene())).toEqual([]);
    expect(cardParts(FULL, 0)).toEqual([]);
    expect(cardParts(FULL, -1)).toEqual([]);
  });
});

describe("cardParts: casos de borda", () => {
  it("cena só com extras: os extras na ordem da cena, cada um com sua categoria", () => {
    const scene = sceneWith([
      { slot: "extra", tipo: "headset" },
      { slot: "extra", tipo: "planta" },
    ]);
    expect(cardParts(scene)).toEqual([
      { label: "Headset", group: "extras", name: "Headset preto" },
      { label: "Planta", group: "extras", name: "Planta pequena em vaso branco" },
    ]);
  });

  it("um monitor sai sem prefixo; dois iguais saem com 2×; dois diferentes, em duas linhas", () => {
    const ultrawide = { slot: "monitor", formato: "ultrawide_curvo", tamanho: 34, orientacao: "paisagem" };
    expect(cardParts(sceneWith([MONITOR_27]))).toEqual([
      { label: "Monitor", group: "monitor", name: 'Monitor plano de 27" preto' },
    ]);
    expect(cardParts(sceneWith([MONITOR_27, MONITOR_27]))).toEqual([
      { label: "Monitor", group: "monitor", name: '2× Monitor plano de 27" preto' },
    ]);
    expect(cardParts(sceneWith([ultrawide, MONITOR_27]))).toEqual([
      { label: "Monitor", group: "monitor", name: 'Monitor ultrawide curvo de 34" preto' },
      { label: "Monitor", group: "monitor", name: 'Monitor plano de 27" preto' },
    ]);
  });

  it("o segundo monitor à esquerda conta igual ao da direita", () => {
    const left = { ...MONITOR_27, lado: "esquerda" };
    expect(cardParts(sceneWith([MONITOR_27, left]))).toEqual(cardParts(sceneWith([MONITOR_27, MONITOR_27])));
  });

  it("o segundo monitor que não cabe na mesa fica de fora, sem 2×", () => {
    const superwide = { slot: "monitor", formato: "superwide_curvo", tamanho: 49, orientacao: "paisagem" };
    expect(cardParts(sceneWith([superwide, superwide]))).toEqual([
      { label: "Monitor", group: "monitor", name: 'Monitor superwide curvo de 49" preto' },
    ]);
  });

  it("PC sem placa de vídeo mostra o gabinete e as peças de dentro, com a quantidade", () => {
    const scene = sceneWith([{ slot: "pc", tamanho: "grande", cor: "#f1f1f1" }]);
    const parts = cardParts(scene);
    expect(parts[0]).toEqual({ label: "Gabinete", group: "pc", name: "Gabinete torre grande branco" });
    expect(parts.map((part) => part.name)).toContain("2× Pente de memória preto com RGB");
    expect(parts.every((part) => part.group === "pc")).toBe(true);
  });

  it("com mais de 5 candidatas, fica com as 5 de maior destaque, na ordem da lista completa", () => {
    const parts = cardParts(FULL);
    expect(parts).toHaveLength(5);
    const all = cardParts(FULL, 20);
    const positions = parts.map((part) => all.findIndex((other) => other.label === part.label));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it("um limite menor fica com as de maior destaque", () => {
    expect(labels(cardParts(FULL, 2))).toEqual(["Gabinete", "Placa de vídeo"]);
    expect(labels(cardParts(FULL, 1))).toEqual(["Placa de vídeo"]);
  });

  it("a ordem não depende da ordem dos itens na cena (fora a dos extras)", () => {
    const reversed = sceneWith([...FULL.itens].reverse());
    expect(cardParts(reversed, 20).slice(0, 6)).toEqual(cardParts(FULL, 20).slice(0, 6));
  });

  it("não altera a cena recebida", () => {
    const before = structuredClone(FULL);
    cardParts(FULL, 20);
    expect(FULL).toEqual(before);
  });

  it('limpa o nome antes do "2×" e pula a peça cujo nome some', () => {
    const sumir = (name: string) => (name.startsWith("Monitor") ? "" : name.toUpperCase());
    expect(labels(cardParts(FULL, 3, sumir))).toEqual(["Gabinete", "Placa de vídeo", "Teclado"]);
    const scene = sceneWith([MONITOR_27, MONITOR_27]);
    expect(cardParts(scene, 5, (name) => name.toUpperCase())).toEqual([
      { label: "Monitor", group: "monitor", name: '2× MONITOR PLANO DE 27" PRETO' },
    ]);
    expect(cardParts(scene, 5, () => "")).toEqual([]);
  });
});

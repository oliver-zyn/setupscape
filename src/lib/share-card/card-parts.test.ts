import { describe, expect, it } from "vitest";
import type { PublicProduct } from "@/lib/catalog/api";
import type { CategoryId } from "@/lib/catalog/categories";
import { buildPartsList } from "@/lib/parts/parts-list";
import { createEmptyScene, parseScene, type Scene } from "@/lib/scene/schema";
import { cardParts, MAX_CARD_PARTS } from "./card-parts";

/** Sem marca nem nome dados, a peça se chama "Marca <id>-1" (o nome curto é igual). */
function product(
  id: string,
  categoria: CategoryId,
  nome = `Marca ${id}-1`,
  marca = "Marca",
  specs: PublicProduct["specs"] = {},
): PublicProduct {
  return { id, categoria, nome, marca, specs, modelo_3d_id: null, params_3d: {} };
}

const CATALOG = [
  product("gabinete", "pc_case"),
  product("cpu", "cpu", "AMD Ryzen 7 7800X3D", "AMD"),
  product("gpu", "gpu", "  ASUS TUF Gaming GeForce RTX 4070 12GB GDDR6X OC Edition  ", "ASUS", {
    chipset: "GeForce RTX 4070",
  }),
  product("ram", "ram"),
  product("ssd", "storage"),
  product("hd", "storage"),
  product("fonte", "psu"),
  product("monitor", "monitor", "LG UltraGear 27GP850-B", "LG"),
  product("teclado", "keyboard"),
  product("mouse", "mouse"),
  product("cadeira", "chair"),
  product("planta", "plant"),
  product("headset", "headset"),
];
const BY_ID = new Map(CATALOG.map((item) => [item.id, item]));
const lookup = (id: string) => BY_ID.get(id);

function sceneWith(itens: unknown[]): Scene {
  const result = parseScene({ ...createEmptyScene(), itens });
  if (!result.ok) throw new Error(result.error);
  return result.scene;
}

const FULL = sceneWith([
  { slot: "extra", produto_id: "planta" },
  { slot: "cadeira", produto_id: "cadeira" },
  { slot: "mouse", produto_id: "mouse" },
  { slot: "teclado", produto_id: "teclado" },
  { slot: "monitor", produto_id: "monitor", orientacao: "paisagem" }, { slot: "monitor", produto_id: "monitor", orientacao: "paisagem" },
  {
    slot: "pc",
    produto_id: "gabinete",
    config: {
      cpu: "cpu",
      gpu: "gpu",
      ram: "ram",
      armazenamento: ["ssd", "hd", "ssd"],
      fonte: "fonte",
    },
  },
  { slot: "extra", produto_id: "headset" },
]);

const labels = (parts: { label: string }[]) => parts.map((part) => part.label);

describe("cardParts", () => {
  it("destaca placa de vídeo, processador, monitor, teclado e mouse, na ordem da lista de peças", () => {
    expect(cardParts(FULL, lookup)).toEqual([
      { label: "Processador", group: "pc", name: "AMD Ryzen 7 7800X3D" },
      // Só o nome curto: marca + série + chip, sem memória nem "OC Edition".
      { label: "Placa de vídeo", group: "pc", name: "ASUS TUF Gaming RTX 4070" },
      { label: "Monitor", group: "monitor", name: "2× LG UltraGear 27GP850-B" },
      { label: "Teclado", group: "perifericos", name: "Marca teclado-1" },
      { label: "Mouse", group: "perifericos", name: "Marca mouse-1" },
    ]);
    expect(MAX_CARD_PARTS).toBe(5);
  });

  it("quando o limite deixa, mostra tudo na ordem da lista de peças: gabinete primeiro", () => {
    const expected = [
      "Gabinete",
      "Processador",
      "Placa de vídeo",
      "Memória RAM",
      "Armazenamento",
      "Armazenamento",
      "Fonte",
      "Monitor",
      "Teclado",
      "Mouse",
      "Cadeira",
      "Planta",
      "Headset",
    ];
    expect(labels(cardParts(FULL, lookup, 20))).toEqual(expected);
    const listed = buildPartsList(FULL, lookup).flatMap((group) =>
      group.lines.map((line) => line.categoryLabel),
    );
    expect(listed).toEqual(expected);
  });

  it("com menos espaço, entram as de maior destaque, ainda na ordem da lista", () => {
    expect(labels(cardParts(FULL, lookup, 3))).toEqual(["Processador", "Placa de vídeo", "Monitor"]);
    expect(labels(cardParts(FULL, lookup, 7))).toEqual([
      "Gabinete",
      "Processador",
      "Placa de vídeo",
      "Monitor",
      "Teclado",
      "Mouse",
      "Cadeira",
    ]);
  });

  it("junta o mesmo armazenamento repetido com a quantidade", () => {
    const names = cardParts(FULL, lookup, 20).map((part) => part.name);
    expect(names).toContain("2× Marca ssd-1");
    expect(names).toContain("Marca hd-1");
  });

  it("completa com as próximas peças quando faltam as principais", () => {
    const scene = sceneWith([
      { slot: "cadeira", produto_id: "cadeira" },
      { slot: "pc", produto_id: "gabinete", config: { ram: "ram" } },
      { slot: "extra", produto_id: "planta" },
    ]);
    expect(labels(cardParts(scene, lookup))).toEqual(["Gabinete", "Memória RAM", "Cadeira", "Planta"]);
  });

  it("pula peça que o catálogo não tem e põe a próxima no lugar", () => {
    const scene = sceneWith([
      { slot: "pc", produto_id: "gabinete", config: { gpu: "gpu-que-saiu", cpu: "cpu" } },
      { slot: "teclado", produto_id: "teclado" },
    ]);
    expect(labels(cardParts(scene, lookup))).toEqual(["Gabinete", "Processador", "Teclado"]);
  });

  it("devolve lista vazia para cena vazia ou limite zero", () => {
    expect(cardParts(createEmptyScene(), lookup)).toEqual([]);
    expect(cardParts(FULL, lookup, 0)).toEqual([]);
    expect(cardParts(FULL, lookup, -1)).toEqual([]);
  });

  it("usa o rótulo da categoria da peça, mesmo fora do lugar esperado", () => {
    const scene = sceneWith([{ slot: "pc", produto_id: "gabinete", config: { gpu: "cpu" } }]);
    expect(cardParts(scene, lookup)[1]).toEqual({ label: "Processador", group: "pc", name: "AMD Ryzen 7 7800X3D" });
  });
});

describe("cardParts: casos de borda", () => {
  it("cena só com extras: os extras na ordem da cena, cada um com sua categoria", () => {
    const scene = sceneWith([
      { slot: "extra", produto_id: "headset" },
      { slot: "extra", produto_id: "planta" },
    ]);
    expect(cardParts(scene, lookup)).toEqual([
      { label: "Headset", group: "extras", name: "Marca headset-1" },
      { label: "Planta", group: "extras", name: "Marca planta-1" },
    ]);
  });

  it("extras que o catálogo não tem não deixam linha vazia", () => {
    const scene = sceneWith([
      { slot: "extra", produto_id: "poster-que-saiu" },
      { slot: "extra", produto_id: "planta" },
    ]);
    expect(cardParts(scene, lookup)).toEqual([{ label: "Planta", group: "extras", name: "Marca planta-1" }]);
  });

  it("um monitor sai sem prefixo; dois saem com 2×", () => {
    const one = sceneWith([{ slot: "monitor", produto_id: "monitor", orientacao: "paisagem" }]);
    const two = sceneWith([{ slot: "monitor", produto_id: "monitor", orientacao: "paisagem" }, { slot: "monitor", produto_id: "monitor", orientacao: "paisagem" }]);
    expect(cardParts(one, lookup)).toEqual([{ label: "Monitor", group: "monitor", name: "LG UltraGear 27GP850-B" }]);
    expect(cardParts(two, lookup)).toEqual([{ label: "Monitor", group: "monitor", name: "2× LG UltraGear 27GP850-B" }]);
  });

  it("dois monitores fora do catálogo saem da lista e o 2× não vai para outra peça", () => {
    const scene = sceneWith([
      { slot: "monitor", produto_id: "monitor-que-saiu", orientacao: "paisagem" }, { slot: "monitor", produto_id: "monitor-que-saiu", orientacao: "paisagem" },
      { slot: "teclado", produto_id: "teclado" },
    ]);
    expect(cardParts(scene, lookup)).toEqual([{ label: "Teclado", group: "perifericos", name: "Marca teclado-1" }]);
  });

  it("todas as peças fora do catálogo: lista vazia", () => {
    const scene = sceneWith([
      { slot: "pc", produto_id: "x1", config: { gpu: "x2", cpu: "x3", armazenamento: ["x4", "x4"] } },
      { slot: "monitor", produto_id: "x5", orientacao: "paisagem" }, { slot: "monitor", produto_id: "x5", orientacao: "paisagem" },
      { slot: "extra", produto_id: "x6" },
    ]);
    expect(cardParts(scene, lookup)).toEqual([]);
  });

  it("PC sem configuração mostra só o gabinete", () => {
    const scene = sceneWith([{ slot: "pc", produto_id: "gabinete" }]);
    expect(cardParts(scene, lookup)).toEqual([{ label: "Gabinete", group: "pc", name: "Marca gabinete-1" }]);
  });

  it("com mais de 5 candidatas, fica com as 5 de maior destaque, na ordem da lista completa", () => {
    const parts = cardParts(FULL, lookup);
    expect(parts).toHaveLength(5);
    const all = cardParts(FULL, lookup, 20);
    const positions = parts.map((part) => all.findIndex((other) => other.label === part.label));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it("um limite menor fica com as de maior destaque", () => {
    expect(labels(cardParts(FULL, lookup, 2))).toEqual(["Processador", "Placa de vídeo"]);
    expect(labels(cardParts(FULL, lookup, 1))).toEqual(["Placa de vídeo"]);
  });

  it("a ordem não depende da ordem dos itens na cena", () => {
    const reversed = sceneWith([...FULL.itens].reverse());
    expect(cardParts(reversed, lookup, 20).slice(0, 11)).toEqual(cardParts(FULL, lookup, 20).slice(0, 11));
  });

  it("não altera a cena recebida", () => {
    const before = structuredClone(FULL);
    cardParts(FULL, lookup, 20);
    expect(FULL).toEqual(before);
  });

  it("limpa o nome antes do \"2×\" e pula a peça cujo nome some", () => {
    const sumir = (name: string) => (name.startsWith("LG") ? "" : name.toUpperCase());
    expect(labels(cardParts(FULL, lookup, 3, sumir))).toEqual(["Processador", "Placa de vídeo", "Teclado"]);
    const scene = sceneWith([{ slot: "monitor", produto_id: "monitor", orientacao: "paisagem" }, { slot: "monitor", produto_id: "monitor", orientacao: "paisagem" }]);
    expect(cardParts(scene, lookup, 5, (name) => name.toUpperCase())).toEqual([
      { label: "Monitor", group: "monitor", name: "2× LG ULTRAGEAR 27GP850-B" },
    ]);
    expect(cardParts(scene, lookup, 5, () => "")).toEqual([]);
  });
});

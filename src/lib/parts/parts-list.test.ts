import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { toPublicProduct, type PublicProduct } from "@/lib/catalog/api";
import { IMPORTED_CATEGORY_IDS, type CategoryId } from "@/lib/catalog/categories";
import { CATALOG_DIR, MANUAL_FILE, importedFileName } from "@/lib/catalog/files";
import { CatalogFileSchema } from "@/lib/catalog/product";
import { createEmptyScene, parseScene, type Scene } from "@/lib/scene/schema";
import {
  buildPartsList,
  partsListAsText,
  type PartsGroup,
  type PartsLine,
  type ReadyPartsLine,
} from "./parts-list";

function product(
  id: string,
  categoria: CategoryId,
  specs: PublicProduct["specs"] = {},
  nome = `Peça ${id}`,
): PublicProduct {
  return { id, categoria, nome, marca: `Marca ${id}`, specs, modelo_3d_id: null, params_3d: {} };
}

const CATALOG: readonly PublicProduct[] = [
  product("gabinete", "pc_case", { formato: "ATX Mid Tower", painel_lateral: "Tempered Glass" }),
  product("cpu", "cpu", {
    nucleos: 8,
    threads: 16,
    clock_base_ghz: 4.2,
    clock_boost_ghz: 5.1,
    socket: "AM5",
  }),
  product("gpu", "gpu", { chipset: "GeForce RTX 4070", memoria_gb: 12, tipo_memoria: "GDDR6X" }),
  product("ram", "ram", {
    tipo: "DDR5",
    capacidade_gb: 32,
    modulos: "2 x 16 GB",
    velocidade_mts: 6000,
    latencia_cas: 30,
  }),
  product("ssd", "storage", { capacidade_gb: 1024, tipo: "SSD NVMe", interface: "M.2 PCIe 4.0 x4" }),
  product("ssd-pequeno", "storage", { capacidade_gb: 512 }),
  product("fonte", "psu", { potencia_w: 750, eficiencia: "80+ Gold", modular: "semi" }),
  product("monitor", "monitor", { tamanho_pol: 27, resolucao: "2560x1440", taxa_hz: 165 }),
  product("teclado", "keyboard", { formato: "TKL", switch: "Tactile", conexao: ["Wired USB-C"] }),
  product("mouse", "mouse", { conexao: ["Wireless 2.4GHz", "Wired"], dpi_max: 26000, peso_g: 63 }),
  product("cadeira", "chair"),
  product("headset", "headset", { conexao: ["Bluetooth"], microfone: true }),
  product("planta", "plant", { porte: "pequeno", altura_cm: 25 }),
  product("poster", "poster", { formato: "A3", moldura: "preta" }),
];

const BY_ID = new Map(CATALOG.map((item) => [item.id, item]));
const lookupAll = (id: string) => BY_ID.get(id);

function sceneWith(itens: unknown[]): Scene {
  const result = parseScene({ ...createEmptyScene(), itens });
  if (!result.ok) throw new Error(result.error);
  return result.scene;
}

const FULL_SCENE = sceneWith([
  { slot: "extra", produto_id: "planta" },
  { slot: "cadeira", produto_id: "cadeira", cor: "#E76F51" },
  { slot: "mouse", produto_id: "mouse" },
  { slot: "monitor", produto_id: "monitor", orientacao: "paisagem" }, { slot: "monitor", produto_id: "monitor", orientacao: "paisagem" },
  { slot: "teclado", produto_id: "teclado" },
  {
    slot: "pc",
    produto_id: "gabinete",
    config: {
      fonte: "fonte",
      armazenamento: ["ssd", "ssd-pequeno", "ssd"],
      ram: "ram",
      gpu: "gpu",
      cpu: "cpu",
      cor: "#1e1f24",
    },
  },
  { slot: "extra", produto_id: "headset", cor: "#2f5fd0" },
  { slot: "extra", produto_id: "poster" },
]);

function ready(line: PartsLine | undefined): ReadyPartsLine {
  if (line?.status !== "ready") throw new Error("linha não carregada");
  return line;
}

function group(groups: readonly PartsGroup[], id: PartsGroup["id"]): PartsGroup {
  const found = groups.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`grupo ${id} ausente`);
  return found;
}

describe("buildPartsList", () => {
  it("devolve os grupos na ordem PC, Monitor, Periféricos, Cadeira, Extras", () => {
    const groups = buildPartsList(FULL_SCENE, lookupAll);
    expect(groups.map((item) => item.id)).toEqual([
      "pc",
      "monitor",
      "perifericos",
      "cadeira",
      "extras",
    ]);
    expect(groups.map((item) => item.label)).toEqual([
      "PC",
      "Monitor",
      "Periféricos",
      "Cadeira",
      "Extras",
    ]);
  });

  it("ordena o PC do gabinete à fonte, seja qual for a ordem na cena", () => {
    const pc = group(buildPartsList(FULL_SCENE, lookupAll), "pc");
    expect(pc.lines.map((line) => line.categoryLabel)).toEqual([
      "Gabinete",
      "Processador",
      "Placa de vídeo",
      "Memória RAM",
      "Armazenamento",
      "Armazenamento",
      "Fonte",
    ]);
  });

  it("junta o armazenamento repetido numa linha com a quantidade", () => {
    const pc = group(buildPartsList(FULL_SCENE, lookupAll), "pc");
    const storage = pc.lines.filter((line) => line.categoryLabel === "Armazenamento").map(ready);
    expect(storage.map((line) => [line.name, line.quantity])).toEqual([
      ["Marca ssd Peça", 2],
      ["Marca ssd-pequeno Peça ssd-pequeno", 1],
    ]);
  });

  it("leva a quantidade do monitor", () => {
    const monitor = ready(group(buildPartsList(FULL_SCENE, lookupAll), "monitor").lines[0]);
    expect(monitor.quantity).toBe(2);
    expect(monitor.specs).toEqual(['27"', "QHD", "165 Hz"]);
  });

  it("preenche nome curto (com a marca), rótulo e specs curtos da peça", () => {
    const pc = group(buildPartsList(FULL_SCENE, lookupAll), "pc");
    // O nome curto segue catalog/display: "cpu" no fim do nome é descrição e sai.
    expect(ready(pc.lines[1])).toEqual({
      status: "ready",
      key: "pc:cpu",
      categoryLabel: "Processador",
      name: "Marca cpu Peça",
      shortName: "Marca cpu Peça",
      fullName: "Peça cpu",
      officialName: null,
      quantity: 1,
      specs: ["8 núcleos/16 threads", "até 5,1 GHz", "AM5"],
      color: null,
    });
  });

  it("nome da página: o curto do card e o inteiro do catálogo, os dois com a nota do monitor", () => {
    // O caso real da T53, com a marca de verdade (o nome curto tira a marca repetida).
    const chair = {
      ...product("tc100", "chair"),
      marca: "Corsair",
      nome: "Corsair TC100 RELAXED Gaming Chair - Leatherette Black/Black",
    };
    const wide = {
      ...product("x45", "monitor", { tamanho_pol: 44.5 }),
      marca: "Acer",
      nome: 'Acer Predator X45 bmiiphuzx 44.5" OLED Monitor',
    };
    const lookup = (id: string) => ({ tc100: chair, x45: wide })[id] ?? lookupAll(id);
    const scene = sceneWith([
      { slot: "cadeira", produto_id: "tc100" },
      { slot: "monitor", produto_id: "x45", orientacao: "retrato" },
    ]);
    const groups = buildPartsList(scene, lookup);
    expect(ready(group(groups, "cadeira").lines[0])).toMatchObject({
      shortName: "Corsair TC100 RELAXED",
      fullName: "Corsair TC100 RELAXED Gaming Chair - Leatherette Black/Black",
    });
    const monitor = ready(group(groups, "monitor").lines[0]);
    expect(monitor.shortName).toMatch(/Predator X45.* \(retrato\)$/);
    expect(monitor.fullName).toBe('Acer Predator X45 bmiiphuzx 44.5" OLED Monitor (retrato)');
    // T94: o nome curto sai sem o sufixo de recursos da Acer; o oficial, sem a nota, guarda o código.
    expect(monitor.name).toBe("Acer Predator X45 (retrato)");
    expect(monitor.officialName).toBe('Acer Predator X45 bmiiphuzx 44.5" OLED Monitor');
    expect(partsListAsText(groups)).toContain(
      '- Monitor: Acer Predator X45 (retrato) · 44,5" (Acer Predator X45 bmiiphuzx 44.5" OLED Monitor)',
    );
  });

  it("peça sem nome no catálogo: o nome inteiro cai no curto, sem ficar vazio", () => {
    const blank = product("sem-nome", "mouse", {}, "   ");
    const scene = sceneWith([{ slot: "mouse", produto_id: "sem-nome" }]);
    const line = ready(buildPartsList(scene, (id) => (id === "sem-nome" ? blank : undefined))[0]?.lines[0]);
    expect(line.fullName).toBe(line.name);
  });

  it("mostra a cor escolhida no gabinete, nos periféricos, na cadeira e nos extras", () => {
    const groups = buildPartsList(FULL_SCENE, lookupAll);
    const colors = groups.flatMap((item) => item.lines.map(ready)).map((line) => [line.key, line.color]);
    expect(colors.filter(([, color]) => color !== null)).toEqual([
      ["pc", "#1e1f24"],
      ["cadeira", "#e76f51"],
      ["extra:1:headset", "#2f5fd0"],
    ]);
  });

  it("marca como carregando a peça que ainda não está no lookup", () => {
    const lookup = (id: string) => (id === "cpu" || id === "planta" ? undefined : lookupAll(id));
    const groups = buildPartsList(FULL_SCENE, lookup);
    expect(group(groups, "pc").lines[1]).toEqual({
      status: "loading",
      key: "pc:cpu",
      categoryLabel: "Processador",
      quantity: 1,
    });
    expect(group(groups, "extras").lines[0]).toMatchObject({
      status: "loading",
      categoryLabel: "Extra",
    });
  });

  it("sem specs na peça, a linha sai sem specs e sem valor inventado", () => {
    const cadeira = ready(group(buildPartsList(FULL_SCENE, lookupAll), "cadeira").lines[0]);
    expect(cadeira.specs).toEqual([]);
    const ssd = ready(group(buildPartsList(FULL_SCENE, lookupAll), "pc").lines[5]);
    expect(ssd.specs).toEqual(["512 GB"]);
  });

  it("lista extras de várias superfícies na ordem da cena, com o rótulo da categoria", () => {
    const extras = group(buildPartsList(FULL_SCENE, lookupAll), "extras");
    expect(extras.lines.map(ready).map((line) => [line.categoryLabel, line.specs])).toEqual([
      ["Planta", ["porte pequeno", "25 cm"]],
      ["Headset", ["sem fio", "com microfone"]],
      ["Pôster", ["A3", "moldura preta"]],
    ]);
  });

  it("deixa de fora os grupos vazios", () => {
    const scene = sceneWith([{ slot: "mouse", produto_id: "mouse" }]);
    expect(buildPartsList(scene, lookupAll).map((item) => item.id)).toEqual(["perifericos"]);
    expect(buildPartsList(createEmptyScene(), lookupAll)).toEqual([]);
  });

  it("PC só com o gabinete tem uma linha", () => {
    const scene = sceneWith([{ slot: "pc", produto_id: "gabinete" }]);
    expect(group(buildPartsList(scene, lookupAll), "pc").lines).toHaveLength(1);
  });
});

describe("buildPartsList: tapete", () => {
  const mat = product(
    "tapete",
    "deskmat",
    { tipo: "desk mat", largura_cm: 90, profundidade_cm: 40 },
    "Desk mat 90 × 40 cm preto",
  );
  const lookup = (id: string) => (id === mat.id ? mat : lookupAll(id));

  it("entra nos periféricos depois do teclado e do mouse, com a cor escolhida", () => {
    const scene = sceneWith([
      { slot: "tapete", produto_id: "tapete", cor: "#C0392B" },
      { slot: "mouse", produto_id: "mouse" },
      { slot: "teclado", produto_id: "teclado" },
    ]);
    const [group] = buildPartsList(scene, lookup);
    expect(group?.id).toBe("perifericos");
    expect(group?.lines.map((line) => line.key)).toEqual(["teclado", "mouse", "tapete"]);
    expect(group?.lines[2]).toMatchObject({
      status: "ready",
      categoryLabel: "Mousepad ou desk mat",
      specs: [],
      color: "#c0392b",
    });
  });

  it("sozinho já forma o grupo; enquanto carrega, mostra o rótulo do tapete", () => {
    const scene = sceneWith([{ slot: "tapete", produto_id: "tapete" }]);
    expect(buildPartsList(scene, () => undefined)).toEqual([
      {
        id: "perifericos",
        label: "Periféricos",
        lines: [{ status: "loading", key: "tapete", quantity: 1, categoryLabel: "Mousepad ou desk mat" }],
      },
    ]);
  });
});

describe("partsListAsText", () => {
  it("escreve um bloco por grupo e uma peça por linha", () => {
    const lookup = (id: string) => (id === "fonte" ? undefined : lookupAll(id));
    expect(partsListAsText(buildPartsList(FULL_SCENE, lookup))).toBe(
      [
        "PC",
        // T94: o nome oficial vai no fim, entre parênteses, só no monitor e no gabinete.
        "- Gabinete: Marca gabinete Peça gabinete · ATX Mid Tower · lateral de vidro temperado · cor #1e1f24 (Peça gabinete)",
        "- Processador: Marca cpu Peça · 8 núcleos/16 threads · até 5,1 GHz · AM5",
        "- Placa de vídeo: Marca gpu Peça RTX 4070 · 12 GB GDDR6X",
        "- Memória RAM: Marca ram Peça DDR5 · 32 GB (2 × 16 GB) · 6.000 MT/s · CL30",
        "- Armazenamento: 2× Marca ssd Peça · 1 TB · SSD NVMe · M.2 PCIe 4.0 x4",
        "- Armazenamento: Marca ssd-pequeno Peça ssd-pequeno · 512 GB",
        "- Fonte: carregando…",
        "",
        "Monitor",
        '- Monitor: 2× Marca monitor Peça · 27" · QHD · 165 Hz (Peça monitor)',
        "",
        "Periféricos",
        "- Teclado: Marca teclado Peça teclado · formato TKL · switch tátil · com fio",
        "- Mouse: Marca mouse Peça · com e sem fio · 26.000 DPI · 63 g",
        "",
        "Cadeira",
        "- Cadeira: Marca cadeira Peça cadeira · cor #e76f51",
        "",
        "Extras",
        "- Planta: Peça planta · porte pequeno · 25 cm",
        "- Headset: Marca headset Peça · sem fio · com microfone · cor #2f5fd0",
        "- Pôster: Peça poster · A3 · moldura preta",
      ].join("\n"),
    );
  });

  it("cena vazia vira texto vazio", () => {
    expect(partsListAsText(buildPartsList(createEmptyScene(), lookupAll))).toBe("");
  });
});

const allLines = (groups: readonly PartsGroup[]) => groups.flatMap((item) => item.lines);
const noLookup = () => undefined;

describe("buildPartsList: ordem e quantidades", () => {
  it("PC com peças faltando mantém a ordem fixa, sem buracos", () => {
    const scene = sceneWith([
      {
        slot: "pc",
        produto_id: "gabinete",
        config: { fonte: "fonte", armazenamento: ["ssd"], cpu: "cpu" },
      },
    ]);
    const pc = group(buildPartsList(scene, lookupAll), "pc");
    expect(pc.lines.map((line) => [line.key, line.categoryLabel])).toEqual([
      ["pc", "Gabinete"],
      ["pc:cpu", "Processador"],
      ["pc:armazenamento:ssd", "Armazenamento"],
      ["pc:psu", "Fonte"],
    ]);
  });

  it("PC com armazenamento vazio não cria linha de armazenamento", () => {
    const scene = sceneWith([
      { slot: "pc", produto_id: "gabinete", config: { armazenamento: [], gpu: "gpu" } },
    ]);
    const pc = group(buildPartsList(scene, lookupAll), "pc");
    expect(pc.lines.map((line) => line.categoryLabel)).toEqual(["Gabinete", "Placa de vídeo"]);
  });

  it("armazenamento repetido em posições alternadas soma por peça, na ordem da primeira vez", () => {
    const scene = sceneWith([
      {
        slot: "pc",
        produto_id: "gabinete",
        config: { armazenamento: ["ssd-pequeno", "ssd", "ssd-pequeno", "ssd"] },
      },
    ]);
    const storage = group(buildPartsList(scene, lookupAll), "pc").lines.slice(1).map(ready);
    expect(storage.map((line) => [line.key, line.name, line.quantity])).toEqual([
      ["pc:armazenamento:ssd-pequeno", "Marca ssd-pequeno Peça ssd-pequeno", 2],
      ["pc:armazenamento:ssd", "Marca ssd Peça", 2],
    ]);
  });

  it("4 vezes o mesmo armazenamento vira uma linha com 4×", () => {
    const scene = sceneWith([
      { slot: "pc", produto_id: "gabinete", config: { armazenamento: ["ssd", "ssd", "ssd", "ssd"] } },
    ]);
    const groups = buildPartsList(scene, lookupAll);
    expect(group(groups, "pc").lines).toHaveLength(2);
    expect(partsListAsText(groups)).toContain(
      "- Armazenamento: 4× Marca ssd Peça · 1 TB · SSD NVMe · M.2 PCIe 4.0 x4",
    );
  });

  it("monitor sem quantidade conta 1 e o texto não mostra 1×", () => {
    const groups = buildPartsList(sceneWith([{ slot: "monitor", produto_id: "monitor" }]), lookupAll);
    expect(ready(group(groups, "monitor").lines[0]).quantity).toBe(1);
    expect(partsListAsText(groups)).toBe(
      'Monitor\n- Monitor: Marca monitor Peça · 27" · QHD · 165 Hz (Peça monitor)',
    );
  });

  it("extra repetido na cena vira uma linha por item, com chaves diferentes", () => {
    const scene = sceneWith([
      { slot: "extra", produto_id: "planta", cor: "#112233" },
      { slot: "extra", produto_id: "planta" },
      { slot: "extra", produto_id: "planta", cor: "#445566" },
    ]);
    const extras = group(buildPartsList(scene, lookupAll), "extras").lines.map(ready);
    expect(extras.map((line) => [line.name, line.quantity, line.color])).toEqual([
      ["Peça planta", 1, "#112233"],
      ["Peça planta", 1, null],
      ["Peça planta", 1, "#445566"],
    ]);
    expect(new Set(extras.map((line) => line.key)).size).toBe(3);
  });

  it("as chaves das linhas são únicas na lista inteira", () => {
    const keys = allLines(buildPartsList(FULL_SCENE, lookupAll)).map((line) => line.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("buildPartsList: cor", () => {
  it("sem cor escolhida, nenhuma linha leva cor", () => {
    const scene = sceneWith([
      { slot: "pc", produto_id: "gabinete", config: { cpu: "cpu" } },
      { slot: "monitor", produto_id: "monitor" },
      { slot: "teclado", produto_id: "teclado" },
      { slot: "mouse", produto_id: "mouse" },
      { slot: "cadeira", produto_id: "cadeira" },
      { slot: "extra", produto_id: "poster" },
    ]);
    const lines = allLines(buildPartsList(scene, lookupAll)).map(ready);
    expect(lines.every((line) => line.color === null)).toBe(true);
    expect(partsListAsText(buildPartsList(scene, lookupAll))).not.toContain("cor ");
  });

  it("a cor do gabinete não passa para as peças de dentro do PC", () => {
    const pc = group(buildPartsList(FULL_SCENE, lookupAll), "pc").lines.map(ready);
    expect(pc.map((line) => line.color)).toEqual(["#1e1f24", null, null, null, null, null, null]);
  });

  it("cor de teclado e mouse aparece normalizada em minúsculas", () => {
    const scene = sceneWith([
      { slot: "teclado", produto_id: "teclado", cor: "#ABCDEF" },
      { slot: "mouse", produto_id: "mouse", cor: "#00Ff00" },
    ]);
    const lines = group(buildPartsList(scene, lookupAll), "perifericos").lines.map(ready);
    expect(lines.map((line) => line.color)).toEqual(["#abcdef", "#00ff00"]);
  });
});

describe("buildPartsList: formato do teclado", () => {
  const keyboardLine = (item: Record<string, unknown>) => {
    const scene = sceneWith([{ slot: "teclado", produto_id: "teclado", ...item }]);
    return ready(group(buildPartsList(scene, lookupAll), "perifericos").lines[0]);
  };

  it("sem formato na cena (Auto), mostra o do catálogo", () => {
    expect(keyboardLine({}).specs).toEqual(["formato TKL", "switch tátil", "com fio"]);
  });

  it.each([
    ["60", "formato 60%"],
    ["96", "formato 96%"],
    ["full", "tamanho completo"],
  ])("com o formato %s escolhido, mostra ele no lugar do do catálogo", (formato, shown) => {
    const line = keyboardLine({ formato, cor: "#1e1f24" });
    expect(line.specs).toEqual([shown, "switch tátil", "com fio"]);
    expect(line).toMatchObject({ name: "Marca teclado Peça teclado", color: "#1e1f24" });
    expect(BY_ID.get("teclado")?.specs.formato).toBe("TKL");
  });

  it("vai no texto do botão Copiar lista", () => {
    const scene = sceneWith([{ slot: "teclado", produto_id: "teclado", formato: "60" }]);
    expect(partsListAsText(buildPartsList(scene, lookupAll))).toBe(
      ["Periféricos", "- Teclado: Marca teclado Peça teclado · formato 60% · switch tátil · com fio"].join("\n"),
    );
  });
});

describe("buildPartsList: peça não carregada", () => {
  it("sem nenhuma peça no lookup, toda linha fica carregando com o rótulo do lugar", () => {
    const lines = allLines(buildPartsList(FULL_SCENE, noLookup));
    expect(lines.every((line) => line.status === "loading")).toBe(true);
    expect(lines.map((line) => [line.categoryLabel, line.quantity])).toEqual([
      ["Gabinete", 1],
      ["Processador", 1],
      ["Placa de vídeo", 1],
      ["Memória RAM", 1],
      ["Armazenamento", 2],
      ["Armazenamento", 1],
      ["Fonte", 1],
      ["Monitor", 2],
      ["Teclado", 1],
      ["Mouse", 1],
      ["Cadeira", 1],
      ["Extra", 1],
      ["Extra", 1],
      ["Extra", 1],
    ]);
  });

  it("linha carregando não tem nome, marca, specs nem cor", () => {
    const [line] = allLines(buildPartsList(sceneWith([{ slot: "cadeira", produto_id: "cadeira", cor: "#ffffff" }]), noLookup));
    expect(line).toEqual({ status: "loading", key: "cadeira", categoryLabel: "Cadeira", quantity: 1 });
  });

  it("no texto, cada peça não carregada sai como carregando…", () => {
    const scene = sceneWith([
      { slot: "monitor", produto_id: "monitor", orientacao: "paisagem" }, { slot: "monitor", produto_id: "monitor", orientacao: "paisagem" },
      { slot: "extra", produto_id: "planta" },
    ]);
    expect(partsListAsText(buildPartsList(scene, noLookup))).toBe(
      ["Monitor", "- Monitor: carregando…", "", "Extras", "- Extra: carregando…"].join("\n"),
    );
  });

  it("consulta o lookup só com os ids que estão na cena", () => {
    const asked: string[] = [];
    buildPartsList(FULL_SCENE, (id) => {
      asked.push(id);
      return lookupAll(id);
    });
    expect(new Set(asked)).toEqual(
      new Set(["gabinete", "cpu", "gpu", "ram", "ssd", "ssd-pequeno", "fonte", "monitor", "teclado", "mouse", "cadeira", "planta", "headset", "poster"]),
    );
  });
});

describe("partsListAsText: casos de borda", () => {
  it("lista sem grupos vira texto vazio", () => {
    expect(partsListAsText([])).toBe("");
  });

  it("só extras: começa no grupo, sem linha em branco nas pontas", () => {
    const text = partsListAsText(buildPartsList(sceneWith([{ slot: "extra", produto_id: "poster" }]), lookupAll));
    expect(text).toBe("Extras\n- Pôster: Peça poster · A3 · moldura preta");
  });

  it("peça sem specs nem cor sai só com o nome curto", () => {
    const text = partsListAsText(buildPartsList(sceneWith([{ slot: "cadeira", produto_id: "cadeira" }]), lookupAll));
    expect(text).toBe("Cadeira\n- Cadeira: Marca cadeira Peça cadeira");
  });

  it("não tem preço, moeda nem link", () => {
    const text = partsListAsText(buildPartsList(FULL_SCENE, lookupAll));
    expect(text).not.toMatch(/R\$|https?:|www\.|preço/i);
  });
});

describe("buildPartsList com peças reais de data/catalog", () => {
  const projectRoot = fileURLToPath(new URL("../../../", import.meta.url));
  const realProducts = [...IMPORTED_CATEGORY_IDS.map(importedFileName), MANUAL_FILE].flatMap(
    (name) =>
      CatalogFileSchema.parse(JSON.parse(readFileSync(path.resolve(projectRoot, CATALOG_DIR, name), "utf8")))
        .produtos,
  );
  const byId = new Map(realProducts.map((item) => [item.id, toPublicProduct(item)]));
  /** A primeira peça de cada categoria no arquivo. */
  const first = (categoria: CategoryId) => {
    const found = realProducts.find((item) => item.categoria === categoria);
    if (!found) throw new Error(`nenhuma peça de ${categoria} no catálogo`);
    return found.id;
  };

  it("monta uma cena completa sem undefined, NaN nem [object Object] no texto", () => {
    const scene = sceneWith([
      {
        slot: "pc",
        produto_id: first("pc_case"),
        config: {
          cpu: first("cpu"),
          gpu: first("gpu"),
          ram: first("ram"),
          armazenamento: [first("storage"), first("storage")],
          fonte: first("psu"),
          cor: "#101010",
        },
      },
      { slot: "monitor", produto_id: first("monitor"), orientacao: "paisagem" }, { slot: "monitor", produto_id: first("monitor"), orientacao: "paisagem" },
      { slot: "teclado", produto_id: first("keyboard") },
      { slot: "mouse", produto_id: first("mouse"), cor: "#fafafa" },
      { slot: "tapete", produto_id: first("deskmat"), cor: "#c0392b" },
      { slot: "cadeira", produto_id: first("chair") },
      { slot: "extra", produto_id: first("headset") },
      { slot: "extra", produto_id: first("lamp") },
      { slot: "extra", produto_id: first("poster") },
    ]);
    const groups = buildPartsList(scene, (id) => byId.get(id));
    const lines = allLines(groups);
    // PC: gabinete, CPU, GPU, RAM, armazenamento (2× numa linha), fonte.
    expect(lines).toHaveLength(14);
    expect(lines.every((line) => line.status === "ready")).toBe(true);

    const text = partsListAsText(groups);
    expect(text).not.toMatch(/undefined|NaN|Infinity|\[object Object\]|\bnull\b/);
    const itemLines = text.split("\n").filter((line) => line.startsWith("- "));
    expect(itemLines).toHaveLength(14);
    expect(text).toContain("- Mousepad ou desk mat: Mousepad 25 × 21 cm preto · cor #c0392b");
    expect(itemLines.every((line) => !line.includes(" ·  · ") && !line.endsWith(" · "))).toBe(true);
    expect(text).toContain("- Armazenamento: 2× ");
    expect(text).toContain("- Monitor: 2× ");
  });
});

describe("buildPartsList: o tapete vem depois do mouse", () => {
  const deskmat = product("tapete", "deskmat", { tipo: "mousepad" }, "Mousepad 25 × 21 cm preto");
  const lookup = (id: string) => (id === deskmat.id ? deskmat : lookupAll(id));
  const mat = { slot: "tapete", produto_id: "tapete" };

  it.each([
    ["só o mouse", [mat, { slot: "mouse", produto_id: "mouse" }], ["mouse", "tapete"]],
    ["só o teclado", [mat, { slot: "teclado", produto_id: "teclado" }], ["teclado", "tapete"]],
  ])("com %s, o tapete fica por último nos periféricos", (_label, itens, keys) => {
    const groups = buildPartsList(sceneWith(itens), lookup);
    expect(groups.map((group) => group.id)).toEqual(["perifericos"]);
    expect(groups[0]?.lines.map((line) => line.key)).toEqual(keys);
  });

  it("na cena cheia, os grupos mantêm a ordem e o texto põe o tapete logo depois do mouse", () => {
    const scene = sceneWith([
      { slot: "extra", produto_id: "planta" },
      mat,
      { slot: "cadeira", produto_id: "cadeira" },
      { slot: "mouse", produto_id: "mouse" },
      { slot: "teclado", produto_id: "teclado" },
      { slot: "monitor", produto_id: "monitor", orientacao: "paisagem" },
      { slot: "pc", produto_id: "gabinete", config: {} },
    ]);
    const groups = buildPartsList(scene, lookup);
    expect(groups.map((group) => group.id)).toEqual(["pc", "monitor", "perifericos", "cadeira", "extras"]);
    const itemLines = partsListAsText(groups)
      .split("\n")
      .filter((line) => line.startsWith("- "));
    const mouseAt = itemLines.findIndex((line) => line.startsWith("- Mouse:"));
    expect(mouseAt).toBeGreaterThan(-1);
    expect(itemLines[mouseAt + 1]).toBe("- Mousepad ou desk mat: Mousepad 25 × 21 cm preto");
    expect(itemLines[mouseAt + 2]).toMatch(/^- Cadeira: /);
  });
});

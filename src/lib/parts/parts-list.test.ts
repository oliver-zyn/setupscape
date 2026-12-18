import { describe, expect, it } from "vitest";
import { describeDesk } from "@/lib/pieces/describe";
import { DESK_PALETTE, MATERIAL_COLORS } from "@/lib/panel/colors";
import { DESK_MODEL_IDS } from "@/lib/scene/desks";
import { createEmptyScene, parseScene, type Scene } from "@/lib/scene/schema";
import {
  buildPartsList,
  PARTS_GROUP_ORDER,
  partsCount,
  partsListAsText,
  type PartsGroup,
  type PartsLine,
} from "./parts-list";

function sceneWith(itens: unknown[], extra: Record<string, unknown> = {}): Scene {
  const result = parseScene({ ...createEmptyScene(), ...extra, itens });
  if (!result.ok) throw new Error(result.error);
  return result.scene;
}

const MONITOR_27 = { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" };

/** A cena cheia, fora de ordem: o PC no fim, os extras espalhados. */
const FULL_SCENE = sceneWith([
  { slot: "extra", tipo: "planta" },
  { slot: "cadeira", tipo: "gamer", cor: "#E76F51" },
  { slot: "mouse" },
  MONITOR_27,
  MONITOR_27,
  { slot: "teclado", formato: "65" },
  {
    slot: "pc",
    tamanho: "medio",
    estilo: "vidro",
    ventoinhas: 2,
    lateral: "fechada",
    cor: "#1e1f24",
    placa_de_video: { ventoinhas: 2, cor: "#f1f1f1" },
  },
  { slot: "extra", tipo: "headset", cor: "#2f5fd0" },
  { slot: "extra", tipo: "poster", variante: "a2" },
]);

function group(groups: readonly PartsGroup[], id: PartsGroup["id"]): PartsGroup {
  const found = groups.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`grupo ${id} ausente`);
  return found;
}

/** Uma linha da lista, à mostra ou dentro do "Por dentro". */
function line(groups: readonly PartsGroup[], key: string): PartsLine {
  const found = groups.flatMap((entry) => [...entry.lines, ...entry.inside]).find((candidate) => candidate.key === key);
  if (!found) throw new Error(`linha ${key} ausente`);
  return found;
}

const names = (lines: readonly PartsLine[]) => lines.map((entry) => entry.name);

describe("buildPartsList", () => {
  it("devolve os grupos na ordem do que se vê: Mesa, Monitor, Periféricos, Cadeira, PC e Decoração", () => {
    const groups = buildPartsList(FULL_SCENE);
    expect(PARTS_GROUP_ORDER).toEqual(["mesa", "monitor", "perifericos", "cadeira", "pc", "decoracao"]);
    expect(groups.map((item) => item.id)).toEqual(PARTS_GROUP_ORDER);
    expect(groups.map((item) => item.label)).toEqual(["Mesa", "Monitor", "Periféricos", "Cadeira", "PC", "Decoração"]);
  });

  it("o PC mostra o gabinete e a placa de vídeo; as outras peças de dentro ficam à parte, cada uma pelas opções", () => {
    const pc = group(buildPartsList(FULL_SCENE), "pc");
    expect([...pc.lines, ...pc.inside]).toEqual([
      {
        key: "pc",
        categoryLabel: "Gabinete",
        quantity: 1,
        name: "Gabinete torre média preto com frente de vidro",
        measure: null,
        details: ["lateral fechada"],
        color: "#1e1f24",
      },
      {
        key: "pc:gpu",
        categoryLabel: "Placa de vídeo",
        quantity: 1,
        name: "Placa de vídeo branca com 2 ventoinhas",
        measure: null,
        details: [],
        color: "#f1f1f1",
      },
      expect.objectContaining({ key: "pc:placa_mae", name: "Placa-mãe ATX preta", color: "#1e1f24" }),
      expect.objectContaining({ key: "pc:cooler", name: "Cooler de torre preto" }),
      expect.objectContaining({ key: "pc:memoria", categoryLabel: "Memória", quantity: 2 }),
      {
        key: "pc:ventoinhas",
        categoryLabel: "Ventoinhas",
        quantity: 5,
        name: "Ventoinha preta com RGB",
        measure: null,
        details: ["2 na frente", "2 no topo", "1 atrás"],
        color: "#1e1f24",
      },
      expect.objectContaining({ key: "pc:fonte", name: "Fonte ATX preta" }),
    ]);
    expect(pc.lines.map((entry) => entry.key)).toEqual(["pc", "pc:gpu"]);
    expect(pc.inside.map((entry) => entry.key)).toEqual(["pc:placa_mae", "pc:cooler", "pc:memoria", "pc:ventoinhas", "pc:fonte"]);
  });

  it("só o PC tem peças de dentro", () => {
    for (const entry of buildPartsList(FULL_SCENE)) {
      if (entry.id !== "pc") expect(entry.inside, entry.id).toEqual([]);
    }
  });

  it("as peças de dentro seguem as escolhas do interior", () => {
    const scene = sceneWith([
      {
        slot: "pc",
        tamanho: "grande",
        interior: {
          cooler: { tipo: "water_cooler", radiador: 240, cor: "#f1f1f1" },
          memoria: { pentes: 4, rgb: false },
          cabos: { cor: "#c0392b" },
        },
      },
    ]);
    const groups = buildPartsList(scene);
    expect(line(groups, "pc:cooler")).toMatchObject({ name: "Water cooler branco de 240 mm no teto", color: "#f1f1f1" });
    expect(line(groups, "pc:memoria")).toMatchObject({ name: "Pente de memória preto", quantity: 4 });
    expect(line(groups, "pc:cabos")).toMatchObject({ name: "Cabos extensores vermelhos", color: "#c0392b" });
  });

  it("PC sem placa de vídeo nem ventoinhas: o gabinete à mostra e as outras peças de dentro à parte", () => {
    const pc = group(buildPartsList(sceneWith([{ slot: "pc", tamanho: "compacto" }])), "pc");
    expect(pc.lines.map((entry) => entry.key)).toEqual(["pc"]);
    expect(pc.inside.map((entry) => entry.key)).toEqual(["pc:placa_mae", "pc:cooler", "pc:memoria", "pc:fonte"]);
    expect(pc.lines[0]).toEqual(expect.objectContaining({ name: "Gabinete compacto preto", details: ["lateral de vidro"] }));
  });

  it("dois monitores iguais numa linha com a quantidade e a medida na mono", () => {
    const monitor = group(buildPartsList(FULL_SCENE), "monitor");
    expect(monitor.lines).toEqual([
      {
        key: "monitor",
        categoryLabel: "Monitor",
        quantity: 2,
        name: 'Monitor plano de 27" preto',
        measure: '27"',
        details: [],
        color: "#1e1f24",
      },
    ]);
  });

  it("monitores diferentes, um por linha; o de retrato com a nota", () => {
    const groups = buildPartsList(
      sceneWith([
        { slot: "monitor", formato: "ultrawide_curvo", tamanho: 34, orientacao: "paisagem", cor: "#f1f1f1" },
        { ...MONITOR_27, orientacao: "retrato" },
      ]),
    );
    expect(names(group(groups, "monitor").lines)).toEqual([
      'Monitor ultrawide curvo de 34" branco',
      'Monitor plano de 27" preto (retrato)',
    ]);
    expect(group(groups, "monitor").lines.map((entry) => entry.key)).toEqual(["monitor", "monitor:1"]);
  });

  it("o segundo monitor à esquerda entra na lista igual ao da direita", () => {
    const left = { ...MONITOR_27, lado: "esquerda" };
    expect(buildPartsList(sceneWith([MONITOR_27, left]))).toEqual(buildPartsList(sceneWith([MONITOR_27, MONITOR_27])));
  });

  it("o segundo monitor que não cabe na mesa fica na lista, avisando", () => {
    const superwide = { slot: "monitor", formato: "superwide_curvo", tamanho: 49, orientacao: "paisagem" };
    const groups = buildPartsList(sceneWith([superwide, superwide]));
    expect(names(group(groups, "monitor").lines)).toEqual([
      'Monitor superwide curvo de 49" preto',
      'Monitor superwide curvo de 49" preto (não coube na mesa)',
    ]);
  });

  it("o braço e a barra de luz entram depois dos monitores", () => {
    const groups = buildPartsList(
      sceneWith([{ ...MONITOR_27, suporte: "braco" }, { ...MONITOR_27, suporte: "braco" }], { barra_luz: {} }),
    );
    expect(group(groups, "monitor").lines.map((entry) => [entry.categoryLabel, entry.name])).toEqual([
      ["Monitor", 'Monitor plano de 27" preto'],
      ["Suporte do monitor", "Braço articulado duplo"],
      ["Barra de luz", "Barra de luz para monitor"],
    ]);
  });

  it("periféricos: teclado (com o formato na mono), apoio de pulso, mouse e tapete, nessa ordem", () => {
    const groups = buildPartsList(
      sceneWith([
        { slot: "tapete", tamanho: "90x40", desenho: "lua_estrelas" },
        { slot: "mouse", cor: "#F1F1F1" },
        { slot: "teclado", formato: "65", apoio_pulso: { cor: "#7b2cbf" } },
      ]),
    );
    const lines = group(groups, "perifericos").lines;
    expect(lines.map((entry) => [entry.categoryLabel, entry.name, entry.measure])).toEqual([
      ["Teclado", "Teclado 65% preto", "65%"],
      ["Apoio de pulso", "Apoio de pulso roxo", null],
      ["Mouse", "Mouse branco", null],
      ["Desk mat", "Desk mat de 90 × 40 cm preto", "90 × 40 cm"],
    ]);
    expect(line(groups, "tapete").details).toEqual(["desenho lua e estrelas"]);
  });

  it("o tapete sozinho já forma o grupo; o pequeno é um mousepad", () => {
    const groups = buildPartsList(sceneWith([{ slot: "tapete", tamanho: "25x21", cor: "#2f5fd0" }]));
    expect(group(groups, "perifericos").lines).toEqual([
      expect.objectContaining({ categoryLabel: "Mousepad", name: "Mousepad de 25 × 21 cm azul", color: "#2f5fd0" }),
    ]);
  });

  it("a cadeira pelo tipo e pela cor", () => {
    expect(names(group(buildPartsList(FULL_SCENE), "cadeira").lines)).toEqual(["Cadeira gamer vermelha"]);
  });

  it("lista os extras na ordem da cena, com o rótulo do tipo", () => {
    const extras = group(buildPartsList(FULL_SCENE), "decoracao");
    expect(extras.lines.map((entry) => [entry.categoryLabel, entry.name])).toEqual([
      ["Planta", "Planta pequena em vaso branco"],
      ["Headset", "Headset azul"],
      ["Pôster", "Pôster A2 com moldura preta"],
    ]);
  });

  it("extra repetido na cena vira uma linha por item, com chaves diferentes", () => {
    const groups = buildPartsList(
      sceneWith([
        { slot: "extra", tipo: "planta" },
        { slot: "extra", tipo: "planta" },
      ]),
    );
    expect(group(groups, "decoracao").lines.map((entry) => entry.key)).toEqual(["extra:0:planta", "extra:1:planta"]);
  });

  it("deixa de fora os grupos vazios; a mesa entra com a primeira peça", () => {
    const groups = buildPartsList(sceneWith([{ slot: "mouse" }]));
    expect(groups.map((item) => item.id)).toEqual(["mesa", "perifericos"]);
  });

  it("sem nenhuma peça, nem a mesa: a lista fica vazia", () => {
    expect(buildPartsList(createEmptyScene())).toEqual([]);
    expect(buildPartsList(sceneWith([], { mesa: { modelo: "desk_l", cor: "#1e1f24" } }))).toEqual([]);
  });

  it("o que a cena põe sozinha também conta como peça: a mesa entra com ela", () => {
    const groups = buildPartsList(sceneWith([], { prateleira: { cor: "#f1f1f1" } }));
    expect(groups.map((item) => item.id)).toEqual(["mesa", "decoracao"]);
  });

  it("as chaves das linhas são únicas na lista inteira, com as de dentro", () => {
    const keys = buildPartsList(FULL_SCENE).flatMap((entry) => [...entry.lines, ...entry.inside].map((item) => item.key));
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("buildPartsList: a mesa", () => {
  const deskOf = (mesa: Record<string, unknown>) => group(buildPartsList(sceneWith([{ slot: "mouse" }], { mesa })), "mesa");

  it("é uma linha só, pelo tipo, pelas medidas e pela cor da estrutura, com a amostra da cor", () => {
    expect(deskOf({ modelo: "desk_120", cor: "#f1f1f1" }).lines).toEqual([
      {
        key: "mesa",
        categoryLabel: "Mesa",
        quantity: 1,
        name: "Mesa reta de 120 × 60 cm, estrutura branca",
        measure: "120 × 60 cm",
        details: ["tampo de madeira"],
        color: "#f1f1f1",
      },
    ]);
  });

  it.each([
    ["desk_120", "Mesa reta de 120 × 60 cm, estrutura preta", "120 × 60 cm", ["tampo de madeira"]],
    ["desk_140", "Mesa reta de 140 × 70 cm, estrutura preta", "140 × 70 cm", ["tampo de madeira"]],
    ["desk_160", "Mesa reta de 160 × 70 cm, estrutura preta", "160 × 70 cm", ["tampo de madeira"]],
    ["desk_120_drawers", "Mesa com gaveteiro, 120 × 60 cm, estrutura preta", "120 × 60 cm", ["gaveteiro à esquerda", "tampo de madeira"]],
    ["desk_160_drawers", "Mesa com dois gaveteiros, 160 × 70 cm, estrutura preta", "160 × 70 cm", ["tampo de madeira"]],
    ["desk_l", "Mesa em L de 160 cm, estrutura preta", "160 cm", ["braço à esquerda", "tampo de madeira"]],
  ])("%s: %s", (modelo, name, measure, details) => {
    const [desk] = deskOf({ modelo, cor: "#1e1f24" }).lines;
    expect(desk).toMatchObject({ name, measure, details, color: "#1e1f24" });
  });

  it("o lado do gaveteiro vale só na mesa com um gaveteiro", () => {
    const side = (modelo: string, gaveteiro?: string) =>
      deskOf({ modelo, cor: "#f1f1f1", ...(gaveteiro ? { gaveteiro } : {}) }).lines[0]?.details;
    expect(side("desk_120_drawers", "direita")).toEqual(["gaveteiro à direita", "tampo de madeira"]);
    expect(side("desk_120_drawers", "esquerda")).toEqual(["gaveteiro à esquerda", "tampo de madeira"]);
    expect(side("desk_120_drawers")).toEqual(["gaveteiro à esquerda", "tampo de madeira"]);
    expect(side("desk_160_drawers", "direita")).toEqual(["tampo de madeira"]);
    expect(side("desk_120", "direita")).toEqual(["tampo de madeira"]);
  });

  it("toda mesa nas cores do grupo Mesa: a cor é a da estrutura e o tampo é sempre de madeira", () => {
    const colors = { "#f1f1f1": "branca", "#1e1f24": "preta", "#c9a47c": "de madeira", "#8a8d93": "cinza" } as const;
    expect(DESK_PALETTE.shown).toEqual(Object.keys(colors));
    for (const modelo of DESK_MODEL_IDS) {
      for (const [cor, word] of Object.entries(colors)) {
        expect(describeDesk({ modelo, cor }).name, `${modelo} ${cor}`).toMatch(new RegExp(`^Mesa .+, estrutura ${word}$`));
      }
    }
  });

  it("toda mesa em toda cor da paleta (o \"+\" do grupo Mesa): a cor só na estrutura, o tampo de madeira nos detalhes", () => {
    for (const modelo of DESK_MODEL_IDS) {
      for (const { hex } of MATERIAL_COLORS) {
        const text = describeDesk({ modelo, cor: hex });
        expect(text.label).toBe("Mesa");
        expect(text.name, `${modelo} ${hex}`).toMatch(/^Mesa .+, estrutura [\p{L} ]+$/u);
        expect(text.name).not.toMatch(/tampo/);
        expect(text.details.at(-1)).toBe("tampo de madeira");
      }
    }
  });

  it("modelo de mesa que o site não conhece é descrito como a mesa que a cena desenha (a reta de 120)", () => {
    expect(describeDesk({ modelo: "desk_999", cor: "#f1f1f1" }).name).toBe("Mesa reta de 120 × 60 cm, estrutura branca");
  });
});

describe("partsCount", () => {
  it("conta uma peça por linha, com as de dentro do PC e a mesa", () => {
    const groups = buildPartsList(FULL_SCENE);
    // Mesa, a linha dos 2 monitores, teclado, mouse, cadeira, gabinete, placa de vídeo, 5 de dentro e 3 extras.
    expect(partsCount(groups)).toBe(15);
    expect(partsCount([])).toBe(0);
  });
});

describe("buildPartsList: cor", () => {
  it("a cor é a que a cena desenha: a escolhida (em minúsculas), senão a padrão da peça", () => {
    const groups = buildPartsList(
      sceneWith([
        { slot: "teclado", formato: "full", cor: "#2F5FD0" },
        { slot: "mouse" },
        { slot: "extra", tipo: "planta", variante: "cacto" },
      ]),
    );
    expect(line(groups, "teclado").color).toBe("#2f5fd0");
    expect(line(groups, "mouse").color).toBe("#1e1f24");
    expect(line(groups, "extra:0:planta").color).toBe("#e8735c");
  });

  it("a cor do gabinete não passa para a placa de vídeo", () => {
    const groups = buildPartsList(sceneWith([{ slot: "pc", tamanho: "medio", cor: "#f1f1f1", placa_de_video: { ventoinhas: 3 } }]));
    expect(line(groups, "pc").color).toBe("#f1f1f1");
    expect(line(groups, "pc:gpu")).toMatchObject({ name: "Placa de vídeo preta com 3 ventoinhas", color: "#1e1f24" });
  });
});

describe("buildPartsList: o que a cena põe sozinha", () => {
  const room = {
    mesa: { modelo: "desk_160", cor: "#1e1f24" },
    fitas: { mesa: true, monitor: true, cor: "#ff2d2d" },
    prateleira: { cor: "#f1f1f1", painel: true },
    decoracao: { tapete: { cor: "#f1f1f1" }, banquinho: {} },
  };

  it("prateleira, painel, fitas (numa linha, com a luz) e o quarto vestido, depois dos extras", () => {
    const groups = buildPartsList(sceneWith([{ slot: "extra", tipo: "planta" }, MONITOR_27], room));
    expect(group(groups, "decoracao").lines.map((entry) => [entry.name, entry.quantity, entry.details])).toEqual([
      ["Planta pequena em vaso branco", 1, []],
      ["Prateleira flutuante branca", 1, []],
      ["Painel hexagonal de LED", 1, ["luz roxa"]],
      ["Fita de LED", 2, ["luz vermelha"]],
      ["Tapete felpudo branco", 1, []],
      ["Banquinho cinza", 1, []],
    ]);
  });

  it("sem nada disso na cena, os extras ficam só com as peças escolhidas", () => {
    const groups = buildPartsList(sceneWith([{ slot: "extra", tipo: "planta" }]));
    expect(names(group(groups, "decoracao").lines)).toEqual(["Planta pequena em vaso branco"]);
  });
});

describe("partsListAsText", () => {
  it("escreve um bloco por grupo na ordem nova, com a mesa e as peças de dentro logo depois do PC", () => {
    expect(partsListAsText(buildPartsList(FULL_SCENE))).toBe(
      [
        "Mesa",
        "- Mesa: Mesa reta de 120 × 60 cm, estrutura branca · tampo de madeira",
        "",
        "Monitor",
        '- Monitor: 2× Monitor plano de 27" preto',
        "",
        "Periféricos",
        "- Teclado: Teclado 65% preto",
        "- Mouse: Mouse preto",
        "",
        "Cadeira",
        "- Cadeira: Cadeira gamer vermelha",
        "",
        "PC",
        "- Gabinete: Gabinete torre média preto com frente de vidro · lateral fechada",
        "- Placa de vídeo: Placa de vídeo branca com 2 ventoinhas",
        "- Placa-mãe: Placa-mãe ATX preta",
        "- Cooler: Cooler de torre preto",
        "- Memória: 2× Pente de memória preto com RGB",
        "- Ventoinhas: 5× Ventoinha preta com RGB · 2 na frente · 2 no topo · 1 atrás",
        "- Fonte: Fonte ATX preta",
        "",
        "Decoração",
        "- Planta: Planta pequena em vaso branco",
        "- Headset: Headset azul",
        "- Pôster: Pôster A2 com moldura preta",
      ].join("\n"),
    );
  });

  it("cena vazia vira texto vazio; sem linha em branco nas pontas", () => {
    expect(partsListAsText(buildPartsList(createEmptyScene()))).toBe("");
    expect(partsListAsText([])).toBe("");
    expect(partsListAsText(buildPartsList(sceneWith([{ slot: "extra", tipo: "relogio" }])))).toBe(
      "Mesa\n- Mesa: Mesa reta de 120 × 60 cm, estrutura branca · tampo de madeira\n\nDecoração\n- Relógio: Relógio retrô coral",
    );
  });

  it("não tem preço, moeda, link nem valor quebrado", () => {
    const text = partsListAsText(buildPartsList(FULL_SCENE));
    expect(text).not.toMatch(/R\$|US\$|https?:|www\.|undefined|NaN|\[object Object\]|null/u);
  });
});

import { describe, expect, expectTypeOf, it } from "vitest";
import { WALL_PALETTE } from "@/lib/panel/colors";
import { CASE_SIZES, CHAIR_TYPES, DESKMAT_SIZES, EXTRA_TYPES, MONITOR_FORMATS, MONITOR_SIZES } from "@/lib/pieces/options";
import {
  createEmptyScene,
  ModelIdSchema,
  NEW_SCENE_WALL_COLOR,
  parseScene,
  PC_RGB_FOLLOWS_ROOM,
  SCENE_LIGHTS,
  SCENE_VERSION,
  SceneSchema,
  type PcRgb,
  type Scene,
  type SceneLight,
  type SceneItem,
  type SlotId,
} from "@/lib/scene/schema";
import { MAX_SCENE_ITEMS, SLOT_IDS } from "@/lib/scene/slots";

function fullScene() {
  return {
    versao: 4,
    quarto: { modelo: "room_basic", cor_parede: "#2b2d42" },
    mesa: { modelo: "desk_120", cor: "#f1f1f1" },
    itens: [
      {
        slot: "pc",
        tamanho: "medio",
        estilo: "vidro",
        lateral: "vidro",
        ventoinhas: 2,
        cor: "#ffffff",
        rgb: "#ff3d3d",
        posicao: "chao",
        placa_de_video: { ventoinhas: 3, cor: "#1e1f24" },
      },
      { slot: "monitor", formato: "ultrawide_curvo", tamanho: 34, orientacao: "paisagem", cor: "#1e1f24" },
      { slot: "monitor", formato: "plano", tamanho: 24, orientacao: "retrato", suporte: "braco" },
      { slot: "teclado", formato: "65", cor: "#1e1f24", apoio_pulso: { cor: "#c9a47c" } },
      { slot: "mouse", cor: "#ffffff" },
      { slot: "tapete", tamanho: "90x40", cor: "#111111", desenho: "geometrico" },
      { slot: "cadeira", tipo: "ergonomica", cor: "#111111" },
      { slot: "extra", tipo: "planta", variante: "cacto" },
      { slot: "extra", tipo: "luminaria", superficie: "mesa" },
      { slot: "extra", tipo: "headset" },
    ],
  };
}

/** Um item válido de cada slot, só com os campos obrigatórios. */
const MINIMAL_ITEMS: Readonly<Record<SlotId, Record<string, unknown>>> = {
  pc: { slot: "pc", tamanho: "medio" },
  monitor: { slot: "monitor", formato: "plano", tamanho: 27 },
  teclado: { slot: "teclado", formato: "full" },
  mouse: { slot: "mouse" },
  tapete: { slot: "tapete", tamanho: "90x40" },
  cadeira: { slot: "cadeira", tipo: "gamer" },
  extra: { slot: "extra", tipo: "planta" },
};

function withItems(itens: unknown[]) {
  return { ...fullScene(), itens };
}

function expectError(input: unknown): string {
  const result = parseScene(input);
  if (result.ok) {
    throw new Error("esperava cena inválida");
  }
  return result.error;
}

function expectScene(input: unknown): Scene {
  const result = parseScene(input);
  if (!result.ok) {
    throw new Error(`esperava cena válida, recebeu: ${result.error}`);
  }
  return result.scene;
}

describe("parseScene", () => {
  it("aceita uma cena completa com todos os slots e devolve igual", () => {
    const input = fullScene();
    const scene = expectScene(input);
    expect(scene.versao).toBe(SCENE_VERSION);
    expect(scene).toEqual(input);
  });

  it("aceita a própria saída de novo sem mudanças, indo e voltando pelo JSON", () => {
    const scene = expectScene(fullScene());
    expect(expectScene(scene)).toEqual(scene);
    expect(SceneSchema.parse(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
  });

  it("aceita um item mínimo em cada slot", () => {
    for (const slot of SLOT_IDS) {
      expectScene(withItems([MINIMAL_ITEMS[slot]]));
    }
  });

  it("aceita cena sem itens e preenche os modelos padrão", () => {
    const scene = expectScene({
      versao: 4,
      quarto: { cor_parede: "#2b2d42" },
      mesa: { cor: "#f1f1f1" },
      itens: [],
    });
    expect(scene.quarto.modelo).toBe("room_basic");
    expect(scene.mesa.modelo).toBe("desk_120");
    expect(scene.itens).toEqual([]);
  });

  it("o monitor sem orientação fica em paisagem; os outros campos opcionais não são escritos", () => {
    const scene = expectScene(withItems([MINIMAL_ITEMS.pc, MINIMAL_ITEMS.monitor, MINIMAL_ITEMS.extra]));
    expect(scene.itens).toEqual([
      { slot: "pc", tamanho: "medio" },
      { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" },
      { slot: "extra", tipo: "planta" },
    ]);
  });

  it.each([1, 2, 3, 5, "4", null])("recusa a versão %j: só a 4 abre", (versao) => {
    expect(expectError({ ...fullScene(), versao })).toBe(
      "versao: versão da cena inválida: este site só abre a versão 4",
    );
  });

  it("recusa a cena da versão 3, com peças do catálogo, sem migrar", () => {
    const v3 = {
      versao: 3,
      quarto: { modelo: "room_basic", cor_parede: "#2b2d42" },
      mesa: { modelo: "desk_120", cor: "#f1f1f1" },
      itens: [
        { slot: "pc", produto_id: "gabinete", config: { gpu: "gpu-rtx" } },
        { slot: "monitor", produto_id: "monitor-27", orientacao: "paisagem" },
      ],
    };
    expect(expectError(v3)).toMatch(/^versao: versão da cena inválida/);
    expect(expectError({ ...v3, versao: 4 })).toContain('itens[0]: chaves desconhecidas: "produto_id", "config"');
  });

  it("rejeita entrada que não é objeto", () => {
    for (const input of [null, "cena", 42, []]) {
      expect(expectError(input)).not.toBe("");
    }
  });

  it.each(["#fff", "red", "#gggggg", "2b2d42", "#2b2d42 ", "#2b2d4200"])(
    "rejeita a cor inválida %j",
    (cor) => {
      expect(
        expectError({ ...fullScene(), mesa: { modelo: "desk_120", cor } }),
      ).toBe("mesa.cor: cor inválida: use hexadecimal no formato #rrggbb");
    },
  );

  it("normaliza cores para minúsculas", () => {
    const scene = expectScene({
      ...fullScene(),
      quarto: { modelo: "room_basic", cor_parede: "#2B2D42" },
      mesa: { modelo: "desk_120", cor: "#F1f1F1" },
      itens: [
        { slot: "pc", tamanho: "mini", cor: "#ABCDEF", placa_de_video: { ventoinhas: 2, cor: "#FF0000" } },
        { slot: "cadeira", tipo: "gamer", cor: "#AA00FF" },
      ],
    });
    expect(scene.quarto.cor_parede).toBe("#2b2d42");
    expect(scene.mesa.cor).toBe("#f1f1f1");
    expect(scene.itens).toEqual([
      { slot: "pc", tamanho: "mini", cor: "#abcdef", placa_de_video: { ventoinhas: 2, cor: "#ff0000" } },
      { slot: "cadeira", tipo: "gamer", cor: "#aa00ff" },
    ]);
  });

  it("rejeita dois itens no mesmo slot", () => {
    const error = expectError(
      withItems([MINIMAL_ITEMS.pc, MINIMAL_ITEMS.mouse, { slot: "pc", tamanho: "grande" }]),
    );
    expect(error).toBe('itens[2].slot: o slot "pc" aceita no máximo 1 item');
  });

  it("rejeita slot desconhecido", () => {
    expect(expectError(withItems([{ slot: "headset" }]))).toBe(
      "itens[0].slot: slot inválido: use um de pc, monitor, teclado, mouse, tapete, cadeira, extra",
    );
  });

  it("rejeita chaves desconhecidas em qualquer nível", () => {
    expect(expectError({ ...fullScene(), dono: "x" })).toMatch(/"dono"/);
    expect(
      expectError({
        ...fullScene(),
        quarto: { modelo: "room_basic", cor_parede: "#2b2d42", luz: 1 },
      }),
    ).toMatch(/^quarto: .*"luz"/);
    expect(expectError(withItems([{ slot: "mouse", preco: 10 }]))).toMatch(/^itens\[0\]: .*"preco"/);
    expect(
      expectError(withItems([{ slot: "pc", tamanho: "medio", placa_de_video: { ventoinhas: 2, vram: 8 } }])),
    ).toMatch(/^itens\[0\]\.placa_de_video: .*"vram"/);
  });

  it.each(["Room_Basic", "room-basic", "../room", "", "a".repeat(65)])(
    "rejeita o id de modelo %j",
    (modelo) => {
      expect(
        expectError({ ...fullScene(), quarto: { modelo, cor_parede: "#000000" } }),
      ).toBe(
        "quarto.modelo: id de modelo inválido: use até 64 letras minúsculas, números ou _",
      );
    },
  );

  it("junta vários erros em uma mensagem e resume o excesso", () => {
    const error = expectError({
      versao: 3,
      quarto: { modelo: "room_basic", cor_parede: "x" },
      mesa: { modelo: "desk_120", cor: "y" },
      itens: [
        { slot: "teclado", formato: "40" },
        { slot: "mouse", cor: "z" },
        { slot: "cadeira", tipo: "sofa" },
        { slot: "extra", tipo: "caneca" },
      ],
    });
    const parts = error.split("; ");
    expect(parts).toHaveLength(6);
    expect(parts[0]).toMatch(/^versao: /);
    expect(parts[1]).toBe(
      "quarto.cor_parede: cor inválida: use hexadecimal no formato #rrggbb",
    );
    expect(parts[5]).toBe("e mais 2 erros");
  });
});

describe("parseScene: casos de borda", () => {
  function withoutKey(key: "versao" | "quarto" | "mesa" | "itens") {
    const scene: Record<string, unknown> = fullScene();
    delete scene[key];
    return scene;
  }

  it.each(["versao", "quarto", "mesa", "itens"] as const)(
    "rejeita cena sem o campo %s",
    (key) => {
      expect(expectError(withoutKey(key))).toMatch(new RegExp(`^${key}: `));
    },
  );

  it("rejeita quarto sem cor de parede e mesa sem cor", () => {
    const error = expectError({
      ...fullScene(),
      quarto: { modelo: "room_basic" },
      mesa: { modelo: "desk_120" },
    });
    expect(error.split("; ")).toEqual([
      expect.stringMatching(/^quarto\.cor_parede: /),
      expect.stringMatching(/^mesa\.cor: /),
    ]);
  });

  it("mostra erros genéricos em português", () => {
    const error = expectError({
      ...fullScene(),
      quarto: { modelo: "room_basic" },
    });
    expect(error).toMatch(/^quarto\.cor_parede: /);
    expect(error).not.toMatch(/invalid|expected|received|required/i);
  });

  it("rejeita itens que não são lista", () => {
    expect(expectError({ ...fullScene(), itens: {} })).toMatch(/^itens: /);
  });

  it("rejeita cor inválida na parede e em todos os itens com cor", () => {
    expect(
      expectError({
        ...fullScene(),
        quarto: { modelo: "room_basic", cor_parede: "azul" },
      }),
    ).toBe(
      "quarto.cor_parede: cor inválida: use hexadecimal no formato #rrggbb",
    );
    for (const slot of SLOT_IDS) {
      expect(expectError(withItems([{ ...MINIMAL_ITEMS[slot], cor: "#fff" }]))).toBe(
        "itens[0].cor: cor inválida: use hexadecimal no formato #rrggbb",
      );
    }
  });

  it("aceita cor em todos os slots e normaliza", () => {
    for (const slot of SLOT_IDS) {
      const scene = expectScene(withItems([{ ...MINIMAL_ITEMS[slot], cor: "#ABC123" }]));
      expect(scene.itens[0]).toMatchObject({ slot, cor: "#abc123" });
    }
  });

  it("mantém modelos informados em vez dos padrões", () => {
    const scene = expectScene({
      ...fullScene(),
      quarto: { modelo: "room_loft", cor_parede: "#000000" },
      mesa: { modelo: "desk_l_160", cor: "#000000" },
    });
    expect(scene.quarto.modelo).toBe("room_loft");
    expect(scene.mesa.modelo).toBe("desk_l_160");
  });

  it("rejeita chaves de protótipo vindas de JSON sem poluir objetos", () => {
    const topLevel = JSON.parse(
      `{"__proto__":{"polluted":true},${JSON.stringify(fullScene()).slice(1)}`,
    ) as unknown;
    expect(expectError(topLevel)).toMatch(/"__proto__"/);
    const gpu = JSON.parse('{"ventoinhas":2,"__proto__":{"polluted":true}}') as unknown;
    expect(
      expectError(withItems([{ slot: "pc", tamanho: "medio", placa_de_video: gpu }])),
    ).toMatch(/^itens\[0\]\.placa_de_video: .*"__proto__"/);
    expect(
      expectError({ ...fullScene(), constructor: { prototype: {} } }),
    ).toMatch(/"constructor"/);
    expect((Object.prototype as Record<string, unknown>).polluted).toBeUndefined();
  });

  it.each(["PC", "__proto__", "constructor", "", null, 1])(
    "rejeita o slot %j",
    (slot) => {
      expect(expectError(withItems([{ slot }]))).toBe(
        "itens[0].slot: slot inválido: use um de pc, monitor, teclado, mouse, tapete, cadeira, extra",
      );
    },
  );

  it("rejeita item sem slot, item nulo e item que não é objeto", () => {
    expect(expectError(withItems([{ cor: "#000000" }]))).toMatch(
      /^itens\[0\]\.slot: slot inválido/,
    );
    expect(expectError(withItems([null]))).toMatch(/^itens\[0\]: /);
    expect(expectError(withItems(["mouse"]))).toMatch(/^itens\[0\]: /);
  });

  it.each(["teclado", "mouse", "tapete", "cadeira", "pc"] as const)(
    "rejeita dois itens no slot %s",
    (slot) => {
      expect(expectError(withItems([MINIMAL_ITEMS[slot], MINIMAL_ITEMS[slot]]))).toBe(
        `itens[1].slot: o slot "${slot}" aceita no máximo 1 item`,
      );
    },
  );

  it("aceita dois monitores e recusa o terceiro", () => {
    expectScene(withItems([MINIMAL_ITEMS.monitor, MINIMAL_ITEMS.monitor]));
    expect(
      expectError(withItems([MINIMAL_ITEMS.monitor, MINIMAL_ITEMS.monitor, MINIMAL_ITEMS.monitor])),
    ).toBe('itens[2].slot: o slot "monitor" aceita no máximo 2 itens');
  });

  it("relata o excesso de um slot uma vez só", () => {
    const extras = Array.from({ length: 18 }, () => MINIMAL_ITEMS.extra);
    expect(expectError(withItems(extras))).toBe(
      'itens[16].slot: o slot "extra" aceita no máximo 16 itens',
    );
  });

  it("conta o limite de cada slot separadamente", () => {
    const scene = expectScene(
      withItems([
        MINIMAL_ITEMS.extra,
        MINIMAL_ITEMS.pc,
        MINIMAL_ITEMS.extra,
        MINIMAL_ITEMS.monitor,
        MINIMAL_ITEMS.monitor,
        MINIMAL_ITEMS.extra,
      ]),
    );
    expect(scene.itens).toHaveLength(6);
  });

  it("não altera a entrada ao preencher padrões", () => {
    const input = {
      versao: 4,
      quarto: { cor_parede: "#2B2D42" },
      mesa: { cor: "#F1F1F1" },
      itens: [
        { slot: "pc", tamanho: "medio", cor: "#ABCDEF" },
        { slot: "monitor", formato: "plano", tamanho: 27 },
      ],
    };
    const snapshot = structuredClone(input);
    expectScene(input);
    expect(input).toStrictEqual(snapshot);
  });
});

describe("parseScene: opções do gabinete e da placa de vídeo", () => {
  const pc = (fields: Record<string, unknown>) => withItems([{ slot: "pc", tamanho: "medio", ...fields }]);

  it.each(CASE_SIZES)("aceita o tamanho %s sem estilo", (tamanho) => {
    expect(expectScene(withItems([{ slot: "pc", tamanho }])).itens[0]).toEqual({ slot: "pc", tamanho });
  });

  it.each(["classico", "malha", "madeira", "vidro", "panoramico"])("aceita o estilo %s na torre média", (estilo) => {
    expectScene(pc({ estilo }));
  });

  it("o estilo só existe na torre média", () => {
    expect(expectError(withItems([{ slot: "pc", tamanho: "grande", estilo: "vidro" }]))).toBe(
      "itens[0].estilo: o estilo só existe na torre média",
    );
  });

  it("recusa tamanho e estilo desconhecidos em pt-BR", () => {
    expect(expectError(withItems([{ slot: "pc", tamanho: "enorme" }]))).toBe(
      "itens[0].tamanho: tamanho do gabinete inválido: use compacto, mini, medio ou grande",
    );
    expect(expectError(withItems([{ slot: "pc" }]))).toMatch(/^itens\[0\]\.tamanho: /);
    expect(expectError(pc({ estilo: "rgb" }))).toBe(
      "itens[0].estilo: estilo do gabinete inválido: use classico, malha, madeira, vidro ou panoramico",
    );
  });

  it("a lateral é de vidro ou fechada; o panorâmico só tem a de vidro", () => {
    expectScene(pc({ lateral: "fechada" }));
    expectScene(pc({ estilo: "panoramico", lateral: "vidro" }));
    expect(expectError(pc({ estilo: "panoramico", lateral: "fechada" }))).toBe(
      "itens[0].lateral: o panorâmico só tem a lateral de vidro",
    );
    expect(expectError(pc({ lateral: "aberta" }))).toBe(
      "itens[0].lateral: lateral do gabinete inválida: use vidro ou fechada",
    );
  });

  it("as ventoinhas da frente só existem nos gabinetes que as mostram", () => {
    for (const ventoinhas of [0, 1, 2, 3]) {
      expectScene(pc({ estilo: "vidro", ventoinhas }));
    }
    expectScene(withItems([{ slot: "pc", tamanho: "grande", ventoinhas: 0 }]));
    expect(expectError(pc({ ventoinhas: 2 }))).toBe(
      "itens[0].ventoinhas: este gabinete não tem ventoinhas à mostra",
    );
    expect(expectError(pc({ estilo: "vidro", ventoinhas: 4 }))).toBe(
      "itens[0].ventoinhas: ventoinhas do gabinete inválidas: use 0, 1, 2 ou 3",
    );
  });

  it("a placa de vídeo tem 1, 2 ou 3 ventoinhas e a cor é opcional", () => {
    expect(expectScene(pc({ placa_de_video: { ventoinhas: 2 } })).itens[0]).toEqual({
      slot: "pc",
      tamanho: "medio",
      placa_de_video: { ventoinhas: 2 },
    });
    expectScene(pc({ placa_de_video: { ventoinhas: 1 } }));
    expect(expectError(pc({ placa_de_video: { ventoinhas: 4 } }))).toBe(
      "itens[0].placa_de_video.ventoinhas: ventoinhas da placa de vídeo inválidas: use 1, 2 ou 3",
    );
    expect(expectError(pc({ placa_de_video: {} }))).toMatch(/^itens\[0\]\.placa_de_video\.ventoinhas: /);
    expect(expectError(pc({ placa_de_video: { ventoinhas: 3, cor: "preta" } }))).toBe(
      "itens[0].placa_de_video.cor: cor inválida: use hexadecimal no formato #rrggbb",
    );
  });

  it("a placa de vídeo de turbina tem 1 ventoinha; a montagem e o RGB são opcionais", () => {
    const gpu = { ventoinhas: 1, turbina: true, montagem: "vertical", rgb: false, cor: "#f1f1f1" };
    expect(expectScene(pc({ placa_de_video: gpu })).itens[0]).toEqual({ slot: "pc", tamanho: "medio", placa_de_video: gpu });
    expect(expectError(pc({ placa_de_video: { ventoinhas: 2, turbina: true } }))).toBe(
      "itens[0].placa_de_video.ventoinhas: a placa de vídeo de turbina tem 1 ventoinha",
    );
    expect(expectError(pc({ placa_de_video: { ventoinhas: 1, turbina: false } }))).toBe(
      "itens[0].placa_de_video.turbina: turbina da placa de vídeo inválida: use true ou tire o campo",
    );
    expect(expectError(pc({ placa_de_video: { ventoinhas: 2, montagem: "deitada" } }))).toBe(
      "itens[0].placa_de_video.montagem: montagem da placa de vídeo inválida: use slot ou vertical",
    );
    expect(expectError(pc({ placa_de_video: { ventoinhas: 2, rgb: "sim" } }))).toBe(
      "itens[0].placa_de_video.rgb: RGB da peça inválido: use true ou false",
    );
  });

  it("o interior é opcional, campo a campo, e vai e volta igual", () => {
    const interior = {
      placa_mae: { tamanho: "matx", cor: "#f1f1f1" },
      cooler: { tipo: "water_cooler", radiador: 240, lugar: "frente", bomba: "tela", cor: "#f1f1f1", rgb: false },
      memoria: { pentes: 4, rgb: false, cor: "#f1f1f1" },
      fonte: { cor: "#f1f1f1" },
      ventoinhas: { frente: 0, topo: 2, traseira: 1, piso: 3, rgb: false, cor: "#f1f1f1" },
      cabos: { cor: "#ff3d3d" },
    };
    expect(expectScene(pc({ interior })).itens[0]).toEqual({ slot: "pc", tamanho: "medio", interior });
    for (const part of Object.keys(interior)) {
      expectScene(pc({ interior: { [part]: {} } }));
    }
    expectScene(pc({ interior: {} }));
  });

  it("o interior recusa valores fora da lista e o radiador fora do water cooler", () => {
    const wrong: [Record<string, unknown>, string][] = [
      [{ placa_mae: { tamanho: "eatx" } }, "placa_mae.tamanho: tamanho da placa-mãe inválido: use atx, matx ou itx"],
      [{ cooler: { tipo: "passivo" } }, "cooler.tipo: tipo de cooler inválido: use torre, torre_dupla, baixo ou water_cooler"],
      [{ cooler: { tipo: "water_cooler", radiador: 280 } }, "cooler.radiador: radiador inválido: use 120, 240 ou 360 mm"],
      [{ cooler: { tipo: "torre", radiador: 240 } }, "cooler.radiador: só o water cooler tem radiador e bomba"],
      [{ cooler: { bomba: "tela" } }, "cooler.bomba: só o water cooler tem radiador e bomba"],
      [{ memoria: { pentes: 3 } }, "memoria.pentes: pentes de memória inválidos: use 2 ou 4"],
      [{ ventoinhas: { traseira: 2 } }, "ventoinhas.traseira: ventoinha traseira inválida: use 0 ou 1"],
      [{ ventoinhas: { topo: 4 } }, "ventoinhas.topo: ventoinhas do topo inválidas: use de 0 a 3"],
      [{ fonte: { cor: "branca" } }, "fonte.cor: cor inválida: use hexadecimal no formato #rrggbb"],
      [{ cabos: true }, "cabos: "],
      [{ armazenamento: {} }, ': chave desconhecida: "armazenamento"'],
    ];
    for (const [interior, message] of wrong) {
      expect(expectError(pc({ interior }))).toContain(`itens[0].interior${message.startsWith(":") ? "" : "."}${message}`);
    }
  });

  it("o interior que não cabe no gabinete não é erro (a cena desenha o mais próximo)", () => {
    expectScene(
      withItems([
        {
          slot: "pc",
          tamanho: "compacto",
          placa_de_video: { ventoinhas: 3, montagem: "vertical" },
          interior: { placa_mae: { tamanho: "atx" }, cooler: { tipo: "water_cooler", radiador: 360 } },
        },
      ]),
    );
  });

  it("o PC recusa as chaves cpu, ram, armazenamento, fonte e config", () => {
    for (const key of ["cpu", "ram", "armazenamento", "fonte", "config"]) {
      expect(expectError(pc({ [key]: "x" }))).toBe(`itens[0]: chave desconhecida: "${key}"`);
    }
  });
});

describe("parseScene: opções do monitor", () => {
  const monitor = (fields: Record<string, unknown>) => withItems([{ slot: "monitor", ...fields }]);

  it("aceita cada formato com cada tamanho dele", () => {
    for (const formato of MONITOR_FORMATS) {
      for (const tamanho of MONITOR_SIZES[formato]) {
        expectScene(monitor({ formato, tamanho }));
      }
    }
  });

  it("recusa o tamanho que o formato não tem, em pt-BR", () => {
    expect(expectError(monitor({ formato: "plano", tamanho: 34 }))).toBe(
      "itens[0].tamanho: tamanho do monitor plano inválido: use 24, 27 ou 32 polegadas",
    );
    expect(expectError(monitor({ formato: "superwide_curvo", tamanho: 34 }))).toBe(
      "itens[0].tamanho: tamanho do monitor superwide_curvo inválido: use 49 polegadas",
    );
  });

  it.each(["27", null, Number.NaN, Number.POSITIVE_INFINITY])("recusa o tamanho %j", (tamanho) => {
    expect(expectError(monitor({ formato: "plano", tamanho }))).toMatch(/^itens\[0\]\.tamanho: /);
  });

  it("recusa formato desconhecido e monitor sem formato", () => {
    expect(expectError(monitor({ formato: "vertical", tamanho: 27 }))).toBe(
      "itens[0].formato: formato do monitor inválido: use plano, curvo, ultrawide_plano, ultrawide_curvo ou superwide_curvo",
    );
    expect(expectError(monitor({ tamanho: 27 }))).toMatch(/^itens\[0\]\.formato: /);
  });

  it("só o monitor plano fica em retrato", () => {
    expectScene(monitor({ formato: "plano", tamanho: 24, orientacao: "retrato" }));
    expect(expectError(monitor({ formato: "curvo", tamanho: 27, orientacao: "retrato" }))).toBe(
      "itens[0].orientacao: só o monitor plano fica em retrato",
    );
  });
});

describe("parseScene: teclado, tapete, cadeira e extras", () => {
  it.each(["60", "65", "75", "tkl", "96", "full"])("aceita o teclado %s", (formato) => {
    expectScene(withItems([{ slot: "teclado", formato }]));
  });

  it("recusa teclado sem formato ou com formato desconhecido", () => {
    expect(expectError(withItems([{ slot: "teclado" }]))).toMatch(/^itens\[0\]\.formato: /);
    expect(expectError(withItems([{ slot: "teclado", formato: "40" }]))).toBe(
      "itens[0].formato: formato inválido: use 60, 65, 75, tkl, 96, full",
    );
  });

  it("o apoio de pulso é opcional, com a cor dele", () => {
    const scene = expectScene(withItems([{ slot: "teclado", formato: "75", apoio_pulso: { cor: "#C9A47C" } }]));
    expect(scene.itens[0]).toEqual({ slot: "teclado", formato: "75", apoio_pulso: { cor: "#c9a47c" } });
    expectScene(withItems([{ slot: "teclado", formato: "75", apoio_pulso: {} }]));
    expect(expectError(withItems([{ slot: "teclado", formato: "75", apoio_pulso: { largura: 1 } }]))).toBe(
      'itens[0].apoio_pulso: chave desconhecida: "largura"',
    );
  });

  it.each(DESKMAT_SIZES)("aceita o tapete de %s", (tamanho) => {
    expectScene(withItems([{ slot: "tapete", tamanho }]));
  });

  it("recusa tapete de tamanho desconhecido e desenho desconhecido", () => {
    expect(expectError(withItems([{ slot: "tapete", tamanho: "30x30" }]))).toBe(
      "itens[0].tamanho: tamanho do tapete inválido: use 25x21, 80x30, 90x40 ou 120x60",
    );
    expect(expectError(withItems([{ slot: "tapete", tamanho: "90x40", desenho: "xadrez" }]))).toBe(
      "itens[0].desenho: desenho do tapete inválido: use liso, lua_estrelas ou geometrico",
    );
  });

  it.each(CHAIR_TYPES)("aceita a cadeira %s", (tipo) => {
    expectScene(withItems([{ slot: "cadeira", tipo }]));
  });

  it("recusa cadeira de tipo desconhecido", () => {
    expect(expectError(withItems([{ slot: "cadeira", tipo: "sofa" }]))).toBe(
      "itens[0].tipo: tipo de cadeira inválido: use gamer ou ergonomica",
    );
  });

  it("aceita cada tipo de extra, repetido", () => {
    const scene = expectScene(
      withItems([...EXTRA_TYPES.map((tipo) => ({ slot: "extra", tipo })), { slot: "extra", tipo: "planta" }]),
    );
    expect(scene.itens).toHaveLength(EXTRA_TYPES.length + 1);
  });

  it("a variante só existe nos tipos que têm, e só as do tipo", () => {
    expectScene(withItems([{ slot: "extra", tipo: "poster", variante: "a2" }]));
    expect(expectError(withItems([{ slot: "extra", tipo: "poster", variante: "a0" }]))).toBe(
      "itens[0].variante: variante inválida: use a3, a4, 25x36, 36x50 ou a2",
    );
    expect(expectError(withItems([{ slot: "extra", tipo: "webcam", variante: "padrao" }]))).toBe(
      'itens[0].variante: o extra "webcam" não tem variante',
    );
    expect(expectError(withItems([{ slot: "extra", tipo: "caneca" }]))).toMatch(
      /^itens\[0\]\.tipo: tipo de extra inválido: use headset, luminaria/,
    );
  });

  it("o id do extra é opcional, curto e único na cena", () => {
    const scene = expectScene(
      withItems([
        { slot: "extra", id: "e1", tipo: "planta" },
        { slot: "extra", id: "e2", tipo: "planta" },
        { slot: "extra", tipo: "planta" },
      ]),
    );
    expect(scene.itens.map((item) => (item.slot === "extra" ? item.id : null))).toEqual(["e1", "e2", undefined]);
    expect(
      expectError(withItems([{ slot: "extra", id: "e1", tipo: "planta" }, { slot: "extra", id: "e1", tipo: "headset" }])),
    ).toBe('itens[1].id: id do extra repetido: "e1"');
    for (const id of ["", "E1", "e-1", "x".repeat(17)]) {
      expect(expectError(withItems([{ slot: "extra", id, tipo: "planta" }]))).toBe(
        "itens[0].id: id do extra inválido: use até 16 letras minúsculas ou números",
      );
    }
  });
});

describe("parseScene: limites de tamanho", () => {
  it("mostra no máximo 3 chaves desconhecidas", () => {
    const input: Record<string, unknown> = fullScene();
    for (let index = 0; index < 20_000; index += 1) {
      input[`k${index}`] = index;
    }
    expect(expectError(input)).toBe(
      'chaves desconhecidas: "k0", "k1", "k2" e mais 19997',
    );
  });

  it("corta chave desconhecida enorme", () => {
    const input = { ...fullScene(), ["x".repeat(1_000_000)]: 1 };
    expect(expectError(input)).toBe(
      `chave desconhecida: "${"x".repeat(39)}…"`,
    );
  });

  it("não parte um emoji ao cortar a chave", () => {
    const input = { ...fullScene(), [`${"a".repeat(38)}😀😀`]: 1 };
    expect(expectError(input)).toBe(
      `chave desconhecida: "${"a".repeat(38)}…"`,
    );
  });

  it("limita cada erro a 180 caracteres e a mensagem a 1.000", () => {
    const longKeys = (prefix: string) =>
      Object.fromEntries(
        Array.from({ length: 5 }, (_, index) => [
          `${prefix}${"\u0001".repeat(1000)}${index}`,
          1,
        ]),
      );
    const error = expectError({
      ...fullScene(),
      ...longKeys("raiz"),
      quarto: { modelo: "room_basic", cor_parede: "#000000", ...longKeys("q") },
      mesa: { modelo: "desk_120", cor: "#000000", ...longKeys("m") },
      itens: ["a", "b", "c"].map((id) => ({ slot: "extra", tipo: "planta", ...longKeys(id) })),
    });
    const parts = error.split("; ");
    expect(parts).toHaveLength(6);
    for (const part of parts) {
      expect(part.length).toBeLessThanOrEqual(180);
    }
    expect(parts[5]).toBe("e mais 1 erro");
    expect(error.length).toBeLessThanOrEqual(1000);
  });

  it(`recusa mais de ${MAX_SCENE_ITEMS} itens antes de validar cada um`, () => {
    const hugeList = Array.from({ length: 100_000 }, () => "lixo");
    expect(expectError(withItems(hugeList))).toBe(`itens: a cena aceita no máximo ${MAX_SCENE_ITEMS} itens`);
    expect(expectError(withItems(hugeList.slice(0, MAX_SCENE_ITEMS + 1)))).toBe(
      `itens: a cena aceita no máximo ${MAX_SCENE_ITEMS} itens`,
    );
  });

  it(`o schema também limita a lista a ${MAX_SCENE_ITEMS} itens`, () => {
    const items = Array.from({ length: MAX_SCENE_ITEMS + 1 }, () => MINIMAL_ITEMS.extra);
    const result = SceneSchema.safeParse(withItems(items));
    expect(result.error?.issues[0]).toMatchObject({
      path: ["itens"],
      message: `a cena aceita no máximo ${MAX_SCENE_ITEMS} itens`,
    });
  });

  it("corta a variante longa antes de comparar", () => {
    expect(expectError(withItems([{ slot: "extra", tipo: "poster", variante: "x".repeat(21) }]))).toMatch(
      /^itens\[0\]\.variante: /,
    );
  });
});

describe("schemas de id exportados", () => {
  it("validam id de modelo com as mesmas regras da cena", () => {
    expect(ModelIdSchema.safeParse("desk_120").success).toBe(true);
    expect(ModelIdSchema.safeParse("desk-120").success).toBe(false);
  });
});

describe("createEmptyScene", () => {
  it("cria uma cena válida, sem itens e com cores padrão", () => {
    const scene = createEmptyScene();
    expect(scene).toEqual({
      versao: 4,
      quarto: { modelo: "room_basic", cor_parede: "#41485d" },
      mesa: { modelo: "desk_120", cor: "#f1f1f1" },
      itens: [],
    });
    expect(expectScene(scene)).toEqual(scene);
  });

  it("a parede da cena nova é a Ardósia, a primeira da paleta; o Azul-noite continua nela", () => {
    expect(createEmptyScene().quarto.cor_parede).toBe(NEW_SCENE_WALL_COLOR);
    expect(WALL_PALETTE.shown[0]).toBe(NEW_SCENE_WALL_COLOR);
    const label = (hex: string) => WALL_PALETTE.colors.find((swatch) => swatch.hex === hex)?.label;
    expect(label(NEW_SCENE_WALL_COLOR)).toBe("Ardósia");
    expect(label("#2b2d42")).toBe("Azul-noite");
  });

  it("devolve um objeto novo a cada chamada", () => {
    const first = createEmptyScene();
    first.itens.push({ slot: "mouse" });
    expect(createEmptyScene().itens).toEqual([]);
  });

  it("a cena sem cor de parede é recusada, sem ganhar a cor nova", () => {
    expect(
      expectError({ versao: 4, quarto: { modelo: "room_basic" }, mesa: { cor: "#f1f1f1" }, itens: [] }),
    ).toMatch(/^quarto\.cor_parede: /);
  });
});

describe("tipos da cena", () => {
  it("os slots dos itens são exatamente os SlotId", () => {
    expectTypeOf<SceneItem["slot"]>().toEqualTypeOf<SlotId>();
  });

  it("a orientação do monitor é paisagem ou retrato", () => {
    expectTypeOf<
      Extract<SceneItem, { slot: "monitor" }>["orientacao"]
    >().toEqualTypeOf<"paisagem" | "retrato">();
  });

  it("o suporte do monitor é opcional: pe ou braco", () => {
    expectTypeOf<
      Extract<SceneItem, { slot: "monitor" }>["suporte"]
    >().toEqualTypeOf<"pe" | "braco" | undefined>();
  });

  it("a superfície do extra é opcional: mesa, prateleira, chao ou parede", () => {
    expectTypeOf<
      Extract<SceneItem, { slot: "extra" }>["superficie"]
    >().toEqualTypeOf<"mesa" | "prateleira" | "chao" | "parede" | undefined>();
  });

  it("nenhum item tem id de produto", () => {
    expectTypeOf<SceneItem>().not.toHaveProperty("produto_id");
  });
});

describe("suporte do monitor e superfície dos extras", () => {
  /** Os slots de um item só e os dois monitores: 7 itens além dos extras. */
  const MAIN_ITEMS = [
    { slot: "pc", tamanho: "medio" },
    { slot: "monitor", formato: "ultrawide_plano", tamanho: 34, orientacao: "paisagem", suporte: "braco" },
    { slot: "monitor", formato: "plano", tamanho: 24, orientacao: "retrato", suporte: "braco" },
    { slot: "teclado", formato: "75" },
    { slot: "mouse" },
    { slot: "tapete", tamanho: "90x40" },
    { slot: "cadeira", tipo: "gamer" },
  ];
  const v4 = (itens: unknown[]) => ({ ...createEmptyScene(), itens });
  const extras = (length: number) =>
    Array.from({ length }, (_, index) => ({
      slot: "extra",
      tipo: "planta",
      superficie: (["mesa", "chao", "parede"] as const)[index % 3],
    }));

  it("monitor no braço (paisagem e retrato) e extras com superfície vão e voltam iguais", () => {
    const input = v4([
      ...MAIN_ITEMS,
      { slot: "extra", tipo: "luminaria", superficie: "mesa", cor: "#ffcc00" },
      { slot: "extra", tipo: "headset", superficie: "mesa" },
      { slot: "extra", tipo: "planta", superficie: "chao" },
      { slot: "extra", tipo: "poster", superficie: "parede" },
      { slot: "extra", tipo: "relogio" },
    ]);
    const scene = expectScene(input);
    expect(scene).toEqual(input);
    expect(expectScene(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
    expect(SceneSchema.parse(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
  });

  it("aceita o pé escrito no campo; sem o campo, a cena não ganha o padrão escrito", () => {
    const scene = expectScene(
      v4([
        { slot: "monitor", formato: "plano", tamanho: 27, suporte: "pe" },
        { slot: "monitor", formato: "plano", tamanho: 27 },
        { slot: "extra", tipo: "planta" },
      ]),
    );
    expect(scene.itens).toEqual([
      { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem", suporte: "pe" },
      { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" },
      { slot: "extra", tipo: "planta" },
    ]);
    expect(Object.hasOwn(scene.itens[1]!, "suporte")).toBe(false);
    expect(Object.hasOwn(scene.itens[2]!, "superficie")).toBe(false);
  });

  it.each(["braço", "Braco", "BRACO", "parede", "", null, 1, true])(
    "recusa o suporte %j em pt-BR",
    (suporte) => {
      expect(expectError(v4([{ slot: "monitor", formato: "plano", tamanho: 27, suporte }]))).toBe(
        "itens[0].suporte: suporte inválido: use pe ou braco",
      );
    },
  );

  it.each(["shelf", "chão", "Mesa", "desk", "floor", "", null, 0])(
    "recusa a superfície %j em pt-BR",
    (superficie) => {
      expect(expectError(v4([{ slot: "extra", tipo: "planta", superficie }]))).toBe(
        "itens[0].superficie: superfície inválida: use mesa, prateleira, chao ou parede",
      );
    },
  );

  it("suporte só no monitor e superfície só no extra", () => {
    expect(expectError(v4([{ slot: "teclado", formato: "full", suporte: "braco" }]))).toBe(
      'itens[0]: chave desconhecida: "suporte"',
    );
    expect(expectError(v4([{ slot: "mouse", superficie: "mesa" }]))).toBe(
      'itens[0]: chave desconhecida: "superficie"',
    );
    expect(expectError(v4([{ slot: "monitor", formato: "plano", tamanho: 27, superficie: "mesa" }]))).toBe(
      'itens[0]: chave desconhecida: "superficie"',
    );
    expect(expectError(v4([{ slot: "extra", tipo: "planta", suporte: "pe" }]))).toBe(
      'itens[0]: chave desconhecida: "suporte"',
    );
  });

  it("aceita 16 extras, vários na mesma superfície, com a cena cheia (23 itens)", () => {
    const scene = expectScene(v4([...MAIN_ITEMS, ...extras(16)]));
    expect(scene.itens).toHaveLength(23);
    const onDesk = expectScene(
      v4(Array.from({ length: 16 }, () => ({ slot: "extra", tipo: "relogio", superficie: "mesa" }))),
    );
    expect(onDesk.itens).toHaveLength(16);
  });

  it("recusa o 17º extra pelo limite do slot", () => {
    expect(expectError(v4(extras(17)))).toBe('itens[16].slot: o slot "extra" aceita no máximo 16 itens');
    expect(expectError(v4([...MAIN_ITEMS.slice(0, 6), ...extras(17)]))).toBe(
      'itens[22].slot: o slot "extra" aceita no máximo 16 itens',
    );
  });
});

describe("luz colorida do quarto (ambiente)", () => {
  const withAmbient = (ambiente: unknown) => ({ ...createEmptyScene(), ambiente });

  it("sem o campo, a cena abre igual e não ganha ambiente", () => {
    const input = createEmptyScene();
    const scene = expectScene(structuredClone(input));
    expect(scene).toEqual(input);
    expect(Object.hasOwn(scene, "ambiente")).toBe(false);
    expect(JSON.stringify(scene)).toBe(JSON.stringify(input));
  });

  it.each([
    [{ cor: "#9050ff", intensidade: 0.7 }],
    [{ cor: "#9050ff", intensidade: 0 }],
    [{ cor: "#9050ff", intensidade: 1 }],
  ])("aceita %j e devolve igual, indo e voltando pelo JSON", (ambiente) => {
    const scene = expectScene(withAmbient(ambiente));
    expect(scene.ambiente).toEqual(ambiente);
    expect(expectScene(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
    expect(SceneSchema.parse(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
  });

  it("normaliza a cor para minúsculas, como as outras", () => {
    expect(expectScene(withAmbient({ cor: "#9050FF", intensidade: 0.5 })).ambiente).toEqual({
      cor: "#9050ff",
      intensidade: 0.5,
    });
  });

  it.each([-0.1, 1.01, 2, Number.NaN, Number.POSITIVE_INFINITY, "0.5", null, true])(
    "recusa a intensidade %j em pt-BR",
    (intensidade) => {
      expect(expectError(withAmbient({ cor: "#9050ff", intensidade }))).toBe(
        "ambiente.intensidade: intensidade da luz do quarto inválida: use um número de 0 a 1",
      );
    },
  );

  it.each(["roxo", "#90f", "#9050ffaa", ""])("recusa a cor %j em pt-BR", (cor) => {
    expect(expectError(withAmbient({ cor, intensidade: 0.5 }))).toBe(
      "ambiente.cor: cor inválida: use hexadecimal no formato #rrggbb",
    );
  });

  it("exige cor e intensidade e recusa chave desconhecida", () => {
    expect(expectError(withAmbient({ cor: "#9050ff" }))).toMatch(/^ambiente\.intensidade: /);
    expect(expectError(withAmbient({ intensidade: 0.5 }))).toMatch(/^ambiente\.cor: /);
    expect(expectError(withAmbient({ cor: "#9050ff", intensidade: 0.5, brilho: 1 }))).toBe(
      'ambiente: chave desconhecida: "brilho"',
    );
    expect(expectError(withAmbient("roxo"))).toMatch(/^ambiente: /);
  });
});

describe("fitas de LED (fitas)", () => {
  const withStrips = (fitas: unknown) => ({ ...createEmptyScene(), fitas });

  it("sem o campo, a cena abre igual e não ganha fitas", () => {
    const input = createEmptyScene();
    const scene = expectScene(structuredClone(input));
    expect(Object.hasOwn(scene, "fitas")).toBe(false);
    expect(JSON.stringify(scene)).toBe(JSON.stringify(input));
  });

  it.each([
    [{ mesa: true }],
    [{ monitor: true }],
    [{ mesa: true, monitor: true, cor: "#ff4fa8" }],
    [{ mesa: false, monitor: true }],
  ])("aceita %j e devolve igual, indo e voltando pelo JSON", (fitas) => {
    const scene = expectScene(withStrips(fitas));
    expect(scene.fitas).toEqual(fitas);
    expect(expectScene(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
    expect(SceneSchema.parse(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
  });

  it("normaliza a cor para minúsculas, como as outras", () => {
    expect(expectScene(withStrips({ mesa: true, cor: "#FF4FA8" })).fitas).toEqual({ mesa: true, cor: "#ff4fa8" });
  });

  it.each(["rosa", "#f4a", "#ff4fa8aa", ""])("recusa a cor %j em pt-BR", (cor) => {
    expect(expectError(withStrips({ mesa: true, cor }))).toBe(
      "fitas.cor: cor inválida: use hexadecimal no formato #rrggbb",
    );
  });

  it("recusa lugar que não é sim ou não, chave desconhecida e fitas que não são objeto", () => {
    expect(expectError(withStrips({ mesa: "sim" }))).toMatch(/^fitas\.mesa: /);
    expect(expectError(withStrips({ monitor: 1 }))).toMatch(/^fitas\.monitor: /);
    expect(expectError(withStrips({ mesa: true, teto: true }))).toBe('fitas: chave desconhecida: "teto"');
    expect(expectError(withStrips({ prateleira: "sim" }))).toMatch(/^fitas\.prateleira: /);
    expect(expectError(withStrips(true))).toMatch(/^fitas: /);
  });
});

describe("prateleira flutuante (prateleira)", () => {
  const withShelf = (prateleira: unknown) => ({ ...createEmptyScene(), prateleira });

  it("sem o campo, a cena abre igual e não ganha prateleira", () => {
    const input = createEmptyScene();
    const scene = expectScene(structuredClone(input));
    expect(Object.hasOwn(scene, "prateleira")).toBe(false);
    expect(JSON.stringify(scene)).toBe(JSON.stringify(input));
  });

  it.each([
    [{}],
    [{ cor: "#1e1f24" }],
    [{ painel: true }],
    [{ painel: true, cor_painel: "#ff4fa8" }],
    [{ painel: true, cor_painel: "ambiente" }],
    [{ cor: "#f1f1f1", painel: false }],
  ])("aceita %j e devolve igual, indo e voltando pelo JSON", (prateleira) => {
    const scene = expectScene(withShelf(prateleira));
    expect(scene.prateleira).toEqual(prateleira);
    expect(expectScene(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
    expect(SceneSchema.parse(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
  });

  it("aceita a fita na prateleira junto das outras", () => {
    const scene = expectScene({ ...withShelf({}), fitas: { prateleira: true, cor: "#ff4fa8" } });
    expect(scene.fitas).toEqual({ prateleira: true, cor: "#ff4fa8" });
  });

  it("normaliza as cores para minúsculas, como as outras", () => {
    expect(expectScene(withShelf({ cor: "#ABCDEF", painel: true, cor_painel: "#FF4FA8" })).prateleira).toEqual({
      cor: "#abcdef",
      painel: true,
      cor_painel: "#ff4fa8",
    });
  });

  it("recusa cores inválidas, painel que não é sim ou não e chave desconhecida, em pt-BR", () => {
    expect(expectError(withShelf({ cor: "branca" }))).toBe(
      "prateleira.cor: cor inválida: use hexadecimal no formato #rrggbb",
    );
    for (const cor_painel of ["roxo", "#f4a", "AMBIENTE", ""]) {
      expect(expectError(withShelf({ painel: true, cor_painel }))).toBe(
        'prateleira.cor_painel: cor do painel inválida: use "ambiente" ou hexadecimal no formato #rrggbb',
      );
    }
    expect(expectError(withShelf({ painel: "sim" }))).toMatch(/^prateleira\.painel: /);
    expect(expectError(withShelf({ largura: 1 }))).toBe('prateleira: chave desconhecida: "largura"');
    expect(expectError(withShelf(true))).toMatch(/^prateleira: /);
  });
});

describe("papel de parede do monitor (papel_de_parede)", () => {
  const v4 = (itens: unknown[]) => ({ ...createEmptyScene(), itens });

  it("o papel é opcional: um dos cinco temas", () => {
    expectTypeOf<
      Extract<SceneItem, { slot: "monitor" }>["papel_de_parede"]
    >().toEqualTypeOf<"floresta" | "galaxia" | "abstrato" | "escuro" | "jogo" | undefined>();
  });

  it("cada monitor com o seu papel vai e volta igual; sem o campo, a cena não ganha um padrão", () => {
    const input = v4([
      { slot: "monitor", formato: "curvo", tamanho: 32, orientacao: "paisagem", papel_de_parede: "floresta" },
      { slot: "monitor", formato: "plano", tamanho: 24, orientacao: "retrato", suporte: "braco", papel_de_parede: "galaxia" },
    ]);
    const scene = expectScene(input);
    expect(scene).toEqual(input);
    expect(SceneSchema.parse(JSON.parse(JSON.stringify(scene)))).toEqual(scene);

    const plain = expectScene(v4([MINIMAL_ITEMS.monitor]));
    expect(Object.hasOwn(plain.itens[0]!, "papel_de_parede")).toBe(false);
  });

  it.each(["Floresta", "galáxia", "neve", "", null, 1])("recusa o papel %j em pt-BR", (papel) => {
    expect(expectError(v4([{ ...MINIMAL_ITEMS.monitor, papel_de_parede: papel }]))).toBe(
      "itens[0].papel_de_parede: papel de parede inválido: use floresta, galaxia, abstrato, escuro ou jogo",
    );
  });
});

describe("lado do segundo monitor (lado)", () => {
  const v4 = (itens: unknown[]) => ({ ...createEmptyScene(), itens });
  const main = { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" };
  const second = (extra: Record<string, unknown> = {}) => ({ ...main, tamanho: 24, ...extra });

  it("o lado é opcional: esquerda ou direita", () => {
    expectTypeOf<Extract<SceneItem, { slot: "monitor" }>["lado"]>().toEqualTypeOf<"esquerda" | "direita" | undefined>();
  });

  it.each(["esquerda", "direita"] as const)("o segundo à %s vai e volta igual", (lado) => {
    const input = v4([main, second({ lado })]);
    const scene = expectScene(input);
    expect(scene).toEqual(input);
    expect(SceneSchema.parse(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
  });

  it("sem o campo, o segundo fica sem ele (à direita): a cena não ganha o padrão escrito", () => {
    const scene = expectScene(v4([main, second()]));
    expect(scene.itens.some((item) => Object.hasOwn(item, "lado"))).toBe(false);
  });

  it.each(["Esquerda", "meio", "left", "", null, 1])("recusa o lado %j em pt-BR", (lado) => {
    expect(expectError(v4([main, second({ lado })]))).toBe(
      "itens[1].lado: lado do segundo monitor inválido: use esquerda ou direita",
    );
  });

  it.each(["esquerda", "direita"] as const)("o principal (o primeiro monitor da lista) não tem lado, nem %s", (lado) => {
    expect(expectError(v4([{ ...main, lado }, second()]))).toBe("itens[0].lado: o lado só existe no segundo monitor");
    expect(expectError(v4([{ ...main, lado }]))).toBe("itens[0].lado: o lado só existe no segundo monitor");
    // O principal é o primeiro monitor, mesmo depois de outras peças.
    expect(expectError(v4([MINIMAL_ITEMS.pc, { ...main, lado }, second({ lado })]))).toBe(
      "itens[1].lado: o lado só existe no segundo monitor",
    );
    expect(expectScene(v4([MINIMAL_ITEMS.pc, main, MINIMAL_ITEMS.mouse, second({ lado })])).itens[3]).toMatchObject({ lado });
  });

  it("lado só no monitor", () => {
    expect(expectError(v4([{ slot: "teclado", formato: "full", lado: "esquerda" }]))).toBe(
      'itens[0]: chave desconhecida: "lado"',
    );
  });

  it("a versão da cena não muda", () => {
    expect(SCENE_VERSION).toBe(4);
  });
});

describe("posição do gabinete e lado do gaveteiro", () => {
  const v4 = (scene: Partial<Scene>) => ({ ...createEmptyScene(), ...scene });
  const pc = (extra: Record<string, unknown> = {}) => ({ slot: "pc", tamanho: "medio", ...extra });

  it.each(["chao", "mesa_direita", "mesa_esquerda"] as const)("a posição %s vai e volta igual", (posicao) => {
    const input = v4({ itens: [{ slot: "pc", tamanho: "medio", posicao }] });
    const scene = expectScene(input);
    expect(scene).toEqual(input);
    expect(SceneSchema.parse(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
  });

  it.each(["esquerda", "direita"] as const)("o gaveteiro à %s vai e volta igual", (gaveteiro) => {
    const empty = createEmptyScene();
    const input = v4({ mesa: { ...empty.mesa, modelo: "desk_120_drawers", gaveteiro } });
    expect(expectScene(input)).toEqual(input);
  });

  it("a mesa de dois gaveteiros entra sem mudar a versão, com ou sem o campo do gaveteiro", () => {
    const empty = createEmptyScene();
    for (const mesa of [
      { ...empty.mesa, modelo: "desk_160_drawers" },
      { ...empty.mesa, modelo: "desk_160_drawers", gaveteiro: "direita" as const },
    ]) {
      const input = v4({ mesa });
      expect(expectScene(input)).toEqual(input);
      expect(expectScene(input).versao).toBe(4);
    }
  });

  it("sem os campos, a cena não ganha o padrão escrito", () => {
    const scene = expectScene(v4({ itens: [pc() as SceneItem] }));
    expect(Object.hasOwn(scene.itens[0]!, "posicao")).toBe(false);
    expect(Object.hasOwn(scene.mesa, "gaveteiro")).toBe(false);
  });

  it("os campos são opcionais e só aceitam os valores do schema", () => {
    expectTypeOf<Extract<SceneItem, { slot: "pc" }>["posicao"]>().toEqualTypeOf<
      "chao" | "mesa_direita" | "mesa_esquerda" | undefined
    >();
    expectTypeOf<Scene["mesa"]["gaveteiro"]>().toEqualTypeOf<"esquerda" | "direita" | undefined>();
  });

  it.each(["mesa", "Mesa_direita", "direita", "chão", "", null, 1])("recusa a posição %j em pt-BR", (posicao) => {
    expect(expectError(v4({ itens: [pc({ posicao }) as SceneItem] }))).toBe(
      "itens[0].posicao: posição do gabinete inválida: use chao, mesa_direita ou mesa_esquerda",
    );
  });

  it.each(["meio", "Direita", "right", "", null, true])("recusa o gaveteiro %j em pt-BR", (gaveteiro) => {
    const empty = createEmptyScene();
    expect(expectError({ ...empty, mesa: { ...empty.mesa, gaveteiro } })).toBe(
      "mesa.gaveteiro: lado do gaveteiro inválido: use esquerda ou direita",
    );
  });

  it("posição só no PC", () => {
    const mouse = { slot: "mouse", posicao: "chao" } as unknown as SceneItem;
    expect(expectError(v4({ itens: [mouse] }))).toBe('itens[0]: chave desconhecida: "posicao"');
  });
});

describe("cor do RGB do PC (rgb)", () => {
  const withRgb = (rgb: unknown) => ({
    ...createEmptyScene(),
    itens: [{ slot: "pc", tamanho: "medio", cor: "#1e1f24", rgb }],
  });

  it("sem o campo, a cena não ganha o padrão escrito e volta igual", () => {
    const input = { ...createEmptyScene(), itens: [{ slot: "pc", tamanho: "medio" }] };
    const scene = expectScene(structuredClone(input));
    expect(Object.hasOwn(scene.itens[0]!, "rgb")).toBe(false);
    expect(JSON.stringify(scene)).toBe(JSON.stringify(input));
  });

  it.each(["#ff3d3d", PC_RGB_FOLLOWS_ROOM])("aceita %j e devolve igual, indo e voltando pelo JSON", (rgb) => {
    const scene = expectScene(withRgb(rgb));
    expect(scene).toEqual(withRgb(rgb));
    expect(SceneSchema.parse(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
  });

  it("normaliza a cor para minúsculas, como as outras", () => {
    const [pc] = expectScene(withRgb("#FF3D3D")).itens;
    expect(pc?.slot === "pc" && pc.rgb).toBe("#ff3d3d");
  });

  it.each(["vermelho", "#f00", "#ff3d3daa", "", "AMBIENTE", "Ambiente", null, 3, true])(
    "recusa %j em pt-BR, com a mesma mensagem",
    (rgb) => {
      expect(expectError(withRgb(rgb))).toBe(
        'itens[0].rgb: cor do RGB inválida: use "ambiente" ou hexadecimal no formato #rrggbb',
      );
    },
  );

  it("o tipo é a cor ou \"ambiente\", opcional", () => {
    expectTypeOf<PcRgb>().toEqualTypeOf<string>();
    expectTypeOf<Extract<SceneItem, { slot: "pc" }>["rgb"]>().toEqualTypeOf<string | undefined>();
  });
});

describe("luz da cena (luz)", () => {
  const withLight = (luz: unknown) => ({ ...createEmptyScene(), luz });

  it("sem o campo, a cena abre igual e não ganha a luz escrita", () => {
    const input = createEmptyScene();
    const scene = expectScene(structuredClone(input));
    expect(Object.hasOwn(scene, "luz")).toBe(false);
    expect(JSON.stringify(scene)).toBe(JSON.stringify(input));
  });

  it.each(SCENE_LIGHTS)("aceita %j e devolve igual, indo e voltando pelo JSON", (luz) => {
    const scene = expectScene(withLight(luz));
    expect(scene).toEqual(withLight(luz));
    expect(SceneSchema.parse(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
  });

  it.each(["day", "night", "Dia", "NOITE", "", null, 1, true, { luz: "dia" }])(
    "recusa %j em pt-BR",
    (luz) => {
      expect(expectError(withLight(luz))).toBe("luz: luz da cena inválida: use dia ou noite");
    },
  );

  it("o tipo aceita só dia, noite ou nada", () => {
    expectTypeOf<Scene["luz"]>().toEqualTypeOf<SceneLight | undefined>();
    expectTypeOf<SceneLight>().toEqualTypeOf<"dia" | "noite">();
  });
});

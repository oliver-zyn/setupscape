import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, expectTypeOf, it } from "vitest";
import { WALL_SWATCHES } from "@/lib/panel/colors";
import {
  createEmptyScene,
  ModelIdSchema,
  NEW_SCENE_WALL_COLOR,
  parseScene,
  PC_RGB_FOLLOWS_ROOM,
  ProductIdSchema,
  SceneSchema,
  type PcRgb,
  type Scene,
  type SceneItem,
  type SlotId,
} from "@/lib/scene/schema";
import { SLOT_IDS } from "@/lib/scene/slots";

const CASE_ID = "3f1c9a2e-7b4d-4e8a-9c1f-2a6b5d8e0f13";

function fullScene() {
  return {
    versao: 1,
    quarto: { modelo: "room_basic", cor_parede: "#2b2d42" },
    mesa: { modelo: "desk_120", cor: "#f1f1f1" },
    itens: [
      {
        slot: "pc",
        produto_id: CASE_ID,
        config: {
          cpu: "cpu-ryzen-7",
          gpu: "gpu_rtx",
          ram: "ram-32gb",
          armazenamento: ["ssd-1tb", "hdd-2tb"],
          fonte: "fonte-750w",
          cor: "#ffffff",
        },
      },
      { slot: "monitor", produto_id: "monitor-27-144", quantidade: 2 },
      { slot: "teclado", produto_id: "teclado-60", cor: "#1e1f24" },
      { slot: "mouse", produto_id: "mouse-basico" },
      { slot: "cadeira", produto_id: "cadeira-gamer-1", cor: "#111111" },
      { slot: "extra", produto_id: "planta-pequena" },
      { slot: "extra", produto_id: "luminaria" },
      { slot: "extra", produto_id: "headset" },
    ],
  };
}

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
  it("aceita uma cena completa com todos os slots", () => {
    const input = fullScene();
    const scene = expectScene(input);
    expect(scene.versao).toBe(3);
    const others = (itens: readonly { slot: string }[]) => itens.filter((item) => item.slot !== "monitor");
    expect(others(scene.itens)).toEqual(others(input.itens));
    expect(scene.itens.filter((item) => item.slot === "monitor")).toEqual([
      { slot: "monitor", produto_id: "monitor-27-144", orientacao: "paisagem" },
      { slot: "monitor", produto_id: "monitor-27-144", orientacao: "paisagem" },
    ]);
  });

  it("aceita a própria saída de novo sem mudanças", () => {
    const scene = expectScene(fullScene());
    expect(expectScene(scene)).toEqual(scene);
  });

  it("aceita um item mínimo em cada slot", () => {
    for (const slot of SLOT_IDS) {
      expectScene(withItems([{ slot, produto_id: "peca-1" }]));
    }
  });

  it("aceita cena sem itens e preenche os modelos padrão", () => {
    const scene = expectScene({
      versao: 1,
      quarto: { cor_parede: "#2b2d42" },
      mesa: { cor: "#f1f1f1" },
      itens: [],
    });
    expect(scene.quarto.modelo).toBe("room_basic");
    expect(scene.mesa.modelo).toBe("desk_120");
    expect(scene.itens).toEqual([]);
  });

  it("na versão 1, monitor sem quantidade vira um em paisagem; pc ganha config vazio", () => {
    const scene = expectScene(
      withItems([
        { slot: "pc", produto_id: "gabinete" },
        { slot: "monitor", produto_id: "monitor" },
      ]),
    );
    expect(scene.itens).toEqual([
      { slot: "pc", produto_id: "gabinete", config: {} },
      { slot: "monitor", produto_id: "monitor", orientacao: "paisagem" },
    ]);
  });

  it("rejeita versão que não é 1, 2 nem 3", () => {
    expect(expectError({ ...fullScene(), versao: 4 })).toMatch(/^versao: /);
    expect(expectError({ ...fullScene(), versao: "1" })).toMatch(/^versao: /);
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
        { slot: "pc", produto_id: "gabinete", config: { cor: "#ABCDEF" } },
        { slot: "cadeira", produto_id: "cadeira", cor: "#AA00FF" },
      ],
    });
    expect(scene.quarto.cor_parede).toBe("#2b2d42");
    expect(scene.mesa.cor).toBe("#f1f1f1");
    expect(scene.itens).toEqual([
      { slot: "pc", produto_id: "gabinete", config: { cor: "#abcdef" } },
      { slot: "cadeira", produto_id: "cadeira", cor: "#aa00ff" },
    ]);
  });

  it("rejeita dois itens no mesmo slot", () => {
    const error = expectError(
      withItems([
        { slot: "pc", produto_id: "gabinete-a" },
        { slot: "mouse", produto_id: "mouse" },
        { slot: "pc", produto_id: "gabinete-b" },
      ]),
    );
    expect(error).toBe('itens[2].slot: o slot "pc" aceita no máximo 1 item');
  });

  it("aceita três extras e rejeita o quarto", () => {
    const extras = ["a", "b", "c", "d"].map((id) => ({
      slot: "extra",
      produto_id: `extra-${id}`,
    }));
    expectScene(withItems(extras.slice(0, 3)));
    expect(expectError(withItems(extras))).toBe(
      'itens[3].slot: o slot "extra" aceita no máximo 3 itens',
    );
  });

  it.each([0, 3, 1.5, -1, "2"])(
    "rejeita quantidade de monitor %j",
    (quantidade) => {
      expect(
        expectError(
          withItems([{ slot: "monitor", produto_id: "monitor", quantidade }]),
        ),
      ).toMatch(/^itens\[0\]\.quantidade: /);
    },
  );

  it("rejeita slot desconhecido", () => {
    expect(
      expectError(withItems([{ slot: "headset", produto_id: "headset" }])),
    ).toBe(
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
    expect(
      expectError(
        withItems([{ slot: "mouse", produto_id: "mouse", preco: 10 }]),
      ),
    ).toMatch(/^itens\[0\]: .*"preco"/);
    expect(
      expectError(
        withItems([{ slot: "monitor", produto_id: "monitor", cor: "#000000" }]),
      ),
    ).toMatch(/^itens\[0\]: .*"cor"/);
    expect(
      expectError(
        withItems([
          { slot: "pc", produto_id: "gabinete", config: { ram_gb: 32 } },
        ]),
      ),
    ).toMatch(/^itens\[0\]\.config: .*"ram_gb"/);
  });

  it.each([
    "../x",
    "a b",
    "",
    " peca",
    "<script>",
    "Peca-1",
    "-peca",
    "_peca",
    "peca/1",
    "peca\n",
    "a".repeat(65),
  ])("rejeita o id de produto %j", (produto_id) => {
    expect(expectError(withItems([{ slot: "mouse", produto_id }]))).toBe(
      "itens[0].produto_id: id de produto inválido: use até 64 letras minúsculas, números, _ ou -",
    );
  });

  it("aceita UUID minúsculo e slug como id de produto", () => {
    expectScene(withItems([{ slot: "mouse", produto_id: CASE_ID }]));
    expectScene(withItems([{ slot: "mouse", produto_id: "mouse_basico-2" }]));
    expectScene(withItems([{ slot: "mouse", produto_id: "a".repeat(64) }]));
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

  it.each([
    ["cpu numérico", { cpu: 123 }, /^itens\[0\]\.config\.cpu: /],
    ["gpu com id malicioso", { gpu: "../gpu" }, /^itens\[0\]\.config\.gpu: /],
    ["armazenamento como texto", { armazenamento: "ssd" }, /^itens\[0\]\.config\.armazenamento: /],
    [
      "armazenamento com id inválido",
      { armazenamento: ["ssd", "SSD 2"] },
      /^itens\[0\]\.config\.armazenamento\[1\]: /,
    ],
    [
      "mais de 4 armazenamentos",
      { armazenamento: ["a", "b", "c", "d", "e"] },
      /^itens\[0\]\.config\.armazenamento: /,
    ],
    ["cor inválida", { cor: "branco" }, /^itens\[0\]\.config\.cor: /],
    ["config como lista", [], /^itens\[0\]\.config: /],
  ])("rejeita config do pc com %s", (_caso, config, path) => {
    expect(
      expectError(withItems([{ slot: "pc", produto_id: "gabinete", config }])),
    ).toMatch(path);
  });

  it("junta vários erros em uma mensagem e resume o excesso", () => {
    const error = expectError({
      versao: 4,
      quarto: { modelo: "room_basic", cor_parede: "x" },
      mesa: { modelo: "desk_120", cor: "y" },
      itens: [
        { slot: "teclado", produto_id: "A" },
        { slot: "mouse", produto_id: "B" },
        { slot: "cadeira", produto_id: "C" },
        { slot: "extra", produto_id: "D" },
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

  it("rejeita cor inválida na parede e nos itens com cor", () => {
    expect(
      expectError({
        ...fullScene(),
        quarto: { modelo: "room_basic", cor_parede: "azul" },
      }),
    ).toBe(
      "quarto.cor_parede: cor inválida: use hexadecimal no formato #rrggbb",
    );
    for (const slot of ["teclado", "mouse", "cadeira", "extra"]) {
      expect(
        expectError(withItems([{ slot, produto_id: "peca", cor: "#fff" }])),
      ).toBe("itens[0].cor: cor inválida: use hexadecimal no formato #rrggbb");
    }
  });

  it("aceita cor em todos os slots com cor e normaliza", () => {
    for (const slot of ["teclado", "mouse", "cadeira", "extra"]) {
      const scene = expectScene(
        withItems([{ slot, produto_id: "peca", cor: "#ABC123" }]),
      );
      expect(scene.itens[0]).toEqual({ slot, produto_id: "peca", cor: "#abc123" });
    }
  });

  it.each(["../desk", "Desk_120", "desk-120", "desk 120", ""])(
    "rejeita o id de modelo da mesa %j",
    (modelo) => {
      expect(
        expectError({ ...fullScene(), mesa: { modelo, cor: "#000000" } }),
      ).toBe(
        "mesa.modelo: id de modelo inválido: use até 64 letras minúsculas, números ou _",
      );
    },
  );

  it("mantém modelos informados em vez dos padrões", () => {
    const scene = expectScene({
      ...fullScene(),
      quarto: { modelo: "room_loft", cor_parede: "#000000" },
      mesa: { modelo: "desk_l_160", cor: "#000000" },
    });
    expect(scene.quarto.modelo).toBe("room_loft");
    expect(scene.mesa.modelo).toBe("desk_l_160");
  });

  it.each([
    ["mesa", { ...fullScene(), mesa: { modelo: "desk_120", cor: "#000000", altura: 75 } }, /^mesa: .*"altura"/],
    ["item pc com cor fora do config", withItems([{ slot: "pc", produto_id: "gabinete", cor: "#000000" }]), /^itens\[0\]: .*"cor"/],
    ["item pc com quantidade", withItems([{ slot: "pc", produto_id: "gabinete", quantidade: 2 }]), /^itens\[0\]: .*"quantidade"/],
    ["extra com quantidade", withItems([{ slot: "extra", produto_id: "planta", quantidade: 2 }]), /^itens\[0\]: .*"quantidade"/],
    ["teclado com config", withItems([{ slot: "teclado", produto_id: "teclado", config: {} }]), /^itens\[0\]: .*"config"/],
    ["monitor com config", withItems([{ slot: "monitor", produto_id: "monitor", config: {} }]), /^itens\[0\]: .*"config"/],
  ])("rejeita chave desconhecida em %s", (_caso, input, message) => {
    expect(expectError(input)).toMatch(message);
  });

  it("rejeita chaves de protótipo vindas de JSON sem poluir objetos", () => {
    const topLevel = JSON.parse(
      `{"__proto__":{"polluted":true},${JSON.stringify(fullScene()).slice(1)}`,
    ) as unknown;
    expect(expectError(topLevel)).toMatch(/"__proto__"/);

    const config = JSON.parse('{"__proto__":{"polluted":true}}') as unknown;
    expect(
      expectError(withItems([{ slot: "pc", produto_id: "gabinete", config }])),
    ).toMatch(/^itens\[0\]\.config: .*"__proto__"/);

    expect(
      expectError({ ...fullScene(), constructor: { prototype: {} } }),
    ).toMatch(/"constructor"/);
    expect((Object.prototype as Record<string, unknown>).polluted).toBeUndefined();
  });

  it.each(["PC", "__proto__", "constructor", "", null, 1])(
    "rejeita o slot %j",
    (slot) => {
      expect(expectError(withItems([{ slot, produto_id: "peca" }]))).toBe(
        "itens[0].slot: slot inválido: use um de pc, monitor, teclado, mouse, tapete, cadeira, extra",
      );
    },
  );

  it("rejeita item sem slot, item nulo e item que não é objeto", () => {
    expect(expectError(withItems([{ produto_id: "peca" }]))).toMatch(
      /^itens\[0\]\.slot: slot inválido/,
    );
    expect(expectError(withItems([null]))).toMatch(/^itens\[0\]: /);
    expect(expectError(withItems(["mouse"]))).toMatch(/^itens\[0\]: /);
  });

  it.each([
    ["ausente", {}],
    ["numérico", { produto_id: 123 }],
    ["nulo", { produto_id: null }],
  ])("rejeita produto_id %s", (_caso, extra) => {
    expect(expectError(withItems([{ slot: "mouse", ...extra }]))).toMatch(
      /^itens\[0\]\.produto_id: /,
    );
  });

  it.each(["teclado", "mouse", "cadeira", "monitor"])(
    "rejeita dois itens no slot %s",
    (slot) => {
      expect(
        expectError(
          withItems([
            { slot, produto_id: "peca-a" },
            { slot, produto_id: "peca-b" },
          ]),
        ),
      ).toBe(`itens[1].slot: o slot "${slot}" aceita no máximo 1 item`);
    },
  );

  it("relata o excesso de um slot uma vez só", () => {
    const extras = ["a", "b", "c", "d", "e", "f"].map((id) => ({
      slot: "extra",
      produto_id: `extra-${id}`,
    }));
    expect(expectError(withItems(extras))).toBe(
      'itens[3].slot: o slot "extra" aceita no máximo 3 itens',
    );
  });

  it("conta o limite de cada slot separadamente", () => {
    const scene = expectScene(
      withItems([
        { slot: "extra", produto_id: "extra-a" },
        { slot: "pc", produto_id: "gabinete" },
        { slot: "extra", produto_id: "extra-b" },
        { slot: "monitor", produto_id: "monitor", quantidade: 2 },
        { slot: "extra", produto_id: "extra-c" },
      ]),
    );
    expect(scene.itens).toHaveLength(6);
  });

  it.each([1, 2])("aceita monitor com quantidade %j", (quantidade) => {
    const scene = expectScene(
      withItems([{ slot: "monitor", produto_id: "monitor", quantidade }]),
    );
    expect(scene.itens).toEqual(
      Array.from({ length: quantidade }, () => ({
        slot: "monitor",
        produto_id: "monitor",
        orientacao: "paisagem",
      })),
    );
  });

  it.each([
    ["nula", null],
    ["NaN", Number.NaN],
    ["infinita", Number.POSITIVE_INFINITY],
  ])("rejeita quantidade de monitor %s", (_caso, quantidade) => {
    expect(
      expectError(
        withItems([{ slot: "monitor", produto_id: "monitor", quantidade }]),
      ),
    ).toMatch(/^itens\[0\]\.quantidade: /);
  });

  it("aceita armazenamento com 0 e com 4 ids", () => {
    for (const armazenamento of [[], ["a", "b", "c", "d"]]) {
      const scene = expectScene(
        withItems([
          { slot: "pc", produto_id: "gabinete", config: { armazenamento } },
        ]),
      );
      expect(scene.itens[0]).toEqual({
        slot: "pc",
        produto_id: "gabinete",
        config: { armazenamento },
      });
    }
  });

  it("não acrescenta campos ausentes ao config parcial do pc", () => {
    const scene = expectScene(
      withItems([
        { slot: "pc", produto_id: "gabinete", config: { cpu: "cpu-ryzen-5" } },
      ]),
    );
    const [pc] = scene.itens;
    expect(pc?.slot === "pc" && Object.keys(pc.config)).toEqual(["cpu"]);
  });

  it("não altera a entrada ao preencher padrões", () => {
    const input = {
      versao: 1,
      quarto: { cor_parede: "#2B2D42" },
      mesa: { cor: "#F1F1F1" },
      itens: [
        { slot: "pc", produto_id: "gabinete" },
        { slot: "monitor", produto_id: "monitor" },
      ],
    };
    const snapshot = structuredClone(input);
    expectScene(input);
    expect(input).toStrictEqual(snapshot);
  });
});

describe("parseScene: limites de tamanho", () => {
  function elevenExtras() {
    return Array.from({ length: 11 }, (_, index) => ({
      slot: "extra",
      produto_id: `extra-${index}`,
    }));
  }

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
      itens: ["a", "b", "c"].map((id) => ({
        slot: "extra",
        produto_id: `extra-${id}`,
        ...longKeys(id),
      })),
    });
    const parts = error.split("; ");
    expect(parts).toHaveLength(6);
    for (const part of parts) {
      expect(part.length).toBeLessThanOrEqual(180);
    }
    expect(parts[5]).toBe("e mais 1 erro");
    expect(error.length).toBeLessThanOrEqual(1000);
  });

  it("recusa mais de 10 itens antes de validar cada um", () => {
    expect(expectError(withItems(elevenExtras()))).toBe(
      "itens: a cena aceita no máximo 10 itens",
    );
    const hugeList = Array.from({ length: 100_000 }, () => "lixo");
    expect(expectError(withItems(hugeList))).toBe(
      "itens: a cena aceita no máximo 10 itens",
    );
  });

  it("na versão 3, recusa mais de 23 itens antes de validar cada um", () => {
    const v3 = (itens: unknown[]) => ({ ...withItems(itens), versao: 3 });
    const hugeList = Array.from({ length: 100_000 }, () => "lixo");
    expect(expectError(v3(hugeList))).toBe("itens: a cena aceita no máximo 23 itens");
    expect(expectError(v3(hugeList.slice(0, 24)))).toBe("itens: a cena aceita no máximo 23 itens");
  });

  it("o schema também limita a lista a 23 itens", () => {
    const items = Array.from({ length: 24 }, (_, index) => ({ slot: "extra", produto_id: `extra-${index}` }));
    const result = SceneSchema.safeParse({ ...withItems(items), versao: 3 });
    expect(result.error?.issues[0]).toMatchObject({
      path: ["itens"],
      message: "a cena aceita no máximo 23 itens",
    });
  });

  it("explica a quantidade de monitor aceita", () => {
    expect(
      expectError(
        withItems([{ slot: "monitor", produto_id: "monitor", quantidade: 3 }]),
      ),
    ).toBe("itens[0].quantidade: quantidade inválida: use 1 ou 2");
  });
});

describe("schemas de id exportados", () => {
  it("validam id de produto e de modelo com as mesmas regras da cena", () => {
    expect(ProductIdSchema.safeParse(CASE_ID).success).toBe(true);
    expect(ProductIdSchema.safeParse("../x").success).toBe(false);
    expect(ModelIdSchema.safeParse("desk_120").success).toBe(true);
    expect(ModelIdSchema.safeParse("desk-120").success).toBe(false);
  });
});

describe("createEmptyScene", () => {
  it("cria uma cena válida, sem itens e com cores padrão", () => {
    const scene = createEmptyScene();
    expect(scene).toEqual({
      versao: 3,
      quarto: { modelo: "room_basic", cor_parede: "#41485d" },
      mesa: { modelo: "desk_120", cor: "#f1f1f1" },
      itens: [],
    });
    expect(expectScene(scene)).toEqual(scene);
  });

  it("a parede da cena nova é a Ardósia, a primeira da paleta; o Azul-noite continua nela", () => {
    expect(createEmptyScene().quarto.cor_parede).toBe(NEW_SCENE_WALL_COLOR);
    expect(WALL_SWATCHES[0]).toEqual({ label: "Ardósia", hex: NEW_SCENE_WALL_COLOR });
    expect(WALL_SWATCHES).toContainEqual({ label: "Azul-noite", hex: "#2b2d42" });
  });

  it("devolve um objeto novo a cada chamada", () => {
    const first = createEmptyScene();
    first.itens.push({ slot: "mouse", produto_id: "mouse" });
    expect(createEmptyScene().itens).toEqual([]);
  });
});

describe("parseScene: tapete (mousepad ou desk mat)", () => {
  /** Uma cena salva antes do tapete existir, como está nos links da rodada 1. */
  const OLD_SCENE = {
    versao: 1,
    quarto: { modelo: "room_basic", cor_parede: "#2b2d42" },
    mesa: { modelo: "desk_120", cor: "#f1f1f1" },
    itens: [
      { slot: "pc", produto_id: CASE_ID, config: { gpu: "gpu_rtx", cor: "#ffffff" } },
      { slot: "monitor", produto_id: "monitor-27-144", quantidade: 1 },
      { slot: "teclado", produto_id: "teclado-60" },
      { slot: "mouse", produto_id: "mouse-basico", cor: "#1e1f24" },
      { slot: "cadeira", produto_id: "cadeira-gamer-1" },
      { slot: "extra", produto_id: "luminaria" },
    ],
  };

  it("cena antiga, sem o tapete, abre igual na versão 3 e sem campo novo", () => {
    const scene = expectScene(structuredClone(OLD_SCENE));
    expect(scene).toEqual({
      ...OLD_SCENE,
      versao: 3,
      itens: OLD_SCENE.itens.map((item) =>
        item.slot === "monitor"
          ? { slot: "monitor", produto_id: item.produto_id, orientacao: "paisagem" }
          : item,
      ),
    });
    expect(scene.itens.some((item) => item.slot === "tapete")).toBe(false);
  });

  it("aceita o tapete como item opcional da versão 1, com cor normalizada", () => {
    const input = {
      ...OLD_SCENE,
      itens: [...OLD_SCENE.itens, { slot: "tapete", produto_id: "desk-mat-90x40-preto", cor: "#C0392B" }],
    };
    const scene = expectScene(input);
    expect(scene.versao).toBe(3);
    expect(scene.itens.at(-1)).toEqual({
      slot: "tapete",
      produto_id: "desk-mat-90x40-preto",
      cor: "#c0392b",
    });
    expect(expectScene(withItems([{ slot: "tapete", produto_id: "mousepad-25x21-preto" }])).itens).toEqual([
      { slot: "tapete", produto_id: "mousepad-25x21-preto" },
    ]);
  });

  it("aceita um tapete só e nenhuma chave além de produto e cor", () => {
    expect(
      expectError(
        withItems([
          { slot: "tapete", produto_id: "mousepad-25x21-preto" },
          { slot: "tapete", produto_id: "desk-mat-90x40-preto" },
        ]),
      ),
    ).toBe('itens[1].slot: o slot "tapete" aceita no máximo 1 item');
    expect(
      expectError(withItems([{ slot: "tapete", produto_id: "desk-mat-90x40-preto", tamanho: "90x40" }])),
    ).toBe('itens[0]: chave desconhecida: "tamanho"');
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
});

describe("parede de cenas salvas: a cor nova não muda nada", () => {
  /** Cenas da versão 1 guardadas antes do schema 2 (Vitrine001, Vitrine002 e outras). */
  const fixtures = (
    JSON.parse(
      readFileSync(path.join(process.cwd(), "src/lib/scene/fixtures/v1-assemblies.json"), "utf8"),
    ) as { cases: { scene: { quarto: { cor_parede: string } } }[] }
  ).cases;

  it("cenas v1 dos links antigos abrem com a parede que gravaram", () => {
    expect(fixtures.length).toBeGreaterThan(0);
    for (const { scene } of fixtures) {
      expect(expectScene(scene).quarto.cor_parede).toBe(scene.quarto.cor_parede.toLowerCase());
    }
  });

  it.each([1, 2, 3])("cena v%i com o azul-noite antigo continua azul-noite", (versao) => {
    const scene = expectScene({
      versao,
      quarto: { modelo: "room_basic", cor_parede: "#2b2d42" },
      mesa: { modelo: "desk_120", cor: "#f1f1f1" },
      itens: [],
    });
    expect(scene.quarto.cor_parede).toBe("#2b2d42");
  });

  it.each([1, 2, 3])("cena v%i sem cor de parede é recusada, sem ganhar a cor nova", (versao) => {
    expect(
      expectError({ versao, quarto: { modelo: "room_basic" }, mesa: { cor: "#f1f1f1" }, itens: [] }),
    ).toMatch(/^quarto\.cor_parede: /);
  });
});

describe("versão 3: suporte do monitor e superfície dos extras", () => {
  /** Os slots de um item só e os dois monitores: 7 itens além dos extras. */
  const MAIN_ITEMS = [
    { slot: "pc", produto_id: "gabinete", config: {} },
    { slot: "monitor", produto_id: "monitor-34", orientacao: "paisagem", suporte: "braco" },
    { slot: "monitor", produto_id: "monitor-24", orientacao: "retrato", suporte: "braco" },
    { slot: "teclado", produto_id: "teclado", formato: "75" },
    { slot: "mouse", produto_id: "mouse" },
    { slot: "tapete", produto_id: "desk-mat" },
    { slot: "cadeira", produto_id: "cadeira" },
  ];

  const v3 = (itens: unknown[]) => ({ ...createEmptyScene(), itens });
  const extras = (length: number) =>
    Array.from({ length }, (_, index) => ({
      slot: "extra",
      produto_id: `extra-${index}`,
      superficie: (["mesa", "chao", "parede"] as const)[index % 3],
    }));

  it("monitor no braço (paisagem e retrato) e extras com superfície vão e voltam iguais", () => {
    const input = v3([
      ...MAIN_ITEMS,
      { slot: "extra", produto_id: "luminaria", superficie: "mesa", cor: "#ffcc00" },
      { slot: "extra", produto_id: "headset", superficie: "mesa" },
      { slot: "extra", produto_id: "caneca", superficie: "mesa" },
      { slot: "extra", produto_id: "planta", superficie: "chao" },
      { slot: "extra", produto_id: "poster", superficie: "parede" },
      { slot: "extra", produto_id: "quadro" },
    ]);
    const scene = expectScene(input);
    expect(scene).toEqual(input);
    expect(expectScene(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
    expect(SceneSchema.parse(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
  });

  it("aceita o pé escrito no campo; sem o campo, a cena não ganha o padrão escrito", () => {
    const scene = expectScene(
      v3([
        { slot: "monitor", produto_id: "monitor-a", suporte: "pe" },
        { slot: "monitor", produto_id: "monitor-b" },
        { slot: "extra", produto_id: "planta" },
      ]),
    );
    expect(scene.itens).toEqual([
      { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem", suporte: "pe" },
      { slot: "monitor", produto_id: "monitor-b", orientacao: "paisagem" },
      { slot: "extra", produto_id: "planta" },
    ]);
    expect(Object.hasOwn(scene.itens[1]!, "suporte")).toBe(false);
    expect(Object.hasOwn(scene.itens[2]!, "superficie")).toBe(false);
  });

  it.each(["braço", "Braco", "BRACO", "parede", "", null, 1, true])(
    "recusa o suporte %j em pt-BR",
    (suporte) => {
      expect(expectError(v3([{ slot: "monitor", produto_id: "monitor", suporte }]))).toBe(
        "itens[0].suporte: suporte inválido: use pe ou braco",
      );
    },
  );

  it.each(["shelf", "chão", "Mesa", "desk", "floor", "", null, 0])(
    "recusa a superfície %j em pt-BR",
    (superficie) => {
      expect(expectError(v3([{ slot: "extra", produto_id: "planta", superficie }]))).toBe(
        "itens[0].superficie: superfície inválida: use mesa, prateleira, chao ou parede",
      );
    },
  );

  it("suporte só no monitor e superfície só no extra", () => {
    expect(expectError(v3([{ slot: "teclado", produto_id: "teclado", suporte: "braco" }]))).toBe(
      'itens[0]: chave desconhecida: "suporte"',
    );
    expect(expectError(v3([{ slot: "mouse", produto_id: "mouse", superficie: "mesa" }]))).toBe(
      'itens[0]: chave desconhecida: "superficie"',
    );
    expect(expectError(v3([{ slot: "monitor", produto_id: "monitor", superficie: "mesa" }]))).toBe(
      'itens[0]: chave desconhecida: "superficie"',
    );
    expect(expectError(v3([{ slot: "extra", produto_id: "planta", suporte: "pe" }]))).toBe(
      'itens[0]: chave desconhecida: "suporte"',
    );
  });

  it("aceita 16 extras, vários na mesma superfície, com a cena cheia (23 itens)", () => {
    const scene = expectScene(v3([...MAIN_ITEMS, ...extras(16)]));
    expect(scene.itens).toHaveLength(23);
    const onDesk = expectScene(
      v3(Array.from({ length: 16 }, (_, index) => ({ slot: "extra", produto_id: `copo-${index}`, superficie: "mesa" }))),
    );
    expect(onDesk.itens).toHaveLength(16);
  });

  it("recusa o 17º extra pelo limite do slot", () => {
    expect(expectError(v3(extras(17)))).toBe('itens[16].slot: o slot "extra" aceita no máximo 16 itens');
    expect(expectError(v3([...MAIN_ITEMS.slice(0, 6), ...extras(17)]))).toBe(
      'itens[22].slot: o slot "extra" aceita no máximo 16 itens',
    );
  });

  it("os outros slots continuam com os mesmos limites", () => {
    const monitor = { slot: "monitor", produto_id: "monitor", suporte: "braco" };
    expect(expectError(v3([monitor, monitor, monitor]))).toBe(
      'itens[2].slot: o slot "monitor" aceita no máximo 2 itens',
    );
    expect(expectError(v3([{ slot: "pc", produto_id: "a" }, { slot: "pc", produto_id: "b" }]))).toBe(
      'itens[1].slot: o slot "pc" aceita no máximo 1 item',
    );
  });
});

describe("versão 3: luz colorida do quarto (ambiente)", () => {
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

  it("as versões 1 e 2 não têm o campo: ele só existe na 3", () => {
    const v2 = { ...createEmptyScene(), versao: 2, ambiente: { cor: "#9050ff", intensidade: 0.5 } };
    expect(expectError(v2)).toBe('chave desconhecida: "ambiente"');
    expect(expectError({ ...v2, versao: 1 })).toBe('chave desconhecida: "ambiente"');
  });
});

describe("versão 3: fitas de LED (fitas)", () => {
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

  it("as versões 1 e 2 não têm o campo: ele só existe na 3", () => {
    const v2 = { ...createEmptyScene(), versao: 2, fitas: { mesa: true } };
    expect(expectError(v2)).toBe('chave desconhecida: "fitas"');
    expect(expectError({ ...v2, versao: 1 })).toBe('chave desconhecida: "fitas"');
  });
});

describe("versão 3: prateleira flutuante (prateleira)", () => {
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

  it("as versões 1 e 2 não têm o campo e migram sem ele", () => {
    const v2 = { ...createEmptyScene(), versao: 2 };
    expect(expectError({ ...v2, prateleira: {} })).toBe('chave desconhecida: "prateleira"');
    expect(expectError({ ...v2, versao: 1, prateleira: {} })).toBe('chave desconhecida: "prateleira"');
    for (const versao of [1, 2]) {
      const scene = expectScene({ ...v2, versao });
      expect(Object.hasOwn(scene, "prateleira")).toBe(false);
      expect(scene.fitas).toBeUndefined();
    }
  });
});

describe("versão 3: papel de parede do monitor (papel_de_parede)", () => {
  const v3 = (itens: unknown[]) => ({ ...createEmptyScene(), itens });

  it("o papel é opcional: um dos cinco temas", () => {
    expectTypeOf<
      Extract<SceneItem, { slot: "monitor" }>["papel_de_parede"]
    >().toEqualTypeOf<"floresta" | "galaxia" | "abstrato" | "escuro" | "jogo" | undefined>();
  });

  it("cada monitor com o seu papel vai e volta igual; sem o campo, a cena não ganha um padrão", () => {
    const input = v3([
      { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem", papel_de_parede: "floresta" },
      { slot: "monitor", produto_id: "monitor-b", orientacao: "retrato", suporte: "braco", papel_de_parede: "galaxia" },
    ]);
    const scene = expectScene(input);
    expect(scene).toEqual(input);
    expect(SceneSchema.parse(JSON.parse(JSON.stringify(scene)))).toEqual(scene);

    const plain = expectScene(v3([{ slot: "monitor", produto_id: "monitor-a" }]));
    expect(Object.hasOwn(plain.itens[0]!, "papel_de_parede")).toBe(false);
  });

  it.each(["Floresta", "galáxia", "neve", "", null, 1])("recusa o papel %j em pt-BR", (papel) => {
    expect(expectError(v3([{ slot: "monitor", produto_id: "monitor", papel_de_parede: papel }]))).toBe(
      "itens[0].papel_de_parede: papel de parede inválido: use floresta, galaxia, abstrato, escuro ou jogo",
    );
  });

  it("as versões 1 e 2 migram sem o campo, e não o aceitam", () => {
    const v2 = {
      ...createEmptyScene(),
      versao: 2,
      itens: [{ slot: "monitor", produto_id: "monitor-a", orientacao: "retrato" }],
    };
    const migrated = expectScene(v2);
    expect(migrated.itens).toEqual([{ slot: "monitor", produto_id: "monitor-a", orientacao: "retrato" }]);
    expect(Object.hasOwn(migrated.itens[0]!, "papel_de_parede")).toBe(false);
    const v1 = { ...createEmptyScene(), versao: 1, itens: [{ slot: "monitor", produto_id: "monitor-a", quantidade: 2 }] };
    expect(expectScene(v1).itens.every((item) => !Object.hasOwn(item, "papel_de_parede"))).toBe(true);

    const withField = { ...v2, itens: [{ ...v2.itens[0], papel_de_parede: "floresta" }] };
    expect(expectError(withField)).toMatch(/papel_de_parede/);
  });
});

describe("versão 3: posição do gabinete e lado do gaveteiro", () => {
  const v3 = (scene: Partial<Scene>) => ({ ...createEmptyScene(), ...scene });
  const pc = (extra: Record<string, unknown> = {}) => ({ slot: "pc", produto_id: "gabinete", config: {}, ...extra });

  it.each(["chao", "mesa_direita", "mesa_esquerda"] as const)("a posição %s vai e volta igual", (posicao) => {
    const input = v3({ itens: [{ slot: "pc", produto_id: "gabinete", config: {}, posicao }] });
    const scene = expectScene(input);
    expect(scene).toEqual(input);
    expect(SceneSchema.parse(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
  });

  it.each(["esquerda", "direita"] as const)("o gaveteiro à %s vai e volta igual", (gaveteiro) => {
    const empty = createEmptyScene();
    const input = v3({ mesa: { ...empty.mesa, modelo: "desk_120_drawers", gaveteiro } });
    expect(expectScene(input)).toEqual(input);
  });

  it("sem os campos, a cena não ganha o padrão escrito", () => {
    const scene = expectScene(v3({ itens: [pc() as SceneItem] }));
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
    expect(expectError(v3({ itens: [pc({ posicao }) as SceneItem] }))).toBe(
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
    const mouse = { slot: "mouse", produto_id: "mouse", posicao: "chao" } as unknown as SceneItem;
    expect(expectError(v3({ itens: [mouse] }))).toBe('itens[0]: chave desconhecida: "posicao"');
  });
});

describe("versão 3: cor do RGB do PC (config.rgb)", () => {
  const withRgb = (rgb: unknown, extra: Record<string, unknown> = {}) => ({
    ...createEmptyScene(),
    itens: [{ slot: "pc", produto_id: "gabinete", config: { cor: "#1e1f24", rgb, ...extra } }],
  });

  it("sem o campo, a cena não ganha o padrão escrito e volta igual", () => {
    const input = { ...createEmptyScene(), itens: [{ slot: "pc", produto_id: "gabinete", config: {} }] };
    const scene = expectScene(structuredClone(input));
    expect(scene.itens[0]?.slot === "pc" && Object.hasOwn(scene.itens[0].config, "rgb")).toBe(false);
    expect(JSON.stringify(scene)).toBe(JSON.stringify(input));
  });

  it.each(["#ff3d3d", PC_RGB_FOLLOWS_ROOM])("aceita %j e devolve igual, indo e voltando pelo JSON", (rgb) => {
    const scene = expectScene(withRgb(rgb));
    expect(scene).toEqual(withRgb(rgb));
    expect(SceneSchema.parse(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
  });

  it("normaliza a cor para minúsculas, como as outras", () => {
    const [pc] = expectScene(withRgb("#FF3D3D")).itens;
    expect(pc?.slot === "pc" && pc.config.rgb).toBe("#ff3d3d");
  });

  it.each(["vermelho", "#f00", "#ff3d3daa", "", "AMBIENTE", "Ambiente", null, 3, true])(
    "recusa %j em pt-BR, com a mesma mensagem",
    (rgb) => {
      expect(expectError(withRgb(rgb))).toBe(
        'itens[0].config.rgb: cor do RGB inválida: use "ambiente" ou hexadecimal no formato #rrggbb',
      );
    },
  );

  it("o tipo é a cor ou \"ambiente\", opcional", () => {
    expectTypeOf<PcRgb>().toEqualTypeOf<string>();
    expectTypeOf<Extract<SceneItem, { slot: "pc" }>["config"]["rgb"]>().toEqualTypeOf<string | undefined>();
  });

  it("as versões 1 e 2 migram sem o campo, e não o aceitam", () => {
    const v2 = { ...createEmptyScene(), versao: 2, itens: [{ slot: "pc", produto_id: "gabinete", config: { cor: "#ffffff" } }] };
    const migrated = expectScene(v2);
    expect(migrated.itens).toEqual([{ slot: "pc", produto_id: "gabinete", config: { cor: "#ffffff" } }]);
    const v1 = { ...v2, versao: 1, itens: [{ slot: "pc", produto_id: "gabinete" }] };
    expect(expectScene(v1).itens).toEqual([{ slot: "pc", produto_id: "gabinete", config: {} }]);

    const withField = { ...v2, itens: [{ slot: "pc", produto_id: "gabinete", config: { rgb: "#ff3d3d" } }] };
    expect(expectError(withField)).toBe('itens[0].config: chave desconhecida: "rgb"');
    expect(expectError({ ...withField, versao: 1 })).toBe('itens[0].config: chave desconhecida: "rgb"');
  });
});

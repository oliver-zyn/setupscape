import { describe, expect, it } from "vitest";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { createSceneStore } from "@/store/scene-store";
import { assembleScene } from "./assembly";
import {
  removeSlotItem,
  resetWristRestColor,
  SceneEditError,
  setDeskmatPattern,
  setDeskmatSize,
  setKeyboardFormat,
  setSlotColor,
  setWristRest,
  setWristRestColor,
} from "./edit";
import { createEmptyScene, parseScene, type Scene } from "./schema";

const KEYBOARD = { slot: "teclado", formato: "full" } as const;
const DESKMAT = { slot: "tapete", tamanho: "90x40" } as const;

function scene(itens: Scene["itens"]): Scene {
  return { ...createEmptyScene(), itens };
}

function parsed(input: unknown): Scene {
  const result = parseScene(input);
  if (!result.ok) throw new Error(result.error);
  return result.scene;
}

describe("schema: desenho do tapete e apoio de pulso", () => {
  it("aceita os campos opcionais e normaliza a cor do apoio", () => {
    const result = parsed({
      ...scene([]),
      itens: [
        { ...KEYBOARD, apoio_pulso: { cor: "#7B2CBF" } },
        { ...DESKMAT, desenho: "lua_estrelas" },
      ],
    });
    expect(result.itens).toEqual([
      { ...KEYBOARD, apoio_pulso: { cor: "#7b2cbf" } },
      { ...DESKMAT, desenho: "lua_estrelas" },
    ]);
  });

  it("ausentes, nada é escrito (a cena fica como antes)", () => {
    const result = parsed({ ...scene([KEYBOARD, DESKMAT]) });
    expect(result.itens).toEqual([KEYBOARD, DESKMAT]);
    expect(parsed({ ...scene([{ ...KEYBOARD, apoio_pulso: {} }]) }).itens).toEqual([{ ...KEYBOARD, apoio_pulso: {} }]);
  });

  it("recusa desenho, cor e chaves desconhecidas, em português", () => {
    const badPattern = parseScene({ ...scene([]), itens: [{ ...DESKMAT, desenho: "xadrez" }] });
    expect(badPattern).toEqual({
      ok: false,
      error: 'itens[0].desenho: desenho do tapete inválido: use liso, lua_estrelas ou geometrico',
    });
    const badColor = parseScene({ ...scene([]), itens: [{ ...KEYBOARD, apoio_pulso: { cor: "roxo" } }] });
    expect(badColor).toEqual({
      ok: false,
      error: "itens[0].apoio_pulso.cor: cor inválida: use hexadecimal no formato #rrggbb",
    });
    const unknown = parseScene({ ...scene([]), itens: [{ ...KEYBOARD, apoio_pulso: { altura: 2 } }] });
    expect(unknown).toEqual({ ok: false, error: 'itens[0].apoio_pulso: chave desconhecida: "altura"' });
    const elsewhere = parseScene({ ...scene([]), itens: [{ slot: "mouse", desenho: "geometrico" }] });
    expect(elsewhere.ok).toBe(false);
  });
});

describe("edição: desenho do tapete", () => {
  const base = scene([KEYBOARD, DESKMAT]);

  it("grava o desenho; liso tira o campo; o mesmo de novo não muda nada", () => {
    const moon = setDeskmatPattern(base, "lua_estrelas");
    expect(moon.itens[1]).toEqual({ ...DESKMAT, desenho: "lua_estrelas" });
    expect(setDeskmatPattern(moon, "lua_estrelas")).toBe(moon);
    expect(setDeskmatPattern(moon, "liso").itens[1]).toEqual(DESKMAT);
    expect(setDeskmatPattern(base, "liso")).toBe(base);
  });

  it("sem tapete ou com desenho desconhecido, recusa", () => {
    expect(() => setDeskmatPattern(scene([KEYBOARD]), "geometrico")).toThrow(SceneEditError);
    expect(() => setDeskmatPattern(base, "xadrez" as never)).toThrow("desenho do tapete inválido");
  });

  it("trocar o tamanho ou a cor do tapete mantém o desenho", () => {
    const moon = setDeskmatPattern(base, "lua_estrelas");
    expect(setDeskmatSize(moon, "25x21").itens[1]).toEqual({ slot: "tapete", tamanho: "25x21", desenho: "lua_estrelas" });
    expect(setSlotColor(moon, "tapete", "#2f5fd0").itens[1]).toEqual({ ...DESKMAT, cor: "#2f5fd0", desenho: "lua_estrelas" });
  });
});

describe("edição: apoio de pulso", () => {
  const base = scene([KEYBOARD, DESKMAT]);

  it("liga, escolhe a cor, volta à original e desliga (levando a cor)", () => {
    const on = setWristRest(base, true);
    expect(on.itens[0]).toEqual({ ...KEYBOARD, apoio_pulso: {} });
    expect(setWristRest(on, true)).toBe(on);
    const colored = setWristRestColor(on, "#7B2CBF");
    expect(colored.itens[0]).toEqual({ ...KEYBOARD, apoio_pulso: { cor: "#7b2cbf" } });
    expect(setWristRestColor(colored, "#7b2cbf")).toBe(colored);
    expect(resetWristRestColor(colored).itens[0]).toEqual({ ...KEYBOARD, apoio_pulso: {} });
    expect(resetWristRestColor(on)).toBe(on);
    expect(setWristRest(colored, false).itens[0]).toEqual(KEYBOARD);
  });

  it("sem teclado, ou sem apoio para a cor, recusa", () => {
    expect(() => setWristRest(scene([DESKMAT]), true)).toThrow("ponha um teclado antes do apoio de pulso");
    expect(() => setWristRestColor(base, "#7b2cbf")).toThrow(SceneEditError);
    expect(() => setWristRest(base, "sim" as never)).toThrow(SceneEditError);
  });

  it("trocar o formato ou a cor do teclado mantém o apoio e a cor dele; tirar o teclado leva o apoio", () => {
    const colored = setWristRestColor(setWristRest(base, true), "#7b2cbf");
    expect(setKeyboardFormat(colored, "60").itens[0]).toEqual({
      slot: "teclado",
      formato: "60",
      apoio_pulso: { cor: "#7b2cbf" },
    });
    expect(setSlotColor(colored, "teclado", "#f1f1f1").itens[0]).toEqual({
      ...KEYBOARD,
      cor: "#f1f1f1",
      apoio_pulso: { cor: "#7b2cbf" },
    });
    expect(removeSlotItem(colored, "teclado").itens).toEqual([DESKMAT]);
  });

  it("o resultado passa no schema e volta igual (o link preserva)", () => {
    const edited = setDeskmatPattern(setWristRestColor(setWristRest(base, true), "#7b2cbf"), "geometrico");
    expect(parsed(JSON.parse(JSON.stringify(edited)))).toEqual(edited);
  });
});

describe("store: desenho do tapete e apoio de pulso", () => {
  it("as ações chamam as funções de edit.ts", () => {
    const store = createSceneStore(scene([KEYBOARD, DESKMAT]));
    const { setWristRest: on, setWristRestColor: color, resetWristRestColor: reset, setDeskmatPattern: pattern } =
      store.getState();
    on(true);
    color("#7b2cbf");
    pattern("geometrico");
    expect(store.getState().scene.itens).toEqual([
      { ...KEYBOARD, apoio_pulso: { cor: "#7b2cbf" } },
      { ...DESKMAT, desenho: "geometrico" },
    ]);
    reset();
    pattern("liso");
    on(false);
    expect(store.getState().scene.itens).toEqual([KEYBOARD, DESKMAT]);
  });

  it("argumento inválido lança sem mudar o estado", () => {
    const store = createSceneStore(scene([DESKMAT]));
    const before = store.getState().scene;
    expect(() => store.getState().setWristRest(true)).toThrow(SceneEditError);
    expect(store.getState().scene).toBe(before);
  });
});

describe("montagem: o desenho vai para o corpo do tapete, nas medidas reais", () => {
  const manifestResult = parseModelManifest({
    version: 1,
    models: [
      {
        id: "deskmat",
        file: "deskmat.glb",
        category: "deskmat",
        triangles: 106,
        size_kb: 1.8,
        dimensions_m: { x: 0.9, y: 0.003, z: 0.4 },
        params: { color: true, scale_axes: ["x", "z"], parts: [] },
        sockets: [],
      },
    ],
  });
  const manifest: ModelManifest | null = manifestResult.ok ? manifestResult.manifest : null;
  const deskmatBody = (item: Scene["itens"][number]) =>
    assembleScene(scene([item]), manifest).items.find((entry) => entry.slot === "tapete")?.body;

  it("o manifesto de teste é válido", () => {
    expect(manifest).not.toBeNull();
  });

  it("lua e estrelas: tema, cor e a face de cima já escalada", () => {
    const body = deskmatBody({ slot: "tapete", tamanho: "80x30", desenho: "lua_estrelas", cor: "#7b2cbf" });
    expect(body?.kind === "model" ? body.deskmatPattern : undefined).toEqual({
      theme: "lua_estrelas",
      color: "#7b2cbf",
      width: expect.closeTo(0.8001, 6) as unknown as number,
      depth: expect.closeTo(0.3, 6) as unknown as number,
    });
  });

  it("liso ou sem o campo: o corpo de sempre, sem desenho", () => {
    const plain = deskmatBody({ slot: "tapete", tamanho: "80x30" });
    const liso = deskmatBody({ slot: "tapete", tamanho: "80x30", desenho: "liso" });
    expect(plain?.kind === "model" ? plain.deskmatPattern : "caixa").toBeUndefined();
    expect(liso).toEqual(plain);
  });
});

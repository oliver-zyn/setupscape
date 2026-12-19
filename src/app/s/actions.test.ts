import { mkdir, mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Cabeçalhos do POST da action; o limite por IP lê o X-Forwarded-For. */
const request = vi.hoisted(() => ({ headers: {} as Record<string, string> }));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(request.headers),
}));

class RedirectSignal extends Error {
  constructor(readonly url: string) {
    super(`redirect ${url}`);
  }
}

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new RedirectSignal(url);
  },
}));

const { saveSetupAction } = await import("./actions");
const { getSetupRepository } = await import("@/lib/server/repositories");
const { INITIAL_SAVE_SETUP_STATE, SCENE_FIELD, TITLE_FIELD } = await import("@/lib/setups/save-form");
const { SAVE_LIMITS_PER_IP } = await import("@/lib/setups/save-limit");
const { MAX_SCENE_BYTES } = await import("@/lib/setups/setup");
const { createEmptyScene } = await import("@/lib/scene/schema");

const ADAPTERS_KEY = Symbol.for("setupscape.adapters");
const LIMITER_KEY = Symbol.for("setupscape.saveLimiter");
const START = new Date("2026-12-04T12:00:00.000Z");
/** Quantos links um IP cria em 10 minutos. */
const PER_IP = SAVE_LIMITS_PER_IP[0]?.max ?? 0;
let dir: string;

const MONITOR = { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" };
const SCENE = {
  ...createEmptyScene(),
  itens: [MONITOR, MONITOR, { slot: "cadeira", tipo: "gamer", cor: "#FF0000" }],
};

function resetAdapters() {
  delete (globalThis as Record<symbol, unknown>)[ADAPTERS_KEY];
  delete (globalThis as Record<symbol, unknown>)[LIMITER_KEY];
}

function sceneForm(raw: string): FormData {
  const data = new FormData();
  data.set(SCENE_FIELD, raw);
  return data;
}

/** Roda a action e devolve para onde ela redirecionou (ou o estado, se não redirecionou). */
async function settle<T>(action: Promise<T>): Promise<{ redirect: string } | { state: T }> {
  try {
    return { state: await action };
  } catch (error) {
    if (error instanceof RedirectSignal) return { redirect: error.url };
    throw error;
  }
}

/** Salva e devolve o slug do redirecionamento para /s/<slug>. */
async function saveAndGetSlug(raw = JSON.stringify(SCENE)): Promise<string> {
  const result = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm(raw)));
  if (!("redirect" in result)) throw new Error(`esperava redirecionar: ${JSON.stringify(result)}`);
  const slug = /^\/s\/([0-9A-Za-z]{10})$/.exec(result.redirect)?.[1];
  if (!slug) throw new Error(`redirecionamento inesperado: ${result.redirect}`);
  return slug;
}

beforeEach(async () => {
  // DATA_DIR precisa ficar dentro do projeto (veja resolveDataDir).
  await mkdir(path.join(process.cwd(), ".data"), { recursive: true });
  dir = await mkdtemp(path.join(process.cwd(), ".data", "test-setup-actions-"));
  vi.stubEnv("DATA_DIR", path.relative(process.cwd(), dir));
  vi.stubEnv("TRUST_PROXY", "");
  resetAdapters();
  request.headers = {};
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  resetAdapters();
  await rm(dir, { recursive: true, force: true });
});

describe("saveSetupAction", () => {
  it("salva sem conta e vai para o link público", async () => {
    const slug = await saveAndGetSlug();
    const setup = await getSetupRepository().getBySlug(slug);
    expect(setup?.cena.itens).toEqual([MONITOR, MONITOR, { slot: "cadeira", tipo: "gamer", cor: "#ff0000" }]);
    expect(setup?.titulo).toBeNull();
  });

  it("cada salvamento cria um setup novo, e o anterior continua igual", async () => {
    const first = await saveAndGetSlug();
    const before = await getSetupRepository().getBySlug(first);
    const second = await saveAndGetSlug(JSON.stringify({ ...SCENE, itens: [MONITOR] }));
    expect(second).not.toBe(first);
    expect(await getSetupRepository().getBySlug(first)).toEqual(before);
  });
});

describe("saveSetupAction: título opcional", () => {
  function titledForm(titulo: string): FormData {
    const data = sceneForm(JSON.stringify(SCENE));
    data.set(TITLE_FIELD, titulo);
    return data;
  }

  it("grava o título normalizado no setup, fora da cena", async () => {
    const result = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, titledForm("  Meu   canto ")));
    if (!("redirect" in result)) throw new Error("esperava redirecionar");
    const slug = result.redirect.replace("/s/", "");
    const setup = await getSetupRepository().getBySlug(slug);
    expect(setup?.titulo).toBe("Meu canto");
    expect(JSON.stringify(setup?.cena)).not.toContain("Meu canto");
  });

  it("sem o campo, ou com ele vazio, salva sem título", async () => {
    const slug = await saveAndGetSlug();
    expect((await getSetupRepository().getBySlug(slug))?.titulo).toBeNull();
    const blank = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, titledForm("   ")));
    if (!("redirect" in blank)) throw new Error("esperava redirecionar");
    expect((await getSetupRepository().getBySlug(blank.redirect.slice(3)))?.titulo).toBeNull();
  });

  it("título longo ou com caractere de controle não salva nada", async () => {
    const create = vi.spyOn(getSetupRepository(), "create");
    expect(await saveSetupAction(INITIAL_SAVE_SETUP_STATE, titledForm("a".repeat(61)))).toEqual({
      status: "title_too_long",
    });
    expect(await saveSetupAction(INITIAL_SAVE_SETUP_STATE, titledForm("Meu‮canto"))).toEqual({
      status: "title_invalid",
    });
    const withFile = sceneForm(JSON.stringify(SCENE));
    withFile.set(TITLE_FIELD, new Blob(["Meu canto"]));
    expect(await saveSetupAction(INITIAL_SAVE_SETUP_STATE, withFile)).toEqual({
      status: "title_invalid",
    });
    expect(create).not.toHaveBeenCalled();
  });
});

describe("saveSetupAction recusa", () => {
  async function expectRefused(data: FormData, status: string) {
    const create = vi.spyOn(getSetupRepository(), "create");
    expect(await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, data))).toEqual({
      state: { status },
    });
    expect(create).not.toHaveBeenCalled();
  }

  it.each([
    ["JSON quebrado", "{"],
    ["texto vazio", ""],
    ["versão antiga (3)", JSON.stringify({ ...SCENE, versao: 3 })],
    ["slot desconhecido", JSON.stringify({ ...SCENE, itens: [{ slot: "teto" }] })],
    ["chave a mais", JSON.stringify({ ...SCENE, dono_id: "outro" })],
  ])("%s: invalid, sem salvar", async (_, raw) => {
    await expectRefused(sceneForm(raw), "invalid");
  });

  it("sem o campo da cena (ou com um arquivo no lugar): invalid", async () => {
    await expectRefused(new FormData(), "invalid");
    const withFile = new FormData();
    withFile.set(SCENE_FIELD, new Blob([JSON.stringify(SCENE)]), "cena.json");
    await expectRefused(withFile, "invalid");
  });

  it("cena sem peças: empty", async () => {
    await expectRefused(sceneForm(JSON.stringify(createEmptyScene())), "empty");
  });

  it("acima de 16 KB: too_large, sem chegar ao JSON.parse", async () => {
    const raw = JSON.stringify({ ...SCENE, sobra: "x".repeat(MAX_SCENE_BYTES) });
    const parse = vi.spyOn(JSON, "parse");
    const result = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm(raw)));
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
    expect(result).toEqual({ state: { status: "too_large" } });
  });

  it("conta bytes, não caracteres: poucos caracteres de 3 bytes passam do limite", async () => {
    const raw = "€".repeat(Math.ceil(MAX_SCENE_BYTES / 3) + 1);
    expect(raw.length).toBeLessThan(MAX_SCENE_BYTES);
    const parse = vi.spyOn(JSON, "parse");
    const result = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm(raw)));
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
    expect(result).toEqual({ state: { status: "too_large" } });
  });

  it("exatamente 16 KB passa da checagem de tamanho (e cai no parse)", async () => {
    await expectRefused(sceneForm("a".repeat(MAX_SCENE_BYTES)), "invalid");
    await expectRefused(sceneForm("a".repeat(MAX_SCENE_BYTES + 1)), "too_large");
  });

  it("falha ao gravar: failed, com o motivo no log", async () => {
    vi.stubEnv("DATA_DIR", "../fora-do-projeto");
    resetAdapters();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm(JSON.stringify(SCENE))))).toEqual({
      state: { status: "failed" },
    });
    expect(error).toHaveBeenCalledOnce();
  });
});

describe("saveSetupAction: limite de links por IP", () => {
  /** Atrás de um proxy (TRUST_PROXY=1), vindo de `ip`. */
  function from(ip: string) {
    vi.stubEnv("TRUST_PROXY", "1");
    request.headers = { "x-forwarded-for": ip };
  }

  async function saveMany(count: number) {
    for (let i = 0; i < count; i += 1) await saveAndGetSlug();
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(START);
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it(`o ${PER_IP + 1}º link em 10 minutos do mesmo IP: rate_limited com a espera, sem gravar`, async () => {
    from("203.0.113.7");
    await saveMany(PER_IP);
    const create = vi.spyOn(getSetupRepository(), "create");
    expect(await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm(JSON.stringify(SCENE))))).toEqual({
      state: { status: "rate_limited", retryAfterSeconds: 600 },
    });
    expect(create).not.toHaveBeenCalled();
  });

  it("outro IP continua salvando, e o primeiro volta depois de 10 minutos", async () => {
    from("203.0.113.7");
    await saveMany(PER_IP);
    from("198.51.100.2");
    await expect(saveAndGetSlug()).resolves.toMatch(/^[0-9A-Za-z]{10}$/);
    from("203.0.113.7");
    vi.setSystemTime(START.getTime() + 10 * 60_000);
    await expect(saveAndGetSlug()).resolves.toMatch(/^[0-9A-Za-z]{10}$/);
  });

  it("o IP é o que o proxy viu: o que o cliente põe antes no X-Forwarded-For não conta", async () => {
    vi.stubEnv("TRUST_PROXY", "1");
    for (let i = 0; i < PER_IP; i += 1) {
      request.headers = { "x-forwarded-for": `10.0.0.${i}, 203.0.113.7` };
      await saveAndGetSlug();
    }
    request.headers = { "x-forwarded-for": "10.9.9.9, 203.0.113.7" };
    expect(await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm(JSON.stringify(SCENE))))).toMatchObject({
      state: { status: "rate_limited" },
    });
  });

  it("sem TRUST_PROXY, o X-Forwarded-For não é lido: todos dividem o mesmo limite", async () => {
    for (let i = 0; i < PER_IP; i += 1) {
      request.headers = { "x-forwarded-for": `203.0.113.${i}` };
      await saveAndGetSlug();
    }
    request.headers = { "x-forwarded-for": "198.51.100.2" };
    expect(await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm(JSON.stringify(SCENE))))).toMatchObject({
      state: { status: "rate_limited" },
    });
  });

  it("pedido recusado pela validação não gasta o limite", async () => {
    from("203.0.113.7");
    for (let i = 0; i < PER_IP; i += 1) {
      expect(await saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm("{"))).toEqual({ status: "invalid" });
    }
    await saveMany(PER_IP);
  });

  it("falha ao gravar devolve a vez", async () => {
    from("203.0.113.7");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const create = vi.spyOn(getSetupRepository(), "create").mockRejectedValue(new Error("banco fora"));
    for (let i = 0; i < PER_IP; i += 1) {
      expect(await saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm(JSON.stringify(SCENE)))).toEqual({
        status: "failed",
      });
    }
    create.mockRestore();
    await saveMany(PER_IP);
  });
});

describe("saveSetupAction: limite de 16 KB em bytes UTF-8", () => {
  const encoder = new TextEncoder();
  const bytes = (text: string) => encoder.encode(text).byteLength;

  /** A cena válida com espaços no fim até ter exatamente `size` bytes. */
  function paddedScene(size: number): string {
    const json = JSON.stringify(SCENE);
    return json + " ".repeat(size - bytes(json));
  }

  /** JSON fora do schema com texto de 2, 3 e 4 bytes até ter exatamente `size` bytes. */
  function multibyteJson(size: number): string {
    const head = '{"nota":"😀é';
    const tail = '"}';
    let left = size - bytes(head + tail);
    const euros = Math.floor(left / 3);
    left -= euros * 3;
    return `${head}${"€".repeat(euros)}${"a".repeat(left)}${tail}`;
  }

  it("cena válida com exatamente 16 KB: salva", async () => {
    const raw = paddedScene(MAX_SCENE_BYTES);
    expect(bytes(raw)).toBe(MAX_SCENE_BYTES);
    const slug = await saveAndGetSlug(raw);
    expect((await getSetupRepository().getBySlug(slug))?.cena.itens).toHaveLength(3);
  });

  it("a mesma cena com 16 KB + 1 byte: too_large, sem JSON.parse e sem gravar", async () => {
    const raw = paddedScene(MAX_SCENE_BYTES + 1);
    const parse = vi.spyOn(JSON, "parse");
    const result = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm(raw)));
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
    expect(result).toEqual({ state: { status: "too_large" } });
  });

  it("texto multibyte com exatamente 16 KB passa da checagem de tamanho (e cai no schema)", async () => {
    const raw = multibyteJson(MAX_SCENE_BYTES);
    expect(bytes(raw)).toBe(MAX_SCENE_BYTES);
    expect(raw.length).toBeLessThan(MAX_SCENE_BYTES / 2);
    const parse = vi.spyOn(JSON, "parse");
    const result = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm(raw)));
    expect(parse).toHaveBeenCalledWith(raw);
    parse.mockRestore();
    expect(result).toEqual({ state: { status: "invalid" } });
  });

  it("texto multibyte com 16 KB + 1 byte: too_large, sem JSON.parse", async () => {
    const raw = multibyteJson(MAX_SCENE_BYTES + 1);
    expect(bytes(raw)).toBe(MAX_SCENE_BYTES + 1);
    const parse = vi.spyOn(JSON, "parse");
    const result = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm(raw)));
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
    expect(result).toEqual({ state: { status: "too_large" } });
  });

  it("emoji no último byte: 4 bytes contam, não 2 unidades UTF-16", async () => {
    const json = JSON.stringify(SCENE);
    const raw = `${json}${" ".repeat(MAX_SCENE_BYTES - bytes(json) - 3)}😀`;
    expect(raw.length).toBeLessThanOrEqual(MAX_SCENE_BYTES);
    expect(bytes(raw)).toBe(MAX_SCENE_BYTES + 1);
    expect(await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm(raw)))).toEqual({
      state: { status: "too_large" },
    });
  });
});

describe("saveSetupAction: entrada inválida nunca derruba a action", () => {
  async function statusOf(raw: string) {
    return settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm(raw)));
  }

  it.each([
    ["null", "null"],
    ["lista", "[]"],
    ["número", "123"],
    ["texto JSON", '"cena"'],
    ["objeto vazio", "{}"],
    ["só espaços", "   "],
    ["BOM antes do JSON", `﻿${JSON.stringify(SCENE)}`],
    ["undefined", "undefined"],
    ["JSON com vírgula sobrando", `${JSON.stringify(SCENE).slice(0, -1)},}`],
  ])("JSON inválido ou que não é cena (%s): invalid", async (_, raw) => {
    expect(await statusOf(raw)).toEqual({ state: { status: "invalid" } });
  });

  it("lista aninhada 8 mil níveis dentro do limite: invalid, sem lançar", async () => {
    const raw = `${"[".repeat(8191)}${"]".repeat(8191)}`;
    expect(raw.length).toBeLessThanOrEqual(MAX_SCENE_BYTES);
    expect(await statusOf(raw)).toEqual({ state: { status: "invalid" } });
  });

  it.each([
    ["sem versao", { quarto: SCENE.quarto, mesa: SCENE.mesa, itens: SCENE.itens }],
    ["sem quarto", { versao: SCENE.versao, mesa: SCENE.mesa, itens: SCENE.itens }],
    ["sem itens", { versao: SCENE.versao, quarto: SCENE.quarto, mesa: SCENE.mesa }],
    ["monitor sem formato", { ...SCENE, itens: [{ slot: "monitor", tamanho: 27 }] }],
    ["item sem slot", { ...SCENE, itens: [{ formato: "plano", tamanho: 27 }] }],
  ])("campo ausente (%s): invalid", async (_, scene) => {
    expect(await statusOf(JSON.stringify(scene))).toEqual({ state: { status: "invalid" } });
  });

  it.each([
    ["versao em texto", { ...SCENE, versao: "1" }],
    ["itens como objeto", { ...SCENE, itens: { 0: SCENE.itens[0] } }],
    ["polegadas fora do formato", { ...SCENE, itens: [{ slot: "monitor", formato: "plano", tamanho: 34 }] }],
    ["polegadas em texto", { ...SCENE, itens: [{ slot: "monitor", formato: "plano", tamanho: "27" }] }],
    ["peça do catálogo antigo", { ...SCENE, itens: [{ slot: "mouse", produto_id: "mouse-a" }] }],
    ["formato de teclado desconhecido", { ...SCENE, itens: [{ slot: "teclado", formato: "40" }] }],
    ["cor por nome", { ...SCENE, mesa: { ...SCENE.mesa, cor: "red" } }],
    ["quarto nulo", { ...SCENE, quarto: null }],
    ["três monitores", { ...SCENE, itens: [SCENE.itens[0], SCENE.itens[0], SCENE.itens[0]] }],
  ])("tipo ou valor errado (%s): invalid", async (_, scene) => {
    expect(await statusOf(JSON.stringify(scene))).toEqual({ state: { status: "invalid" } });
  });

  it("cena só com quarto e mesa (sem itens): empty, nada gravado", async () => {
    const custom = { ...createEmptyScene(), mesa: { modelo: "desk_120", cor: "#123456" } };
    expect(await statusOf(JSON.stringify(custom))).toEqual({ state: { status: "empty" } });
    expect(await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, sceneForm("{}")))).toEqual({
      state: { status: "invalid" },
    });
  });
});
describe("saveSetupAction: título vindo do formulário, bordas", () => {
  function titledForm(titulo: string): FormData {
    const data = sceneForm(JSON.stringify(SCENE));
    data.set(TITLE_FIELD, titulo);
    return data;
  }

  async function savedTitle(titulo: string): Promise<string | null | undefined> {
    const result = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, titledForm(titulo)));
    if (!("redirect" in result)) throw new Error(`esperava redirecionar: ${JSON.stringify(result)}`);
    return (await getSetupRepository().getBySlug(result.redirect.slice("/s/".length)))?.titulo;
  }

  it("60 emoji (120 unidades UTF-16) passam: o limite é em pontos de código, como no navegador", async () => {
    const emoji = "🎮".repeat(60);
    expect(emoji.length).toBe(120);
    expect(await savedTitle(emoji)).toBe(emoji);
  });

  it("61 pontos de código com emoji e acento combinado: title_too_long, nada gravado", async () => {
    const create = vi.spyOn(getSetupRepository(), "create");
    const long = `${"e\u0301".repeat(30)}🎮`;
    expect(await saveSetupAction(INITIAL_SAVE_SETUP_STATE, titledForm(long))).toEqual({
      status: "title_too_long",
    });
    expect(create).not.toHaveBeenCalled();
  });

  it("título enorme (forjado fora do formulário) é recusado sem gravar, não cortado", async () => {
    const create = vi.spyOn(getSetupRepository(), "create");
    expect(await saveSetupAction(INITIAL_SAVE_SETUP_STATE, titledForm("x".repeat(10_000)))).toEqual({
      status: "title_too_long",
    });
    expect(create).not.toHaveBeenCalled();
  });

  it("controles de direção (RLO, LRI) e de terminal: title_invalid", async () => {
    for (const titulo of ["Meu \u202Ecanto", "Meu \u2066canto\u2069", "Meu\u001B[31mcanto"]) {
      expect(await saveSetupAction(INITIAL_SAVE_SETUP_STATE, titledForm(titulo)), titulo).toEqual({
        status: "title_invalid",
      });
    }
  });

  it("quebras de linha e tabs viram um espaço; HTML fica como texto", async () => {
    expect(await savedTitle("Meu\r\n\tcanto")).toBe("Meu canto");
    expect(await savedTitle("<script>alert(1)</script>")).toBe("<script>alert(1)</script>");
  });

  it("título só de espaços invisíveis comuns (NBSP) é sem título", async () => {
    expect(await savedTitle("\u00A0 \u00A0")).toBeNull();
  });
});

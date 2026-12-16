import { mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyScene, type Scene } from "../scene/schema";
import { ANONYMOUS_SETUP_TTL_MS } from "./expiration";
import { hashEditSecret } from "./edit-secret";
import { SETUPS_FILE, createFileSetupRepository } from "./file-repository";
import type { SetupRepository } from "./repository";
import { loadBaseScene, loadSharedSetup } from "./shared-setup";

const START = new Date("2026-12-04T12:00:00.000Z");

const FULL_SCENE: Scene = {
  ...createEmptyScene(),
  itens: [
    { slot: "pc", tamanho: "medio", estilo: "vidro", placa_de_video: { ventoinhas: 3 } },
    { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" },
    { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" },
    { slot: "extra", tipo: "planta" },
    { slot: "extra", tipo: "poster", variante: "a2" },
  ],
};

let dir: string;
let clock: Date;
let setups: SetupRepository;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "setupscape-shared-setup-"));
  clock = START;
  setups = createFileSetupRepository({ dir, now: () => clock, logger: { warn: vi.fn() } });
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("loadSharedSetup", () => {
  it("traz o setup só com os campos públicos", async () => {
    const { setup } = await setups.create({ cena: FULL_SCENE, dono_id: null });
    const data = await loadSharedSetup(setup.slug, { setups });
    expect(data).toEqual({ setup });
    expect(data?.setup.cena).toEqual(FULL_SCENE);
  });

  it("setup sem dono expirado: null", async () => {
    const { setup } = await setups.create({ cena: FULL_SCENE, dono_id: null });
    clock = new Date(START.getTime() + ANONYMOUS_SETUP_TTL_MS);
    expect(await loadSharedSetup(setup.slug, { setups })).toBeNull();
  });

  it("um instante antes de expirar ainda abre", async () => {
    const { setup } = await setups.create({ cena: FULL_SCENE, dono_id: null });
    clock = new Date(START.getTime() + ANONYMOUS_SETUP_TTL_MS - 1);
    expect(await loadSharedSetup(setup.slug, { setups })).not.toBeNull();
  });

  it("setup com dono não expira", async () => {
    const { setup } = await setups.create({ cena: FULL_SCENE, dono_id: "usuario-1" });
    clock = new Date(START.getTime() + 500 * ANONYMOUS_SETUP_TTL_MS);
    expect((await loadSharedSetup(setup.slug, { setups }))?.setup.cena).toEqual(FULL_SCENE);
  });

  it("slug inexistente ou inválido: null", async () => {
    expect(await loadSharedSetup("Zz9zZ9zZ9z", { setups })).toBeNull();
    expect(await loadSharedSetup("../../etc", { setups })).toBeNull();
  });
});

describe("loadBaseScene", () => {
  it("sem ?base: cena vazia, sem abrir os setups", async () => {
    const getSetups = vi.fn(() => setups);
    expect(await loadBaseScene(undefined, getSetups)).toEqual({
      status: "none",
      scene: createEmptyScene(),
    });
    expect(await loadBaseScene("", getSetups)).toMatchObject({ status: "none" });
    expect(getSetups).not.toHaveBeenCalled();
  });

  it("com o slug de um setup que existe: a cena dele, para editar como cópia", async () => {
    const { setup } = await setups.create({ cena: FULL_SCENE, dono_id: "usuario-1" });
    expect(await loadBaseScene(setup.slug, () => setups)).toEqual({
      status: "copied",
      slug: setup.slug,
      scene: setup.cena,
    });
  });

  it("parâmetro repetido: vale o primeiro", async () => {
    const { setup } = await setups.create({ cena: FULL_SCENE, dono_id: null });
    const result = await loadBaseScene([setup.slug, "Zz9zZ9zZ9z"], () => setups);
    expect(result).toMatchObject({ status: "copied", slug: setup.slug });
  });

  it("slug expirado ou inexistente: cena vazia com aviso", async () => {
    const { setup } = await setups.create({ cena: FULL_SCENE, dono_id: null });
    clock = new Date(START.getTime() + ANONYMOUS_SETUP_TTL_MS);
    expect(await loadBaseScene(setup.slug, () => setups)).toEqual({
      status: "missing",
      scene: createEmptyScene(),
    });
    expect(await loadBaseScene("Zz9zZ9zZ9z", () => setups)).toMatchObject({ status: "missing" });
  });

  it("slug fora do formato: aviso, sem abrir os setups", async () => {
    const getSetups = vi.fn(() => setups);
    expect(await loadBaseScene("<script>", getSetups)).toMatchObject({ status: "missing" });
    expect(getSetups).not.toHaveBeenCalled();
  });
});

describe("loadBaseScene: bordas do ?base", () => {
  it.each([
    ["com espaço", " Zz9zZ9zZ9z"],
    ["curto", "abc"],
    ["caminho", "../setups.json"],
    ["com busca", "Zz9zZ9zZ9z?x=1"],
    ["um a mais", "Zz9zZ9zZ9z0"],
  ])("slug inválido (%s): aviso, sem abrir os setups", async (_, value) => {
    const getSetups = vi.fn(() => setups);
    expect(await loadBaseScene(value, getSetups)).toEqual({
      status: "missing",
      scene: createEmptyScene(),
    });
    expect(getSetups).not.toHaveBeenCalled();
  });

  it("parâmetro repetido com o primeiro inválido: aviso, mesmo com um válido depois", async () => {
    const { setup } = await setups.create({ cena: FULL_SCENE, dono_id: null });
    expect(await loadBaseScene(["nao-e-slug", setup.slug], () => setups)).toMatchObject({
      status: "missing",
    });
    expect(await loadBaseScene([], () => setups)).toMatchObject({ status: "none" });
  });

  it("setup sem dono: copia até 1 ms antes de expirar; no instante de expira_em, aviso", async () => {
    const { setup } = await setups.create({ cena: FULL_SCENE, dono_id: null });
    clock = new Date(START.getTime() + ANONYMOUS_SETUP_TTL_MS - 1);
    expect(await loadBaseScene(setup.slug, () => setups)).toMatchObject({ status: "copied" });
    clock = new Date(START.getTime() + ANONYMOUS_SETUP_TTL_MS);
    expect(await loadBaseScene(setup.slug, () => setups)).toMatchObject({ status: "missing" });
  });

  it("setup com dono: copia mesmo anos depois", async () => {
    const { setup } = await setups.create({ cena: FULL_SCENE, dono_id: "usuario-1" });
    clock = new Date(START.getTime() + 500 * ANONYMOUS_SETUP_TTL_MS);
    expect(await loadBaseScene(setup.slug, () => setups)).toMatchObject({
      status: "copied",
      slug: setup.slug,
    });
  });

  it("a cena é cópia: mexer nela não muda o setup guardado nem a próxima cópia", async () => {
    const { setup } = await setups.create({ cena: FULL_SCENE, dono_id: null });
    const first = await loadBaseScene(setup.slug, () => setups);
    if (first.status !== "copied") throw new Error(`esperava a cópia: ${first.status}`);
    first.scene.itens.length = 0;
    first.scene.quarto.cor_parede = "#000000";

    const second = await loadBaseScene(setup.slug, () => setups);
    expect(second.scene).not.toBe(first.scene);
    expect(second.scene).toEqual(FULL_SCENE);
    expect((await setups.getBySlug(setup.slug))?.cena).toEqual(FULL_SCENE);
  });

  it("cena vazia nova a cada chamada (sem ?base ou com aviso): nunca o mesmo objeto", async () => {
    const a = await loadBaseScene(undefined, () => setups);
    const b = await loadBaseScene("abc", () => setups);
    a.scene.itens.push({ slot: "extra", tipo: "planta" });
    expect(b.scene.itens).toEqual([]);
    expect((await loadBaseScene(undefined, () => setups)).scene.itens).toEqual([]);
  });
});

/** Setups gravados antes da versão 4: com as peças do catálogo, que saiu do site. */
const OLD_SCENES = [
  [
    "1 (antes do segundo monitor)",
    {
      versao: 1,
      quarto: { modelo: "room_basic", cor_parede: "#2B2D42" },
      mesa: { modelo: "desk_140", cor: "#f1f1f1" },
      itens: [
        { slot: "pc", produto_id: "gabinete-a", config: { gpu: "gpu-a" } },
        { slot: "monitor", produto_id: "monitor-a", quantidade: 2 },
        { slot: "extra", produto_id: "planta-a" },
      ],
    },
  ],
  [
    "2 (antes do suporte e da superfície dos extras)",
    {
      versao: 2,
      quarto: { modelo: "room_basic", cor_parede: "#2B2D42" },
      mesa: { modelo: "desk_140", cor: "#f1f1f1" },
      itens: [
        { slot: "pc", produto_id: "gabinete-a", config: { gpu: "gpu-a" } },
        { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem" },
        { slot: "monitor", produto_id: "monitor-a" },
        { slot: "extra", produto_id: "planta-a" },
      ],
    },
  ],
  [
    "3 (a última com o catálogo)",
    {
      versao: 3,
      quarto: { modelo: "room_basic", cor_parede: "#2b2d42" },
      mesa: { modelo: "desk_140", cor: "#f1f1f1" },
      itens: [
        { slot: "pc", produto_id: "gabinete-a", config: { gpu: "gpu-a" } },
        { slot: "monitor", produto_id: "monitor-a", orientacao: "paisagem" },
        { slot: "teclado", produto_id: "teclado-a", formato: "60" },
        { slot: "extra", produto_id: "planta-a", superficie: "mesa" },
      ],
    },
  ],
] as const;

describe.each(OLD_SCENES)("setup gravado na versão %s", (_label, OLD_SCENE) => {
  const OLD_SLUG = "mN0pQ1rS2t";

  function oldRecord(overrides: Record<string, unknown> = {}) {
    return {
      id: "8f1d2c3b-4a59-4e68-9d7c-8b6a5f4e3d2c",
      slug: OLD_SLUG,
      dono_id: "usuario-1",
      segredo_hash: null,
      titulo: "Vitrine antiga",
      cena: OLD_SCENE,
      expira_em: null,
      criado_em: "2026-01-10T12:00:00.000Z",
      atualizado_em: "2026-01-10T12:00:00.000Z",
      ...overrides,
    };
  }

  async function writeOldStore(record = oldRecord()): Promise<string> {
    const text = `${JSON.stringify({ setups: [record] }, null, 2)}\n`;
    await writeFile(path.join(dir, SETUPS_FILE), text, "utf8");
    return text;
  }

  async function storeText(): Promise<string> {
    return readFile(path.join(dir, SETUPS_FILE), "utf8");
  }

  it("a página pública não acha o setup (cai no não encontrado), sem lançar", async () => {
    await writeOldStore();
    await expect(loadSharedSetup(OLD_SLUG, { setups })).resolves.toBeNull();
  });

  it('"Montar o meu" abre o editor vazio, com o aviso', async () => {
    await writeOldStore();
    expect(await loadBaseScene(OLD_SLUG, () => setups)).toEqual({ status: "missing", scene: createEmptyScene() });
  });

  it("ler não regrava o arquivo: o texto e a data de modificação ficam iguais", async () => {
    const written = await writeOldStore();
    const before = await stat(path.join(dir, SETUPS_FILE));
    await loadSharedSetup(OLD_SLUG, { setups });
    await loadBaseScene(OLD_SLUG, () => setups);
    await setups.getBySlug(OLD_SLUG);
    expect(await storeText()).toBe(written);
    expect((await stat(path.join(dir, SETUPS_FILE))).mtimeMs).toBe(before.mtimeMs);
    expect(await readdir(dir)).toEqual([SETUPS_FILE]);
  });

  it("outra gravação no arquivo mantém o registro antigo como estava, e ele continua sem abrir", async () => {
    await writeOldStore();
    const { setup } = await setups.create({ cena: FULL_SCENE, dono_id: null });
    const stored = (JSON.parse(await storeText()) as { setups: { slug: string; cena: unknown }[] }).setups;
    expect(stored.find((record) => record.slug === OLD_SLUG)?.cena).toEqual(OLD_SCENE);
    expect(await loadSharedSetup(OLD_SLUG, { setups })).toBeNull();
    expect((await loadSharedSetup(setup.slug, { setups }))?.setup.cena).toEqual(FULL_SCENE);
  });

  it("uma cena antiga entregue ao repositório é recusada", async () => {
    await expect(setups.create({ cena: OLD_SCENE as unknown as Scene, dono_id: null })).rejects.toThrow();
  });
});

import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A imagem da cena que o "Salvar e compartilhar" manda para a prévia do
 * link: guardada quando passa na conferência, ignorada (com o setup salvo
 * mesmo assim) quando não passa ou quando gravar falha.
 */
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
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
const { getSetupImageStore, getSetupRepository } = await import("@/lib/server/repositories");
const { INITIAL_SAVE_SETUP_STATE, SCENE_FIELD } = await import("@/lib/setups/save-form");
const { SETUP_IMAGE_FIELD, SETUP_IMAGE_MAX_BYTES } = await import("@/lib/setups/setup-image");
const { createEmptyScene } = await import("@/lib/scene/schema");
const { fakeJpeg } = await import("@/test/jpeg");
const { SETUP_IMAGES_DIR } = await import("@/lib/setups/file-image-store");

const ADAPTERS_KEY = Symbol.for("setupscape.adapters");
const LIMITER_KEY = Symbol.for("setupscape.saveLimiter");
const SCENE = {
  ...createEmptyScene(),
  itens: [{ slot: "cadeira", tipo: "gamer" }],
};
let dir: string;

function form(image?: FormDataEntryValue): FormData {
  const data = new FormData();
  data.set(SCENE_FIELD, JSON.stringify(SCENE));
  if (image !== undefined) data.set(SETUP_IMAGE_FIELD, image);
  return data;
}

/** Salva e devolve o slug do redirecionamento para /s/<slug>. */
async function save(data: FormData): Promise<string> {
  try {
    await saveSetupAction(INITIAL_SAVE_SETUP_STATE, data);
  } catch (error) {
    if (error instanceof RedirectSignal) {
      const slug = /^\/s\/([0-9A-Za-z]{10})$/.exec(error.url)?.[1];
      if (slug) return slug;
    }
    throw error;
  }
  throw new Error("esperava redirecionar para o link");
}

function resetAdapters() {
  delete (globalThis as Record<symbol, unknown>)[ADAPTERS_KEY];
  delete (globalThis as Record<symbol, unknown>)[LIMITER_KEY];
}

async function storedImages(): Promise<string[]> {
  return readdir(path.join(dir, SETUP_IMAGES_DIR)).catch(() => []);
}

beforeEach(async () => {
  await mkdir(path.join(process.cwd(), ".data"), { recursive: true });
  dir = await mkdtemp(path.join(process.cwd(), ".data", "test-setup-image-"));
  vi.stubEnv("DATA_DIR", path.relative(process.cwd(), dir));
  resetAdapters();
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  resetAdapters();
  await rm(dir, { recursive: true, force: true });
});

describe("saveSetupAction: imagem da prévia", () => {
  it("guarda a imagem que passa na conferência, com o slug do setup criado", async () => {
    const image = fakeJpeg();
    const slug = await save(form(new File([image], "cena.jpg", { type: "image/jpeg" })));
    expect(await getSetupRepository().getBySlug(slug)).not.toBeNull();
    expect(await getSetupImageStore().get(slug)).toEqual(image);
  });

  it("sem imagem, salva igual e não guarda nada", async () => {
    const slug = await save(form());
    expect(await getSetupRepository().getBySlug(slug)).not.toBeNull();
    expect(await storedImages()).toEqual([]);
  });

  it.each([
    ["no tamanho errado", new File([fakeJpeg({ width: 1920, height: 1080 })], "cena.jpg")],
    ["que não é JPEG", new File(["<svg onload=alert(1)>"], "cena.jpg", { type: "image/jpeg" })],
    ["grande demais", new File([new Uint8Array(SETUP_IMAGE_MAX_BYTES + 1)], "cena.jpg")],
    ["em texto", "data:image/jpeg;base64,/9j/4AAQ"],
  ])("imagem %s é ignorada, com aviso, e o setup é salvo", async (_, image) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const slug = await save(form(image));
    expect(await getSetupRepository().getBySlug(slug)).not.toBeNull();
    expect(await storedImages()).toEqual([]);
    expect(warn).toHaveBeenCalledOnce();
  });

  it("se gravar a imagem falha, o setup salvo continua e o link abre", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const store = getSetupImageStore();
    vi.spyOn(store, "save").mockRejectedValue(new Error("disco cheio"));
    const slug = await save(form(new File([fakeJpeg()], "cena.jpg")));
    expect(await getSetupRepository().getBySlug(slug)).not.toBeNull();
    expect(error).toHaveBeenCalledWith("[setups] não deu para guardar a imagem da prévia", expect.any(Error));
  });

  it("cena inválida não chega a ler nem guardar a imagem", async () => {
    const data = form(new File([fakeJpeg()], "cena.jpg"));
    data.set(SCENE_FIELD, "{");
    expect(await saveSetupAction(INITIAL_SAVE_SETUP_STATE, data)).toEqual({ status: "invalid" });
    expect(await storedImages()).toEqual([]);
  });
});

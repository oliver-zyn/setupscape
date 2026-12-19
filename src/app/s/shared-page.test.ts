// A página `/s/<slug>` de ponta a ponta: salvar pela action, abrir pela página e copiar com ?base.
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { isValidElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Cabeçalhos do pedido (host, x-forwarded-*). */
const request = vi.hoisted(() => ({ headers: {} as Record<string, string> }));

vi.mock("next/headers", () => ({
  // A página monta os links com a origem pública: APP_URL é definida no beforeEach.
  headers: async () => new Headers(request.headers),
}));

class RedirectSignal extends Error {
  constructor(readonly url: string) {
    super(`redirect ${url}`);
  }
}

class NotFoundSignal extends Error {
  constructor() {
    super("notFound");
  }
}

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new RedirectSignal(url);
  },
  notFound: () => {
    throw new NotFoundSignal();
  },
}));

const { saveSetupAction } = await import("./actions");
const { default: SharedSetupPage, generateMetadata } = await import("./[slug]/page");
const { ShareActions } = await import("@/components/share/ShareActions");
const { SetupPageShell } = await import("@/components/setup-page/SetupPageShell");
const { AppUrlError, DEV_APP_URL } = await import("@/lib/app-url");
const { SETUPS_FILE } = await import("@/lib/setups/file-repository");
const { getSetupRepository } = await import("@/lib/server/repositories");
const { INITIAL_SAVE_SETUP_STATE, SCENE_FIELD, TITLE_FIELD } = await import("@/lib/setups/save-form");
const { loadBaseScene } = await import("@/lib/setups/shared-setup");
const { createEmptyScene } = await import("@/lib/scene/schema");

const ADAPTERS_KEY = Symbol.for("setupscape.adapters");
const LIMITER_KEY = Symbol.for("setupscape.saveLimiter");
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;
const START = new Date("2026-12-04T12:00:00.000Z");

const MONITOR = { slot: "monitor", formato: "plano", tamanho: 27, orientacao: "paisagem" };
const SCENE = {
  ...createEmptyScene(),
  itens: [MONITOR, MONITOR, { slot: "extra", tipo: "planta" }],
};

let dir: string;

function resetGlobals() {
  delete (globalThis as Record<symbol, unknown>)[ADAPTERS_KEY];
  delete (globalThis as Record<symbol, unknown>)[LIMITER_KEY];
}

function at(time: Date | number) {
  vi.setSystemTime(time);
}

async function settle<T>(action: Promise<T>): Promise<{ redirect: string } | { state: T }> {
  try {
    return { state: await action };
  } catch (error) {
    if (error instanceof RedirectSignal) return { redirect: error.url };
    throw error;
  }
}

async function save(scene: unknown = SCENE): Promise<string> {
  const data = new FormData();
  data.set(SCENE_FIELD, JSON.stringify(scene));
  const result = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, data));
  const slug = "redirect" in result ? /^\/s\/([0-9A-Za-z]{10})$/.exec(result.redirect)?.[1] : null;
  if (!slug) throw new Error(`esperava ir para /s/<slug>: ${JSON.stringify(result)}`);
  return slug;
}

/** Abre /s/<slug> como o Next: null se a página chamou notFound(). */
async function openSharedPage(slug: string): Promise<unknown> {
  try {
    return await SharedSetupPage({
      params: Promise.resolve({ slug }),
      searchParams: Promise.resolve({}),
    });
  } catch (error) {
    if (error instanceof NotFoundSignal) return null;
    throw error;
  }
}

/** As props do primeiro elemento do tipo dado, procurando em todas as props (os espaços da casca). */
function findProps<P>(node: unknown, type: unknown, seen = new Set<unknown>()): P | undefined {
  if (node === null || typeof node !== "object" || seen.has(node)) return undefined;
  seen.add(node);
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findProps<P>(child, type, seen);
      if (found) return found;
    }
    return undefined;
  }
  if (!isValidElement(node)) return undefined;
  if (node.type === type) return node.props as P;
  for (const value of Object.values(node.props as Record<string, unknown>)) {
    const found = findProps<P>(value, type, seen);
    if (found) return found;
  }
  return undefined;
}

interface ActionsProps {
  href: string;
  card: { link: string; title: string | null };
}

/** O título grande da página (o h1 da casca). */
function heading(page: unknown): string | undefined {
  return findProps<{ heading: string }>(page, SetupPageShell)?.heading;
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  at(START);
  // DATA_DIR precisa ficar dentro do projeto (veja resolveDataDir).
  await mkdir(path.join(process.cwd(), ".data"), { recursive: true });
  dir = await mkdtemp(path.join(process.cwd(), ".data", "test-shared-page-"));
  vi.stubEnv("DATA_DIR", path.relative(process.cwd(), dir));
  vi.stubEnv("APP_URL", "https://setupscape.example");
  resetGlobals();
  request.headers = { host: "localhost:3210", origin: "http://localhost:3210" };
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  resetGlobals();
  await rm(dir, { recursive: true, force: true });
});

describe("o link não expira", () => {
  it("abre anos depois, com a cena como foi salva", async () => {
    const slug = await save();
    at(START.getTime() + 10 * YEAR_MS);
    const page = await openSharedPage(slug);
    expect(page).not.toBeNull();
    expect(heading(page)).toBe("Setup compartilhado");
    expect((await getSetupRepository().getBySlug(slug))?.cena.itens).toEqual(SCENE.itens);
  });
});

describe("Montar o meu (?base)", () => {
  it("a cópia salva vira um setup novo, e o original não muda", async () => {
    const original = await save();
    const base = await loadBaseScene(original, getSetupRepository);
    if (base.status !== "copied") throw new Error(`esperava a cópia: ${base.status}`);

    // Mexer na cena aberta no editor não toca no setup guardado.
    base.scene.itens.pop();
    base.scene.mesa.cor = "#000000";
    const stored = await getSetupRepository().getBySlug(original);
    expect(stored?.cena.itens).toHaveLength(3);
    expect(stored?.cena.mesa.cor).toBe("#f1f1f1");

    const copy = await save(base.scene);
    expect(copy).not.toBe(original);
    expect((await getSetupRepository().getBySlug(original))?.cena).toEqual(stored?.cena);
    expect((await getSetupRepository().getBySlug(copy))?.cena.itens).toEqual([MONITOR, MONITOR]);
  });
});

describe("links e título da página do setup", () => {
  async function saveTitled(titulo: string): Promise<string> {
    const data = new FormData();
    data.set(SCENE_FIELD, JSON.stringify(SCENE));
    data.set(TITLE_FIELD, titulo);
    const result = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, data));
    if (!("redirect" in result)) throw new Error(`esperava redirecionar: ${JSON.stringify(result)}`);
    return result.redirect.slice("/s/".length);
  }

  const metadataOf = (slug: string) =>
    generateMetadata({ params: Promise.resolve({ slug }), searchParams: Promise.resolve({}) });

  it("copiar link, card e prévia usam APP_URL, nunca a origem da requisição", async () => {
    const slug = await saveTitled("  Meu   canto ");
    const page = await openSharedPage(slug);
    expect(findProps<{ href: string }>(page, ShareActions)?.href).toBe(
      `https://setupscape.example/s/${slug}`,
    );
    expect(findProps<ActionsProps>(page, ShareActions)?.card).toMatchObject({
      link: `setupscape.example/s/${slug}`,
      title: "Meu canto",
    });
    expect(heading(page)).toBe("Meu canto");
    const metadata = await metadataOf(slug);
    expect(String(metadata.metadataBase)).toBe("https://setupscape.example/");
    expect(metadata.title).toBe("Meu canto");
    expect(metadata.openGraph).toMatchObject({ title: "Meu canto · Setupscape", url: `/s/${slug}` });
  });

  it("setup sem título continua com o título padrão", async () => {
    const slug = await save();
    const page = await openSharedPage(slug);
    expect(heading(page)).toBe("Setup compartilhado");
    expect(findProps<ActionsProps>(page, ShareActions)?.card.title).toBeNull();
    expect((await metadataOf(slug)).title).toBe("Setup compartilhado");
  });

  it("no desenvolvimento sem APP_URL, os links usam a origem da requisição", async () => {
    vi.stubEnv("APP_URL", "");
    const slug = await save();
    const page = await openSharedPage(slug);
    expect(findProps<{ href: string }>(page, ShareActions)?.href).toBe(
      `http://localhost:3210/s/${slug}`,
    );
    expect(findProps<ActionsProps>(page, ShareActions)?.card.link).toBe(`localhost:3210/s/${slug}`);
  });

  it("em produção sem APP_URL, página e metadata falham em vez de mostrar localhost", async () => {
    const slug = await save();
    vi.stubEnv("APP_URL", "");
    vi.stubEnv("NODE_ENV", "production");
    await expect(openSharedPage(slug)).rejects.toThrow(AppUrlError);
    await expect(metadataOf(slug)).rejects.toThrow(AppUrlError);
  });
});

describe("links, slug e título da página do setup: bordas", () => {
  async function saveTitled(titulo: string): Promise<string> {
    const data = new FormData();
    data.set(SCENE_FIELD, JSON.stringify(SCENE));
    data.set(TITLE_FIELD, titulo);
    const result = await settle(saveSetupAction(INITIAL_SAVE_SETUP_STATE, data));
    if (!("redirect" in result)) throw new Error(`esperava redirecionar: ${JSON.stringify(result)}`);
    return result.redirect.slice("/s/".length);
  }

  const metadataOf = (slug: string) =>
    generateMetadata({ params: Promise.resolve({ slug }), searchParams: Promise.resolve({}) });

  /** Alguma prop da árvore injeta HTML cru? */
  function hasRawHtml(node: unknown): boolean {
    if (Array.isArray(node)) return node.some(hasRawHtml);
    if (!isValidElement(node)) return false;
    const props = node.props as { dangerouslySetInnerHTML?: unknown; children?: unknown };
    return props.dangerouslySetInnerHTML !== undefined || hasRawHtml(props.children);
  }

  it("APP_URL com caminho e barra no fim: só a origem entra nos links e na prévia", async () => {
    vi.stubEnv("APP_URL", "https://setupscape.example/app/");
    const slug = await save();
    const page = await openSharedPage(slug);
    expect(findProps<{ href: string }>(page, ShareActions)?.href).toBe(
      `https://setupscape.example/s/${slug}`,
    );
    expect(findProps<ActionsProps>(page, ShareActions)?.card.link).toBe(
      `setupscape.example/s/${slug}`,
    );
    expect(String((await metadataOf(slug)).metadataBase)).toBe("https://setupscape.example/");
  });

  it("com APP_URL, um x-forwarded-host forjado não muda nenhum link", async () => {
    request.headers = {
      host: "localhost:3210",
      "x-forwarded-host": "evil.example",
      "x-forwarded-proto": "https",
    };
    const slug = await save();
    const page = await openSharedPage(slug);
    expect(findProps<{ href: string }>(page, ShareActions)?.href).toBe(
      `https://setupscape.example/s/${slug}`,
    );
    expect(String((await metadataOf(slug)).metadataBase)).toBe("https://setupscape.example/");
  });

  it("no desenvolvimento sem APP_URL, x-forwarded-host com caminho, usuário ou lixo cai em DEV_APP_URL", async () => {
    vi.stubEnv("APP_URL", "");
    const slug = await save();
    for (const forwarded of [
      "evil.example/phish",
      "user@evil.example",
      "evil.example?x=1",
      "evil.example#x",
      "evil example",
      "evil.example:99999",
    ]) {
      request.headers = { host: "localhost:3210", "x-forwarded-host": forwarded };
      const page = await openSharedPage(slug);
      const href = findProps<{ href: string }>(page, ShareActions)?.href;
      expect(href, forwarded).toBe(`${DEV_APP_URL}/s/${slug}`);
      expect(String((await metadataOf(slug)).metadataBase), forwarded).toBe(`${DEV_APP_URL}/`);
    }
  });

  it("slug antigo (com 0, O, I e l) de um registro sem título abre com o título padrão", async () => {
    const old = { slug: "0OIl0OIl0O", cena: SCENE, criado_em: START.toISOString() };
    await writeFile(path.join(dir, SETUPS_FILE), JSON.stringify({ setups: [old] }), "utf8");
    const page = await openSharedPage("0OIl0OIl0O");
    expect(page).not.toBeNull();
    expect(heading(page)).toBe("Setup compartilhado");
    expect(findProps<ActionsProps>(page, ShareActions)?.href).toBe(
      "https://setupscape.example/s/0OIl0OIl0O",
    );
    expect(findProps<ActionsProps>(page, ShareActions)?.card.title).toBeNull();
    const metadata = await metadataOf("0OIl0OIl0O");
    expect(metadata.title).toBe("Setup compartilhado");
    expect(metadata.openGraph).toMatchObject({ url: "/s/0OIl0OIl0O" });
  });

  it("slug inválido ou inexistente: 404, e a metadata não lança nem vira endereço", async () => {
    for (const slug of [
      "0OIl0OIl0",
      "0OIl0OIl0OO",
      "Ab3dE5gH9-",
      "Ab3dE5gH9 ",
      "Ab3dE5gH9é",
      "../../etc/",
      "",
      "Zx8cV7bN6m",
    ]) {
      expect(await openSharedPage(slug), JSON.stringify(slug)).toBeNull();
      const metadata = await metadataOf(slug);
      expect(metadata.title, JSON.stringify(slug)).toBe("Setup compartilhado");
      if (slug !== "Zx8cV7bN6m") {
        expect((metadata.openGraph as { url?: unknown }).url, JSON.stringify(slug)).toBeUndefined();
      }
    }
  });

  it("título com HTML vai como texto para o h1, o card e o <title>, sem HTML cru na árvore", async () => {
    const html = `<script>alert("x")</script> <img src=x onerror=alert(1)>`;
    const slug = await saveTitled(html);
    const page = await openSharedPage(slug);
    expect(heading(page)).toBe(html);
    expect(findProps<ActionsProps>(page, ShareActions)?.card.title).toBe(html);
    expect(hasRawHtml(page)).toBe(false);
    const metadata = await metadataOf(slug);
    expect(metadata.title).toBe(html);
    expect(metadata.openGraph).toMatchObject({ title: `${html} · Setupscape` });
  });

  it("título com emoji e acentos combinados no limite chega inteiro à página", async () => {
    const title = `🎮 Cafe\u0301 `.repeat(7).trim().concat("!!!!!");
    expect(Array.from(title)).toHaveLength(60);
    const slug = await saveTitled(title);
    const page = await openSharedPage(slug);
    expect(heading(page)).toBe(title);
    expect((await metadataOf(slug)).title).toBe(title);
  });
});

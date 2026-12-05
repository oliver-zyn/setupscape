import { mkdir, mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Cookies do navegador, por nome. */
const browserCookies = vi.hoisted(() => new Map<string, string>());

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = browserCookies.get(name);
      return value === undefined ? undefined : { name, value };
    },
  }),
}));

const { getCurrentUser } = await import("./current-user");
const { getSessionRepository, getUserRepository } = await import("../server/repositories");

const ADAPTERS_KEY = Symbol.for("setupscape.adapters");
let dir: string;

beforeEach(async () => {
  // DATA_DIR precisa ficar dentro do projeto (veja resolveDataDir).
  await mkdir(path.join(process.cwd(), ".data"), { recursive: true });
  dir = await mkdtemp(path.join(process.cwd(), ".data", "test-current-user-"));
  vi.stubEnv("DATA_DIR", path.relative(process.cwd(), dir));
  delete (globalThis as Record<symbol, unknown>)[ADAPTERS_KEY];
});

afterEach(async () => {
  browserCookies.clear();
  vi.unstubAllEnvs();
  delete (globalThis as Record<symbol, unknown>)[ADAPTERS_KEY];
  await rm(dir, { recursive: true, force: true });
});

describe("getCurrentUser", () => {
  it("devolve a conta da sessão do cookie, ou null sem cookie", async () => {
    expect(await getCurrentUser()).toBeNull();
    const user = await getUserRepository().findOrCreateByEmail("dono@example.com");
    const session = await getSessionRepository().create(user.id);
    browserCookies.set("setupscape_sessao", session.token);
    expect(await getCurrentUser()).toEqual(user);
    await getSessionRepository().delete(session.token);
    expect(await getCurrentUser()).toBeNull();
  });

  it("em produção com APP_URL https, lê só o cookie __Host-: o nome sem prefixo não abre sessão (T76)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_URL", "https://setupscape.example");
    const user = await getUserRepository().findOrCreateByEmail("dono@example.com");
    const session = await getSessionRepository().create(user.id);
    browserCookies.set("setupscape_sessao", session.token);
    expect(await getCurrentUser()).toBeNull();
    browserCookies.set("__Host-setupscape_sessao", session.token);
    expect(await getCurrentUser()).toEqual(user);
  });
});

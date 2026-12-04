import { mkdir, mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cookieValue = vi.hoisted(() => ({ current: undefined as string | undefined }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "setupscape_sessao" && cookieValue.current !== undefined
        ? { name, value: cookieValue.current }
        : undefined,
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
  cookieValue.current = undefined;
  vi.unstubAllEnvs();
  delete (globalThis as Record<symbol, unknown>)[ADAPTERS_KEY];
  await rm(dir, { recursive: true, force: true });
});

describe("getCurrentUser", () => {
  it("devolve a conta da sessão do cookie, ou null sem cookie", async () => {
    expect(await getCurrentUser()).toBeNull();
    const user = await getUserRepository().findOrCreateByEmail("dono@example.com");
    const session = await getSessionRepository().create(user.id);
    cookieValue.current = session.token;
    expect(await getCurrentUser()).toEqual(user);
    await getSessionRepository().delete(session.token);
    expect(await getCurrentUser()).toBeNull();
  });
});

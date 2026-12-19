import postgres from "postgres";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestSchema, type TestSchema } from "@/test/postgres";
import { createEmptyScene, type Scene } from "../scene/schema";
import { createPostgresSetupRepository } from "./postgres-repository";
import { describeSetupRepositoryContract, type RawSetupRecord } from "./repository.contract";
import { MAX_SCENE_BYTES } from "./setup";

let db: TestSchema;

const asJson = (value: unknown) => db.sql.json(value as postgres.JSONValue);

beforeEach(async () => {
  db = await createTestSchema();
});

afterEach(async () => {
  await db.drop();
});

describeSetupRepositoryContract("Postgres", () => ({
  open: (options) => createPostgresSetupRepository({ sql: db.sql, logger: { warn: vi.fn() }, ...options }),
  async insertRaw(record: RawSetupRecord) {
    await db.sql`
      insert into setups (slug, titulo, cena, criado_em)
      values (${record.slug}, ${record.titulo ?? null}, ${asJson(record.cena)}, ${record.criado_em})
    `;
  },
}));

describe("setups no Postgres", () => {
  it("a cena vai como jsonb, com a versão numa coluna à parte, e a data é a do banco", async () => {
    const before = Date.now();
    const setup = await createPostgresSetupRepository({ sql: db.sql }).create({ cena: createEmptyScene() });
    const [row] = await db.sql<{ cena: unknown; versao_cena: number; tipo: string }[]>`
      select cena, versao_cena, jsonb_typeof(cena) as tipo from setups where slug = ${setup.slug}
    `;
    expect(row).toEqual({ cena: createEmptyScene(), versao_cena: createEmptyScene().versao, tipo: "object" });
    expect(Date.parse(setup.criado_em)).toBeGreaterThanOrEqual(before - 5_000);
  });

  it("o banco recusa o que o app nunca grava: slug fora do formato, título vazio ou longo, cena enorme", async () => {
    const insert = (slug: string, titulo: string | null, cena: unknown) =>
      db.sql`insert into setups (slug, titulo, cena) values (${slug}, ${titulo}, ${asJson(cena)})`;
    await expect(insert("curto", null, createEmptyScene())).rejects.toThrow(/setups_slug_formato/);
    await expect(insert("Ab3dE5gH9k", "", createEmptyScene())).rejects.toThrow(/setups_titulo_tamanho/);
    await expect(insert("Ab3dE5gH9k", "a".repeat(61), createEmptyScene())).rejects.toThrow(/setups_titulo_tamanho/);
    const huge = { ...createEmptyScene(), sobra: "x".repeat(2 * MAX_SCENE_BYTES) } as Scene;
    await expect(insert("Ab3dE5gH9k", null, huge)).rejects.toThrow(/setups_cena_tamanho/);
    await expect(insert("Ab3dE5gH9k", null, { quarto: {} })).rejects.toThrow(/versao_cena/);
  });

  it("a maior cena que o app aceita cabe no banco, mesmo com os espaços que o jsonb acrescenta", async () => {
    const empty = JSON.stringify({ ...createEmptyScene(), sobra: [] }).length;
    const sobra = Array.from({ length: Math.floor((MAX_SCENE_BYTES - empty + 1) / 2) }, () => 0);
    const scene = { ...createEmptyScene(), sobra };
    expect(JSON.stringify(scene).length).toBeLessThanOrEqual(MAX_SCENE_BYTES);
    await db.sql`insert into setups (slug, cena) values ('Ab3dE5gH9k', ${asJson(scene)})`;
    const [row] = await db.sql<{ tamanho: number }[]>`select octet_length(cena::text) as tamanho from setups`;
    expect(row?.tamanho).toBeGreaterThan(MAX_SCENE_BYTES);
  });

  it("banco fora do ar: create e getBySlug rejeitam, sem travar", async () => {
    const closed = postgres(db.url, { max: 1, onnotice: () => {} });
    await closed.end();
    const offline = createPostgresSetupRepository({ sql: closed });
    await expect(offline.create({ cena: createEmptyScene() })).rejects.toThrow();
    await expect(offline.getBySlug("Ab3dE5gH9k")).rejects.toThrow();
  });
});

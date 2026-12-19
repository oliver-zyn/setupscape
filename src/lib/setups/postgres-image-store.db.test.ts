import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fakeJpeg } from "@/test/jpeg";
import { createTestSchema, type TestSchema } from "@/test/postgres";
import { createEmptyScene } from "../scene/schema";
import { describeSetupImageStoreContract } from "./image-store.contract";
import { createPostgresSetupImageStore } from "./postgres-image-store";
import { createPostgresSetupRepository } from "./postgres-repository";
import { SETUP_IMAGE_MAX_BYTES } from "./setup-image";

let db: TestSchema;

beforeEach(async () => {
  db = await createTestSchema();
});

afterEach(async () => {
  await db.drop();
});

async function createSetup(): Promise<string> {
  return (await createPostgresSetupRepository({ sql: db.sql }).create({ cena: createEmptyScene() })).slug;
}

describeSetupImageStoreContract("Postgres", () => ({
  images: createPostgresSetupImageStore({ sql: db.sql }),
  createSetup,
}));

describe("imagens no Postgres", () => {
  it("vão em bytea, ao lado dos setups", async () => {
    const slug = await createSetup();
    await createPostgresSetupImageStore({ sql: db.sql }).save(slug, fakeJpeg());
    const [row] = await db.sql<{ tamanho: number }[]>`
      select octet_length(jpeg) as tamanho from setup_imagens where slug = ${slug}
    `;
    expect(row?.tamanho).toBe(fakeJpeg().length);
  });

  it("imagem de um slug sem setup: o banco recusa", async () => {
    await expect(createPostgresSetupImageStore({ sql: db.sql }).save("Zz9zZ9zZ9z", fakeJpeg())).rejects.toThrow(
      /foreign key|chave estrangeira/i,
    );
  });

  it("o banco recusa imagem vazia ou acima do teto", async () => {
    const slug = await createSetup();
    const images = createPostgresSetupImageStore({ sql: db.sql });
    await expect(images.save(slug, new Uint8Array())).rejects.toThrow(/setup_imagens_tamanho/);
    await expect(images.save(slug, new Uint8Array(SETUP_IMAGE_MAX_BYTES + 1))).rejects.toThrow(/setup_imagens_tamanho/);
  });
});

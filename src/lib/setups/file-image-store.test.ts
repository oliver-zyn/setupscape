import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createEmptyScene } from "../scene/schema";
import { fakeJpeg } from "@/test/jpeg";
import { SETUP_IMAGES_DIR, createFileSetupImageStore } from "./file-image-store";
import { createFileSetupRepository } from "./file-repository";
import { describeSetupImageStoreContract } from "./image-store.contract";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "setupscape-imagens-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describeSetupImageStoreContract("arquivo", () => ({
  images: createFileSetupImageStore({ dir }),
  createSetup: async () => (await createFileSetupRepository({ dir }).create({ cena: createEmptyScene() })).slug,
}));

describe("imagens em arquivo", () => {
  it("uma imagem por slug, em setup-images/<slug>.jpg", async () => {
    const store = createFileSetupImageStore({ dir });
    await store.save("Ab3dE9xYz1", fakeJpeg());
    expect(await readdir(path.join(dir, SETUP_IMAGES_DIR))).toEqual(["Ab3dE9xYz1.jpg"]);
  });

  it("slug inválido nunca vira caminho", async () => {
    const store = createFileSetupImageStore({ dir });
    await expect(store.save("../../etc", fakeJpeg())).rejects.toThrow(/slug inválido/);
    expect(await readdir(dir)).toEqual([]);
  });
});

import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fakeJpeg } from "@/test/jpeg";
import { SETUP_IMAGES_DIR, createFileSetupImageStore } from "./file-image-store";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "setupscape-imagens-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("createFileSetupImageStore", () => {
  it("guarda, lê, lista e apaga uma imagem por slug", async () => {
    const store = createFileSetupImageStore({ dir });
    const image = fakeJpeg();
    expect(await store.listSlugs()).toEqual([]);
    await store.save("Ab3dE9xYz1", image);
    expect(await store.get("Ab3dE9xYz1")).toEqual(image);
    expect(await readdir(path.join(dir, SETUP_IMAGES_DIR))).toEqual(["Ab3dE9xYz1.jpg"]);
    expect(await store.listSlugs()).toEqual(["Ab3dE9xYz1"]);
    await store.delete("Ab3dE9xYz1");
    expect(await store.get("Ab3dE9xYz1")).toBeNull();
    expect(await store.listSlugs()).toEqual([]);
  });

  it("guardar de novo troca a imagem", async () => {
    const store = createFileSetupImageStore({ dir });
    await store.save("Ab3dE9xYz1", fakeJpeg({ scanBytes: 10 }));
    await store.save("Ab3dE9xYz1", fakeJpeg({ scanBytes: 20 }));
    expect(await store.get("Ab3dE9xYz1")).toEqual(fakeJpeg({ scanBytes: 20 }));
  });

  it("sem imagem: null ao ler e nada ao apagar", async () => {
    const store = createFileSetupImageStore({ dir });
    expect(await store.get("Zz9zZ9zZ9z")).toBeNull();
    await expect(store.delete("Zz9zZ9zZ9z")).resolves.toBeUndefined();
  });

  it.each(["../../etc", "a/b", "Ab3dE9xYz", "Ab3dE9xYz1.jpg", ""])(
    "slug inválido (%j) nunca vira caminho",
    async (slug) => {
      const store = createFileSetupImageStore({ dir });
      await expect(store.save(slug, fakeJpeg())).rejects.toThrow(/slug inválido/);
      expect(await store.get(slug)).toBeNull();
      await expect(store.delete(slug)).resolves.toBeUndefined();
    },
  );

  it("a lista ignora arquivos que não são imagem de slug", async () => {
    const store = createFileSetupImageStore({ dir });
    await store.save("Ab3dE9xYz1", fakeJpeg());
    const folder = path.join(dir, SETUP_IMAGES_DIR);
    await writeFile(path.join(folder, "Ab3dE9xYz1.jpg.1234.tmp"), "pela metade");
    await writeFile(path.join(folder, "leia-me.txt"), "nada");
    expect(await store.listSlugs()).toEqual(["Ab3dE9xYz1"]);
  });
});

// Testes que todo SetupImageStore passa; cada adaptador chama com o seu armazenamento.
import { describe, expect, it } from "vitest";
import { fakeJpeg } from "@/test/jpeg";
import type { SetupImageStore } from "./setup-image";

export interface SetupImageStoreHarness {
  images: SetupImageStore;
  /** Grava um setup e devolve o slug: a imagem é sempre de um setup que existe. */
  createSetup(): Promise<string>;
}

export function describeSetupImageStoreContract(name: string, harness: () => SetupImageStoreHarness): void {
  describe(`SetupImageStore (${name})`, () => {
    it("guarda e lê a imagem pelo slug", async () => {
      const { images, createSetup } = harness();
      const slug = await createSetup();
      const image = fakeJpeg();
      await images.save(slug, image);
      expect(await images.get(slug)).toEqual(image);
    });

    it("guardar de novo troca a imagem", async () => {
      const { images, createSetup } = harness();
      const slug = await createSetup();
      await images.save(slug, fakeJpeg({ scanBytes: 10 }));
      await images.save(slug, fakeJpeg({ scanBytes: 20 }));
      expect(await images.get(slug)).toEqual(fakeJpeg({ scanBytes: 20 }));
    });

    it("cada setup com a sua imagem; sem imagem, null", async () => {
      const { images, createSetup } = harness();
      const [a, b, empty] = [await createSetup(), await createSetup(), await createSetup()];
      await images.save(a, fakeJpeg({ scanBytes: 10 }));
      await images.save(b, fakeJpeg({ scanBytes: 30 }));
      expect(await images.get(a)).toEqual(fakeJpeg({ scanBytes: 10 }));
      expect(await images.get(b)).toEqual(fakeJpeg({ scanBytes: 30 }));
      expect(await images.get(empty)).toBeNull();
      expect(await images.get("Zz9zZ9zZ9z")).toBeNull();
    });

    it.each(["../../etc", "a/b", "Ab3dE9xYz", "Ab3dE9xYz1.jpg", ""])(
      "slug inválido (%j): recusa e não lê",
      async (slug) => {
        const { images } = harness();
        await expect(images.save(slug, fakeJpeg())).rejects.toThrow(/slug inválido/);
        expect(await images.get(slug)).toBeNull();
      },
    );
  });
}

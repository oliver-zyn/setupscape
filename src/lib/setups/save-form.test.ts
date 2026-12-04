import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CLAIM_SETUP_MESSAGES, fitsInSceneLimit } from "./save-form";
import { MAX_SCENE_BYTES } from "./scene-size";
import { MAX_SCENE_BYTES as SETUP_MAX_SCENE_BYTES } from "./setup";

describe("fitsInSceneLimit", () => {
  it("aceita até 16 KB em UTF-8, inclusive", () => {
    expect(fitsInSceneLimit("a".repeat(MAX_SCENE_BYTES))).toBe(true);
    expect(fitsInSceneLimit("a".repeat(MAX_SCENE_BYTES + 1))).toBe(false);
    expect(fitsInSceneLimit("")).toBe(true);
  });

  it("conta bytes, não caracteres", () => {
    const threeBytes = "€".repeat(Math.floor(MAX_SCENE_BYTES / 3));
    expect(fitsInSceneLimit(threeBytes)).toBe(true);
    expect(fitsInSceneLimit(`${threeBytes}€`)).toBe(false);
  });

  it("texto enorme (acima do limite do corpo das actions) é recusado", () => {
    expect(fitsInSceneLimit("x".repeat(100 * 1024))).toBe(false);
  });

  it("o limite do navegador é o mesmo do repositório", () => {
    expect(SETUP_MAX_SCENE_BYTES).toBe(MAX_SCENE_BYTES);
  });

  it("save-form e scene-size não importam nada de servidor (o botão de salvar usa os dois)", async () => {
    for (const file of ["save-form.ts", "scene-size.ts"]) {
      const source = await readFile(path.join(import.meta.dirname, file), "utf8");
      const imports = [...source.matchAll(/from "([^"]+)"/g)].map((match) => match[1]);
      expect(imports.every((name) => name === "./scene-size"), file).toBe(true);
    }
  });
});

describe("mensagens de assumir o setup", () => {
  it("sem a chave, não diz que só o outro navegador pode (a outra aba pode já ter guardado)", () => {
    expect(CLAIM_SETUP_MESSAGES.no_secret).toBe(
      "Este navegador não tem mais a chave deste setup. Se você já o guardou em outra aba, recarregue a página.",
    );
  });
});

import { describe, expect, it } from "vitest";
import { copyAnnouncement } from "./copy-feedback";

describe("copyAnnouncement", () => {
  it("cliques seguidos com o mesmo aviso geram textos diferentes, que parecem iguais", () => {
    const first = copyAnnouncement("Link copiado.", 1);
    const second = copyAnnouncement("Link copiado.", 2);
    const third = copyAnnouncement("Link copiado.", 3);
    expect(first).not.toBe(second);
    expect(second).not.toBe(third);
    expect(second.trim()).toBe(first);
    expect(first).toBe("Link copiado.");
  });

  it("sem mensagem (aviso já sumiu), texto vazio", () => {
    expect(copyAnnouncement("", 1)).toBe("");
    expect(copyAnnouncement("", 2)).toBe("");
  });
});

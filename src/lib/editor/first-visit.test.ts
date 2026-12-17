import { describe, expect, it } from "vitest";
import { opensGalleryOnArrival, type VisitFacts } from "./first-visit";

const FIRST: VisitFacts = { baseStatus: "none", sceneHasItems: false, savedHere: false, savedInAccount: false };

describe("opensGalleryOnArrival", () => {
  it("abre no editor vazio, sem nada salvo", () => {
    expect(opensGalleryOnArrival(FIRST)).toBe(true);
  });

  it("não abre com um setup salvo, aqui ou na conta", () => {
    expect(opensGalleryOnArrival({ ...FIRST, savedHere: true })).toBe(false);
    expect(opensGalleryOnArrival({ ...FIRST, savedInAccount: true })).toBe(false);
  });

  it("não abre com um setup em edição: a cópia de \"Montar o meu\" ou o aviso do link perdido", () => {
    expect(opensGalleryOnArrival({ ...FIRST, baseStatus: "copied", sceneHasItems: true })).toBe(false);
    expect(opensGalleryOnArrival({ ...FIRST, baseStatus: "missing" })).toBe(false);
    expect(opensGalleryOnArrival({ ...FIRST, sceneHasItems: true })).toBe(false);
  });
});

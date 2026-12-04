import { describe, expect, it } from "vitest";
import { sanitizeReturnTo } from "../auth/return-to";
import { BASE_PARAM, copySetupPath, setupPath, slugFromSetupPath } from "./share-path";

const SLUG = "Ab3dE5gH9k";

describe("caminhos do link público", () => {
  it("monta o link público e o de \"Montar o meu\"", () => {
    expect(setupPath(SLUG)).toBe(`/s/${SLUG}`);
    expect(copySetupPath(SLUG)).toBe(`/?${BASE_PARAM}=${SLUG}`);
  });

  it.each([
    [`/s/${SLUG}`, SLUG],
    [`/s/${SLUG}/`, SLUG],
    [`/s/${SLUG}?x=1#y`, SLUG],
    [`/s/./${SLUG}`, SLUG],
  ])("lê o slug de %s", (value, slug) => {
    expect(slugFromSetupPath(value)).toBe(slug);
  });

  it.each([
    null,
    undefined,
    "",
    "/",
    "/s",
    "/s/",
    "/s/curto",
    `/s/${SLUG}/extra`,
    `/x/${SLUG}`,
    `s/${SLUG}`,
    `//s/${SLUG}`,
    `https://evil.com/s/${SLUG}`,
    `/?base=${SLUG}`,
  ])("não é um setup: %j", (value) => {
    expect(slugFromSetupPath(value)).toBeNull();
  });

  it("o retorno do login (já limpo) para um setup vira o slug", () => {
    expect(slugFromSetupPath(sanitizeReturnTo(`/s/${SLUG}`))).toBe(SLUG);
  });
});

describe("slugFromSetupPath: retornos que não são um slug", () => {
  it.each([
    "/s/../x",
    "/s/abc?x",
    "/s/ABC",
    "/s/%41b3dE5gH9k",
    `/s/${SLUG}%2F`,
    `/s/${SLUG};x`,
    `/S/${SLUG}`,
    `/s//${SLUG}`,
    `/s/${SLUG}0`,
  ])("%j: null", (value) => {
    expect(slugFromSetupPath(value)).toBeNull();
  });

  it("caixa conta: /s/<SLUG em maiúsculas> é outro slug (válido), não o original", () => {
    expect(slugFromSetupPath(`/s/${SLUG.toUpperCase()}`)).toBe(SLUG.toUpperCase());
    expect(slugFromSetupPath(`/s/${SLUG.toUpperCase()}`)).not.toBe(SLUG);
  });

  it("depois de sanitizeReturnTo, /s/../s/<slug> é o próprio setup", () => {
    expect(slugFromSetupPath(sanitizeReturnTo(`/s/../s/${SLUG}`))).toBe(SLUG);
    expect(slugFromSetupPath(sanitizeReturnTo("/s/../x"))).toBeNull();
  });
});

describe("copySetupPath", () => {
  it("o slug vai como parâmetro ?base e volta igual no URLSearchParams", () => {
    const url = new URL(copySetupPath(SLUG), "http://localhost");
    expect(url.pathname).toBe("/");
    expect(url.searchParams.getAll(BASE_PARAM)).toEqual([SLUG]);
  });
});

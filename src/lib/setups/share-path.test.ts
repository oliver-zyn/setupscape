import { describe, expect, it } from "vitest";
import { BASE_PARAM, copySetupPath, setupPath } from "./share-path";

const SLUG = "Ab3dE5gH9k";

describe("caminhos do link público", () => {
  it("monta o link público e o de \"Montar o meu\"", () => {
    expect(setupPath(SLUG)).toBe(`/s/${SLUG}`);
    expect(copySetupPath(SLUG)).toBe(`/?${BASE_PARAM}=${SLUG}`);
  });
});

describe("copySetupPath", () => {
  it("o slug vai como parâmetro ?base e volta igual no URLSearchParams", () => {
    const url = new URL(copySetupPath(SLUG), "http://localhost");
    expect(url.pathname).toBe("/");
    expect(url.searchParams.getAll(BASE_PARAM)).toEqual([SLUG]);
  });
});

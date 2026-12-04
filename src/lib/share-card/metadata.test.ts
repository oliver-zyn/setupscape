import { describe, expect, it } from "vitest";
import { appUrlForMetadata, SHARED_SETUP_TITLE, sharedSetupMetadata } from "./metadata";

describe("sharedSetupMetadata", () => {
  const metadata = sharedSetupMetadata("Ab3dE9xYz1", "https://setupscape.app");

  it("continua fora dos buscadores", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("usa APP_URL como base e aponta o Open Graph para o link do setup", () => {
    expect(String(metadata.metadataBase)).toBe("https://setupscape.app/");
    expect(metadata.openGraph).toMatchObject({
      type: "website",
      siteName: "Setupscape",
      locale: "pt_BR",
      url: "/s/Ab3dE9xYz1",
      title: `${SHARED_SETUP_TITLE} no Setupscape`,
    });
  });

  it("pede o card grande no X e deixa a imagem para o opengraph-image da rota", () => {
    expect(metadata.twitter).toEqual({ card: "summary_large_image" });
    expect(metadata.openGraph).not.toHaveProperty("images");
  });

  it("sem APP_URL, deixa a base com o Next", () => {
    expect(sharedSetupMetadata("Ab3dE9xYz1", null)).not.toHaveProperty("metadataBase");
  });

  it("slug inválido não vira endereço", () => {
    expect(sharedSetupMetadata("<script>", "https://setupscape.app").openGraph).not.toHaveProperty(
      "url",
    );
  });
});

describe("appUrlForMetadata", () => {
  it("lê APP_URL", () => {
    expect(appUrlForMetadata({ APP_URL: "https://setupscape.app/qualquer" })).toBe(
      "https://setupscape.app",
    );
  });

  it("em produção sem APP_URL, ou com APP_URL inválida, devolve null em vez de quebrar a página", () => {
    expect(appUrlForMetadata({ NODE_ENV: "production" })).toBeNull();
    expect(appUrlForMetadata({ APP_URL: "ftp://setupscape.app" })).toBeNull();
    expect(appUrlForMetadata({ APP_URL: "não é url" })).toBeNull();
  });
});

describe("sharedSetupMetadata: fora dos buscadores sempre", () => {
  it.each([
    ["slug válido com APP_URL", "Ab3dE9xYz1", "https://setupscape.app"],
    ["slug válido sem APP_URL", "Ab3dE9xYz1", null],
    ["slug inválido com APP_URL", "../../etc", "https://setupscape.app"],
    ["slug inválido sem APP_URL", "", null],
  ] as const)("%s: noindex e nofollow", (_, slug, appUrl) => {
    expect(sharedSetupMetadata(slug, appUrl).robots).toEqual({ index: false, follow: false });
  });

  it("em produção sem APP_URL a página abre, sem base absoluta, ainda fora dos buscadores", () => {
    const appUrl = appUrlForMetadata({ NODE_ENV: "production" });
    const metadata = sharedSetupMetadata("Ab3dE9xYz1", appUrl);
    expect(metadata).not.toHaveProperty("metadataBase");
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.openGraph).toMatchObject({ url: "/s/Ab3dE9xYz1" });
    expect(metadata.twitter).toEqual({ card: "summary_large_image" });
  });

  it("em produção com APP_URL usa a origem dela, sem o caminho", () => {
    const appUrl = appUrlForMetadata({ NODE_ENV: "production", APP_URL: " https://setupscape.app/x/ " });
    expect(String(sharedSetupMetadata("Ab3dE9xYz1", appUrl).metadataBase)).toBe("https://setupscape.app/");
  });

  it("o título e a descrição não levam o slug", () => {
    const metadata = sharedSetupMetadata("Ab3dE9xYz1", null);
    expect(JSON.stringify([metadata.title, metadata.description])).not.toContain("Ab3dE9xYz1");
  });
});

import { describe, expect, it } from "vitest";
import { SHARED_SETUP_TITLE, sharedSetupMetadata } from "./metadata";

describe("sharedSetupMetadata", () => {
  const metadata = sharedSetupMetadata("Ab3dE9xYz1");

  it("continua fora dos buscadores", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("aponta o Open Graph para o link do setup, relativo à base do layout", () => {
    expect(metadata).not.toHaveProperty("metadataBase");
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

  it("slug inválido não vira endereço", () => {
    expect(sharedSetupMetadata("<script>").openGraph).not.toHaveProperty("url");
  });

  it("slug inválido continua fora dos buscadores", () => {
    for (const slug of ["<script>", "", "../../etc", "a".repeat(500)]) {
      expect(sharedSetupMetadata(slug).robots).toEqual({ index: false, follow: false });
    }
  });

  it("título e descrição não levam o slug", () => {
    for (const slug of ["Ab3dE9xYz1", "<script>alert(1)</script>"]) {
      const { title, description, openGraph } = sharedSetupMetadata(slug);
      const texts = [title, description, openGraph?.title, openGraph?.description].map(String);
      for (const text of texts) expect(text).not.toContain(slug);
    }
  });
});

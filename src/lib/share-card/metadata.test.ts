import { describe, expect, it } from "vitest";
import { SHARED_SETUP_TITLE, sharedSetupHeading, sharedSetupMetadata } from "./metadata";

const ORIGIN = "https://setupscape.example";

function metadataFor(slug: string, title: string | null = null) {
  return sharedSetupMetadata({ slug, title, origin: ORIGIN });
}

describe("sharedSetupMetadata", () => {
  const metadata = metadataFor("Ab3dE9xYz1");

  it("continua fora dos buscadores", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("aponta o Open Graph para o link do setup, na origem pública (APP_URL)", () => {
    expect(metadata.metadataBase).toEqual(new URL(ORIGIN));
    expect(metadata.openGraph).toMatchObject({
      type: "website",
      siteName: "Setupscape",
      locale: "pt_BR",
      url: "/s/Ab3dE9xYz1",
      title: `${SHARED_SETUP_TITLE} no Setupscape`,
    });
    expect(new URL("/s/Ab3dE9xYz1", metadata.metadataBase ?? undefined).href).toBe(
      "https://setupscape.example/s/Ab3dE9xYz1",
    );
  });

  it("com título, ele vira o título da página e da prévia", () => {
    const titled = metadataFor("Ab3dE9xYz1", "Meu canto gamer");
    expect(titled.title).toBe("Meu canto gamer");
    expect(titled.openGraph?.title).toBe("Meu canto gamer · Setupscape");
  });

  it("sem título, fica o texto padrão (setups antigos continuam iguais)", () => {
    expect(metadata.title).toBe(SHARED_SETUP_TITLE);
    expect(sharedSetupHeading(null)).toBe(SHARED_SETUP_TITLE);
    expect(sharedSetupHeading("Meu canto")).toBe("Meu canto");
  });

  it("pede o card grande no X e deixa a imagem para o opengraph-image da rota", () => {
    expect(metadata.twitter).toEqual({ card: "summary_large_image" });
    expect(metadata.openGraph).not.toHaveProperty("images");
  });

  it("slug inválido não vira endereço", () => {
    expect(metadataFor("<script>").openGraph).not.toHaveProperty("url");
  });

  it("slug inválido continua fora dos buscadores", () => {
    for (const slug of ["<script>", "", "../../etc", "a".repeat(500)]) {
      expect(metadataFor(slug).robots).toEqual({ index: false, follow: false });
    }
  });

  it("título e descrição não levam o slug", () => {
    for (const slug of ["Ab3dE9xYz1", "<script>alert(1)</script>"]) {
      const { title, description, openGraph } = metadataFor(slug);
      const texts = [title, description, openGraph?.title, openGraph?.description].map(String);
      for (const text of texts) expect(text).not.toContain(slug);
    }
  });
});

describe("sharedSetupMetadata: título com HTML e emoji", () => {
  it("vai como texto para o <title> e o og:title; quem escapa é o Next", () => {
    const html = `<script>alert("x")</script> & 🎮 Café`;
    const metadata = sharedSetupMetadata({
      slug: "Ab3dE5gH9k",
      title: html,
      origin: "https://setupscape.example",
    });
    expect(metadata.title).toBe(html);
    expect(metadata.openGraph?.title).toBe(`${html} · Setupscape`);
  });

  it("slug antigo, com 0, O, I e l, ainda vira o og:url", () => {
    const metadata = sharedSetupMetadata({
      slug: "0OIl0OIl0O",
      title: null,
      origin: "https://setupscape.example",
    });
    expect(metadata.openGraph).toMatchObject({ url: "/s/0OIl0OIl0O" });
  });
});

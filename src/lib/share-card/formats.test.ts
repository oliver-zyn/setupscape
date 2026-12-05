import { describe, expect, it } from "vitest";
import { generateSlug } from "@/lib/setups/slug";
import {
  OG_CARD_FORMAT,
  SHARE_CARD_FORMAT_IDS,
  SHARE_CARD_FORMATS,
  shareCardFileName,
} from "./formats";
import { shortSetupLink } from "./short-link";

describe("SHARE_CARD_FORMATS", () => {
  it("story em 1080 × 1920 e feed em 1080 × 1350", () => {
    expect(SHARE_CARD_FORMATS.story).toMatchObject({ width: 1080, height: 1920 });
    expect(SHARE_CARD_FORMATS.feed).toMatchObject({ width: 1080, height: 1350 });
    expect(SHARE_CARD_FORMAT_IDS).toEqual(["story", "feed"]);
  });

  it("a imagem do link em 1200 × 630, fora dos botões de download", () => {
    expect(OG_CARD_FORMAT).toEqual({ id: "og", width: 1200, height: 630 });
    expect(SHARE_CARD_FORMAT_IDS).not.toContain("og");
  });
});

describe("shareCardFileName", () => {
  it("leva o slug e o formato", () => {
    expect(shareCardFileName("Ab3dE9xYz1", "story")).toBe("setupscape-Ab3dE9xYz1-story.png");
    expect(shareCardFileName("Ab3dE9xYz1", "feed")).toBe("setupscape-Ab3dE9xYz1-feed.png");
  });

  it("só tem caracteres seguros para nome de arquivo", () => {
    expect(shareCardFileName(generateSlug(), "feed")).toMatch(/^[\w-]+\.png$/);
  });
});

describe("shortSetupLink", () => {
  it("tira o protocolo e o www", () => {
    expect(shortSetupLink("https://www.setupscape.app", "Ab3dE9xYz1")).toBe(
      "setupscape.app/s/Ab3dE9xYz1",
    );
  });

  it("mantém a porta e ignora caminho na origem", () => {
    expect(shortSetupLink("http://localhost:3210/qualquer", "Ab3dE9xYz1")).toBe(
      "localhost:3210/s/Ab3dE9xYz1",
    );
  });
});

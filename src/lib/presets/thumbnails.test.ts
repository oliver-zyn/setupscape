import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PRESETS } from "./presets";
import { EMPTY_THUMBNAIL_ID, presetThumbnail } from "./thumbnails";

const PUBLIC_DIR = path.resolve(__dirname, "../../../public");

describe("miniaturas da galeria de setups prontos", () => {
  it.each([...PRESETS.map((preset) => preset.id), EMPTY_THUMBNAIL_ID])(
    "%s tem a sua em public/",
    (id) => {
      expect(existsSync(path.join(PUBLIC_DIR, presetThumbnail(id)))).toBe(true);
    },
  );

  it("o caminho é público e versionado pelo id", () => {
    expect(presetThumbnail("neon")).toBe("/setups-prontos/neon.webp");
  });
});

import { describe, expect, it } from "vitest";
import { CATALOG_ATTRIBUTION, SITE_NAME } from "@/lib/site";

describe("site", () => {
  it("usa o nome do produto", () => {
    expect(SITE_NAME).toBe("Setupscape");
  });

  it("atribui a base de peças com a licença ODC-By", () => {
    expect(CATALOG_ATTRIBUTION.source.url).toBe(
      "https://github.com/buildcores/buildcores-open-db",
    );
    expect(CATALOG_ATTRIBUTION.license.name).toBe("ODC-By");
    expect(CATALOG_ATTRIBUTION.license.url).toBe(
      "https://opendatacommons.org/licenses/by/1-0/",
    );
  });
});

import { describe, expect, it } from "vitest";
import { CATALOG_ATTRIBUTION, SITE_NAME } from "@/lib/site";

describe("site", () => {
  it("usa o nome do produto", () => {
    expect(SITE_NAME).toBe("Setupscape");
  });

  it("atribui a base de peças com o commit de origem e a licença ODC-By", () => {
    const commit = "2ec94628fa91bcd175742da900b89d56ddcb810d";
    expect(CATALOG_ATTRIBUTION.source.repository).toBe(
      "https://github.com/buildcores/buildcores-open-db",
    );
    expect(CATALOG_ATTRIBUTION.source.commit).toBe(commit);
    expect(CATALOG_ATTRIBUTION.source.name).toBe("buildcores-open-db (commit 2ec9462)");
    expect(CATALOG_ATTRIBUTION.source.url).toBe(
      `https://github.com/buildcores/buildcores-open-db/tree/${commit}`,
    );
    expect(CATALOG_ATTRIBUTION.license.name).toBe("ODC-By 1.0");
    expect(CATALOG_ATTRIBUTION.license.url).toBe(
      "https://opendatacommons.org/licenses/by/1-0/",
    );
  });
});

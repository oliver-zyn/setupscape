import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { toPublicProduct, type PublicProduct } from "@/lib/catalog/api";
import { IMPORTED_CATEGORY_IDS } from "@/lib/catalog/categories";
import { CATALOG_DIR, MANUAL_FILE, importedFileName } from "@/lib/catalog/files";
import { CatalogFileSchema } from "@/lib/catalog/product";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { assembleScene, sizeOf } from "./assembly";
import { parseScene } from "./schema";

const ROOT = process.cwd();

/**
 * Montagem de cenas da versão 1 guardada antes do schema 2 (os setups salvos
 * em `.data/`, entre eles a Vitrine001 e a Vitrine002, e as combinações de
 * mesa, monitor, quantidade, gabinete, tapete e extras): referência fixa, não
 * derivada do código atual.
 */
interface Fixture {
  cases: { label: string; scene: unknown; assembled: unknown }[];
}

const FIXTURE = JSON.parse(
  readFileSync(path.join(ROOT, "src/lib/scene/fixtures/v1-assemblies.json"), "utf8"),
) as Fixture;

function loadManifest(): ModelManifest {
  const file = path.join(ROOT, "public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.manifest;
}

const MANIFEST = loadManifest();

const BY_ID = new Map<string, PublicProduct>(
  [...IMPORTED_CATEGORY_IDS.map(importedFileName), MANUAL_FILE]
    .flatMap(
      (name) =>
        CatalogFileSchema.parse(JSON.parse(readFileSync(path.join(ROOT, CATALOG_DIR, name), "utf8")))
          .produtos,
    )
    .map((item) => [item.id, toPublicProduct(item)]),
);

/**
 * Dois monitores de 49" (32:9) não cabem lado a lado em nenhuma mesa: antes
 * do schema 2 a tela entrava na parede da esquerda. Esses casos mudam de
 * propósito (ver `assembly.test.ts`) e ficam fora da comparação.
 */
const CHANGED_ON_PURPOSE = /, 2× 49, /;

function assembledNow(scene: unknown) {
  const result = parseScene(scene);
  if (!result.ok) {
    throw new Error(result.error);
  }
  const assembled = assembleScene(result.scene, (id) => BY_ID.get(id), MANIFEST);
  return {
    items: assembled.items.map((item) => ({
      key: item.key,
      slot: item.slot,
      position: item.position,
      rotationY: item.rotationY,
      mirrorX: item.mirrorX,
      size: sizeOf(item.body),
      model: item.body.kind === "model" ? item.body.model.id : "box",
    })),
    slotAnchors: assembled.slotAnchors,
    usedExtraSurfaces: [...assembled.usedExtraSurfaces].sort(),
    monitorTop: assembled.monitorTop,
    pcTop: assembled.pcTop,
  };
}

describe("cena da versão 1 abre igual depois da migração", () => {
  const cases = FIXTURE.cases.filter(({ label }) => !CHANGED_ON_PURPOSE.test(label));

  it("cobre a Vitrine001, a Vitrine002 e as cinco mesas", () => {
    const labels = cases.map(({ label }) => label);
    expect(labels).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^setup salvo \d+: vitrine com um monitor$/),
        expect.stringMatching(/^setup salvo \d+: vitrine com dois monitores iguais$/),
      ]),
    );
    for (const desk of ["desk_120", "desk_120_drawers", "desk_140", "desk_160", "desk_l"]) {
      expect(labels.some((label) => label.startsWith(`${desk}, 2× `))).toBe(true);
    }
    expect(cases.length).toBeGreaterThan(140);
  });

  it.each(cases.map((entry) => [entry.label, entry] as const))(
    "%s: mesmos itens, posições, giros, medidas e marcadores",
    (_label, { scene, assembled }) => {
      expect(assembledNow(scene)).toEqual(assembled);
    },
  );
});

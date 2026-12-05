import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { toPublicProduct, type PublicProduct } from "@/lib/catalog/api";
import { IMPORTED_CATEGORY_IDS } from "@/lib/catalog/categories";
import { CATALOG_DIR, MANUAL_FILE, importedFileName } from "@/lib/catalog/files";
import { monitorScale, scaleOrUndefined } from "@/lib/catalog/models3d";
import { parseResolution } from "@/lib/catalog/monitor-class";
import { CatalogFileSchema } from "@/lib/catalog/product";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { BASE_MONITOR_MODEL } from "@/lib/models/monitor-models";
import { assembleScene, sizeOf } from "./assembly";
import { parseScene, type Scene } from "./schema";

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

function parsed(scene: unknown): Scene {
  const result = parseScene(scene);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.scene;
}

/**
 * Slots das peças que saíram do catálogo depois da referência (as cadeiras
 * que não são de mesa, tiradas por `overrides.json`): a cena abre sem elas,
 * como com qualquer id desconhecido.
 */
function removedSlots(scene: unknown): string[] {
  return parsed(scene)
    .itens.filter((item) => !BY_ID.has(item.produto_id))
    .map((item) => item.slot);
}

/**
 * A peça como era antes da família de monitores (T99): todo monitor no
 * `monitor_27_flat`, com a escala sobre 27" pela tela da peça. A referência
 * foi gravada assim; com a peça de hoje, curvos e ultrawides mudam de modelo
 * de propósito (veja "monitores que mudaram de modelo" abaixo).
 */
function beforeMonitorFamily(product: PublicProduct): PublicProduct {
  if (product.categoria !== "monitor" || product.modelo_3d_id === BASE_MONITOR_MODEL) return product;
  const resolution = parseResolution(String(product.specs.resolucao));
  const escala = scaleOrUndefined(monitorScale(Number(product.specs.tamanho_pol), resolution));
  const params_3d = { ...product.params_3d };
  delete params_3d.escala;
  return { ...product, modelo_3d_id: BASE_MONITOR_MODEL, params_3d: escala ? { ...params_3d, escala } : params_3d };
}

const lookupBefore = (id: string) => {
  const product = BY_ID.get(id);
  return product && beforeMonitorFamily(product);
};

function assembledNow(scene: unknown, lookup = lookupBefore) {
  const assembled = assembleScene(parsed(scene), lookup, MANIFEST);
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
  const intact = cases.filter(({ scene }) => removedSlots(scene).length === 0);
  const withRemovedChair = cases.filter(({ scene }) => removedSlots(scene).length > 0);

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

  it.each(intact.map((entry) => [entry.label, entry] as const))(
    "%s: mesmos itens, posições, giros, medidas e marcadores",
    (_label, { scene, assembled }) => {
      expect(assembledNow(scene)).toEqual(assembled);
    },
  );

  it("só a cadeira reclinável do setup salvo 10 saiu do catálogo", () => {
    expect(withRemovedChair.map(({ label, scene }) => [label, removedSlots(scene)])).toEqual([
      ["setup salvo 10", ["cadeira"]],
    ]);
  });

  it.each(withRemovedChair.map((entry) => [entry.label, entry] as const))(
    "%s: abre sem a cadeira que saiu do catálogo, o resto igual",
    (_label, { scene, assembled }) => {
      const expected = assembled as ReturnType<typeof assembledNow>;
      expect(assembledNow(scene)).toEqual({
        ...expected,
        items: expected.items.filter((item) => item.slot !== "cadeira"),
      });
    },
  );
});

/** Os monitores das referências que a T99 tirou do `monitor_27_flat`. */
const CHANGED_MONITORS: Readonly<Record<string, string>> = {
  "2bf30b1a-fc4c-44fc-8c67-73aa729efcd4": "monitor_27_curved",
  "afe87699-3090-4d54-8f4d-0546439c8ccd": "monitor_ultrawide_curved",
  "04202be7-76ca-480e-8a23-b12907f2d479": "monitor_superwide_curved",
};

describe("monitores que mudaram de modelo (T99)", () => {
  const monitorIds = (scene: unknown) =>
    parsed(scene)
      .itens.filter((item) => item.slot === "monitor")
      .map((item) => item.produto_id);

  it("só o 24HC1QR (curvo), o 34HC5CUR (ultrawide curvo) e o EI491CR (32:9) das referências mudaram", () => {
    const used = new Set(FIXTURE.cases.flatMap(({ scene }) => monitorIds(scene)));
    const changed = [...used].filter((id) => BY_ID.get(id)?.modelo_3d_id !== BASE_MONITOR_MODEL);
    expect(Object.fromEntries(changed.map((id) => [id, BY_ID.get(id)?.modelo_3d_id]))).toEqual(CHANGED_MONITORS);
  });

  it.each(
    FIXTURE.cases
      .filter(({ scene }) => monitorIds(scene).some((id) => Object.hasOwn(CHANGED_MONITORS, id)))
      .map((entry) => [entry.label, entry] as const),
  )("%s: abre com o modelo novo; o resto das peças no mesmo lugar", (_label, { scene, assembled }) => {
    const now = assembledNow(scene, (id) => BY_ID.get(id));
    const expected = assembled as ReturnType<typeof assembledNow>;
    const models = new Set(now.items.filter((item) => item.slot === "monitor").map((item) => item.model));
    expect([...models].every((model) => Object.values(CHANGED_MONITORS).includes(model))).toBe(true);
    const others = (items: typeof now.items) =>
      items.filter((item) => item.slot !== "monitor");
    expect(others(now.items)).toEqual(others(expected.items));
  });
});

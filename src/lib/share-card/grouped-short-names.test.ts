import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toPublicProduct, type PublicProduct } from "@/lib/catalog/api";
import { groupProducts } from "@/lib/catalog/display";
import { createFileCatalogRepository } from "@/lib/catalog/file-repository";
import { CATALOG_DIR } from "@/lib/catalog/files";
import type { CatalogRepository } from "@/lib/catalog/repository";
import { buildPartsList, partsListAsText } from "@/lib/parts/parts-list";
import { parseScene, type Scene } from "@/lib/scene/schema";
import { createFileSetupRepository } from "@/lib/setups/file-repository";
import type { SetupRepository } from "@/lib/setups/repository";
import { cardParts } from "./card-parts";
import { loadOgCardContent } from "./og-card";

/**
 * Setup salvo antes do agrupamento, com peças que hoje são opções de um grupo
 * (a BTF OC é opção da "ASUS ROG Astral BTF RTX 5090"): ao abrir o link, a
 * cena guarda o mesmo `produto_id` e a lista de peças, o card e a imagem do
 * link mostram o nome curto do grupo, com a variante na segunda linha.
 */
const projectRoot = fileURLToPath(new URL("../../../", import.meta.url));
const catalog: CatalogRepository = createFileCatalogRepository({
  dir: path.resolve(projectRoot, CATALOG_DIR),
});

const BTF_OC = "dd420741-832c-4a73-9dd2-893aac9ae124";
const BTF_NAME = "ASUS ROG Astral BTF RTX 5090";
const TOWER_300_BUMBLEBEE = "5ad972c0-3f07-434f-8b44-07d8a6117ac0";

/** A cena como a rodada 1 gravava (versão 1, só ids), lida pela porta de entrada. */
function savedScene(): Scene {
  const result = parseScene({
    versao: 2,
    quarto: { modelo: "room_basic", cor_parede: "#2b2d42" },
    mesa: { modelo: "desk_120", cor: "#f1f1f1" },
    itens: [
      { slot: "pc", produto_id: TOWER_300_BUMBLEBEE, config: { gpu: BTF_OC } },
      { slot: "extra", produto_id: "luminaria-articulada-azul" },
    ],
  });
  if (!result.ok) throw new Error(result.error);
  return result.scene;
}

let dir: string;
let setups: SetupRepository;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "setupscape-nomes-curtos-"));
  setups = createFileSetupRepository({ dir, logger: { warn: vi.fn() } });
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

interface Reopened {
  slug: string;
  scene: Scene;
  lookup: (id: string) => PublicProduct | undefined;
}

async function reopen(): Promise<Reopened> {
  const { setup } = await setups.create({ cena: savedScene(), dono_id: null });
  const opened = await setups.getBySlug(setup.slug);
  if (!opened) throw new Error("o link não abriu");
  const products = await catalog.getByIds([TOWER_300_BUMBLEBEE, BTF_OC, "luminaria-articulada-azul"]);
  const byId = new Map(products.map((item) => [item.id, toPublicProduct(item)]));
  return { slug: setup.slug, scene: opened.cena, lookup: (id) => byId.get(id) };
}

describe("setup salvo com peça que hoje está num grupo", () => {
  it("a cena reaberta guarda o produto_id da opção, não o grupo", async () => {
    const { scene } = await reopen();
    const pc = scene.itens.find((item) => item.slot === "pc");
    expect(pc?.slot === "pc" && pc.config.gpu).toBe(BTF_OC);
    expect(pc?.produto_id).toBe(TOWER_300_BUMBLEBEE);
  });

  it("o nome curto da lista é o mesmo que a busca mostra para o grupo", async () => {
    const { scene, lookup } = await reopen();
    const lines = buildPartsList(scene, lookup).flatMap((partsGroup) => partsGroup.lines);
    const nameOf = (categoryLabel: string) => {
      const line = lines.find((candidate) => candidate.categoryLabel === categoryLabel);
      return line?.status === "ready" ? line.name : undefined;
    };

    const gpus = (await catalog.search({ categoria: "gpu", texto: "astral btf" })).produtos;
    const [gpuGroup] = groupProducts(gpus);
    expect(gpuGroup?.options.map((option) => option.product.id)).toContain(BTF_OC);
    expect(nameOf("Placa de vídeo")).toBe(gpuGroup?.name);

    const cases = (await catalog.search({ categoria: "pc_case", texto: "thermaltake tower 300" })).produtos;
    const caseGroup = groupProducts(cases).find((candidate) =>
      candidate.options.some((option) => option.product.id === TOWER_300_BUMBLEBEE),
    );
    expect(caseGroup?.options.length).toBeGreaterThan(1);
    expect(nameOf("Gabinete")).toBe(caseGroup?.name);
  });

  it("lista de peças: nome curto do grupo, com OC na segunda linha", async () => {
    const { scene, lookup } = await reopen();
    const lines = buildPartsList(scene, lookup).flatMap((partsGroup) => partsGroup.lines);
    const gpu = lines.find((line) => line.categoryLabel === "Placa de vídeo");
    expect(gpu?.status).toBe("ready");
    if (gpu?.status !== "ready") return;
    expect(gpu.name).toBe(BTF_NAME);
    expect(gpu.specs[0]).toBe("OC");
    expect(gpu.name).not.toMatch(/32GB|GDDR7|Black|Silver|GeForce/u);

    const text = partsListAsText(buildPartsList(scene, lookup));
    expect(text).toContain(`- Placa de vídeo: ${BTF_NAME} · OC`);
    expect(text).toContain("- Luminária: Luminária articulada azul");
  });

  it("card: a placa de vídeo sai com o nome curto, sem a variante", async () => {
    const { scene, lookup } = await reopen();
    const parts = cardParts(scene, lookup);
    expect(parts[1]).toEqual({ label: "Placa de vídeo", group: "pc", name: BTF_NAME });
    expect(parts.map((part) => part.label)).toEqual(["Gabinete", "Placa de vídeo", "Luminária"]);
  });

  it("imagem do link: o mesmo nome curto, lido do repositório de arquivo", async () => {
    const { slug } = await reopen();
    const content = await loadOgCardContent(slug, () => ({ setups, catalog }));
    expect(content.kind).toBe("setup");
    if (content.kind !== "setup") return;
    expect(content.parts[1]).toEqual({ label: "Placa de vídeo", group: "pc", name: BTF_NAME });
  });
});

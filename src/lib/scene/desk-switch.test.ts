import { readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { PublicProduct } from "@/lib/catalog/api";
import type { CategoryId } from "@/lib/catalog/categories";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { findModel } from "@/lib/models/params";
import { createFileSetupRepository } from "@/lib/setups/file-repository";
import { validateSceneForStorage } from "@/lib/setups/setup";
import { loadBaseScene, loadSharedSetup } from "@/lib/setups/shared-setup";
import { createSceneStore } from "@/store/scene-store";
import { assembleScene, type AssembledScene, type ProductLookup } from "./assembly";
import { DESK_MODEL_IDS, resolveDeskModel, type DeskModelId } from "./desks";
import { createEmptyScene, type Scene } from "./schema";

function loadManifest(): ModelManifest {
  const file = path.join(process.cwd(), "public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.manifest;
}

const MANIFEST = loadManifest();

function product(id: string, categoria: CategoryId, modelo_3d_id: string | null): PublicProduct {
  return { id, categoria, nome: id, marca: "Marca", specs: {}, modelo_3d_id, params_3d: {} };
}

const PRODUCTS = [
  product("gabinete", "pc_case", "pc_case_mid"),
  product("gpu", "gpu", "gpu_3fan"),
  product("monitor-27", "monitor", "monitor_27_flat"),
  product("teclado-tkl", "keyboard", "keyboard_tkl"),
  product("mouse", "mouse", "mouse_basic"),
  product("desk-mat", "deskmat", "deskmat"),
  product("cadeira-ergo", "chair", "chair_ergonomic"),
  product("luminaria", "lamp", "lamp_desk"),
  product("planta", "plant", "plant_small"),
  product("poster", "poster", "poster_frame"),
];
const BY_ID = new Map(PRODUCTS.map((item) => [item.id, item]));
const lookup: ProductLookup = (id) => BY_ID.get(id);

/** A cena cheia: todos os slots preenchidos, dois monitores e um extra em cada superfície. */
function fullScene(modelo: string): Scene {
  const empty = createEmptyScene();
  return {
    ...empty,
    mesa: { modelo, cor: "#2b2b2b" },
    itens: [
      { slot: "pc", produto_id: "gabinete", config: { gpu: "gpu" } },
      { slot: "monitor", produto_id: "monitor-27", orientacao: "paisagem" },
      { slot: "monitor", produto_id: "monitor-27", orientacao: "paisagem" },
      { slot: "teclado", produto_id: "teclado-tkl" },
      { slot: "mouse", produto_id: "mouse" },
      { slot: "tapete", produto_id: "desk-mat", cor: "#334455" },
      { slot: "cadeira", produto_id: "cadeira-ergo" },
      { slot: "extra", produto_id: "luminaria" },
      { slot: "extra", produto_id: "planta" },
      { slot: "extra", produto_id: "poster" },
    ],
  };
}

function assemble(scene: Scene): AssembledScene {
  return assembleScene(scene, lookup, MANIFEST);
}

function keysOf(assembled: AssembledScene): string[] {
  return assembled.items.map((item) => item.key).sort();
}

function positionOf(assembled: AssembledScene, key: string) {
  return assembled.items.find((item) => item.key === key)?.position;
}

/** Peças que mudam de lugar entre a desk_120 e uma mesa de outra medida. */
const MOVED_KEYS = ["monitor-0", "monitor-1", "teclado", "mouse", "tapete", "cadeira", "extra-planta"];

describe("trocar de mesa com a cena cheia", () => {
  const original = fullScene("desk_120");
  const originalAssembly = assemble(original);

  it("a cena cheia desenha cada peça (dois monitores, os três extras)", () => {
    expect(keysOf(originalAssembly)).toEqual(
      [
        "pc",
        "monitor-0",
        "monitor-1",
        "teclado",
        "mouse",
        "tapete",
        "cadeira",
        "extra-luminaria",
        "extra-planta",
        "extra-poster",
      ].sort(),
    );
  });

  it.each(DESK_MODEL_IDS)("na %s, nenhuma peça some e a cena guarda as mesmas peças", (id) => {
    const store = createSceneStore(original);
    store.getState().setDeskModel(id);
    const { scene } = store.getState();
    expect(scene.mesa).toEqual({ modelo: id, cor: original.mesa.cor });
    expect(scene.itens).toEqual(original.itens);
    expect(keysOf(assemble(scene))).toEqual(keysOf(originalAssembly));
  });

  it.each(["desk_140", "desk_160", "desk_l"] as const)(
    "na %s, as peças vão para os encaixes dela (as posições mudam)",
    (id) => {
      const moved = assemble(fullScene(id));
      for (const key of MOVED_KEYS) {
        expect(positionOf(moved, key), key).not.toEqual(positionOf(originalAssembly, key));
      }
    },
  );

  it("na desk_120_drawers, o tampo é o mesmo: as posições não mudam", () => {
    expect(assemble(fullScene("desk_120_drawers")).items).toEqual(originalAssembly.items);
  });

  it("passar pelas cinco mesas e voltar para a desk_120 devolve exatamente a montagem original", () => {
    const store = createSceneStore(original);
    const order: DeskModelId[] = ["desk_l", "desk_160", "desk_120_drawers", "desk_140", "desk_120"];
    for (const id of order) {
      store.getState().setDeskModel(id);
      expect(keysOf(assemble(store.getState().scene)), id).toEqual(keysOf(originalAssembly));
    }
    const { scene } = store.getState();
    expect(scene).toEqual(original);
    expect(assemble(scene)).toEqual(originalAssembly);
  });

  it("uma cena com mesa desconhecida que escolhe a desk_120 continua montando igual", () => {
    const store = createSceneStore(fullScene("desk_l_160"));
    const before = assemble(store.getState().scene);
    store.getState().setDeskModel("desk_120");
    expect(store.getState().scene.mesa.modelo).toBe("desk_120");
    expect(assemble(store.getState().scene)).toEqual(before);
  });
});

describe("salvar com a desk_l e reabrir", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "setupscape-desk-"));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  /** Como o botão "Salvar e compartilhar": a cena vai como texto e passa pela validação. */
  async function saveAndReopen(scene: Scene) {
    const parsed = validateSceneForStorage(JSON.parse(JSON.stringify(scene)) as unknown);
    if (!parsed.ok) throw new Error(parsed.error);
    const { setup } = await createFileSetupRepository({ dir }).create({
      cena: parsed.scene,
      dono_id: null,
      titulo: null,
    });
    // Outro repositório: relê o arquivo, como outro pedido ao servidor.
    return { slug: setup.slug, setups: createFileSetupRepository({ dir }) };
  }

  it("o link guarda a desk_l e monta igual à cena salva", async () => {
    const scene = fullScene("desk_l");
    const { slug, setups } = await saveAndReopen(scene);
    const shared = await loadSharedSetup(slug, { setups, catalog: { getByIds: async () => [] } });
    expect(shared?.setup.cena).toEqual(scene);
    expect(assemble(shared?.setup.cena ?? createEmptyScene())).toEqual(assemble(scene));
  });

  it("a página pública desenha o GLB da desk_l, não a mesa padrão", async () => {
    const { slug, setups } = await saveAndReopen(fullScene("desk_l"));
    const shared = await loadSharedSetup(slug, { setups, catalog: { getByIds: async () => [] } });
    const deskId = resolveDeskModel(shared?.setup.cena.mesa.modelo ?? "");
    expect(deskId).toBe("desk_l");
    expect(findModel(MANIFEST, deskId)?.id).toBe("desk_l");
  });

  it('"Montar o meu" a partir do link abre o editor com a desk_l', async () => {
    const scene = fullScene("desk_l");
    const { slug, setups } = await saveAndReopen(scene);
    const base = await loadBaseScene(slug, () => setups);
    expect(base.status).toBe("copied");
    expect(base.scene.mesa.modelo).toBe("desk_l");
    expect(assemble(base.scene)).toEqual(assemble(scene));
  });

  it("um setup salvo com uma mesa que o site não conhece abre na desk_120", async () => {
    const { slug, setups } = await saveAndReopen(fullScene("desk_l_160"));
    const shared = await loadSharedSetup(slug, { setups, catalog: { getByIds: async () => [] } });
    const cena = shared?.setup.cena ?? createEmptyScene();
    expect(cena.mesa.modelo).toBe("desk_l_160");
    expect(resolveDeskModel(cena.mesa.modelo)).toBe("desk_120");
    expect(assemble(cena)).toEqual(assemble(fullScene("desk_120")));
  });
});

import { describe, expect, it } from "vitest";
import type { PublicProduct } from "@/lib/catalog/api";
import { PRESETS } from "@/lib/presets/presets";
import type { ResolvedPreset } from "@/lib/presets/schema";
import { presetSwatch } from "@/lib/presets/swatch";
import { SceneEditError } from "@/lib/scene/edit";
import { createEmptyScene, type Scene } from "@/lib/scene/schema";
import { applyPreset, presetAppliedMessage } from "./apply-preset";
import { createSceneStore } from "./scene-store";
import { createViewStore } from "./view-store";

function resolved(id: string, produtos: PublicProduct[] = []): ResolvedPreset {
  const preset = PRESETS.find((entry) => entry.id === id)!;
  const { id: presetId, nome, descricao, luz, cena } = preset;
  return { id: presetId, nome, descricao, luz, cena, produtos, amostra: presetSwatch(cena) };
}

const chair: PublicProduct = {
  id: "cadeira-branca",
  categoria: "chair",
  nome: "Cadeira branca",
  marca: "Genérica",
  specs: {},
  modelo_3d_id: "chair_gaming",
  params_3d: {},
};

describe("aplicar um modelo", () => {
  it("troca a cena inteira, guarda as peças, fecha o grupo e põe a vista de noite", () => {
    const store = createSceneStore(createEmptyScene());
    const view = createViewStore(() => undefined);
    store.getState().selectGroup("pc");
    const preset = resolved("roxo-sonhador", [chair]);
    const message = applyPreset(store, view.getState().setLighting, preset);
    expect(message).toBe("Modelo Roxo sonhador aplicado.");
    expect(message).toBe(presetAppliedMessage("Roxo sonhador"));
    expect(store.getState().scene).toEqual(preset.cena);
    expect(store.getState().products.get("cadeira-branca")).toBe(chair);
    expect(store.getState().selectedGroup).toBeNull();
    expect(view.getState().lighting).toBe("night");
  });

  it("um modelo de dia põe a vista de dia", () => {
    const store = createSceneStore(createEmptyScene());
    const view = createViewStore(() => undefined);
    view.getState().setLighting("night");
    applyPreset(store, view.getState().setLighting, resolved("aconchegante"));
    expect(view.getState().lighting).toBe("day");
    expect(store.getState().scene.decoracao?.painel_ripado).toEqual({});
  });

  it("cena inválida não muda a cena nem a vista", () => {
    const store = createSceneStore(createEmptyScene());
    const view = createViewStore(() => undefined);
    const before = store.getState().scene;
    const broken = { ...resolved("neon"), cena: { ...createEmptyScene(), versao: 9 } as unknown as Scene };
    expect(() => applyPreset(store, view.getState().setLighting, broken)).toThrow(SceneEditError);
    expect(store.getState().scene).toBe(before);
    expect(view.getState().lighting).toBe("day");
  });
});

import { describe, expect, it } from "vitest";
import { EDITOR_PRESETS } from "@/lib/presets/presets";
import type { EditorPreset } from "@/lib/presets/schema";
import { SceneEditError } from "@/lib/scene/edit";
import { createEmptyScene, type Scene } from "@/lib/scene/schema";
import { applyPreset, presetAppliedMessage } from "./apply-preset";
import { createSceneStore } from "./scene-store";
import { createViewStore } from "./view-store";

function preset(id: string): EditorPreset {
  return EDITOR_PRESETS.find((entry) => entry.id === id)!;
}

describe("aplicar um modelo", () => {
  it("troca a cena inteira, fecha o grupo e põe a vista de noite", () => {
    const store = createSceneStore(createEmptyScene());
    const view = createViewStore(() => undefined);
    store.getState().selectGroup("pc");
    const dreamy = preset("roxo-sonhador");
    const message = applyPreset(store, view.getState().setLighting, dreamy);
    expect(message).toBe("Modelo Roxo sonhador aplicado.");
    expect(message).toBe(presetAppliedMessage("Roxo sonhador"));
    expect(store.getState().scene).toEqual(dreamy.cena);
    expect(store.getState().selectedGroup).toBeNull();
    expect(view.getState().lighting).toBe("night");
  });

  it("um modelo de dia põe a vista de dia", () => {
    const store = createSceneStore(createEmptyScene());
    const view = createViewStore(() => undefined);
    view.getState().setLighting("night");
    applyPreset(store, view.getState().setLighting, preset("aconchegante"));
    expect(view.getState().lighting).toBe("day");
    expect(store.getState().scene.decoracao?.painel_ripado).toEqual({});
  });

  it("cena inválida não muda a cena nem a vista", () => {
    const store = createSceneStore(createEmptyScene());
    const view = createViewStore(() => undefined);
    const before = store.getState().scene;
    const broken = { ...preset("neon"), cena: { ...createEmptyScene(), versao: 9 } as unknown as Scene };
    expect(() => applyPreset(store, view.getState().setLighting, broken)).toThrow(SceneEditError);
    expect(store.getState().scene).toBe(before);
    expect(view.getState().lighting).toBe("day");
  });
});

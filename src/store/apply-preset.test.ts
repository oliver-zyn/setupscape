import { describe, expect, it } from "vitest";
import { EDITOR_PRESETS } from "@/lib/presets/presets";
import type { EditorPreset } from "@/lib/presets/schema";
import { SceneEditError } from "@/lib/scene/edit";
import { createEmptyScene, type Scene } from "@/lib/scene/schema";
import { applyPreset, presetAppliedMessage } from "./apply-preset";
import { createSceneStore } from "./scene-store";

function preset(id: string): EditorPreset {
  return EDITOR_PRESETS.find((entry) => entry.id === id)!;
}

describe("aplicar um setup pronto", () => {
  it("troca a cena inteira, fecha o grupo e grava a luz de noite na cena", () => {
    const store = createSceneStore(createEmptyScene());
    store.getState().selectGroup("pc");
    const dreamy = preset("roxo-sonhador");
    const message = applyPreset(store, dreamy);
    expect(message).toBe("Roxo sonhador aplicado.");
    expect(message).toBe(presetAppliedMessage("Roxo sonhador"));
    expect(store.getState().scene).toEqual({ ...dreamy.cena, luz: "noite" });
    expect(store.getState().selectedGroup).toBeNull();
  });

  it("um setup pronto de dia grava a luz de dia, mesmo depois de um de noite", () => {
    const store = createSceneStore(createEmptyScene());
    applyPreset(store, preset("roxo-sonhador"));
    applyPreset(store, preset("aconchegante"));
    expect(store.getState().scene.luz).toBe("dia");
    expect(store.getState().scene.decoracao?.painel_ripado).toEqual({});
  });

  it("cena inválida não muda nada", () => {
    const store = createSceneStore(createEmptyScene());
    const before = store.getState().scene;
    const broken = { ...preset("neon"), cena: { ...createEmptyScene(), versao: 9 } as unknown as Scene };
    expect(() => applyPreset(store, broken)).toThrow(SceneEditError);
    expect(store.getState().scene).toBe(before);
  });
});

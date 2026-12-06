import { describe, expect, expectTypeOf, it } from "vitest";
import {
  GROUP_OPTIONAL_SLOTS,
  MAX_SCENE_ITEMS,
  MONITOR_ORIENTATIONS,
  MONITOR_STANDS,
  PC_MAX_STORAGE_DRIVES,
  SCENE_SLOT_LIMITS,
  SCENE_SURFACES,
  SLOT_GROUPS,
  SLOT_IDS,
  SLOTS,
  type SlotGroupId,
} from "@/lib/scene/slots";

describe("slots", () => {
  it("tem os 7 slots da cena", () => {
    expect(SLOT_IDS).toEqual([
      "pc",
      "monitor",
      "teclado",
      "mouse",
      "tapete",
      "cadeira",
      "extra",
    ]);
  });

  it("o editor põe um item por slot, exceto monitor (2) e extra (3, um por superfície)", () => {
    for (const slot of SLOT_IDS) {
      expect(SLOTS[slot].maxItems).toBe(slot === "extra" ? 12 : slot === "monitor" ? 2 : 1);
    }
  });

  it("o schema aceita até 16 extras; nos outros slots, o mesmo limite do editor", () => {
    for (const slot of SLOT_IDS) {
      expect(SCENE_SLOT_LIMITS[slot]).toBe(slot === "extra" ? 16 : SLOTS[slot].maxItems);
      expect(SLOTS[slot].maxItems).toBeLessThanOrEqual(SCENE_SLOT_LIMITS[slot]);
    }
  });

  it("limita a cena a 23 itens: 5 slots de 1, 2 monitores e 16 extras", () => {
    expect(MAX_SCENE_ITEMS).toBe(23);
  });

  it("o monitor fica no pé ou num braço; o extra, na mesa, na prateleira, no chão ou na parede", () => {
    expect(MONITOR_STANDS).toEqual(["pe", "braco"]);
    expect(SCENE_SURFACES).toEqual(["mesa", "prateleira", "chao", "parede"]);
  });

  it("limita monitor a 1 ou 2 unidades e armazenamento a 4 ids", () => {
    expect(MONITOR_ORIENTATIONS).toEqual(["paisagem", "retrato"]);
    expect(PC_MAX_STORAGE_DRIVES).toBe(4);
  });

  it("agrupa os slots nos 5 grupos da interface", () => {
    expect(SLOT_GROUPS.map((group) => group.label)).toEqual([
      "PC",
      "Monitor",
      "Teclado e mouse",
      "Cadeira",
      "Extras",
    ]);
    expect(SLOT_GROUPS.find((g) => g.id === "perifericos")?.slots).toEqual([
      "teclado",
      "mouse",
    ]);
  });

  it("coloca cada slot em exatamente um grupo, como slot ou opcional", () => {
    const grouped = SLOT_GROUPS.flatMap((group) => [
      ...group.slots,
      ...(GROUP_OPTIONAL_SLOTS[group.id] ?? []),
    ]);
    expect([...grouped].sort()).toEqual([...SLOT_IDS].sort());
  });

  it("mostra o tapete no painel de teclado e mouse, fora do marcador do grupo", () => {
    expect(GROUP_OPTIONAL_SLOTS).toEqual({ perifericos: ["tapete"] });
    expect(SLOT_GROUPS.some((group) => (group.slots as readonly string[]).includes("tapete"))).toBe(
      false,
    );
  });

  it("tem ids de grupo únicos e rótulos de slot preenchidos", () => {
    const ids = SLOT_GROUPS.map((group) => group.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const slot of SLOT_IDS) {
      expect(SLOTS[slot].label).not.toBe("");
    }
  });

  it("tipa os ids de grupo como união literal", () => {
    expectTypeOf<SlotGroupId>().toEqualTypeOf<
      "pc" | "monitor" | "perifericos" | "cadeira" | "extras"
    >();
  });
});

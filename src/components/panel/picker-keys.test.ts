import { describe, expect, it } from "vitest";
import { GROUP_OPTIONAL_SLOTS, SLOT_GROUPS, SLOT_IDS, type SlotId } from "@/lib/scene/slots";
import { FIRST_PICKER_OF_GROUP, pickerOfGroup, pickerOfItem } from "./picker-keys";

describe("pickerOfGroup: o marcador de um grupo na cena", () => {
  it("os extras abrem o grupo e a lista de Adicionar extra", () => {
    expect(pickerOfGroup("extras")).toEqual({ group: "extras", key: "extras" });
  });

  it.each(["pc", "monitor", "perifericos", "cadeira"] as const)("%s abre só o grupo, com as opções nos cartões", (group) => {
    expect(pickerOfGroup(group)).toEqual({ group });
  });

  it("só os extras têm um seletor ao lado do painel", () => {
    expect(FIRST_PICKER_OF_GROUP).toEqual({ extras: "extras" });
  });
});

describe("pickerOfItem: uma peça clicada na cena", () => {
  it("teclado, mouse e tapete abrem o grupo Teclado e mouse", () => {
    expect(pickerOfItem({ slot: "teclado" })).toEqual({ group: "perifericos" });
    expect(pickerOfItem({ slot: "mouse" })).toEqual({ group: "perifericos" });
    expect(pickerOfItem({ slot: "tapete" })).toEqual({ group: "perifericos" });
  });

  it("o gabinete, o monitor e a cadeira abrem o grupo deles; um extra, o dos extras, sem a lista", () => {
    expect(pickerOfItem({ slot: "pc" })).toEqual({ group: "pc" });
    expect(pickerOfItem({ slot: "monitor" })).toEqual({ group: "monitor" });
    expect(pickerOfItem({ slot: "cadeira" })).toEqual({ group: "cadeira" });
    expect(pickerOfItem({ slot: "extra" })).toEqual({ group: "extras" });
  });

  it.each(SLOT_IDS)("o slot %s cai no grupo do painel que o mostra", (slot: SlotId) => {
    const { group } = pickerOfItem({ slot });
    const owner = SLOT_GROUPS.find((candidate) => candidate.id === group);
    const shown: readonly SlotId[] = [...(owner?.slots ?? []), ...(GROUP_OPTIONAL_SLOTS[group] ?? [])];
    expect(shown).toContain(slot);
  });
});

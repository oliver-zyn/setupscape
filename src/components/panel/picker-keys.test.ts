import { describe, expect, it } from "vitest";
import { GROUP_OPTIONAL_SLOTS, SLOT_GROUPS, SLOT_IDS, type SlotId } from "@/lib/scene/slots";
import { FIRST_PICKER_OF_GROUP, pickerOfGroup, pickerOfItem, sceneOpenFocus } from "./picker-keys";

describe("pickerOfGroup: o marcador de um grupo na cena", () => {
  it.each(SLOT_GROUPS.map((group) => group.id))("%s abre o grupo e a primeira escolha dele", (group) => {
    expect(pickerOfGroup(group)).toEqual({ group, key: FIRST_PICKER_OF_GROUP[group] });
  });

  it("a primeira escolha de cada grupo é a do primeiro slot dele", () => {
    expect(FIRST_PICKER_OF_GROUP).toEqual({
      pc: "slot:pc",
      monitor: "monitor:0",
      perifericos: "slot:teclado",
      cadeira: "slot:cadeira",
      extras: "extras",
    });
  });
});

describe("pickerOfItem: uma peça clicada na cena", () => {
  it("cada monitor abre o seletor dele, pela posição na cena", () => {
    expect(pickerOfItem({ slot: "monitor", key: "monitor-0" })).toEqual({ group: "monitor", key: "monitor:0" });
    expect(pickerOfItem({ slot: "monitor", key: "monitor-1" })).toEqual({ group: "monitor", key: "monitor:1" });
  });

  it("teclado, mouse e tapete abrem o seletor de cada um, no grupo Teclado e mouse", () => {
    expect(pickerOfItem({ slot: "teclado", key: "teclado" })).toEqual({ group: "perifericos", key: "slot:teclado" });
    expect(pickerOfItem({ slot: "mouse", key: "mouse" })).toEqual({ group: "perifericos", key: "slot:mouse" });
    expect(pickerOfItem({ slot: "tapete", key: "tapete" })).toEqual({ group: "perifericos", key: "slot:tapete" });
  });

  it("o gabinete abre o do gabinete; a cadeira, o dela; um extra, o dos extras", () => {
    expect(pickerOfItem({ slot: "pc", key: "pc" })).toEqual({ group: "pc", key: "slot:pc" });
    expect(pickerOfItem({ slot: "cadeira", key: "cadeira" })).toEqual({ group: "cadeira", key: "slot:cadeira" });
    expect(pickerOfItem({ slot: "extra", key: "extra-planta" })).toEqual({ group: "extras", key: "extras" });
  });

  it.each(SLOT_IDS)("o slot %s cai no grupo do painel que o mostra", (slot: SlotId) => {
    const { group } = pickerOfItem({ slot, key: slot });
    const owner = SLOT_GROUPS.find((candidate) => candidate.id === group);
    const shown: readonly SlotId[] = [...(owner?.slots ?? []), ...(GROUP_OPTIONAL_SLOTS[group] ?? [])];
    expect(shown).toContain(slot);
  });
});

describe("sceneOpenFocus: o foco do seletor aberto pela cena", () => {
  it("no celular vai ao título, sem subir o teclado virtual sobre a cena", () => {
    expect(sceneOpenFocus(true)).toBe("titulo");
  });

  it("no computador vai à busca, como pela linha ou pelo cartão do painel", () => {
    expect(sceneOpenFocus(false)).toBe("busca");
  });
});

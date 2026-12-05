import { describe, expect, it } from "vitest";
import { pickerStaysOpen } from "./PartPicker";

/** A coluna do seletor na casca; o teste só olha se ela existe. */
const COLUMN = {} as HTMLElement;

describe("pickerStaysOpen", () => {
  it("fica aberto com o grupo dele aberto e a coluna à mostra", () => {
    expect(pickerStaysOpen({ group: "monitor" }, { host: COLUMN, selectedGroup: "monitor" })).toBe(true);
  });

  it("fecha ao trocar de grupo ou fechar o grupo", () => {
    expect(pickerStaysOpen({ group: "monitor" }, { host: COLUMN, selectedGroup: "cadeira" })).toBe(false);
    expect(pickerStaysOpen({ group: "monitor" }, { host: COLUMN, selectedGroup: null })).toBe(false);
  });

  it("fecha quando a casca tira a coluna (painéis escondidos, gaveta recolhida ou na aba Cena)", () => {
    expect(pickerStaysOpen({ group: "monitor" }, { host: null, selectedGroup: "monitor" })).toBe(false);
  });
});

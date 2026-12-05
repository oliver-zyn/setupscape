import { describe, expect, it } from "vitest";
import { panelShown, type PanelsLayout } from "./panel-visibility";

const DESK: PanelsLayout = { drawerMode: false, panelsOpen: true, drawerOpen: false, tab: "pecas" };
const DRAWER: PanelsLayout = { drawerMode: true, panelsOpen: true, drawerOpen: true, tab: "pecas" };

describe("panelShown", () => {
  it("no computador, os dois painéis seguem o botão de menu, seja qual for a aba da gaveta", () => {
    for (const tab of ["pecas", "cena"] as const) {
      expect(panelShown({ ...DESK, tab }, "pecas")).toBe(true);
      expect(panelShown({ ...DESK, tab }, "cena")).toBe(true);
      expect(panelShown({ ...DESK, tab, panelsOpen: false }, "pecas")).toBe(false);
      expect(panelShown({ ...DESK, tab, panelsOpen: false }, "cena")).toBe(false);
    }
  });

  it("no celular, só o painel da aba escolhida, com a gaveta aberta", () => {
    expect(panelShown(DRAWER, "pecas")).toBe(true);
    expect(panelShown(DRAWER, "cena")).toBe(false);
    expect(panelShown({ ...DRAWER, tab: "cena" }, "cena")).toBe(true);
    expect(panelShown({ ...DRAWER, tab: "cena" }, "pecas")).toBe(false);
  });

  it("no celular, a gaveta recolhida esconde os dois, e o botão de menu do computador não conta", () => {
    for (const tab of ["pecas", "cena"] as const) {
      expect(panelShown({ ...DRAWER, tab, drawerOpen: false }, tab)).toBe(false);
      expect(panelShown({ ...DRAWER, tab, panelsOpen: false }, tab)).toBe(true);
    }
  });
});

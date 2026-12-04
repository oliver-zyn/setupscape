import { describe, expect, it } from "vitest";
import { SLOT_GROUPS, type SlotGroupId } from "@/lib/scene/slots";
import { ACCENT_ZONES, accentZone, zoneOfGroup, type AccentZone, type ZoneInputs } from "./accent-zone";

/** O que a casca do editor faz com o estado da zona, um passo de cada vez. */
type Step =
  | { open: SlotGroupId }
  | { close: true }
  | { touch: ZoneInputs["area"] }
  | { scenePanel: "mostra" | "esconde" };

/** A zona depois de cada passo, começando como a casca começa: sem grupo, nas peças, painéis à mostra. */
function zonesAfter(steps: readonly Step[]): AccentZone[] {
  let inputs: ZoneInputs = { group: null, area: "pecas", scenePanelShown: true };
  return steps.map((step) => {
    if ("open" in step) {
      // Abrir um grupo (marcador ou linha do painel) é mexer nas peças.
      inputs = { ...inputs, group: step.open, area: "pecas" };
    } else if ("close" in step) {
      inputs = { ...inputs, group: null };
    } else if ("touch" in step) {
      inputs = { ...inputs, area: step.touch };
    } else {
      inputs = { ...inputs, scenePanelShown: step.scenePanel === "mostra" };
    }
    return accentZone(inputs);
  });
}

describe("zonas da luz por zona", () => {
  it("são o neutro, um por grupo de peças, na ordem do painel, e o ambiente", () => {
    expect(ACCENT_ZONES).toEqual(["neutro", ...SLOT_GROUPS.map((group) => group.id), "ambiente"]);
  });

  it("cada grupo acende a zona de mesmo nome", () => {
    for (const group of SLOT_GROUPS) {
      expect(zoneOfGroup(group.id)).toBe(group.id);
      expect(ACCENT_ZONES).toContain(zoneOfGroup(group.id));
    }
  });
});

describe("accentZone", () => {
  it("sem grupo e fora do painel da cena, neutro", () => {
    expect(accentZone({ group: null, area: "pecas", scenePanelShown: true })).toBe("neutro");
    expect(accentZone({ group: null, area: "pecas", scenePanelShown: false })).toBe("neutro");
  });

  it.each(SLOT_GROUPS.map((group) => group.id))("com o grupo %s aberto, a zona dele", (group) => {
    expect(accentZone({ group, area: "pecas", scenePanelShown: true })).toBe(group);
  });

  it("mexendo no painel da cena, ambiente, com ou sem grupo aberto", () => {
    expect(accentZone({ group: null, area: "cena", scenePanelShown: true })).toBe("ambiente");
    expect(accentZone({ group: "monitor", area: "cena", scenePanelShown: true })).toBe("ambiente");
  });

  it("com o painel da cena escondido, o ambiente apaga", () => {
    expect(accentZone({ group: null, area: "cena", scenePanelShown: false })).toBe("neutro");
    expect(accentZone({ group: "cadeira", area: "cena", scenePanelShown: false })).toBe("cadeira");
  });
});

describe("quando a zona muda e volta ao neutro", () => {
  it("abrir um grupo acende a zona dele; fechar volta ao neutro", () => {
    expect(zonesAfter([{ open: "pc" }, { open: "extras" }, { close: true }])).toEqual([
      "pc",
      "extras",
      "neutro",
    ]);
  });

  it("do painel da cena de volta às peças, a zona do grupo aberto volta", () => {
    expect(
      zonesAfter([{ open: "perifericos" }, { touch: "cena" }, { touch: "pecas" }, { close: true }]),
    ).toEqual(["perifericos", "ambiente", "perifericos", "neutro"]);
  });

  it("um marcador no meio da cena troca o ambiente pelo grupo dele", () => {
    expect(zonesAfter([{ touch: "cena" }, { open: "monitor" }])).toEqual(["ambiente", "monitor"]);
  });

  it("sair do painel da cena sem grupo aberto volta ao neutro", () => {
    expect(zonesAfter([{ touch: "cena" }, { touch: "pecas" }])).toEqual(["ambiente", "neutro"]);
  });

  it("esconder o painel da cena volta ao neutro; mostrar de novo devolve o ambiente", () => {
    expect(
      zonesAfter([{ touch: "cena" }, { scenePanel: "esconde" }, { scenePanel: "mostra" }]),
    ).toEqual(["ambiente", "neutro", "ambiente"]);
  });

  it("fechar o grupo mexendo na cena não tira o ambiente", () => {
    expect(zonesAfter([{ open: "cadeira" }, { touch: "cena" }, { close: true }])).toEqual([
      "cadeira",
      "ambiente",
      "ambiente",
    ]);
  });
});

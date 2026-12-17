import { describe, expect, it } from "vitest";
import { SLOT_GROUPS, SLOT_IDS } from "@/lib/scene/slots";
import {
  EDITOR_GROUP_IDS,
  editorGroup,
  groupOfMarker,
  groupOfSlot,
  isEditorGroupId,
  markerOfGroup,
  nextGroup,
  zoneOfEditorGroup,
} from "./groups";

describe("grupos do editor", () => {
  it("seguem a ordem de montagem, com a mesa primeiro", () => {
    expect(EDITOR_GROUP_IDS).toEqual(["mesa", "pc", "monitor", "perifericos", "cadeira", "quarto", "decoracao"]);
    expect(editorGroup("perifericos").label).toBe("Periféricos");
    expect(editorGroup("decoracao").label).toBe("Decoração");
  });

  it("o próximo de cada grupo é o seguinte; o último não tem", () => {
    expect(nextGroup("mesa")?.id).toBe("pc");
    expect(nextGroup("quarto")?.id).toBe("decoracao");
    expect(nextGroup("decoracao")).toBeNull();
  });

  it("a mesa e o quarto acendem o ambiente; a decoração, os extras; sem grupo, o neutro", () => {
    expect(zoneOfEditorGroup("mesa")).toBe("ambiente");
    expect(zoneOfEditorGroup("quarto")).toBe("ambiente");
    expect(zoneOfEditorGroup("decoracao")).toBe("extras");
    expect(zoneOfEditorGroup("pc")).toBe("pc");
    expect(zoneOfEditorGroup(null)).toBe("neutro");
  });

  it("todo marcador abre um grupo, e o grupo volta ao mesmo marcador", () => {
    for (const { id } of SLOT_GROUPS) {
      expect(markerOfGroup(groupOfMarker(id))).toBe(id);
    }
    expect(markerOfGroup("mesa")).toBeNull();
    expect(markerOfGroup("quarto")).toBeNull();
    expect(markerOfGroup(null)).toBeNull();
  });

  it("toda peça da cena tem um grupo: o tapete nos periféricos, os extras na decoração", () => {
    for (const slot of SLOT_IDS) {
      expect(isEditorGroupId(groupOfSlot(slot))).toBe(true);
    }
    expect(groupOfSlot("tapete")).toBe("perifericos");
    expect(groupOfSlot("mouse")).toBe("perifericos");
    expect(groupOfSlot("extra")).toBe("decoracao");
  });
});

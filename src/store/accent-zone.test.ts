import { describe, expect, it } from "vitest";
import { SLOT_GROUPS } from "@/lib/scene/slots";
import { EDITOR_GROUPS, zoneOfEditorGroup } from "@/lib/editor/groups";
import { ACCENT_ZONES, zoneOfGroup } from "./accent-zone";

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

describe("zoneOfEditorGroup", () => {
  it("sem grupo aberto, neutro", () => {
    expect(zoneOfEditorGroup(null)).toBe("neutro");
  });

  it("a mesa e o quarto acendem o ambiente; a decoração, os extras; o resto, a zona de mesmo nome", () => {
    expect(EDITOR_GROUPS.map((group) => [group.id, zoneOfEditorGroup(group.id)])).toEqual([
      ["mesa", "ambiente"],
      ["pc", "pc"],
      ["monitor", "monitor"],
      ["perifericos", "perifericos"],
      ["cadeira", "cadeira"],
      ["quarto", "ambiente"],
      ["decoracao", "extras"],
    ]);
    for (const group of EDITOR_GROUPS) {
      expect(ACCENT_ZONES).toContain(zoneOfEditorGroup(group.id));
    }
  });
});

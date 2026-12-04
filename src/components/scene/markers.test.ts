import { describe, expect, it } from "vitest";
import { ROOM, SLOT_ANCHORS } from "@/lib/scene/anchors";
import { createEmptyScene } from "@/lib/scene/schema";
import { SLOT_GROUPS } from "@/lib/scene/slots";
import {
  buildSlotMarkers,
  isMarkerActive,
  nextHighlight,
  type MarkerHighlight,
} from "./markers";

describe("buildSlotMarkers", () => {
  it("cria um marcador por grupo, na ordem do painel", () => {
    const markers = buildSlotMarkers(createEmptyScene());
    expect(markers.map((marker) => marker.groupId)).toEqual(
      SLOT_GROUPS.map((group) => group.id),
    );
  });

  it("dá a cada marcador um rótulo curto de adicionar", () => {
    for (const marker of buildSlotMarkers(createEmptyScene())) {
      expect(marker.label).toMatch(/^Adicionar \S/);
      expect(marker.label.length).toBeLessThanOrEqual(30);
    }
  });

  it("dá um rótulo diferente a cada grupo", () => {
    const labels = buildSlotMarkers(createEmptyScene()).map((marker) => marker.label);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("deixa a ponta da haste abaixo do teto, mesmo com o marcador na parede", () => {
    for (const count of [0, 1, 2, 3]) {
      const scene = {
        ...createEmptyScene(),
        itens: Array.from({ length: count }, (_, index) => ({
          slot: "extra" as const,
          produto_id: `extra-${index}`,
        })),
      };
      for (const marker of buildSlotMarkers(scene)) {
        expect(marker.labelPosition[1]).toBeLessThan(ROOM.wallHeight);
      }
    }
  });

  it("põe o rótulo na ponta da haste, acima do disco", () => {
    for (const marker of buildSlotMarkers(createEmptyScene())) {
      const [x, y, z] = marker.placement.position;
      expect(marker.labelHeight).toBeGreaterThan(0);
      expect(marker.labelPosition).toEqual([x, y + marker.labelHeight, z]);
    }
  });

  it("acompanha a primeira posição livre dos extras", () => {
    const scene = {
      ...createEmptyScene(),
      itens: [{ slot: "extra" as const, produto_id: "luminaria" }],
    };
    const extras = buildSlotMarkers(scene).find(
      (marker) => marker.groupId === "extras",
    );
    expect(extras?.placement.position).toEqual(SLOT_ANCHORS.extra[1]?.position);
  });
});

describe("isMarkerActive", () => {
  const none: MarkerHighlight = { selected: null, hovered: null, focused: null };

  it("deixa tudo apagado sem seleção, ponteiro ou foco", () => {
    for (const group of SLOT_GROUPS) {
      expect(isMarkerActive(group.id, none)).toBe(false);
    }
  });

  it("acende o grupo escolhido, o que está sob o ponteiro e o com foco", () => {
    const highlight: MarkerHighlight = {
      selected: "pc",
      hovered: "monitor",
      focused: "cadeira",
    };
    const active = SLOT_GROUPS.filter((group) => isMarkerActive(group.id, highlight));
    expect(active.map((group) => group.id)).toEqual(["pc", "monitor", "cadeira"]);
  });
});

describe("nextHighlight", () => {
  it("passa o destaque ao grupo que entra", () => {
    expect(nextHighlight(null, "pc", true)).toBe("pc");
    expect(nextHighlight("monitor", "pc", true)).toBe("pc");
  });

  it("limpa o destaque quando o mesmo grupo sai", () => {
    expect(nextHighlight("pc", "pc", false)).toBeNull();
  });

  it("não apaga o destaque de outro grupo quando um grupo sai", () => {
    expect(nextHighlight("monitor", "pc", false)).toBe("monitor");
    expect(nextHighlight(null, "pc", false)).toBeNull();
  });
});

import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import type { AssembledItem, BoxBody } from "@/lib/scene/assembly";
import { SceneItems } from "./SceneItems";

// O corpo (GLB ou caixa) é testado na montagem; aqui só o grupo em volta.
vi.mock("./ItemBodyView", () => ({ ItemBodyView: () => null }));

interface GroupProps {
  position: unknown;
  "rotation-y": number;
  scale: readonly number[];
  children: ReactElement<{ body: unknown }>;
}

const BOX: BoxBody = {
  kind: "box",
  size: [0.21, 0.45, 0.45],
  center: [0, 0.225, 0],
  color: "#4a4e69",
};

function item(key: string, overrides: Partial<AssembledItem> = {}): AssembledItem {
  return {
    key,
    slot: "pc",
    position: [0.45, 0.75, -0.05],
    rotationY: 0,
    mirrorX: false,
    body: BOX,
    ...overrides,
  };
}

function groupsOf(items: AssembledItem[]) {
  return SceneItems({ items }).map((element) => ({
    key: element.key,
    props: element.props as GroupProps,
  }));
}

describe("SceneItems", () => {
  it("espelha em X (scale.x = -1) só o item marcado, sem mexer em Y e Z", () => {
    const [pc, monitor] = groupsOf([
      item("pc", { mirrorX: true }),
      item("monitor-0", { slot: "monitor" }),
    ]);
    expect(pc?.props.scale).toEqual([-1, 1, 1]);
    expect(monitor?.props.scale).toEqual([1, 1, 1]);
  });

  it("põe cada grupo na posição e no giro da montagem, com a chave da montagem", () => {
    const chair = item("cadeira", { slot: "cadeira", position: [0, 0, 0.55], rotationY: Math.PI });
    const [group] = groupsOf([chair]);
    expect(group?.key).toBe("cadeira");
    expect(group?.props.position).toEqual([0, 0, 0.55]);
    expect(group?.props["rotation-y"]).toBe(Math.PI);
    expect(group?.props.children.props.body).toBe(BOX);
  });

  it("não desenha nada sem itens", () => {
    expect(groupsOf([])).toEqual([]);
  });
});

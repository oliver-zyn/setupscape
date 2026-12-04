import type { ReactElement, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { BoxBody, ModelBody } from "@/lib/scene/assembly";
import { GenericBox } from "../models/GenericBox";
import { ModelInstance } from "../models/ModelInstance";
import { ItemBodyView } from "./ItemBodyView";
import { SocketMount } from "./SocketMount";

// Só a árvore de elementos: nada de GLB nem de canvas.
vi.mock("../models/ModelInstance", () => ({ ModelInstance: () => null }));
vi.mock("../models/GenericBox", () => ({ GenericBox: () => null }));
vi.mock("./SocketMount", () => ({ SocketMount: () => null }));

const GPU_BOX: BoxBody = { kind: "box", size: [0.3, 0.041, 0.12], center: [0.15, 0.02, 0], color: "#222222" };

const CASE: ModelBody = {
  kind: "model",
  model: {
    id: "pc_case_mid",
    file: "pc_case_mid.glb",
    category: "pc_case",
    triangles: 312,
    size_kb: 7.3,
    dimensions_m: { x: 0.21, y: 0.45, z: 0.45 },
    params: { color: true, scale_axes: ["x", "y", "z"], parts: [] },
    sockets: ["socket_gpu"],
  },
  color: "#111111",
  scale: [1, 1, 1],
  parts: {},
  fallback: { kind: "box", size: [0.21, 0.45, 0.45], center: [0, 0.225, 0], color: "#4a4e69" },
  attachments: [{ key: "gpu", socket: "socket_gpu", rotationY: -Math.PI / 2, body: GPU_BOX }],
  portrait: false,
};

type Props = { children?: ReactNode; body?: unknown; host?: unknown; socket?: string };

function render(body: ModelBody | BoxBody): ReactElement<Props> {
  return ItemBodyView({ body }) as ReactElement<Props>;
}

describe("ItemBodyView", () => {
  it("desenha a caixa genérica para o corpo em caixa", () => {
    expect(render(GPU_BOX).type).toBe(GenericBox);
  });

  it("põe a peça presa dentro do ModelInstance do gabinete, no mesmo boundary dele", () => {
    const element = render(CASE);
    expect(element.type).toBe(ModelInstance);
    const mounts = element.props.children as ReactElement<Props>[];
    expect(mounts).toHaveLength(1);
    const [mount] = mounts;
    expect(mount?.type).toBe(SocketMount);
    expect(mount?.key).toBe("gpu");
    expect(mount?.props.host).toBe(CASE);
    expect(mount?.props.socket).toBe("socket_gpu");
    const gpu = mount?.props.children as ReactElement<Props>;
    expect(gpu.type).toBe(ItemBodyView);
    expect(gpu.props.body).toBe(GPU_BOX);
  });

  it("sem peças presas, o ModelInstance não recebe filhos", () => {
    const element = render({ ...CASE, attachments: [] });
    expect(element.props.children).toEqual([]);
  });
});

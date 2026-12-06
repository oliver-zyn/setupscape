import { AdditiveBlending, Box3, Mesh, MeshBasicMaterial, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { DESK_ANCHORS, ROOM } from "@/lib/scene/anchors";
import { DESK_MODEL_IDS, DESK_TOP_Y } from "@/lib/scene/desks";
import {
  glowFalloff,
  radialGradientData,
  ROOM_GLOW_DECALS,
  ROOM_GLOW_TEXTURE_SIZE,
  RoomGlow,
} from "./room-glow";

/** Os planos do grupo, já com a matriz de mundo. */
function meshes(glow: RoomGlow): Mesh[] {
  glow.object.updateMatrixWorld(true);
  return glow.object.children.filter((child): child is Mesh => (child as Mesh).isMesh === true);
}

function materialOf(mesh: Mesh): MeshBasicMaterial {
  return mesh.material as MeshBasicMaterial;
}

function boxOf(mesh: Mesh): Box3 {
  mesh.geometry.computeBoundingBox();
  return mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld);
}

describe("degradê dos decalques", () => {
  it("1 no centro, cai sem degrau e chega a 0 na borda", () => {
    expect(glowFalloff(0)).toBe(1);
    expect(glowFalloff(0.5)).toBeCloseTo(0.5625);
    expect(glowFalloff(0.99)).toBeLessThan(0.001);
    expect(glowFalloff(1)).toBe(0);
    expect(glowFalloff(1.5)).toBe(0);
    for (let step = 1; step <= 10; step += 1) {
      expect(glowFalloff(step / 10)).toBeLessThan(glowFalloff((step - 1) / 10));
    }
  });

  it("a textura é gerada em código: forte no meio, apagada nos cantos e nas bordas", () => {
    const size = ROOM_GLOW_TEXTURE_SIZE;
    const data = radialGradientData();
    expect(data).toHaveLength(size * size * 4);
    const at = (column: number, row: number) => data[(row * size + column) * 4 + 1];
    expect(at(size / 2, size / 2)).toBeGreaterThan(250);
    expect(at(0, 0)).toBe(0);
    expect(at(size - 1, size / 2)).toBeLessThan(8);
    expect(at(size / 2, 0)).toBeLessThan(8);
  });
});

describe("decalques de brilho da luz do quarto", () => {
  it("são planos aditivos, sem profundidade nem sombra, antes dos outros transparentes", () => {
    const glow = new RoomGlow();
    const planes = meshes(glow);
    expect(planes).toHaveLength(ROOM_GLOW_DECALS.length);
    for (const mesh of planes) {
      const material = materialOf(mesh);
      expect(material.blending).toBe(AdditiveBlending);
      expect(material.transparent).toBe(true);
      expect(material.depthWrite).toBe(false);
      expect(material.alphaMap).not.toBeNull();
      expect(mesh.castShadow).toBe(false);
      expect(mesh.receiveShadow).toBe(false);
      expect(mesh.renderOrder).toBeLessThan(0);
    }
    glow.dispose();
  });

  it("cobrem a parede de fundo, o alto dela, a parede da esquerda e o chão, colados nelas", () => {
    const glow = new RoomGlow();
    const byName = new Map(meshes(glow).map((mesh) => [mesh.name, mesh]));
    const back = byName.get("brilho_parede_fundo")!;
    const left = byName.get("brilho_parede_esquerda")!;
    const floor = byName.get("brilho_chao")!;
    const top = byName.get("brilho_alto_da_parede")!;
    for (const mesh of [back, top]) {
      expect(mesh.position.z - ROOM.backWallZ).toBeGreaterThan(0);
      expect(mesh.position.z - ROOM.backWallZ).toBeLessThan(0.01);
      expect(mesh.getWorldDirection(new Vector3()).z).toBeCloseTo(1);
    }
    expect(left.position.x - ROOM.leftWallX).toBeGreaterThan(0);
    expect(left.position.x - ROOM.leftWallX).toBeLessThan(0.01);
    expect(left.getWorldDirection(new Vector3()).x).toBeCloseTo(1);
    expect(floor.getWorldDirection(new Vector3()).y).toBeCloseTo(1);
    expect(boxOf(top).max.y).toBeGreaterThan(ROOM.wallHeight);
    glow.dispose();
  });

  it("ficam fora das câmeras das sombras de contato: não viram sombra no chão nem no tampo", () => {
    // A câmera da sombra do chão (`ContactShadowLayer`): de 2 mm para cima, 1 m de alcance.
    const floorShadow = new Box3(new Vector3(-1.15, 0.002, -0.29), new Vector3(1.45, 1.002, 1.51));
    const deskShadows = DESK_MODEL_IDS.map((id) => {
      const { minX, maxX, minZ, maxZ } = DESK_ANCHORS[id].top;
      return new Box3(new Vector3(minX, DESK_TOP_Y + 0.004, minZ), new Vector3(maxX, DESK_TOP_Y + 0.354, maxZ));
    });
    const glow = new RoomGlow();
    for (const mesh of meshes(glow)) {
      const box = boxOf(mesh);
      expect(box.intersectsBox(floorShadow), mesh.name).toBe(false);
      for (const deskShadow of deskShadows) {
        expect(box.intersectsBox(deskShadow), mesh.name).toBe(false);
      }
    }
    glow.dispose();
  });

  it("começam escondidos; a cor e a força do estado de luz chegam a todos, com o peso de cada um", () => {
    const glow = new RoomGlow();
    expect(glow.object.visible).toBe(false);
    glow.apply({ color: "#9050ff", intensity: 0.5 });
    expect(glow.object.visible).toBe(true);
    meshes(glow).forEach((mesh, index) => {
      const material = materialOf(mesh);
      expect(`#${material.color.getHexString()}`).toBe("#9050ff");
      expect(material.opacity).toBeCloseTo(0.5 * ROOM_GLOW_DECALS[index]!.weight);
    });
    glow.apply({ color: "#9050ff", intensity: 0 });
    expect(glow.object.visible).toBe(false);
    glow.dispose();
  });

  it("nenhum peso passa de 1: o teto de luminância do estado de luz vale em todos", () => {
    for (const decal of ROOM_GLOW_DECALS) {
      expect(decal.weight).toBeGreaterThan(0);
      expect(decal.weight).toBeLessThanOrEqual(1);
    }
  });
});

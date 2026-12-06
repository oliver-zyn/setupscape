import {
  AdditiveBlending,
  DataTexture,
  Group,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RGBAFormat,
} from "three";
import { ROOM, type Vec3 } from "@/lib/scene/anchors";
import type { LightSetting } from "@/lib/scene/lighting";

/**
 * Decalques de brilho da luz do quarto e das fitas de LED: planos baratos,
 * colados no chão e nas paredes, com um degradê radial que só soma luz
 * (aditivo, sem escrever profundidade). Não são luzes: não pesam no
 * orçamento de luzes dinâmicas nem projetam sombra. A Baixa não os desenha.
 */
export interface RoomGlowDecal {
  /** Para achar o plano na cena e nos testes. */
  name: string;
  /** Centro do plano. */
  position: Vec3;
  /** Giro em ângulos de Euler (ordem XYZ), em radianos; o plano nasce virado para +Z. */
  rotation: Vec3;
  /** Largura e altura, em metros. */
  size: readonly [width: number, height: number];
  /** Fração da força do estado de luz neste plano. */
  weight: number;
}

const QUARTER_TURN = Math.PI / 2;
/**
 * Afastamento das paredes: sem briga de profundidade com elas e fora das
 * câmeras das sombras de contato (a do chão começa em z = -0,29 e x = -1,15;
 * a do tampo, na borda de trás da mesa, em z = -0,30).
 */
const WALL_GAP = 0.003;
/** Do chão: abaixo do plano da sombra de contato (2 mm), que só vê o que está acima dele. */
const FLOOR_GAP = 0.001;
const BACK_Z = ROOM.backWallZ + WALL_GAP;

/**
 * Parede de fundo atrás da mesa, o alto dela (a luz que rebate do teto),
 * parede da esquerda e chão perto da mesa. O que passa da quina fica atrás
 * da outra parede, escondido pela profundidade.
 */
export const ROOM_GLOW_DECALS: readonly RoomGlowDecal[] = [
  { name: "brilho_parede_fundo", position: [0, 1.2, BACK_Z], rotation: [0, 0, 0], size: [3.6, 2.6], weight: 1 },
  { name: "brilho_alto_da_parede", position: [0.4, 2.65, BACK_Z], rotation: [0, 0, 0], size: [4.4, 1.5], weight: 0.8 },
  {
    name: "brilho_parede_esquerda",
    position: [ROOM.leftWallX + WALL_GAP, 1.25, 0.5],
    rotation: [0, QUARTER_TURN, 0],
    size: [3, 2.6],
    weight: 0.6,
  },
  { name: "brilho_chao", position: [0, FLOOR_GAP, 0.35], rotation: [-QUARTER_TURN, 0, 0], size: [3.2, 2.4], weight: 0.55 },
];

/** Lado, em texels, da textura do degradê. */
export const ROOM_GLOW_TEXTURE_SIZE = 64;

/**
 * O degradê radial, gerado em código: 1 no centro, caindo suave até 0 na
 * borda do plano (elipse inscrita), sem degrau. RGBA, o mesmo valor nos
 * quatro canais (o `alphaMap` lê o verde).
 */
export function radialGradientData(size: number = ROOM_GLOW_TEXTURE_SIZE): Uint8Array<ArrayBuffer> {
  const data = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const u = ((column + 0.5) / size) * 2 - 1;
      const v = ((row + 0.5) / size) * 2 - 1;
      const value = Math.round(glowFalloff(Math.hypot(u, v)) * 255);
      data.fill(value, (row * size + column) * 4, (row * size + column) * 4 + 4);
    }
  }
  return data;
}

/** Queda do brilho pela distância ao centro (0 no centro, 1 na borda). */
export function glowFalloff(distance: number): number {
  if (distance >= 1) return 0;
  const inside = 1 - distance * distance;
  return inside * inside;
}

/**
 * Os planos de brilho prontos para a cena: um grupo, uma textura e uma
 * geometria compartilhadas e um material por plano (a força muda com o peso).
 * `apply` põe a cor e a força do estado de luz a cada quadro desenhado; com
 * força 0, o grupo some e a cena fica como sem ele.
 */
export class RoomGlow {
  /** Vai para a cena. */
  readonly object: Group;
  private readonly texture: DataTexture;
  private readonly geometry: PlaneGeometry;
  private readonly entries: readonly { material: MeshBasicMaterial; weight: number }[];

  /** `name` nomeia o grupo na cena (os planos levam o nome de cada decalque). */
  constructor(decals: readonly RoomGlowDecal[] = ROOM_GLOW_DECALS, name = "brilho_do_quarto") {
    this.texture = new DataTexture(radialGradientData(), ROOM_GLOW_TEXTURE_SIZE, ROOM_GLOW_TEXTURE_SIZE, RGBAFormat);
    this.texture.magFilter = LinearFilter;
    this.texture.minFilter = LinearFilter;
    this.texture.generateMipmaps = false;
    this.texture.needsUpdate = true;
    this.geometry = new PlaneGeometry(1, 1);
    this.object = new Group();
    this.object.name = name;
    this.object.visible = false;
    this.entries = decals.map((decal) => {
      const material = new MeshBasicMaterial({
        alphaMap: this.texture,
        transparent: true,
        opacity: 0,
        blending: AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      const mesh = new Mesh(this.geometry, material);
      mesh.name = decal.name;
      mesh.position.set(...decal.position);
      mesh.rotation.set(...decal.rotation);
      mesh.scale.set(decal.size[0], decal.size[1], 1);
      // Antes dos outros transparentes: a sombra de contato escurece o brilho, não o contrário.
      mesh.renderOrder = -1;
      this.object.add(mesh);
      return { material, weight: decal.weight };
    });
  }

  /** Cor e força do estado de luz; força 0 esconde os planos. */
  apply({ color, intensity }: LightSetting): void {
    this.object.visible = intensity > 0;
    if (!this.object.visible) {
      return;
    }
    for (const { material, weight } of this.entries) {
      material.color.set(color);
      material.opacity = intensity * weight;
    }
  }

  /** Libera o que foi para a GPU; quem tira o grupo da cena é o React. */
  dispose(): void {
    this.texture.dispose();
    this.geometry.dispose();
    for (const { material } of this.entries) material.dispose();
  }
}

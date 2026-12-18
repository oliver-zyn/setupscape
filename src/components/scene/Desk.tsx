"use client";

import type { ModelEntry } from "@/lib/models/manifest";
import type { Vec3 } from "@/lib/scene/anchors";
import { DESK_TOP_Y, type DeskLayout, type TopRect } from "@/lib/scene/desks";
import { ModelInstance } from "./models/ModelInstance";

/** Tampo em madeira; a cor da cena vai na estrutura, como nos GLBs das mesas. */
const TOP_COLOR = "#c9a47c";
const TOP_THICKNESS = 0.03;
const LEG_SIZE = 0.045;
/** Da borda do tampo até a face externa da perna. */
const LEG_INSET = 0.03;
const LEG_HEIGHT = DESK_TOP_Y - TOP_THICKNESS;

interface DeskProps {
  /** Onde fica a origem da mesa e as medidas do tampo (`DESK_LAYOUTS`). */
  layout: DeskLayout;
  /** Modelo da mesa no manifesto; `null` usa as caixas. */
  model: ModelEntry | null;
  frameColor: string;
  /**
   * Espelhada em X na origem: o gaveteiro da `desk_120_drawers` à direita
   * (`drawersOnRight`); pernas e travessas são simétricas.
   */
  mirrored: boolean;
}

const MIRROR_X: Vec3 = [-1, 1, 1];

/** Mesa do GLB, na origem do contrato, com a cor da cena na estrutura (`paint_main`). */
export function Desk({ layout, model, frameColor, mirrored }: DeskProps) {
  return (
    <group position={layout.origin} scale={mirrored ? MIRROR_X : undefined}>
      <ModelInstance
        model={model}
        color={frameColor}
        fallback={<BoxDesk layout={layout} frameColor={frameColor} />}
      />
    </group>
  );
}

interface BoxDeskProps {
  layout: DeskLayout;
  frameColor: string;
}

/**
 * Mesa em caixas, nas medidas do tampo da mesa: sem modelo ou enquanto ele
 * carrega. Na `desk_l`, o braço é o pedaço à frente do tampo principal, com
 * dois pés na frente dele. Na `desk_160_drawers`, os dois gaveteiros no
 * lugar dos pés.
 */
function BoxDesk({ layout, frameColor }: BoxDeskProps) {
  const { width, depth } = layout.top;
  const main: TopRect = { minX: -width / 2, maxX: width / 2, minZ: -depth / 2, maxZ: depth / 2 };
  const arm = layout.arm && { ...layout.arm, minZ: main.maxZ };
  const tops = arm ? [main, arm] : [main];
  const { pedestals } = layout;
  const legs = pedestals ? [] : [...legsOf(main, true), ...(arm ? legsOf(arm, false) : [])];
  const blocks: TopRect[] = pedestals
    ? [-1, 1].map((side) => ({
        minX: Math.min(side * pedestals.innerX, side * pedestals.outerX),
        maxX: Math.max(side * pedestals.innerX, side * pedestals.outerX),
        minZ: pedestals.minZ,
        maxZ: pedestals.maxZ,
      }))
    : [];
  return (
    <group>
      {tops.map((top) => (
        <mesh key={rectKey(top)} position={topCenter(top)} castShadow receiveShadow>
          <boxGeometry args={[top.maxX - top.minX, TOP_THICKNESS, top.maxZ - top.minZ]} />
          <meshStandardMaterial color={TOP_COLOR} roughness={0.7} />
        </mesh>
      ))}
      {legs.map((position) => (
        <mesh key={position.join()} position={position} castShadow>
          <boxGeometry args={[LEG_SIZE, LEG_HEIGHT, LEG_SIZE]} />
          <meshStandardMaterial color={frameColor} roughness={0.6} metalness={0.1} />
        </mesh>
      ))}
      {blocks.map((block) => (
        <mesh key={rectKey(block)} position={[(block.minX + block.maxX) / 2, LEG_HEIGHT / 2, (block.minZ + block.maxZ) / 2]} castShadow>
          <boxGeometry args={[block.maxX - block.minX, LEG_HEIGHT, block.maxZ - block.minZ]} />
          <meshStandardMaterial color={frameColor} roughness={0.6} metalness={0.1} />
        </mesh>
      ))}
    </group>
  );
}

function topCenter(top: TopRect): Vec3 {
  return [(top.minX + top.maxX) / 2, DESK_TOP_Y - TOP_THICKNESS / 2, (top.minZ + top.maxZ) / 2];
}

function rectKey(top: TopRect): string {
  return [top.minX, top.maxX, top.minZ, top.maxZ].join();
}

/** Pés nos cantos do retângulo; sem os de trás, só os dois da frente. */
function legsOf(top: TopRect, withBack: boolean): Vec3[] {
  const offset = LEG_INSET + LEG_SIZE / 2;
  const xs = [top.minX + offset, top.maxX - offset];
  const zs = withBack ? [top.minZ + offset, top.maxZ - offset] : [top.maxZ - offset];
  return xs.flatMap((x) => zs.map((z): Vec3 => [x, LEG_HEIGHT / 2, z]));
}

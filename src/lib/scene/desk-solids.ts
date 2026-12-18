import type { Vec3 } from "./anchors";
import { DESK_LAYOUTS, DESK_TOP_Y, mainTopRect, type DeskModelId } from "./desks";

/** Uma caixa alinhada aos eixos, em metros, no sistema do site. */
export interface SolidBox {
  min: Vec3;
  max: Vec3;
}

/*
 * As partes sólidas das mesas, com as medidas de `tools/blender/desk_120.py`
 * (que gera todas): o tampo com as travessas embaixo dele, as pernas e o
 * gaveteiro (ou os dois gaveteiros da `desk_160_drawers`, de `pedestals`).
 * Servem para a câmera do "Por dentro" não entrar na mesa: o vão embaixo do
 * tampo, entre as pernas, continua livre.
 */
const TOP_THICKNESS = 0.03;
const APRON_HEIGHT = 0.06;
const LEG_SIZE = 0.045;
/** Da borda do tampo até a face de fora da perna. */
const LEG_INSET = 0.03;
/** Gaveteiro sob o lado esquerdo (sem espelhar): a largura, o fundo e as folgas da borda esquerda e da de trás. */
const PEDESTAL = { width: 0.4, depth: 0.5, side: 0.045, back: 0.03 } as const;

/** Do chão até a face de baixo do tampo: a altura das pernas e do gaveteiro. */
const UNDER_TOP = DESK_TOP_Y - TOP_THICKNESS;
/** Do centro da perna até a borda do tampo. */
const LEG_EDGE = LEG_INSET + LEG_SIZE / 2;

interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function slab({ minX, maxX, minZ, maxZ }: Rect, aprons = true): SolidBox {
  return { min: [minX, aprons ? UNDER_TOP - APRON_HEIGHT : UNDER_TOP, minZ], max: [maxX, DESK_TOP_Y, maxZ] };
}

function leg(x: number, z: number): SolidBox {
  const half = LEG_SIZE / 2;
  return { min: [x - half, 0, z - half], max: [x + half, UNDER_TOP, z + half] };
}

/**
 * As partes sólidas da mesa na cena: o tampo (com as travessas), as pernas
 * e, na mesa com gaveteiro, o gaveteiro no lugar das pernas da esquerda. Na
 * `desk_160_drawers`, o tampo sem travessas e os dois gaveteiros.
 * `mirrored`: a mesa espelhada em X (o gaveteiro à direita).
 */
export function deskSolids(desk: DeskModelId, mirrored = false): SolidBox[] {
  const layout = DESK_LAYOUTS[desk];
  const top = mainTopRect(layout);
  const { pedestals } = layout;
  const solids: SolidBox[] = [slab(top, pedestals === null)];
  if (pedestals) {
    // Os dois gaveteiros, do chão ao tampo, sem pernas nem travessas.
    const [x, , z] = layout.origin;
    for (const [minX, maxX] of [
      [-pedestals.outerX, -pedestals.innerX],
      [pedestals.innerX, pedestals.outerX],
    ] as const) {
      solids.push({ min: [x + minX, 0, z + pedestals.minZ], max: [x + maxX, UNDER_TOP, z + pedestals.maxZ] });
    }
  } else if (layout.arm) {
    // O L: o braço sai da borda esquerda para a frente, sobre cinco pernas (sem a do canto de dentro).
    const [x, , z] = layout.origin;
    const arm = { minX: x + layout.arm.minX, maxX: x + layout.arm.maxX, minZ: z + layout.arm.minZ, maxZ: z + layout.arm.maxZ };
    solids.push(
      slab(arm),
      leg(top.minX + LEG_EDGE, top.minZ + LEG_EDGE),
      leg(arm.minX + LEG_EDGE, arm.maxZ - LEG_EDGE),
      leg(arm.maxX - LEG_EDGE, arm.maxZ - LEG_EDGE),
      leg(top.maxX - LEG_EDGE, top.maxZ - LEG_EDGE),
      leg(top.maxX - LEG_EDGE, top.minZ + LEG_EDGE),
    );
  } else {
    solids.push(leg(top.maxX - LEG_EDGE, top.minZ + LEG_EDGE), leg(top.maxX - LEG_EDGE, top.maxZ - LEG_EDGE));
    if (desk === "desk_120_drawers") {
      const left = top.minX + PEDESTAL.side;
      const back = top.minZ + PEDESTAL.back;
      solids.push({ min: [left, 0, back], max: [left + PEDESTAL.width, UNDER_TOP, back + PEDESTAL.depth] });
    } else {
      solids.push(leg(top.minX + LEG_EDGE, top.minZ + LEG_EDGE), leg(top.minX + LEG_EDGE, top.maxZ - LEG_EDGE));
    }
  }
  if (!mirrored) return solids;
  // Espelhada em X em volta da origem da mesa.
  const originX = layout.origin[0];
  return solids.map(({ min, max }) => ({
    min: [2 * originX - max[0], min[1], min[2]],
    max: [2 * originX - min[0], max[1], max[2]],
  }));
}

import type { ModelManifest } from "@/lib/models/manifest";
import type { SlotAnchor, Vec3 } from "./anchors";
import {
  boxSizeOf,
  findItem,
  placed,
  productOf,
  resolveBody,
  sizeOf,
  withColor,
  type AssembledItem,
  type DrawnCategory,
  type ItemBody,
  type ItemOf,
  type ProductLookup,
} from "./assembly-body";
import { deskSocket, mainTopRect, type DeskLayout, type TopRect } from "./desks";
import type { Scene } from "./schema";

/**
 * Folga entre a borda direita do teclado e a esquerda do mouse: a do teclado
 * completo (0,44 m) e do mouse-base (0,065 m) nos encaixes do contrato, que
 * ficam 0,36 m um do outro em todas as mesas. Com um teclado menor, o mouse
 * chega mais perto do centro e a folga continua a mesma.
 */
export const KEYBOARD_MOUSE_GAP = 0.1075;

/** Até esta largura o tapete é um mousepad e fica sob o mouse; mais largo, é desk mat. */
export const MOUSEPAD_MAX_WIDTH = 0.5;

/** Diferença que não conta como sair do lugar (arredondamento de ponto flutuante). */
const EPSILON = 1e-9;

/** Encaixes dos periféricos numa mesa, no sistema do site. */
export interface PeripheralSockets {
  keyboard: SlotAnchor;
  mouse: SlotAnchor;
  deskmat: SlotAnchor;
  /** Tampo principal: o tapete nunca passa da borda dele. */
  top: TopRect;
}

export interface AssembledPeripherals {
  /** Teclado, mouse e tapete, os que estiverem na cena e carregados. */
  items: AssembledItem[];
  /** Onde cada um está ou entraria (o mouse ao lado do teclado desenhado). */
  anchors: { teclado: SlotAnchor; mouse: SlotAnchor; tapete: SlotAnchor };
}

/** Os encaixes dos periféricos de uma mesa do contrato. */
export function peripheralSockets(desk: DeskLayout): PeripheralSockets {
  const onTop = (position: Vec3): SlotAnchor => ({ position, rotationY: 0, surface: "desk" });
  return {
    keyboard: onTop(deskSocket(desk, "keyboard")),
    mouse: onTop(deskSocket(desk, "mouse")),
    deskmat: onTop(deskSocket(desk, "deskmat")),
    top: mainTopRect(desk),
  };
}

/**
 * Teclado no encaixe dele, mouse à direita do teclado (`mouseAnchor`) e o
 * tapete embaixo deles (`deskmatAnchor`). Quem fica sobre o tapete sobe
 * depois, em `raiseOverDeskmat`, junto com o resto do tampo.
 */
export function assemblePeripherals(
  scene: Scene,
  lookup: ProductLookup,
  manifest: ModelManifest | null,
  sockets: PeripheralSockets,
): AssembledPeripherals {
  const keyboard = bodyOf(findItem(scene, "teclado"), "keyboard", lookup, manifest);
  const mouse = bodyOf(findItem(scene, "mouse"), "mouse", lookup, manifest);
  const deskmat = bodyOf(findItem(scene, "tapete"), "deskmat", lookup, manifest);
  // Sem mouse, o marcador aponta onde o mouse-base entraria.
  const mouseWidth = mouse ? sizeOf(mouse)[0] : boxSizeOf("mouse")[0];
  const mouseAt = mouseAnchor(sockets, keyboard ? sizeOf(keyboard)[0] : null, mouseWidth);
  const deskmatAt = deskmat ? deskmatAnchor(sockets, sizeOf(deskmat), mouseAt) : sockets.deskmat;
  return {
    items: [
      ...(keyboard ? [placed("teclado", "teclado", sockets.keyboard, keyboard)] : []),
      ...(mouse ? [placed("mouse", "mouse", mouseAt, mouse)] : []),
      ...(deskmat ? [placed("tapete", "tapete", deskmatAt, deskmat)] : []),
    ],
    anchors: { teclado: sockets.keyboard, mouse: mouseAt, tapete: deskmatAt },
  };
}

/**
 * Sem teclado, o mouse fica no encaixe dele. Com teclado (largura já
 * escalada), fica `KEYBOARD_MOUSE_GAP` à direita dele: no encaixe com o
 * teclado completo, mais perto nos formatos menores, sem nunca cruzar o
 * teclado.
 */
export function mouseAnchor(
  sockets: PeripheralSockets,
  keyboardWidth: number | null,
  mouseWidth: number,
): SlotAnchor {
  const { mouse, keyboard } = sockets;
  if (keyboardWidth === null) {
    return mouse;
  }
  const [socketX, y, z] = mouse.position;
  const x = keyboard.position[0] + keyboardWidth / 2 + KEYBOARD_MOUSE_GAP + mouseWidth / 2;
  return Math.abs(x - socketX) < EPSILON ? mouse : { ...mouse, position: [x, y, z] };
}

/**
 * O mousepad (até `MOUSEPAD_MAX_WIDTH` de largura) fica centrado sob o mouse;
 * o desk mat, no `socket_deskmat`. Nos dois casos o centro é puxado para
 * dentro do tampo principal até o tapete caber nele inteiro; o que é maior
 * que o tampo fica centrado nele.
 */
export function deskmatAnchor(
  sockets: PeripheralSockets,
  [width, , depth]: Vec3,
  mouseAt: SlotAnchor,
): SlotAnchor {
  const [x, , z] = width <= MOUSEPAD_MAX_WIDTH ? mouseAt.position : sockets.deskmat.position;
  const { top } = sockets;
  return {
    position: [
      clampCenter(x, width, top.minX, top.maxX),
      sockets.deskmat.position[1],
      clampCenter(z, depth, top.minZ, top.maxZ),
    ],
    rotationY: 0,
    surface: "desk",
  };
}

/**
 * Sobe pela espessura do tapete (a altura do modelo ou da caixa, já
 * escalada) tudo o que se apoia no tampo, em `topY`, e cujo contorno cruza o
 * do tapete: teclado, mouse, base do monitor, gabinete e extra da mesa. O que
 * não encosta no tapete, ou fica no chão e na parede, não muda.
 */
export function raiseOverDeskmat(items: readonly AssembledItem[], topY: number): AssembledItem[] {
  const deskmat = items.find((item) => item.slot === "tapete");
  if (!deskmat) {
    return [...items];
  }
  const thickness = sizeOf(deskmat.body)[1];
  const area = footprint(deskmat);
  return items.map((item) => {
    const [x, y, z] = item.position;
    const onTop = Math.abs(y - topY) < EPSILON;
    if (item === deskmat || !onTop || !overlaps(footprint(item), area)) {
      return item;
    }
    return { ...item, position: [x, y + thickness, z] };
  });
}

/**
 * Contorno no tampo: a caixa da peça centrada na origem (os itens do tampo
 * não giram).
 */
export function footprint({ position: [x, , z], body }: AssembledItem): TopRect {
  const [width, , depth] = sizeOf(body);
  return { minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2 };
}

/** Os contornos se cruzam; só encostar a borda não conta. */
export function overlaps(a: TopRect, b: TopRect): boolean {
  return (
    a.minX < b.maxX - EPSILON &&
    b.minX < a.maxX - EPSILON &&
    a.minZ < b.maxZ - EPSILON &&
    b.minZ < a.maxZ - EPSILON
  );
}

/** O centro puxado até a peça caber entre `min` e `max`; quem já cabe não se mexe. */
function clampCenter(center: number, size: number, min: number, max: number): number {
  if (size >= max - min) {
    return (min + max) / 2;
  }
  const low = min + size / 2;
  const high = max - size / 2;
  if (center < low - EPSILON) {
    return low;
  }
  return center > high + EPSILON ? high : center;
}

function bodyOf(
  item: ItemOf<"teclado" | "mouse" | "tapete"> | undefined,
  categoria: Extract<DrawnCategory, "keyboard" | "mouse" | "deskmat">,
  lookup: ProductLookup,
  manifest: ModelManifest | null,
): ItemBody | null {
  const product = item && productOf(lookup, item.produto_id, categoria);
  if (!item || !product) {
    return null;
  }
  const params = withColor(product.params_3d, item.cor);
  return resolveBody(categoria, product.modelo_3d_id, params, manifest);
}

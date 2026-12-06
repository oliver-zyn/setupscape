import type { PublicProduct } from "@/lib/catalog/api";
import { keyboardFormatModel, type KeyboardFormat } from "@/lib/models/keyboard-layouts";
import type { ModelManifest } from "@/lib/models/manifest";
import type { ModelParams } from "@/lib/models/params";
import type { DeskAnchors, SlotAnchor, Vec3 } from "./anchors";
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
import type { TopRect } from "./desks";
import type { Scene } from "./schema";
import type { DeskmatPattern } from "./slots";
import { placeWristRest, WRIST_REST_KEY, wristRestBody, type WristRestLayout } from "./wrist-rest";

/**
 * Folga entre a borda direita do teclado e a esquerda do mouse: a do teclado
 * completo (0,44 m) e do mouse-base (0,065 m) nos encaixes do contrato, que
 * ficam 0,36 m um do outro em todas as mesas. Com um teclado menor, o mouse
 * chega mais perto do centro e a folga continua a mesma.
 */
export const KEYBOARD_MOUSE_GAP = 0.1075;

/** Até esta largura o tapete é um mousepad e fica sob o mouse; mais largo, é desk mat. */
export const MOUSEPAD_MAX_WIDTH = 0.5;

/** Folga entre o mousepad e o gabinete na mesa. */
export const MOUSEPAD_CASE_GAP = 0.01;

/** Diferença que não conta como sair do lugar (arredondamento de ponto flutuante). */
const EPSILON = 1e-9;

/**
 * Encaixes dos periféricos numa mesa, no sistema do site, e o tampo
 * principal, de onde o tapete nunca passa: os de `DESK_ANCHORS`.
 */
export type PeripheralSockets = Pick<DeskAnchors, "keyboard" | "mouse" | "deskmat" | "top">;

export interface AssembledPeripherals {
  /** Teclado (e o apoio de pulso dele), mouse e tapete, os que estiverem na cena e carregados. */
  items: AssembledItem[];
  /** Onde cada um está ou entraria (o mouse ao lado do teclado desenhado). */
  anchors: { teclado: SlotAnchor; mouse: SlotAnchor; tapete: SlotAnchor };
  /** Onde o apoio de pulso fica ou caberia (pedido ou não), ou por que não cabe. */
  wristRest: WristRestLayout;
}

/**
 * Teclado no encaixe dele, mouse à direita do teclado (`mouseAnchor`) e o
 * tapete embaixo deles (`deskmatAnchor`), longe do gabinete que estiver no
 * tampo (`caseArea`, o contorno dele). Quem fica sobre o tapete sobe depois,
 * em `raiseOverDeskmat`, junto com o resto do tampo.
 */
export function assemblePeripherals(
  scene: Scene,
  lookup: ProductLookup,
  manifest: ModelManifest | null,
  sockets: PeripheralSockets,
  caseArea: TopRect | null = null,
): AssembledPeripherals {
  const keyboardItem = findItem(scene, "teclado");
  const keyboard = bodyOf(keyboardItem, "keyboard", lookup, manifest);
  const mouse = bodyOf(findItem(scene, "mouse"), "mouse", lookup, manifest);
  const deskmat = bodyOf(findItem(scene, "tapete"), "deskmat", lookup, manifest);
  // Sem mouse, o marcador aponta onde o mouse-base entraria.
  const mouseSize = mouse ? sizeOf(mouse) : boxSizeOf("mouse");
  const mouseAt = mouseAnchor(sockets, keyboard ? sizeOf(keyboard)[0] : null, mouseSize[0]);
  const deskmatAt = deskmat
    ? deskmatAnchor(sockets, sizeOf(deskmat), mouseAt, { mouseWidth: mouseSize[0], caseArea })
    : sockets.deskmat;
  const wristRest = placeWristRest(keyboard ? sockets.keyboard : null, keyboard ? sizeOf(keyboard) : null, sockets.top);
  const wristRestDrawn =
    keyboardItem && wristRest.blocker === null ? wristRestBody(keyboardItem, wristRest.scaleX, lookup, manifest) : null;
  return {
    items: [
      ...(keyboard ? [placed("teclado", "teclado", sockets.keyboard, keyboard)] : []),
      ...(wristRestDrawn && wristRest.blocker === null
        ? [placed(WRIST_REST_KEY, "teclado", { ...sockets.keyboard, position: wristRest.position }, wristRestDrawn)]
        : []),
      ...(mouse ? [placed("mouse", "mouse", mouseAt, mouse)] : []),
      ...(deskmat ? [placed("tapete", "tapete", deskmatAt, deskmat)] : []),
    ],
    anchors: { teclado: sockets.keyboard, mouse: mouseAt, tapete: deskmatAt },
    wristRest,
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

/** O que o mousepad evita: o gabinete no tampo, sem tirar o mouse de cima dele. */
export interface MousepadContext {
  /** Largura do mouse (já escalada), centrado em `mouseAt`. */
  mouseWidth: number;
  /** Contorno do gabinete no tampo; `null` sem gabinete ou com ele no chão. */
  caseArea: TopRect | null;
}

/**
 * O mousepad (até `MOUSEPAD_MAX_WIDTH` de largura) fica centrado sob o mouse,
 * ou desliza em x para longe do gabinete no tampo (`awayFromCase`); o desk
 * mat fica no `socket_deskmat`. Nos dois casos o centro é puxado para dentro
 * do tampo principal até o tapete caber nele inteiro; o que é maior que o
 * tampo fica centrado nele.
 */
export function deskmatAnchor(
  sockets: PeripheralSockets,
  [width, , depth]: Vec3,
  mouseAt: SlotAnchor,
  mousepad: MousepadContext,
): SlotAnchor {
  const isMousepad = width <= MOUSEPAD_MAX_WIDTH;
  const [socketX, , z] = isMousepad ? mouseAt.position : sockets.deskmat.position;
  const x = isMousepad ? awayFromCase(socketX, [width, depth], mouseAt, mousepad) : socketX;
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
 * não encosta no tapete, ou fica no chão e na parede, não muda; nem o que
 * está em `fixedKeys` (o braço do monitor, preso na borda, e os monitores
 * que ele segura no ar).
 */
export function raiseOverDeskmat(
  items: readonly AssembledItem[],
  topY: number,
  fixedKeys: ReadonlySet<string> = new Set(),
): AssembledItem[] {
  const deskmat = items.find((item) => item.slot === "tapete");
  if (!deskmat) {
    return [...items];
  }
  const thickness = sizeOf(deskmat.body)[1];
  const area = footprint(deskmat);
  return items.map((item) => {
    const [x, y, z] = item.position;
    const onTop = Math.abs(y - topY) < EPSILON;
    if (item === deskmat || !onTop || fixedKeys.has(item.key) || !overlaps(footprint(item), area)) {
      return item;
    }
    return { ...item, position: [x, y + thickness, z] };
  });
}

/**
 * O centro do mousepad em x: sob o mouse se não cruza o gabinete; senão
 * encostado no gabinete, com `MOUSEPAD_CASE_GAP` de folga, do lado do mouse,
 * mas nunca tanto que o mouse saia de cima do mousepad (aí ele fica sob a
 * borda do gabinete, que sobe a espessura dele).
 */
function awayFromCase(
  x: number,
  [width, depth]: readonly [number, number],
  { position: [mouseX, , z] }: SlotAnchor,
  { mouseWidth, caseArea }: MousepadContext,
): number {
  const pad = { minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2 };
  if (!caseArea || !overlaps(pad, caseArea)) {
    return x;
  }
  const halfMouse = mouseWidth / 2;
  if (caseArea.minX >= mouseX) {
    return Math.max(caseArea.minX - MOUSEPAD_CASE_GAP - width / 2, mouseX + halfMouse - width / 2);
  }
  return Math.min(caseArea.maxX + MOUSEPAD_CASE_GAP + width / 2, mouseX - halfMouse + width / 2);
}

/**
 * Contorno no tampo: a caixa da peça em volta da origem, girada em Y. Com
 * giro de ±90° (o monitor em retrato), largura e profundidade trocam de eixo;
 * em outro ângulo, vale a caixa alinhada aos eixos que envolve a girada.
 */
export function footprint({ position: [x, , z], rotationY, body }: AssembledItem): TopRect {
  const [width, , depth] = sizeOf(body);
  const cos = Math.abs(Math.cos(rotationY));
  const sin = Math.abs(Math.sin(rotationY));
  const halfX = (cos * width + sin * depth) / 2;
  const halfZ = (sin * width + cos * depth) / 2;
  return { minX: x - halfX, maxX: x + halfX, minZ: z - halfZ, maxZ: z + halfZ };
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

/**
 * O centro puxado até a peça caber entre `min` e `max`; quem já cabe não se
 * mexe, e a peça maior que o espaço fica no meio dele.
 */
export function clampCenter(center: number, size: number, min: number, max: number): number {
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

/**
 * Modelo e parâmetros do teclado no formato escolhido na cena: o modelo do
 * formato e a escala dele (só o 96% estreita o completo) no lugar dos da
 * peça; cor e partes continuam as do catálogo. Sem formato ("Auto"), os da
 * peça, como o catálogo inferiu.
 */
export function keyboardInFormat(
  product: Pick<PublicProduct, "modelo_3d_id" | "params_3d">,
  formato: KeyboardFormat | undefined,
): { modelId: string | null; params: ModelParams } {
  if (formato === undefined) {
    return { modelId: product.modelo_3d_id, params: product.params_3d };
  }
  const { modelId, escala } = keyboardFormatModel(formato);
  const params = { ...product.params_3d };
  delete params.escala;
  return { modelId, params: escala ? { ...params, escala } : params };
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
  const { modelId, params } =
    item.slot === "teclado"
      ? keyboardInFormat(product, item.formato)
      : { modelId: product.modelo_3d_id, params: product.params_3d };
  const body = resolveBody(categoria, modelId, withColor(params, item.cor), manifest);
  return item.slot === "tapete" ? withDeskmatPattern(body, item.desenho) : body;
}

/**
 * O desenho escolhido na face de cima do tapete, nas medidas reais dele (já
 * escaladas, para o desenho não esticar). Liso (ou sem o campo) e a caixa
 * genérica ficam como estão.
 */
export function withDeskmatPattern(body: ItemBody, desenho: DeskmatPattern | undefined): ItemBody {
  if (body.kind !== "model" || desenho === undefined || desenho === "liso") {
    return body;
  }
  const [width, , depth] = sizeOf(body);
  return { ...body, deskmatPattern: { theme: desenho, color: body.color, width, depth } };
}

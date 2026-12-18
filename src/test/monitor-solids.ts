import { MONITOR_VESA } from "@/lib/models/monitor-arm-models";
import { isMonitorModelId, MONITOR_MODELS } from "@/lib/models/monitor-models";
import type { Vec3 } from "@/lib/scene/anchors";
import { localBoxOf, MONITOR_PANEL, type AssembledItem } from "@/lib/scene/assembly-body";

/**
 * Peças como caixas orientadas (giradas em Y, como a cena as desenha), para
 * os testes conferirem cruzamentos com o segundo monitor girado: a caixa
 * alinhada aos eixos de uma peça girada cobre ar vazio (na quina de dentro
 * dos monitores, ela encosta na caixa do principal sem que painel ou pé se
 * cruzem).
 */

/** Caixa orientada: o centro no mundo, as meias medidas no sistema da peça e o giro dela em Y. */
export interface Solid {
  /** O que a caixa é, para as mensagens: `monitor-1:painel`, `mouse`… */
  name: string;
  center: Vec3;
  half: Vec3;
  rotationY: number;
}

/** Espessura da base do pé do monitor (docs/MODELOS_3D.md, `BASE_SIZE` do `monitor_27_flat.py`): escala com o y. */
const BASE_THICKNESS = 0.012;
/**
 * O pescoço do pé, atrás do centro do painel: da carcaça (que ele entra
 * 4 mm) até 0,024 m atrás, da base até 0,04 m acima do centro do painel. A
 * largura é a do mais largo da família (0,08 m, no superwide), vezes a escala x.
 */
const NECK = { width: 0.08, front: -0.026, back: -0.05, aboveCenter: 0.04 } as const;

/** Uma caixa no sistema da peça (centro e medidas), posta no mundo pela peça: espelho em X, giro em Y e posição. */
function solidOf(item: AssembledItem, name: string, [cx, cy, cz]: Vec3, [width, height, depth]: Vec3): Solid {
  const x = item.mirrorX ? -cx : cx;
  const cos = Math.cos(item.rotationY);
  const sin = Math.sin(item.rotationY);
  const [px, py, pz] = item.position;
  return {
    name,
    center: [px + x * cos + cz * sin, py + cy, pz - x * sin + cz * cos],
    half: [width / 2, height / 2, depth / 2],
    rotationY: item.rotationY,
  };
}

/** A caixa inteira da peça (`localBoxOf`), girada com ela. */
export function boxSolid(item: AssembledItem): Solid {
  const { center, size } = localBoxOf(item.body);
  return solidOf(item, item.key, center, size);
}

/** As medidas do monitor da família desenhado; `null` na caixa genérica. */
function familyOf(item: AssembledItem) {
  const { body } = item;
  if (body.kind !== "model" || !isMonitorModelId(body.model.id)) return null;
  const id = body.model.id;
  const [scaleX, scaleY] = body.scale;
  return { id, spec: MONITOR_MODELS[id], scaleX, scaleY, portrait: body.portrait === true, stand: body.parts.part_stand !== false };
}

/**
 * O painel do monitor da família: da traseira da carcaça (o ponto VESA) à
 * frente da tela na borda, da folga de baixo ao topo; `null` na caixa genérica.
 */
export function panelSolid(item: AssembledItem): Solid | null {
  const family = familyOf(item);
  if (!family) return null;
  const { id, spec, scaleX, scaleY, portrait } = family;
  const back = MONITOR_VESA[id].z;
  const lift = MONITOR_PANEL.lift * scaleY;
  const [width, height] = portrait
    ? [MONITOR_PANEL.height * scaleY, spec.width * scaleX]
    : [spec.width * scaleX, (spec.height - MONITOR_PANEL.lift) * scaleY];
  return solidOf(item, `${item.key}:painel`, [0, lift + height / 2, (back + spec.front) / 2], [width, height, spec.front - back]);
}

/**
 * A base do pé do monitor da família, mesmo com o pé escondido (no braço, é
 * onde o pé ficaria); `null` na caixa genérica.
 */
export function standSolid(item: AssembledItem): Solid | null {
  const family = familyOf(item);
  if (!family) return null;
  const base = BASE_THICKNESS * family.scaleY;
  return solidOf(item, `${item.key}:base`, [0, base / 2, 0], [family.spec.standWidth * family.scaleX, base, family.spec.baseDepth]);
}

/**
 * O monitor da família em partes: o painel, a base e o pescoço do pé (sem
 * eles no braço). Outro corpo (a caixa genérica), a caixa inteira.
 */
export function monitorSolids(item: AssembledItem): Solid[] {
  const family = familyOf(item);
  const panel = panelSolid(item);
  const base = standSolid(item);
  if (!family || !panel || !base) return [boxSolid(item)];
  if (!family.stand) return [panel];
  const neckTop = (MONITOR_VESA[family.id].y + NECK.aboveCenter) * family.scaleY;
  const neck = solidOf(
    item,
    `${item.key}:pescoço`,
    [0, neckTop / 2, (NECK.front + NECK.back) / 2],
    [NECK.width * family.scaleX, neckTop, NECK.front - NECK.back],
  );
  return [panel, base, neck];
}

/** Uma caixa alinhada aos eixos (`min`, `max` no mundo), como caixa orientada sem giro. */
export function axisSolid(name: string, min: Vec3, max: Vec3): Solid {
  return {
    name,
    center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
    half: [(max[0] - min[0]) / 2, (max[1] - min[1]) / 2, (max[2] - min[2]) / 2],
    rotationY: 0,
  };
}

/**
 * As partes de cada peça para conferir cruzamentos: o monitor girado (o
 * segundo, virado para a cadeira) em painel, base e pescoço; o resto, a caixa
 * inteira, como as caixas alinhadas de antes (sem giro, é a mesma).
 */
export function pieceSolids(item: AssembledItem): Solid[] {
  return item.slot === "monitor" && item.rotationY !== 0 && item.key.startsWith("monitor-")
    ? monitorSolids(item)
    : [boxSolid(item)];
}

/** Os eixos x e z da caixa no plano do tampo (x, z do mundo). */
function axesOf({ rotationY }: Solid): [readonly [number, number], readonly [number, number]] {
  const cos = Math.cos(rotationY);
  const sin = Math.sin(rotationY);
  return [
    [cos, -sin],
    [sin, cos],
  ];
}

/** Meia largura da caixa projetada num eixo do plano do tampo. */
function radiusOn(solid: Solid, [ax, az]: readonly [number, number]): number {
  const [[xx, xz], [zx, zz]] = axesOf(solid);
  return solid.half[0] * Math.abs(xx * ax + xz * az) + solid.half[2] * Math.abs(zx * ax + zz * az);
}

/** Os contornos das duas caixas no plano do tampo se cruzam (encostar não conta), a qualquer altura. */
export function overlapOnTop(a: Solid, b: Solid, eps = 1e-9): boolean {
  for (const axis of [...axesOf(a), ...axesOf(b)]) {
    const distance = Math.abs((b.center[0] - a.center[0]) * axis[0] + (b.center[2] - a.center[2]) * axis[1]);
    if (distance >= radiusOn(a, axis) + radiusOn(b, axis) - eps) return false;
  }
  return true;
}

/** As duas caixas se atravessam (encostar não conta), pelos eixos de separação das duas (só giro em Y). */
export function solidsCross(a: Solid, b: Solid, eps = 1e-9): boolean {
  if (Math.abs(a.center[1] - b.center[1]) >= a.half[1] + b.half[1] - eps) return false;
  return overlapOnTop(a, b, eps);
}

/** Os pares de partes de `a` e `b` que se atravessam, pelo nome. */
export function crossingsOf(a: AssembledItem, b: AssembledItem): string[] {
  return pieceSolids(a).flatMap((solidA) =>
    pieceSolids(b)
      .filter((solidB) => solidsCross(solidA, solidB))
      .map((solidB) => `${solidA.name} × ${solidB.name}`),
  );
}

/** Os cantos da caixa no plano do tampo (x, z do mundo). */
export function solidCorners(solid: Solid): [number, number][] {
  const [[xx, xz], [zx, zz]] = axesOf(solid);
  const [hx, , hz] = solid.half;
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx = 0, sz = 0]) => [
    solid.center[0] + sx * hx * xx + sz * hz * zx,
    solid.center[2] + sx * hx * xz + sz * hz * zz,
  ]);
}

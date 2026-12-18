import { armNodes, MONITOR_ARM } from "@/lib/models/monitor-arm-models";
import type { JointPose } from "@/lib/models/instance";
import type { Vec3 } from "./anchors";

/**
 * Pose do braço articulado (docs/MODELOS_3D.md, "Braço de monitor"), por
 * funções puras: a montagem diz onde fica a face da placa VESA de cada braço
 * e daqui saem a altura dos colares, a arfagem e a guinada de cada junta,
 * com o cotovelo para fora, nunca atrás da parede nem na traseira dos
 * monitores. Tudo relativo à origem do braço (eixo do poste, no topo do
 * tampo), com a placa virada para onde o monitor dela olha (+Z, ou o segundo
 * monitor girado para a cadeira).
 */


/** Um monitor que o braço segura. */
export interface ArmTarget {
  /** Face da placa VESA (o ponto VESA do monitor), relativa à origem do braço. */
  vesa: Vec3;
  /** Giro do monitor em Y (0 = de frente, +Z): a placa olha para o mesmo lado. */
  yaw: number;
  /** Lado do cotovelo: -1, para a esquerda; 1, para a direita (para fora do conjunto). */
  side: -1 | 1;
}

/**
 * A traseira de um monitor no plano do tampo, relativa à origem do braço: a
 * linha de trás da carcaça, da ponta da esquerda à da direita (girada com o
 * monitor, ela fica inclinada).
 */
export interface MonitorBack {
  left: readonly [x: number, z: number];
  right: readonly [x: number, z: number];
}

/** A pose de um braço, já resolvida. */
export interface ArmSegment {
  /** Braço do GLB: o 1 tem o colar de baixo. */
  index: 1 | 2;
  /** Posição do monitor dele em `targets`. */
  target: number;
  /** Centro do colar acima do tampo. */
  collar: number;
  /** Guinada do segmento de baixo (0 = para a frente, +Z). */
  lowerYaw: number;
  /** Guinada do segmento de cima, no sistema do braço. */
  upperYaw: number;
  /** Arfagem do segmento de cima: positiva sobe a ponta. */
  pitch: number;
  /** Giro da placa em Y, o do monitor que ela segura (0 = de frente, +Z). */
  yaw: number;
  /** Eixo do cotovelo, na altura do pivô do segmento de cima. */
  elbow: Vec3;
  /** Pivô do punho. */
  wrist: Vec3;
}

/** Diferença que não conta (arredondamento de ponto flutuante). */
const EPSILON = 1e-9;

/**
 * A pose dos braços para cada alvo (um no simples, dois no duplo), com cada
 * cotovelo atrás da traseira dos monitores (`behindBacks`). `null` se
 * algum alvo está fora do alcance, da faixa do colar, da arfagem, ou se o
 * cotovelo bateria na parede ou no monitor.
 */
export function solveArms(targets: readonly ArmTarget[], backs: readonly MonitorBack[]): ArmSegment[] | null {
  const collars = collarsFor(targets.map((target) => target.vesa[1]));
  if (!collars) return null;
  const segments: ArmSegment[] = [];
  for (const { target, index, collar } of collars) {
    const aim = targets[target];
    const solved = aim && solvePlanar(aim, collar, backs);
    if (!solved) return null;
    segments.push({ index, target, collar, ...solved });
  }
  return segments.sort((a, b) => a.target - b.target);
}

interface CollarChoice {
  target: number;
  index: 1 | 2;
  collar: number;
}

/**
 * Colar de cada braço: na altura que deixa o segmento de cima nivelado
 * (placa no centro do colar + `elbowRise`), dentro da faixa do poste. No
 * duplo, o braço 1 (colar de baixo) segura o monitor de placa mais baixa (o
 * da esquerda, se as alturas são iguais), e os dois colares se afastam por
 * igual até ficarem a `collarGap`; a arfagem compensa.
 */
function collarsFor(heights: readonly number[]): CollarChoice[] | null {
  const { elbowRise, collarMin, collarMax, collarGap } = MONITOR_ARM;
  const [first, second] = heights;
  if (first === undefined) return null;
  if (second === undefined) {
    return [{ target: 0, index: 1, collar: clamp(first - elbowRise, collarMin, collarMax) }];
  }
  const [low, high] = second > first + EPSILON ? [0, 1] : first > second + EPSILON ? [1, 0] : [0, 1];
  let lowCollar = (low === 0 ? first : second) - elbowRise;
  let highCollar = (high === 0 ? first : second) - elbowRise;
  if (highCollar - lowCollar < collarGap) {
    const middle = (lowCollar + highCollar) / 2;
    lowCollar = middle - collarGap / 2;
    highCollar = middle + collarGap / 2;
  }
  lowCollar = clamp(lowCollar, collarMin, collarMax - collarGap);
  highCollar = clamp(highCollar, lowCollar + collarGap, collarMax);
  return [
    { target: low, index: 1, collar: lowCollar },
    { target: high, index: 2, collar: highCollar },
  ];
}

/**
 * Os dois segmentos no plano do tampo, pela lei dos cossenos, com o segmento
 * de cima encurtado pela arfagem. O punho fica `headReach` atrás da placa, na
 * direção para onde ela olha. Das duas soluções, fica a do cotovelo para
 * fora, mais para o lado de `side` (no empate, a mais para trás); `null` se
 * ela bate na parede ou na traseira dos monitores (quem monta avança os
 * monitores até caber).
 */
function solvePlanar(
  { vesa, yaw, side }: ArmTarget,
  collar: number,
  backs: readonly MonitorBack[],
): Omit<ArmSegment, "index" | "target" | "collar"> | null {
  const { lowerLength, upperLength, headReach, elbowRise, pitchLimit, minWristDistance } = MONITOR_ARM;
  const [x, y, z] = vesa;
  const wrist: Vec3 = [x - headReach * Math.sin(yaw), y, z - headReach * Math.cos(yaw)];
  const rise = (y - collar - elbowRise) / upperLength;
  if (Math.abs(rise) > Math.sin(pitchLimit) + EPSILON) return null;
  const pitch = Math.asin(clamp(rise, -1, 1));
  const flatUpper = upperLength * Math.cos(pitch);
  const distance = Math.hypot(wrist[0], wrist[2]);
  if (
    distance < minWristDistance - EPSILON ||
    distance > lowerLength + flatUpper + EPSILON ||
    distance < Math.abs(lowerLength - flatUpper) - EPSILON
  ) {
    return null;
  }
  const heading = Math.atan2(wrist[0], wrist[2]);
  const spread = Math.acos(
    clamp((lowerLength ** 2 + distance ** 2 - flatUpper ** 2) / (2 * lowerLength * distance), -1, 1),
  );
  // De propósito, só a solução com o cotovelo para fora (contrato de docs/MODELOS_3D.md):
  // a outra, para dentro, não é tentada; sem lugar, quem monta avança os monitores.
  const [elbow] = [heading + spread, heading - spread]
    .map((yaw) => ({ yaw, x: lowerLength * Math.sin(yaw), z: lowerLength * Math.cos(yaw) }))
    .sort((a, b) => side * b.x - side * a.x || a.z - b.z);
  if (!elbow || !elbowFits(elbow.x, elbow.z, backs)) return null;
  return {
    lowerYaw: elbow.yaw,
    upperYaw: Math.atan2(wrist[0] - elbow.x, wrist[2] - elbow.z),
    pitch,
    yaw,
    elbow: [elbow.x, collar + elbowRise, elbow.z],
    wrist,
  };
}

/** O cotovelo não passa da parede (atrás do poste) nem encosta na traseira dos monitores. */
function elbowFits(x: number, z: number, backs: readonly MonitorBack[]): boolean {
  return z >= -MONITOR_ARM.elbowBehindPole - EPSILON && behindBacks(backs, x, z);
}

/**
 * O cotovelo em (x, z) fica a pelo menos `elbowRadius` atrás do plano da
 * traseira de cada monitor atrás dele (os que a largura da coluna cruza em
 * x); fora de todos, do mais perto (o cotovelo não fica ao lado da tela). A
 * distância é na perpendicular ao plano: de frente, é a diferença em z; o
 * segundo monitor girado tem o plano inclinado, e a ponta de dentro dele,
 * mais para trás, só conta para o cotovelo atrás dela.
 */
function behindBacks(backs: readonly MonitorBack[], x: number, z: number): boolean {
  const { elbowRadius } = MONITOR_ARM;
  const behind = backs.filter(({ left, right }) => left[0] < x + elbowRadius && right[0] > x - elbowRadius);
  const distance = ({ left, right }: MonitorBack) => Math.max(left[0] - x, x - right[0], 0);
  const nearest = [...backs].sort((a, b) => distance(a) - distance(b)).slice(0, 1);
  return (behind.length > 0 ? behind : nearest).every(({ left, right }) => {
    const length = Math.hypot(right[0] - left[0], right[1] - left[1]);
    const [dx, dz] = length > EPSILON ? [(right[0] - left[0]) / length, (right[1] - left[1]) / length] : [1, 0];
    // Quanto o cotovelo fica à frente do plano, na normal para onde a tela olha (de frente, +z).
    const ahead = (z - left[1]) * dx - (x - left[0]) * dz;
    return ahead + elbowRadius <= EPSILON;
  });
}

/**
 * As juntas no three.js, pelos nomes dos nós do GLB: o colar sobe e gira no
 * poste, o segmento de cima gira e arfa (ordem YXZ) e a cabeça desfaz a
 * arfagem e vira a placa para onde o monitor olha (ordem XYZ).
 */
export function armJointPoses(segments: readonly ArmSegment[]): JointPose[] {
  return segments.flatMap(({ index, collar, lowerYaw, upperYaw, pitch, yaw }) => {
    const nodes = armNodes(index);
    return [
      { node: nodes.lower, position: [0, collar, 0], rotation: [0, lowerYaw, 0], order: "XYZ" },
      { node: nodes.upper, rotation: [-pitch, upperYaw - lowerYaw, 0], order: "YXZ" },
      { node: nodes.head, rotation: [pitch, yaw - upperYaw, 0], order: "XYZ" },
    ] satisfies JointPose[];
  });
}

/** Caixa em relação à origem do braço: centro e medidas. */
export interface LocalBox {
  center: Vec3;
  size: Vec3;
}

/** Meia espessura dos segmentos e do punho, para a caixa da pose. */
const SEGMENT_HALF = 0.025;

/**
 * A caixa que o braço posado ocupa: grampo e poste, colares, segmentos,
 * cotovelos e cabeças até a face da placa. Serve ao marcador e ao
 * enquadramento do card (as medidas do manifesto são as da pose de repouso).
 */
export function armBox(segments: readonly ArmSegment[]): LocalBox {
  const { clamp: grip, poleTop, plateSize, elbowRadius, headReach } = MONITOR_ARM;
  const min: [number, number, number] = [-grip.halfWidth, grip.bottom, grip.back];
  const max: [number, number, number] = [grip.halfWidth, poleTop, grip.front];
  const include = ([x, y, z]: Vec3, [hx, hy, hz]: Vec3) => {
    min[0] = Math.min(min[0], x - hx);
    min[1] = Math.min(min[1], y - hy);
    min[2] = Math.min(min[2], z - hz);
    max[0] = Math.max(max[0], x + hx);
    max[1] = Math.max(max[1], y + hy);
    max[2] = Math.max(max[2], z + hz);
  };
  for (const { collar, elbow, wrist, yaw } of segments) {
    include([elbow[0], collar, elbow[2]], [elbowRadius, SEGMENT_HALF, elbowRadius]);
    include(elbow, [elbowRadius, SEGMENT_HALF, elbowRadius]);
    include(wrist, [SEGMENT_HALF, SEGMENT_HALF, SEGMENT_HALF]);
    // A placa, girada com o monitor: de frente, só a largura em x.
    const plate: Vec3 = [wrist[0] + headReach * Math.sin(yaw), wrist[1], wrist[2] + headReach * Math.cos(yaw)];
    const half = plateSize / 2;
    include(plate, [half * Math.abs(Math.cos(yaw)), half, half * Math.abs(Math.sin(yaw))]);
  }
  return {
    center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
    size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

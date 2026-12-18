import { Fragment, type ReactNode } from "react";
import type { KeyboardFormat } from "@/lib/models/keyboard-layouts";
import type { ChairType, MonitorFormat } from "@/lib/pieces/options";
import type { DeskModelId } from "@/lib/scene/desks";

/**
 * Miniaturas desenhadas dos cartões de escolha: um desenho simples de cada
 * opção, nas cores dos tokens `--color-art-*` (seguem o tema) e com o
 * acento da zona onde a peça acende. Sempre decorativas: o nome vem do
 * rótulo do cartão.
 */

const FACE = "var(--color-art-face)";
const SIDE = "var(--color-art-side)";
const TOP = "var(--color-art-top)";
const LINE = "var(--color-art-line)";
const GLASS = "var(--color-art-glass)";
const SCREEN = "var(--color-art-screen)";
const ACCENT = "var(--accent)";
const WOOD = "var(--color-art-wood)";
const WOOD_LINE = "var(--color-art-wood-line)";

const round = (value: number) => Math.round(value * 100) / 100;

/** Os 8 gabinetes da grade "Tamanho e estilo". */
export type CaseArtKind =
  | "compacto"
  | "mini"
  | "classico"
  | "malha"
  | "madeira"
  | "vidro"
  | "panoramico"
  | "grande";

const CASE_DIMENSIONS: Readonly<Record<CaseArtKind, readonly [number, number, number]>> = {
  compacto: [14, 16, 18],
  mini: [11, 24, 19],
  classico: [12, 30, 22],
  malha: [12, 30, 22],
  madeira: [12, 30, 22],
  vidro: [12, 30, 22],
  panoramico: [14, 27, 24],
  grande: [13, 36, 24],
};

export function CaseArt({ kind }: { kind: CaseArtKind }) {
  const [frontWidth, height, sideDepth] = CASE_DIMENSIONS[kind];
  const skew = 8;
  const x0 = Math.round((56 - frontWidth - sideDepth) / 2) + 1;
  const base = 47;
  const y0 = base - height;
  const sx = x0 + frontWidth;
  const inset = kind === "panoramico" ? 0.6 : 2;
  const slope = skew / sideDepth;
  const onSide = (x: number, y: number) => y - (x - sx) * slope;
  const gx0 = sx + inset;
  const gx1 = sx + sideDepth - inset;
  const parts: ReactNode[] = [];

  // A placa de vídeo e o cooler vistos pelo vidro da lateral.
  const gpuY = y0 + height * 0.5;
  parts.push(
    <path
      key="gpu"
      d={`M${round(sx + sideDepth * 0.15)} ${round(onSide(sx + sideDepth * 0.15, gpuY))} L${round(sx + sideDepth * 0.78)} ${round(onSide(sx + sideDepth * 0.78, gpuY))}`}
      stroke={LINE}
      strokeWidth={2.2}
      strokeLinecap="round"
      opacity={0.5}
    />,
  );
  if (kind === "panoramico") {
    for (const fraction of [0.25, 0.5, 0.75]) {
      parts.push(
        <ellipse
          key={`fan-side-${fraction}`}
          cx={round(sx + sideDepth * fraction)}
          cy={round(onSide(sx + sideDepth * fraction, base - 4.5))}
          rx={2.6}
          ry={1.4}
          fill="none"
          stroke={ACCENT}
          strokeWidth={0.9}
          opacity={0.9}
        />,
      );
    }
  }

  const front: ReactNode[] = [];
  if (kind === "malha" || kind === "compacto" || kind === "grande") {
    for (let y = y0 + 3; y < base - 2; y += 2.4) {
      for (let x = x0 + 2.2; x < x0 + frontWidth - 1; x += 2.4) {
        front.push(<circle key={`mesh-${round(x)}-${round(y)}`} cx={round(x)} cy={round(y)} r={0.55} fill={LINE} opacity={0.55} />);
      }
    }
  }
  if (kind === "madeira") {
    front.push(<rect key="wood" x={x0 + 1} y={y0 + 1} width={frontWidth - 2} height={height - 2} fill={WOOD} />);
    for (let x = x0 + 2.5; x < x0 + frontWidth - 1; x += 2.2) {
      front.push(<path key={`slat-${round(x)}`} d={`M${round(x)} ${y0 + 1.5}V${base - 1.5}`} stroke={WOOD_LINE} strokeWidth={0.7} />);
    }
  }
  if (kind === "vidro" || kind === "panoramico") {
    front.push(<rect key="glass" x={x0 + 1} y={y0 + 1} width={frontWidth - 2} height={height - 2} fill={GLASS} />);
    if (kind === "vidro") {
      for (let index = 0; index < 3; index += 1) {
        front.push(
          <circle
            key={`fan-${index}`}
            cx={round(x0 + frontWidth / 2)}
            cy={round(y0 + height * (0.22 + index * 0.27))}
            r={round(frontWidth * 0.32)}
            fill="none"
            stroke={ACCENT}
            strokeWidth={1.1}
            opacity={0.9}
          />,
        );
      }
    }
  }
  if (kind === "classico" || kind === "mini") {
    front.push(
      <path key="seam" d={`M${x0 + frontWidth - 2.5} ${y0 + 4}V${base - 4}`} stroke={LINE} strokeWidth={0.8} opacity={0.5} />,
    );
  }

  return (
    <svg viewBox="0 0 56 50" aria-hidden="true" focusable="false">
      <ellipse cx={round(x0 + (frontWidth + sideDepth) / 2)} cy={base - 2} rx={round((frontWidth + sideDepth) / 2 + 1)} ry={3} fill={LINE} opacity={0.12} />
      <path d={`M${x0} ${y0} L${x0 + sideDepth} ${y0 - skew} L${x0 + frontWidth + sideDepth} ${y0 - skew} L${x0 + frontWidth} ${y0} Z`} fill={TOP} />
      <path d={`M${sx} ${y0} L${sx + sideDepth} ${y0 - skew} L${sx + sideDepth} ${base - skew} L${sx} ${base} Z`} fill={SIDE} />
      <path
        d={`M${round(gx0)} ${round(onSide(gx0, y0 + inset + 1))} L${round(gx1)} ${round(onSide(gx1, y0 + inset + 1))} L${round(gx1)} ${round(onSide(gx1, base - inset - 1))} L${round(gx0)} ${round(onSide(gx0, base - inset - 1))} Z`}
        fill={GLASS}
        stroke={LINE}
        strokeWidth={0.5}
        strokeOpacity={0.35}
      />
      {parts}
      <rect x={x0} y={y0} width={frontWidth} height={height} fill={FACE} />
      {front}
      <circle cx={x0 + 2.6} cy={y0 + 2.6} r={0.9} fill={ACCENT} />
      <path
        d={`M${x0} ${y0} h${frontWidth} v${height} h-${frontWidth} Z M${x0} ${y0} L${x0 + sideDepth} ${y0 - skew} h${frontWidth} v${height} l-${sideDepth} ${skew} M${x0 + frontWidth} ${y0} l${sideDepth} -${skew}`}
        fill="none"
        stroke={LINE}
        strokeWidth={0.8}
        strokeLinejoin="round"
        opacity={0.55}
      />
    </svg>
  );
}

const MONITOR_SHAPES: Readonly<Record<MonitorFormat, readonly [number, number, number, number, number]>> = {
  plano: [15, 49, 6, 25, 0],
  curvo: [15, 49, 6, 25, 3.2],
  ultrawide_plano: [9, 55, 8, 26, 0],
  ultrawide_curvo: [9, 55, 8, 26, 4],
  superwide_curvo: [3, 61, 10, 25.5, 5],
};

export function MonitorArt({ format }: { format: MonitorFormat }) {
  const [x0, x1, y0, y1, curve] = MONITOR_SHAPES[format];
  const mid = (x0 + x1) / 2;
  return (
    <svg viewBox="0 0 64 40" aria-hidden="true" focusable="false">
      <rect x={mid - 1.6} y={y1 + curve - 1} width={3.2} height={33 - (y1 + curve) + 1} fill={SIDE} />
      <rect x={mid - 8} y={33} width={16} height={2.4} rx={1.2} fill={SIDE} />
      <path
        d={`M${x0} ${y0} Q${mid} ${y0 + curve} ${x1} ${y0} L${x1} ${y1} Q${mid} ${y1 + curve} ${x0} ${y1} Z`}
        fill={SCREEN}
        stroke={LINE}
        strokeWidth={0.9}
        strokeOpacity={0.5}
      />
      <path
        d={`M${x0 + 2} ${round(y1 - 3 + curve * 0.9)} Q${mid} ${y1 - 6 + curve} ${x1 - 2} ${round(y1 - 3 + curve * 0.9)}`}
        fill="none"
        stroke={ACCENT}
        strokeWidth={1}
        opacity={0.55}
      />
    </svg>
  );
}

type DeskShape = "reta" | "gaveteiro" | "dois_gaveteiros" | "l";

const DESK_SHAPES: Readonly<Record<DeskModelId, readonly [DeskShape, number]>> = {
  desk_120: ["reta", 30],
  desk_140: ["reta", 36],
  desk_160: ["reta", 42],
  desk_120_drawers: ["gaveteiro", 32],
  desk_160_drawers: ["dois_gaveteiros", 42],
  desk_l: ["l", 36],
};

export function DeskArt({ model }: { model: DeskModelId }) {
  const [shape, width] = DESK_SHAPES[model];
  const depth = 9;
  const rise = 5;
  const x0 = Math.round((64 - width - depth) / 2);
  const y = 15;
  const thickness = 2.6;
  const legHeight = 18;
  const top =
    shape === "l" ? (
      <>
        <rect x={x0 + 2.2 * depth} y={y - 2.2 * rise + thickness} width={1.8} height={legHeight} fill={SIDE} />
        <path
          d={`M${x0} ${y} L${x0 + 2.2 * depth} ${y - 2.2 * rise} L${x0 + 2.2 * depth + 9} ${y - 2.2 * rise} L${x0 + 9 + depth} ${y - rise} L${x0 + width + depth} ${y - rise} L${x0 + width} ${y} Z`}
          fill={TOP}
          stroke={LINE}
          strokeWidth={0.6}
          strokeOpacity={0.4}
        />
      </>
    ) : (
      <path
        d={`M${x0} ${y} L${x0 + depth} ${y - rise} L${x0 + width + depth} ${y - rise} L${x0 + width} ${y} Z`}
        fill={TOP}
        stroke={LINE}
        strokeWidth={0.6}
        strokeOpacity={0.4}
      />
    );
  const drawerWidth = 11;
  const drawerX = x0 + width - drawerWidth - 0.5;
  // Com dois gaveteiros não há pernas: um gaveteiro de cinco gavetas, de puxador cavado, em cada ponta.
  const twin = shape === "dois_gaveteiros";
  const drawerUnit = (x: number, count: number, cut: boolean) => (
    <Fragment key={x}>
      <path
        d={`M${x + drawerWidth} ${y + thickness} l${depth * 0.55} -${rise * 0.55} v${legHeight} l-${depth * 0.55} ${rise * 0.55} Z`}
        fill={SIDE}
      />
      <rect x={x} y={y + thickness} width={drawerWidth} height={legHeight} fill={FACE} stroke={LINE} strokeWidth={0.6} strokeOpacity={0.45} />
      {Array.from({ length: count - 1 }, (_, index) => index + 1).map((index) => (
        <path key={index} d={`M${x} ${round(y + thickness + (legHeight * index) / count)}h${drawerWidth}`} stroke={LINE} strokeWidth={0.6} opacity={0.45} />
      ))}
      {Array.from({ length: count }, (_, index) => index).map((index) => (
        <path
          key={`handle-${index}`}
          d={
            cut
              ? `M${x + drawerWidth / 2 - 2} ${round(y + thickness + (legHeight * index) / count + 0.5)}q2 1.6 4 0`
              : `M${x + drawerWidth / 2 - 2} ${round(y + thickness + (legHeight * index) / count + 3)}h4`
          }
          fill="none"
          stroke={ACCENT}
          strokeWidth={cut ? 0.8 : 1}
          strokeLinecap="round"
        />
      ))}
    </Fragment>
  );
  return (
    <svg viewBox="0 0 64 40" aria-hidden="true" focusable="false">
      {!twin && <rect x={x0 + width + depth - 3} y={y - rise + thickness} width={1.8} height={legHeight} fill={SIDE} />}
      {shape !== "l" && !twin && <rect x={x0 + depth} y={y - rise + thickness} width={1.8} height={legHeight} fill={SIDE} />}
      {/* Os gaveteiros ficam sob o tampo: desenhados antes dele, a lateral não passa por cima da borda da frente. */}
      {shape === "gaveteiro" && drawerUnit(drawerX, 3, false)}
      {twin && [x0 + 0.5, drawerX].map((x) => drawerUnit(x, 5, true))}
      {top}
      <rect x={x0} y={y} width={width} height={thickness} fill={FACE} stroke={LINE} strokeWidth={0.6} strokeOpacity={0.4} />
      <path d={`M${x0 + width} ${y} l${depth} -${rise} v${thickness} l-${depth} ${rise} Z`} fill={SIDE} />
      {!twin && (
        <rect x={x0 + 1} y={y + thickness} width={2.2} height={legHeight} fill={FACE} stroke={LINE} strokeWidth={0.5} strokeOpacity={0.4} />
      )}
      {(shape === "reta" || shape === "l") && (
        <rect x={x0 + width - 3.2} y={y + thickness} width={2.2} height={legHeight} fill={FACE} stroke={LINE} strokeWidth={0.5} strokeOpacity={0.4} />
      )}
    </svg>
  );
}

export function ChairArt({ type }: { type: ChairType }) {
  return (
    <svg viewBox="0 0 48 54" aria-hidden="true" focusable="false">
      {type === "gamer" ? (
        <>
          <path d="M14.5 5 Q24 1.5 33.5 5 L35 12.5 L31.5 16 L32.5 28.5 Q24 30.5 15.5 28.5 L16.5 16 L13 12.5 Z" fill={FACE} stroke={LINE} strokeWidth={0.8} strokeOpacity={0.5} />
          <path d="M21.5 5.2 h5 v22.8 h-5z" fill={ACCENT} opacity={0.75} />
          <rect x={18.5} y={6.5} width={11} height={4.5} rx={2.2} fill={TOP} stroke={LINE} strokeWidth={0.6} strokeOpacity={0.4} />
        </>
      ) : (
        <>
          <path d="M21 1.5h6v3.5h-6z" fill={FACE} stroke={LINE} strokeWidth={0.7} strokeOpacity={0.5} />
          <path d="M24 5v2.5" stroke={LINE} strokeWidth={1.2} />
          <path d="M16 8 Q24 5.5 32 8 L31 27.5 Q24 29.5 17 27.5 Z" fill={GLASS} stroke={LINE} strokeWidth={1} strokeOpacity={0.7} />
          {[11, 13.6, 16.2, 18.8, 21.4, 24].map((lineY) => (
            <path key={lineY} d={`M17 ${lineY} Q24 ${round(lineY - 1.4)} 31 ${lineY}`} fill="none" stroke={LINE} strokeWidth={0.5} opacity={0.45} />
          ))}
          <path d="M18 22 Q24 19.5 30 22" fill="none" stroke={ACCENT} strokeWidth={1.4} />
        </>
      )}
      <path d="M11 24.5h4.5v8M37 24.5h-4.5v8" fill="none" stroke={SIDE} strokeWidth={2.4} strokeLinecap="round" />
      <path d="M13 31 Q24 28.5 35 31 L36 35.5 Q24 38 12 35.5 Z" fill={TOP} stroke={LINE} strokeWidth={0.8} strokeOpacity={0.5} />
      <path d="M24 41v-5" stroke={LINE} strokeWidth={2.2} />
      <path d="M11 47.5 24 42l13 5.5M24 42v6.5M16 50.5 24 43.5l8 7" fill="none" stroke={LINE} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
      <g fill={LINE}>
        <circle cx={11} cy={48.5} r={1.5} />
        <circle cx={37} cy={48.5} r={1.5} />
        <circle cx={24} cy={50} r={1.5} />
        <circle cx={16} cy={51.5} r={1.5} />
        <circle cx={32} cy={51.5} r={1.5} />
      </g>
    </svg>
  );
}

/** Largura do desenho de cada formato de teclado. */
const KEYBOARD_WIDTHS: Readonly<Record<KeyboardFormat, number>> = {
  full: 58,
  "96": 52,
  tkl: 48,
  "75": 40,
  "65": 37,
  "60": 34,
};

/** Os blocos de teclas (principal, setas, numérico), em unidades do desenho. */
const KEYBOARD_CLUSTERS: Readonly<Partial<Record<KeyboardFormat, readonly (readonly [number, number])[]>>> = {
  full: [[0, 37], [39, 47], [49, 58]],
  "96": [[0, 40], [41.5, 52]],
  tkl: [[0, 37], [39, 48]],
};

export function KeyboardArt({ format }: { format: KeyboardFormat }) {
  const width = KEYBOARD_WIDTHS[format];
  const x0 = (64 - width) / 2;
  const y0 = 7;
  const clusters = KEYBOARD_CLUSTERS[format] ?? [[0, width] as const];
  const keys: ReactNode[] = [];
  for (const [start, end] of clusters) {
    for (let row = 0; row < 4; row += 1) {
      const rowY = round(y0 + 2.2 + row * 3.1);
      const left = x0 + start + 1.8;
      const right = x0 + Math.min(end, width) - 1.8;
      if (row === 3 && start === 0) {
        const span = right - left;
        keys.push(
          <rect key={`${start}-space-a`} x={round(left)} y={rowY} width={round(span * 0.26)} height={2.1} rx={0.6} fill={LINE} opacity={0.42} />,
          <rect key={`${start}-space`} x={round(left + span * 0.29)} y={rowY} width={round(span * 0.42)} height={2.1} rx={0.6} fill={LINE} opacity={0.6} />,
          <rect key={`${start}-space-b`} x={round(left + span * 0.74)} y={rowY} width={round(span * 0.26)} height={2.1} rx={0.6} fill={LINE} opacity={0.42} />,
        );
        continue;
      }
      for (let x = left; x + 2.2 <= right + 0.01; x += 2.9) {
        keys.push(<rect key={`${start}-${row}-${round(x)}`} x={round(x)} y={rowY} width={2.3} height={2.1} rx={0.5} fill={LINE} opacity={0.42} />);
      }
    }
  }
  return (
    <svg viewBox="0 0 64 28" aria-hidden="true" focusable="false">
      <rect x={x0} y={y0} width={width} height={15} rx={2.4} fill={FACE} stroke={LINE} strokeWidth={0.8} strokeOpacity={0.5} />
      {keys}
    </svg>
  );
}

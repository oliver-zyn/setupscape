import type { Vec3 } from "@/lib/scene/anchors";

/*
 * As vistas fixas da câmera, só os dados (sem o three.js): a casca do editor e
 * a do `/s` importam daqui (a barra da câmera, os atalhos, a vista inicial),
 * para o three não entrar no JavaScript inicial. A conta das vistas fica em
 * `camera.ts`, que reexporta tudo isto para o código da cena.
 */

export type CameraViewId = "frontal" | "tres_quartos";

export interface CameraView {
  /** A vista fixa, ou a do "Ver por dentro" (`interior-camera.ts`). */
  id: CameraViewId | "interior";
  /** Texto do botão que escolhe a vista. */
  label: string;
  /** Complemento lido só pelo leitor de tela, quando o rótulo é abreviado. */
  spokenHint?: string;
  position: Vec3;
  target: Vec3;
  /** Campo de visão vertical em telas largas, em graus. */
  fov: number;
  /** Campo de visão horizontal que a vista precisa mostrar, em graus. */
  minHorizontalFov: number;
  /**
   * A peça que a vista mostra de perto (o gabinete no "Ver por dentro"): os
   * três semieixos da caixa dela, centrada no `target`. O plano de corte da
   * frente vai até logo antes dela, para nada entre a câmera e a peça tapar.
   */
  subject?: readonly [Vec3, Vec3, Vec3];
}

/**
 * As duas vistas fixas. A frontal olha reto para a parede de fundo, alta o
 * bastante para ver a tela do monitor por cima do encosto da cadeira (1,25 m)
 * e com o pôster inteiro no quadro; fica 6 cm à esquerda do centro da mesa
 * para equilibrar a planta, no chão à esquerda. A 3/4 vem da frente e da
 * direita, os lados abertos do quarto.
 */
export const CAMERA_VIEWS: Readonly<Record<CameraViewId, CameraView & { id: CameraViewId }>> = {
  frontal: {
    id: "frontal",
    label: "Frente",
    position: [-0.06, 2.15, 3.3],
    target: [-0.06, 0.95, -0.05],
    fov: 42,
    minHorizontalFov: 31,
  },
  tres_quartos: {
    id: "tres_quartos",
    label: "3/4",
    spokenHint: "três quartos",
    position: [2.1, 1.8, 2.75],
    target: [-0.08, 0.74, 0.12],
    fov: 40,
    minHorizontalFov: 34,
  },
};

/** Ordem dos botões de troca. */
export const CAMERA_VIEW_IDS: readonly CameraViewId[] = ["frontal", "tres_quartos"];

export const DEFAULT_CAMERA_VIEW: CameraViewId = "tres_quartos";

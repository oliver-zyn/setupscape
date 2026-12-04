"use client";

import { ContactShadows } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { DESK } from "@/lib/scene/anchors";
import { deskShadowScale, FLOOR_SHADOW_POSITION, FLOOR_SHADOW_SCALE } from "./contact-shadows";

const SHADOW_COLOR = "#1b1824";
/** Acima do tapete de mesa (3 mm), para as peças sobre ele também marcarem. */
const DESK_SHADOW_LIFT = 0.004;
/**
 * Depois da luz (-1) e antes das sombras de contato (0). Negativa: prioridade
 * positiva tomaria o desenho do R3F.
 */
const CLEAR_FRAME_PRIORITY = -0.5;

interface ContactShadowLayerProps {
  /** Largura (X) do tampo, em metros. */
  deskWidth: number;
  /** Profundidade (Z) do tampo, em metros. */
  deskDepth: number;
}

/**
 * Sombras de contato suaves: no chão (mesa, cadeira, planta, gabinete) e no
 * tampo (monitor, teclado, mouse, extras). Cada uma desenha a profundidade do
 * que está logo acima dela e borra, em todo quadro desenhado (com
 * `frameloop="demand"`, quando algo pede quadro: peça nova, troca de vista ou
 * de luz, cada passo das animações).
 */
export function ContactShadowLayer({ deskWidth, deskDepth }: ContactShadowLayerProps) {
  // O compositor de pós-processamento deixa o renderer sem limpar sozinho, e
  // o ContactShadows não limpa o próprio alvo: sem isto, a sombra se somaria
  // a cada quadro e uma peça removida deixaria a sombra para trás.
  useFrame(({ gl }) => {
    gl.autoClear = true;
  }, CLEAR_FRAME_PRIORITY);

  return (
    <>
      <ContactShadows
        position={FLOOR_SHADOW_POSITION}
        scale={FLOOR_SHADOW_SCALE}
        resolution={512}
        far={1}
        blur={2.4}
        opacity={0.55}
        color={SHADOW_COLOR}
      />
      <ContactShadows
        position={[0, DESK.topHeight + DESK_SHADOW_LIFT, 0]}
        scale={deskShadowScale(deskWidth, deskDepth)}
        resolution={256}
        far={0.35}
        blur={1.6}
        opacity={0.5}
        color={SHADOW_COLOR}
      />
    </>
  );
}

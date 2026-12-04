"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type { Vec3 } from "@/lib/scene/anchors";
import { DESK_TOP_Y, type TopRect } from "@/lib/scene/desks";
import type { ContactShadowResolution } from "@/lib/scene/quality";
import { sceneSignature } from "@/lib/scene/scene-signature";
import { ContactShadow, renderContactShadows } from "./contact-shadow";

/** Do chão: da parede da esquerda até a planta, da parede de fundo até a cadeira. */
const FLOOR_SHADOW_POSITION: Vec3 = [0.15, 0.002, 0.61];
const FLOOR_SHADOW_SCALE = [2.6, 1.8] as const;
const SHADOW_COLOR = "#1b1824";
/** Acima do tapete de mesa (3 mm), para as peças sobre ele também marcarem. */
const DESK_SHADOW_LIFT = 0.004;
/**
 * Depois da luz (-1), que põe as luzes de brilho no lugar, e antes do
 * desenho. Negativa: prioridade positiva tomaria o desenho do R3F.
 */
const SHADOW_FRAME_PRIORITY = -0.5;
const NO_SHADOWS: readonly ContactShadow[] = [];

interface ContactShadowLayerProps {
  /** Resolução das sombras de contato; nulo desliga. */
  contactShadows: ContactShadowResolution | null;
  /** Lado do mapa de sombra da luz principal; 0 quando não há sombra. */
  shadowMapSize: number;
  /** Tampo principal da mesa, no sistema do site: a sombra do tampo cobre só ele. */
  deskTop: TopRect;
}

/**
 * Sombras de contato suaves, no chão (mesa, cadeira, planta, gabinete) e no
 * tampo (monitor, teclado, mouse, extras), e o momento de desenhar de novo
 * as sombras: elas e o mapa de sombra da luz principal só mudam quando a
 * cena muda (peça que entra, sai, se mexe ou termina de carregar), não com a
 * câmera nem com a luz. A cada quadro, compara a assinatura da cena com a do
 * último desenho; se mudou, desenha as sombras, pede o mapa de sombra e mais
 * um quadro, que confere se a cena parou (uma animação mexe na peça depois
 * desta conferência).
 */
export function ContactShadowLayer({
  contactShadows,
  shadowMapSize,
  deskTop,
}: ContactShadowLayerProps) {
  const get = useThree((state) => state.get);
  const invalidate = useThree((state) => state.invalidate);
  const shadows = useContactShadows(contactShadows, deskTop);
  const drawnSignature = useRef<number | null>(null);

  useEffect(() => {
    const { shadowMap } = get().gl;
    shadowMap.autoUpdate = false;
    return () => {
      shadowMap.autoUpdate = true;
    };
  }, [get]);

  // Sombras novas ou outro mapa de sombra: desenha tudo de novo.
  useEffect(() => {
    drawnSignature.current = null;
    invalidate();
  }, [shadows, shadowMapSize, invalidate]);

  // Contexto WebGL recuperado: os alvos voltam vazios, desenha tudo de novo.
  useEffect(() => {
    const canvas = get().gl.domElement;
    const redraw = () => {
      drawnSignature.current = null;
      invalidate();
    };
    canvas.addEventListener("webglcontextrestored", redraw);
    return () => canvas.removeEventListener("webglcontextrestored", redraw);
  }, [get, invalidate]);

  useFrame(({ gl, scene }) => {
    const signature = sceneSignature(scene);
    if (signature === drawnSignature.current) {
      return;
    }
    drawnSignature.current = signature;
    renderContactShadows(gl, scene, shadows);
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, SHADOW_FRAME_PRIORITY);

  return shadows.map((shadow) => <primitive key={shadow.object.uuid} object={shadow.object} />);
}

/**
 * As duas sombras de contato na resolução dada, recriadas só quando a
 * resolução ou o tampo mudam. As antigas são liberadas: trocar de qualidade
 * ou de mesa várias vezes não deixa alvos de desenho para trás na GPU.
 */
function useContactShadows(
  resolution: ContactShadowResolution | null,
  { minX, maxX, minZ, maxZ }: TopRect,
): readonly ContactShadow[] {
  const floorResolution = resolution?.floor ?? 0;
  const deskResolution = resolution?.desk ?? 0;
  const shadows = useMemo(() => {
    if (floorResolution === 0 || deskResolution === 0) {
      return NO_SHADOWS;
    }
    return [
      new ContactShadow({
        position: FLOOR_SHADOW_POSITION,
        scale: FLOOR_SHADOW_SCALE,
        resolution: floorResolution,
        far: 1,
        blur: 2.4,
        opacity: 0.55,
        color: SHADOW_COLOR,
      }),
      new ContactShadow({
        position: [(minX + maxX) / 2, DESK_TOP_Y + DESK_SHADOW_LIFT, (minZ + maxZ) / 2],
        scale: [maxX - minX, maxZ - minZ],
        resolution: deskResolution,
        far: 0.35,
        blur: 1.6,
        opacity: 0.5,
        color: SHADOW_COLOR,
      }),
    ];
  }, [floorResolution, deskResolution, minX, maxX, minZ, maxZ]);

  useEffect(
    () => () => {
      for (const shadow of shadows) shadow.dispose();
    },
    [shadows],
  );
  return shadows;
}

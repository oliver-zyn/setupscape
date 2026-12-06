"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Points,
  ShaderMaterial,
  type IUniform,
} from "three";
import { starField, TWINKLE, twinkleTime } from "@/lib/scene/stars";
import { useMediaQuery } from "./marker-hooks";
import { REDUCED_MOTION_QUERY } from "./motion";

/** Quadros por segundo da cintilação: devagar, sem pedir 60 quadros à cena. */
const TWINKLE_FRAME_MS = 1000 / 12;
/** Tamanho dos pontos, em pixels, a 1 m da câmera (encolhem com a distância). */
const POINT_SCALE = 8;
/** Teto do tamanho de um ponto, em pixels: com a câmera colada na parede, nada de bolas. */
export const MAX_POINT_SIZE = 24;

/** Um número no formato de ponto flutuante do GLSL (`8` vira `8.0`). */
function glslFloat(value: number): string {
  return Number.isInteger(value) ? value.toFixed(1) : String(value);
}

/** A cintilação de `TWINKLE` (`src/lib/scene/stars.ts`), por ponto, na placa. */
const VERTEX_SHADER = /* glsl */ `
  attribute float size;
  attribute float phase;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vTwinkle;
  void main() {
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewPosition;
    float speed = ${glslFloat(TWINKLE.speed)} + phase * ${glslFloat(TWINKLE.speedByPhase)};
    vTwinkle = ${glslFloat(TWINKLE.base)} + ${glslFloat(TWINKLE.depth)} * sin(uTime * speed + phase * 6.2831853);
    float pointSize = size * uPixelRatio * ${glslFloat(POINT_SCALE)} / max(-viewPosition.z, 0.1);
    gl_PointSize = min(pointSize, ${glslFloat(MAX_POINT_SIZE)});
  }
`;

/** Um ponto redondo de borda macia, que só soma luz. */
const FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  varying float vTwinkle;
  void main() {
    float glow = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(uColor * glow * vTwinkle, 1.0);
  }
`;

interface StarUniforms {
  [name: string]: IUniform;
  uTime: IUniform<number>;
  uPixelRatio: IUniform<number>;
  uColor: IUniform<Color>;
}

export interface StarPoints {
  points: Points<BufferGeometry, ShaderMaterial>;
  uniforms: StarUniforms;
}

/**
 * As estrelas num `THREE.Points` só (os pontos de `starField`), num shader
 * aditivo que não escreve profundidade: não é luz nem projeta sombra.
 */
export function createStarPoints(color: string, pixelRatio = 1): StarPoints {
  const { positions, sizes, phases } = starField();
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("size", new BufferAttribute(sizes, 1));
  geometry.setAttribute("phase", new BufferAttribute(phases, 1));
  const uniforms: StarUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: pixelRatio },
    uColor: { value: new Color(color) },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  const points = new Points(geometry, material);
  points.name = "estrelas_do_projetor";
  points.castShadow = false;
  points.receiveShadow = false;
  points.frustumCulled = false;
  return { points, uniforms };
}

interface SceneStarsProps {
  /** Cor das estrelas (`starColor`). */
  color: string;
}

/**
 * As estrelas do projetor no alto das paredes. Cintilam devagar (a cena,
 * que só desenha quando pedem, ganha 12 quadros por segundo enquanto elas
 * estão acesas); com `prefers-reduced-motion`, ficam paradas e sem relógio,
 * acompanhando a preferência se ela mudar com a cena aberta. Geometria e
 * material saem da memória da placa quando elas apagam.
 */
export function SceneStars({ color }: SceneStarsProps) {
  const invalidate = useThree((state) => state.invalidate);
  const pixelRatio = useThree((state) => state.viewport.dpr);
  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY);
  const stars = useMemo(() => createStarPoints(color), [color]);
  const { points } = stars;

  useEffect(
    () => () => {
      points.geometry.dispose();
      points.material.dispose();
    },
    [points],
  );

  useEffect(() => {
    setStarUniform(stars, "uPixelRatio", pixelRatio);
    invalidate();
  }, [stars, pixelRatio, invalidate]);

  useEffect(() => {
    if (reducedMotion) {
      // Um quadro só, com as estrelas paradas, e nenhum relógio.
      invalidate();
      return;
    }
    const timer = window.setInterval(() => invalidate(), TWINKLE_FRAME_MS);
    return () => window.clearInterval(timer);
  }, [reducedMotion, invalidate]);

  useFrame(({ clock }) => {
    setStarUniform(stars, "uTime", twinkleTime(clock.elapsedTime, reducedMotion));
  });

  return <primitive object={points} />;
}

/** Muda um uniforme numérico do shader das estrelas (o tempo da cintilação, a densidade de pixels). */
function setStarUniform({ uniforms }: StarPoints, name: "uTime" | "uPixelRatio", value: number): void {
  uniforms[name].value = value;
}

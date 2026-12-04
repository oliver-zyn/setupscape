"use client";

import { Environment, Lightformer } from "@react-three/drei";
import { memo } from "react";

const QUARTER_TURN = Math.PI / 2;
/** Mapa pequeno: só dá reflexos suaves, sem detalhe. */
const RESOLUTION = 64;
/**
 * Fundo cinza do mapa: todo material ganha um pouco de reflexo e de luz
 * difusa de todos os lados. O tom neutro do canvas tira do preto um degrau
 * pensado para esse reflexo; sem ele, parede e cadeira escuras viravam preto.
 */
const BASE_ARGS: [string] = ["#c8ccd4"];

/**
 * Reflexos da cena feitos na hora, sem HDRI nem preset (que baixariam da
 * internet): um fundo cinza, um teto suave, a janela fria à esquerda e um
 * painel morno pela frente, desenhados uma vez num mapa pequeno. A força vem
 * do estado da luz (`scene.environmentIntensity`). Memorizado: o Environment
 * redesenha o mapa sempre que os filhos mudam.
 */
export const ProceduralEnvironment = memo(function ProceduralEnvironment() {
  return (
    <Environment frames={1} resolution={RESOLUTION}>
      <color attach="background" args={BASE_ARGS} />
      <Lightformer
        form="rect"
        intensity={0.5}
        color="#ffffff"
        position={[0, 5, 0]}
        rotation-x={QUARTER_TURN}
        scale={[8, 8, 1]}
      />
      <Lightformer
        form="rect"
        intensity={2}
        color="#dbe8ff"
        position={[-5, 1.6, 0.6]}
        rotation-y={QUARTER_TURN}
        scale={[3, 2, 1]}
      />
      <Lightformer
        form="rect"
        intensity={1}
        color="#ffe4c4"
        position={[2.5, 2, 5]}
        target={[0, 1, 0]}
        scale={[5, 2.5, 1]}
      />
    </Environment>
  );
});

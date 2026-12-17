"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import type {
  Color,
  DirectionalLight,
  HemisphereLight,
  PointLight,
  Scene as ThreeScene,
  SpotLight,
} from "three";
import type { Vec3 } from "@/lib/scene/anchors";
import {
  createGlowSyncState,
  DEFAULT_LIGHTING_MODE,
  LIGHTING_PRESETS,
  lightingTransitionProgress,
  mixPresets,
  sceneLightingPreset,
  spotHandover,
  syncGlowMaterials,
  type GlowLightKind,
  type GlowSyncState,
  type LightingMode,
  type LightingPreset,
  type LightSetting,
  type PcRgbLight,
  type RoomLight,
} from "@/lib/scene/lighting";
import type { InteriorFillAim } from "./interior-light";
import { prefersReducedMotion } from "./motion";
import { ProceduralEnvironment } from "./ProceduralEnvironment";
import { RoomGlow, type RoomGlowDecal } from "./room-glow";

/**
 * Sol pela frente, à direita e acima. Menos alto que antes (cerca de 43° em
 * vez de 55°): bate quase igual no chão e na parede de fundo, e o chão perto
 * da câmera não estoura ao lado da parede escura.
 */
const KEY_POSITION: Vec3 = [1, 2.9, 3];
/**
 * Preenchimento quase horizontal pela frente e pela direita, sem sombra:
 * clareia as duas paredes e o lado das peças virado para a câmera (o encosto
 * da cadeira) quase sem somar luz no chão.
 */
const FILL_POSITION: Vec3 = [1.2, 0.15, 3];
/**
 * Recorte pela esquerda e por trás, baixo, sem sombra: desenha a quina e o
 * topo da cadeira contra a parede. Não alcança as paredes, viradas para +X e +Z.
 */
const RIM_POSITION: Vec3 = [-3, 0.8, -1.5];
/** Metade do lado da área com sombra: mesa, cadeira e extras do chão. */
const SHADOW_EXTENT = 1.8;

const GLOW_LIGHT_KINDS = ["screen", "rgb", "led"] as const satisfies readonly GlowLightKind[];
/**
 * De onde sai a luz de brilho, a partir do centro das malhas que acendem: na
 * frente da tela, na frente do gabinete e logo abaixo da lâmpada.
 */
const GLOW_OFFSETS: Readonly<Record<GlowLightKind, Vec3>> = {
  screen: [0, 0, 0.22],
  rgb: [0, 0.05, 0.2],
  led: [0, -0.08, 0.03],
};
/** Alcance das luzes de brilho: só a mesa e a parede perto delas. */
const GLOW_DISTANCE = 2.5;
/**
 * O spot da barra de luz do monitor: alcance curto (da face ao tampo são
 * ~0,6 m), meia abertura de ~34° e borda toda em degradê, para a poça no
 * tampo não ter contorno.
 */
const BAR_LIGHT = { distance: 1.2, angle: 0.6, penumbra: 1 } as const;
/**
 * O mesmo spot como preenchimento do "Ver por dentro": abertura que cobre o
 * gabinete inteiro de perto, borda em degradê e alcance até um pouco depois
 * dele (`reach` vezes a distância até o centro), para a parede atrás quase
 * não acender.
 */
const INTERIOR_FILL_LIGHT = { reach: 2.2, angle: 0.65, penumbra: 0.9 } as const;
/** Antes dos outros quadros, junto da câmera: a luz já está certa no desenho. */
const LIGHTING_FRAME_PRIORITY = -1;
/** Cor inicial do fundo; o quadro põe a do estado de luz antes de desenhar. */
const BACKGROUND_ARGS: [string] = [LIGHTING_PRESETS[DEFAULT_LIGHTING_MODE].background];

interface Transition {
  from: LightingPreset;
  /** Hora do primeiro quadro da troca; nula até ele ser desenhado. */
  startedAt: number | null;
}

/** A barra de luz do monitor desenhada: a cor dela, de onde sai e para onde aponta o spot e a poça no tampo. */
export interface LightBarLight {
  color: string;
  source: Vec3;
  target: Vec3;
  pool: readonly RoomGlowDecal[];
}

interface SceneLightingProps {
  mode: LightingMode;
  /** Luz colorida do quarto (`ambiente` da cena); ausente, a luz de sempre. */
  roomLight?: RoomLight;
  /** Lado do mapa de sombra da luz principal; 0 desliga a sombra (qualidade baixa). */
  shadowMapSize: number;
  /** Decalques de brilho da luz do quarto e das fitas (a Baixa fica só com a tinta das luzes). */
  glowDecals: boolean;
  /**
   * Fitas de LED acesas: a cor delas e os decalques que acendem. Ausente, a
   * luz de sempre (a lente da fita não existe na cena).
   */
  ledStrips?: { color: string; decals: readonly RoomGlowDecal[] };
  /**
   * RGB do gabinete na cor escolhida (`config.rgb`) e se a qualidade desenha o
   * brilho dele. Ausente, o azul padrão de sempre.
   */
  pcRgb?: PcRgbLight;
  /**
   * Painel hexagonal desenhado: a cor dele e o halo na parede. Ausente, a
   * luz de sempre (as faces dele não existem na cena).
   */
  hexPanel?: { color: string; decals: readonly RoomGlowDecal[] };
  /**
   * Barra de luz no topo do monitor 1: a face acende na cor dela, o spot
   * ilumina o tampo (em toda qualidade) e a poça de luz reforça (só com os
   * decalques). Ausente, o spot fica apagado.
   */
  lightBar?: LightBarLight;
  /**
   * "Ver por dentro" aberto: de onde vem e para onde vai o preenchimento do
   * interior do gabinete. Enquanto ele acende (e até apagar, ao sair), o spot
   * da barra vira esse preenchimento. Ausente, o modo está fechado.
   */
  interiorFill?: InteriorFillAim;
  /**
   * Recebe o estado de luz posto em cada quadro (o bloom do compositor segue
   * a mesma mistura).
   */
  onApply?: (preset: LightingPreset) => void;
}

/**
 * Luz da cena: ambiente (céu e chão), principal com sombra, preenchimento,
 * reflexos procedurais e uma luz de brilho perto da tela, do RGB e da
 * luminária. A luz colorida do quarto tinge a hemisférica, o preenchimento e
 * o recorte e acende os decalques de brilho (sem luz nova); as fitas de LED
 * acendem a lente delas e os decalques próprios (sem luz nova), e o painel
 * hexagonal, as faces dele e o halo (sem luz nova); o RGB do
 * gabinete na cor escolhida pinta os anéis e a luz de brilho dele; a barra
 * de luz do monitor acende a face dela, a poça no tampo e o spot (a 4ª luz
 * do orçamento, sem sombra). No "Ver por dentro", o mesmo spot vira o
 * preenchimento do interior do gabinete pelo lado do vidro (sem luz nova),
 * com mais ambiente e reflexos. Na troca entre
 * dia e noite, de luz do quarto ou ao entrar e sair do "Ver por dentro",
 * mistura os dois estados em uma animação
 * curta, pedindo um quadro por vez; com menos movimento pedido pelo sistema,
 * troca direto. Os materiais `emissive_*` e os decalques seguem a mesma
 * mistura, e quem passa `onApply` recebe cada estado (o bloom). A luz
 * principal é refeita quando o tamanho do mapa de sombra muda: o R3F libera
 * o mapa antigo (o three.js não troca o tamanho de um mapa já criado).
 */
export function SceneLighting({
  mode,
  roomLight,
  shadowMapSize,
  glowDecals,
  ledStrips,
  pcRgb,
  hexPanel,
  lightBar,
  interiorFill,
  onApply,
}: SceneLightingProps) {
  const invalidate = useThree((state) => state.invalidate);
  const background = useRef<Color>(null);
  const ambient = useRef<HemisphereLight>(null);
  const key = useRef<DirectionalLight>(null);
  const fill = useRef<DirectionalLight>(null);
  const rim = useRef<DirectionalLight>(null);
  const glowScreen = useRef<PointLight>(null);
  const glowRgb = useRef<PointLight>(null);
  const glowLed = useRef<PointLight>(null);
  const spot = useRef<SpotLight>(null);
  /** O último preenchimento do "Ver por dentro": ao sair, ele apaga no mesmo lugar. */
  const fillAim = useRef<InteriorFillAim | null>(null);
  const applied = useRef<LightingPreset | null>(null);
  const transition = useRef<Transition | null>(null);
  const glowSync = useRef<GlowSyncState>(null);
  const roomColor = roomLight?.cor;
  const roomIntensity = roomLight?.intensidade;
  const stripColor = ledStrips?.color ?? null;
  const rgbColor = pcRgb?.color;
  const rgbGlow = pcRgb?.glow;
  const hexColor = hexPanel?.color ?? null;
  const barColor = lightBar?.color ?? null;
  const interiorOpen = interiorFill !== undefined;
  const target = useMemo(
    () =>
      sceneLightingPreset(
        mode,
        roomColor === undefined || roomIntensity === undefined
          ? undefined
          : { cor: roomColor, intensidade: roomIntensity },
        stripColor,
        rgbColor === undefined || rgbGlow === undefined ? null : { color: rgbColor, glow: rgbGlow },
        hexColor,
        barColor,
        interiorOpen,
      ),
    [mode, roomColor, roomIntensity, stripColor, rgbColor, rgbGlow, hexColor, barColor, interiorOpen],
  );
  const roomGlow = useRoomGlow(glowDecals);
  const stripGlow = useDecalGlow(glowDecals ? (ledStrips?.decals ?? NO_DECALS) : NO_DECALS, "brilho_das_fitas");
  const hexGlow = useDecalGlow(glowDecals ? (hexPanel?.decals ?? NO_DECALS) : NO_DECALS, "brilho_do_painel");
  const barGlow = useDecalGlow(glowDecals ? (lightBar?.pool ?? NO_DECALS) : NO_DECALS, "brilho_da_barra");

  useLayoutEffect(() => {
    const from = applied.current;
    transition.current = from && !prefersReducedMotion() ? { from, startedAt: null } : null;
    invalidate();
  }, [target, invalidate]);

  // O gabinete mudou de lugar com o "Ver por dentro" aberto: o preenchimento vai junto.
  useLayoutEffect(() => {
    if (interiorFill) {
      fillAim.current = interiorFill;
      invalidate();
    }
  }, [interiorFill, invalidate]);

  useFrame(({ scene }) => {
    let preset = target;
    const running = transition.current;
    if (running) {
      const now = performance.now();
      running.startedAt ??= now;
      const progress = lightingTransitionProgress(now - running.startedAt);
      preset = mixPresets(running.from, preset, progress);
      if (progress < 1) {
        invalidate();
      } else {
        transition.current = null;
      }
    }
    applied.current = preset;

    background.current?.set(preset.background);
    if (ambient.current) {
      ambient.current.color.set(preset.ambient.sky);
      ambient.current.groundColor.set(preset.ambient.ground);
      ambient.current.intensity = preset.ambient.intensity;
    }
    applyLight(key.current, preset.key);
    applyLight(fill.current, preset.fill);
    applyLight(rim.current, preset.rim);
    scene.environmentIntensity = preset.environmentIntensity;
    roomGlow?.apply(preset.roomGlow);
    stripGlow?.apply(preset.stripGlow);
    hexGlow?.apply(preset.hexGlow);
    barGlow?.apply(preset.barGlow);
    applySpot(spot.current, preset, lightBar, fillAim.current);
    onApply?.(preset);
    glowSync.current ??= createGlowSyncState();
    applyGlowLights(scene, preset, glowSync.current, {
      screen: glowScreen.current,
      rgb: glowRgb.current,
      led: glowLed.current,
    });
  }, LIGHTING_FRAME_PRIORITY);

  return (
    <>
      <color ref={background} attach="background" args={BACKGROUND_ARGS} />
      <hemisphereLight ref={ambient} />
      <directionalLight
        key={shadowMapSize}
        ref={key}
        position={KEY_POSITION}
        castShadow={shadowMapSize > 0}
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-camera-left={-SHADOW_EXTENT}
        shadow-camera-right={SHADOW_EXTENT}
        shadow-camera-top={SHADOW_EXTENT}
        shadow-camera-bottom={-SHADOW_EXTENT}
        shadow-camera-near={0.5}
        shadow-camera-far={9}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
        shadow-radius={5}
      />
      <directionalLight ref={fill} position={FILL_POSITION} />
      <directionalLight ref={rim} position={RIM_POSITION} />
      <pointLight ref={glowScreen} intensity={0} distance={GLOW_DISTANCE} />
      <pointLight ref={glowRgb} intensity={0} distance={GLOW_DISTANCE} />
      <pointLight ref={glowLed} intensity={0} distance={GLOW_DISTANCE} />
      <spotLight
        ref={spot}
        intensity={0}
        distance={BAR_LIGHT.distance}
        angle={BAR_LIGHT.angle}
        penumbra={BAR_LIGHT.penumbra}
      />
      {roomGlow && <primitive object={roomGlow.object} />}
      {stripGlow && <primitive object={stripGlow.object} />}
      {hexGlow && <primitive object={hexGlow.object} />}
      {barGlow && <primitive object={barGlow.object} />}
      <ProceduralEnvironment />
    </>
  );
}

/**
 * Os decalques de brilho da luz do quarto, quando a qualidade os desenha:
 * criados uma vez e liberados ao sair (trocar de qualidade não deixa textura
 * nem material para trás na GPU). Começam escondidos; o quadro da luz põe a
 * cor e a força.
 */
function useRoomGlow(enabled: boolean): RoomGlow | null {
  const invalidate = useThree((state) => state.invalidate);
  const roomGlow = useMemo(() => (enabled ? new RoomGlow() : null), [enabled]);
  useEffect(() => {
    invalidate();
    return () => roomGlow?.dispose();
  }, [roomGlow, invalidate]);
  return roomGlow;
}

const NO_DECALS: readonly RoomGlowDecal[] = [];

/**
 * Os decalques das fitas de LED ou do painel hexagonal (o grupo `name`),
 * quando a qualidade os desenha e há fita acesa ou painel: refeitos quando a
 * montagem muda o lugar deles (outro monitor, outra mesa) e liberados ao
 * sair. Começam escondidos; o quadro da luz põe a cor e a força.
 */
function useDecalGlow(decals: readonly RoomGlowDecal[], name: string): RoomGlow | null {
  const invalidate = useThree((state) => state.invalidate);
  const glow = useMemo(() => (decals.length > 0 ? new RoomGlow(decals, name) : null), [decals, name]);
  useEffect(() => {
    invalidate();
    return () => glow?.dispose();
  }, [glow, invalidate]);
  return glow;
}

function applyLight(light: DirectionalLight | null, setting: LightSetting) {
  if (light) {
    light.color.set(setting.color);
    light.intensity = setting.intensity;
  }
}

/**
 * O spot, a 4ª luz do orçamento: existe sempre, como as luzes de brilho
 * (trocar o número de luzes recompila os materiais). Fora do "Ver por
 * dentro", a luz da barra do monitor (sem barra, apagado); nele, o
 * preenchimento pelo vidro; na troca, passa de um para o outro no meio
 * (`spotHandover`). A barra não aparece no "Ver por dentro", e o
 * preenchimento só vale nele.
 */
function applySpot(
  light: SpotLight | null,
  preset: LightingPreset,
  bar: LightBarLight | undefined,
  interior: InteriorFillAim | null,
) {
  if (!light) {
    return;
  }
  const { fill, share } = spotHandover(preset.interiorView);
  if (interior && fill) {
    applyInteriorFill(light, preset.interiorFill, interior, share);
  } else {
    applyBarLight(light, preset.barLight, bar, share);
  }
}

/** Aponta o spot de `source` para `target`; o alvo não está na cena: a matriz dele é atualizada aqui. */
function aimSpot(light: SpotLight, source: Vec3, target: Vec3) {
  light.position.set(...source);
  light.target.position.set(...target);
  light.target.updateMatrixWorld();
}

/**
 * O spot como luz da barra: da face dela para o tampo, na cor e na força do
 * estado de luz, vezes a parte dela na troca do "Ver por dentro" (`share`).
 */
function applyBarLight(light: SpotLight, setting: LightSetting, bar: LightBarLight | undefined, share: number) {
  if (!bar) {
    light.intensity = 0;
    return;
  }
  aimSpot(light, bar.source, bar.target);
  light.distance = BAR_LIGHT.distance;
  light.angle = BAR_LIGHT.angle;
  light.penumbra = BAR_LIGHT.penumbra;
  light.color.set(setting.color);
  light.intensity = setting.intensity * share;
}

/**
 * O spot como preenchimento do "Ver por dentro": do lado do vidro para o
 * centro do gabinete. O estado de luz dá a irradiância no centro; a força
 * do spot sai dela pela distância (queda com o quadrado, como no three.js,
 * descontado o corte suave no alcance), vezes a parte dele na troca (`share`).
 */
function applyInteriorFill(light: SpotLight, setting: LightSetting, aim: InteriorFillAim, share: number) {
  aimSpot(light, aim.source, aim.target);
  const [sx, sy, sz] = aim.source;
  const [tx, ty, tz] = aim.target;
  const distance = Math.hypot(tx - sx, ty - sy, tz - sz);
  const cutoff = (1 - INTERIOR_FILL_LIGHT.reach ** -4) ** 2;
  light.distance = distance * INTERIOR_FILL_LIGHT.reach;
  light.angle = INTERIOR_FILL_LIGHT.angle;
  light.penumbra = INTERIOR_FILL_LIGHT.penumbra;
  light.color.set(setting.color);
  light.intensity = (setting.intensity * share * distance ** 2) / cutoff;
}

/**
 * Ajusta os materiais que acendem e põe cada luz de brilho perto deles. As
 * três luzes existem sempre (trocar o número de luzes recompila os
 * materiais); sem a peça que acende, a luz dela fica apagada.
 */
function applyGlowLights(
  scene: ThreeScene,
  preset: LightingPreset,
  state: GlowSyncState,
  lights: Readonly<Record<GlowLightKind, PointLight | null>>,
) {
  const centers = syncGlowMaterials(scene, preset, state);
  for (const kind of GLOW_LIGHT_KINDS) {
    const light = lights[kind];
    if (!light) {
      continue;
    }
    const center = centers[kind];
    if (!center) {
      light.intensity = 0;
      continue;
    }
    const [dx, dy, dz] = GLOW_OFFSETS[kind];
    light.position.set(center.x + dx, center.y + dy, center.z + dz);
    light.color.set(preset.glow[kind].color);
    light.intensity = preset.glow[kind].intensity;
  }
}

"use client";

import {
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { useMediaQuery } from "@/components/scene/marker-hooks";
import { useCameraHintShown, useLightingPreference, useQualityMotion } from "@/components/scene/useViewPreferences";
import { SharedSetupScene, type SharedSetupSceneData } from "@/components/share/SharedSetupScene";
import { CameraHint } from "@/components/shell/CameraHint";
import { HeaderSceneControls } from "@/components/shell/HeaderSceneControls";
import { LightingSetting, ViewSetting } from "@/components/shell/SceneSettings";
import { useCameraChoice } from "@/components/shell/useCameraChoice";
import { useChromeSizes, type ChromeElements } from "@/components/shell/useChromeSizes";
import { useShellShortcuts } from "@/components/shell/useShellShortcuts";
import { HeaderBar } from "@/components/ui/HeaderBar";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import type { LightingMode } from "@/lib/scene/lighting-mode";
import { sceneLighting } from "@/lib/scene/scene-light";
import { MEDIA } from "@/lib/ui/breakpoints";
import { readMotionTiming, type MotionTiming } from "@/lib/ui/motion-tokens";
import { stageInsets, type StageFrame } from "@/lib/ui/stage-insets";
import { useViewStore } from "@/store/view-store";
import { headingSize } from "./heading-size";
import { PartsLabel, PartsToggle, SETUP_PANEL_TITLE } from "./PartsToggle";
import styles from "./SetupPageShell.module.css";

interface SetupPageShellProps {
  /** Entrar ou a conta, renderizada no servidor. */
  account: ReactNode;
  /** Título do setup, ou "Setup compartilhado". */
  heading: string;
  /** Linha discreta no topo do palco (o aviso de expiração); vazia, some. */
  notice: ReactNode;
  /** As ações compactas ao lado do título. */
  actions: ReactNode;
  /** Ao lado do título do painel ("Copiar lista"). */
  panelTools: ReactNode;
  /** A lista de peças. */
  panel: ReactNode;
  /** Quantas peças a lista tem (`partsCount`); 0: sem botão, painel nem gaveta. */
  partsCount: number;
  scene: SharedSetupSceneData;
}

/**
 * A casca da página do setup, com o mesmo palco do editor: a cena ocupa a
 * janela inteira e a interface fica por cima, nas bordas. Em cima, o aviso
 * e o título grande, com as ações ao lado. Nada fica por cima da cena.
 *
 * O link abre com a cena na tela toda. No computador, vista e luz ficam no
 * cabeçalho, sempre à mostra, e o botão "Peças do setup" com a contagem,
 * logo depois do nome do site (ou `\`), mostra e esconde o painel à
 * esquerda, que começa fechado. No celular, o painel é uma gaveta inferior,
 * sempre recolhida no começo, com o mesmo rótulo na alça; vista e luz ficam
 * no fim dela, porque o cabeçalho de 390 px não tem lugar. Sem peças, não há
 * botão, painel nem gaveta: no celular, vista e luz ficam numa faixa no pé
 * do palco, do tamanho da gaveta recolhida. Painel e gaveta valem só nesta
 * visita.
 * A luz abre na do setup (`luz`), ou na preferência de quem olha se o setup
 * não diz. `V` e `L` alternam vista e luz em qualquer estado. A câmera
 * recentra o setup no espaço livre, medido do DOM, no mesmo passo do painel.
 * Arrastar na cena gira e a roda ou a pinça aproximam (a página não rola):
 * depois disso nenhuma vista fica marcada, e escolher uma volta para ela.
 */
export function SetupPageShell({
  account,
  heading,
  notice,
  actions,
  panelTools,
  panel,
  partsCount,
  scene,
}: SetupPageShellProps) {
  const drawerMode = useMediaQuery(MEDIA.drawer);
  const hasParts = partsCount > 0;
  // O link abre com a cena na tela toda: o painel começa fechado, e a escolha vale só nesta visita.
  const [panelsOpen, setPanelsOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const camera = useCameraChoice();
  const { markMoved } = camera;
  const hintShown = useCameraHintShown();
  const markHintSeen = useViewStore((state) => state.markCameraHintSeen);
  /** A pessoa girou ou aproximou: a dica some e nenhuma vista fica marcada. */
  const handleCameraMove = useCallback(() => {
    markHintSeen();
    markMoved();
  }, [markHintSeen, markMoved]);
  // Abre na luz do setup (ou na preferência, se o setup não diz); trocar vale só nesta visita.
  const preference = useLightingPreference();
  const [chosenLighting, setLighting] = useState<LightingMode | null>(null);
  const lighting = chosenLighting ?? sceneLighting(scene.scene, preference);
  // Na Baixa, nada anima: o painel, a gaveta e a câmera trocam direto.
  useQualityMotion();
  const [motion, setMotion] = useState<MotionTiming | null>(null);

  const panelId = useId();
  const contentId = useId();
  const panelTitleId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const handleRef = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);
  const band = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const panelTop = useRef<HTMLDivElement>(null);
  const panelContent = useRef<HTMLDivElement>(null);
  const noPanel = useRef<HTMLElement>(null);
  const elements = useMemo<ChromeElements>(
    () => ({
      header,
      notice: band,
      leftPanel: panelRef,
      rightPanel: noPanel,
      drawerBar: panelTop,
      drawer: panelRef,
    }),
    [],
  );

  const { sizes, framed } = useChromeSizes(elements, drawerMode);
  const insets = useMemo(
    () => stageInsets(sizes, { drawerMode, panelsOpen, drawerOpen }),
    [sizes, drawerMode, panelsOpen, drawerOpen],
  );
  const frame = useMemo<StageFrame>(() => ({ insets, motion }), [insets, motion]);

  /** O painel do computador. */
  function setPanels(open: boolean) {
    if (!open) {
      returnFocus(panelRef, toggleRef);
    }
    setMotion(panelMotion(open));
    setPanelsOpen(open);
  }

  /** A gaveta do celular: só nesta visita, sem cookie. Recolhida, o cabeçalho dela fica à mostra. */
  function setDrawer(open: boolean) {
    if (!open) {
      returnFocus(panelContent, handleRef);
    }
    setMotion(panelMotion(open));
    setDrawerOpen(open);
  }

  function toggle() {
    if (!hasParts) return;
    if (drawerMode) {
      setDrawer(!drawerOpen);
    } else {
      setPanels(!panelsOpen);
    }
  }

  const announcement = useShellShortcuts({
    onBackslash: toggle,
    view: camera.view,
    viewMoved: camera.selected === null,
    onViewChange: camera.choose,
    lighting,
    onLightingChange: setLighting,
  });

  const bandStyle = { "--band-height": `${sizes.notice}px` } as CSSProperties;

  return (
    <div
      className={styles.shell}
      style={bandStyle}
      data-panels={panelsOpen ? "abertos" : "escondidos"}
      data-drawer={drawerOpen ? "aberta" : "recolhida"}
    >
      <HeaderBar
        ref={header}
        className={styles.header}
        lead={
          hasParts && (
            <PartsToggle
              ref={toggleRef}
              count={partsCount}
              className={styles.headerToggle}
              expanded={panelsOpen}
              controls={panelId}
              onToggle={() => setPanels(!panelsOpen)}
            />
          )
        }
      >
        <HeaderSceneControls
          view={camera.selected}
          onViewChange={camera.choose}
          lighting={lighting}
          onLightingChange={setLighting}
        />
        <ThemeToggle />
        {account}
      </HeaderBar>
      <main className={styles.main}>
        <p role="status" className="visually-hidden">
          {announcement}
        </p>
        <div ref={band} className={styles.band}>
          <div className={styles.notice}>{notice}</div>
          <div className={styles.heading}>
            <h1 className={styles.title} data-tamanho={headingSize(heading)}>
              {heading}
            </h1>
            <div className={styles.actions}>{actions}</div>
          </div>
        </div>
        <SharedSetupScene
          {...scene}
          view={camera.view}
          viewRequest={camera.request}
          onCameraMove={handleCameraMove}
          frame={frame}
          framed={framed}
          lighting={lighting}
        />
        {hintShown && <CameraHint className={styles.hint} />}
        {hasParts ? (
          <aside ref={panelRef} id={panelId} aria-labelledby={panelTitleId} className={styles.panel}>
            <div ref={panelTop} className={styles.panelTop}>
              <button
                ref={handleRef}
                type="button"
                className={styles.handle}
                aria-expanded={drawerOpen}
                aria-controls={contentId}
                onClick={() => setDrawer(!drawerOpen)}
              >
                <span className={styles.grip} aria-hidden="true" />
                <span className={styles.handleLabel}>
                  <PartsLabel count={partsCount} />
                </span>
              </button>
              <div className={styles.panelHeader}>
                <h2 id={panelTitleId} className={styles.panelTitle}>
                  {SETUP_PANEL_TITLE}
                </h2>
                {panelTools}
              </div>
            </div>
            <div ref={panelContent} id={contentId} className={styles.panelContent}>
              <div className={styles.panelBody}>{panel}</div>
              {/* No computador, vista e luz moram no cabeçalho; no celular, aqui. */}
              <div className={`${styles.settings} ${styles.drawerSettings}`}>
                <ViewSetting legendClassName={styles.label} value={camera.selected} onChange={camera.choose} />
                <LightingSetting legendClassName={styles.label} value={lighting} onChange={setLighting} />
              </div>
            </div>
          </aside>
        ) : (
          // Sem peças, sem gaveta: no celular, vista e luz ficam aqui (no computador, só no cabeçalho).
          <div ref={panelTop} className={styles.sceneBar}>
            <ViewSetting legendClassName={styles.label} value={camera.selected} onChange={camera.choose} />
            <LightingSetting legendClassName={styles.label} value={lighting} onChange={setLighting} />
          </div>
        )}
      </main>
    </div>
  );
}

/**
 * Duração e curva da entrada (`--ease-out`) ou da saída (`--ease-in`) do
 * painel, lidas dos tokens: a câmera recentra no mesmo passo. Com menos
 * movimento, `null` (troca direta).
 */
function panelMotion(open: boolean): MotionTiming | null {
  return readMotionTiming(
    getComputedStyle(document.documentElement),
    "--dur-panel",
    open ? "--ease-out" : "--ease-in",
  );
}

/** O foco num trecho que vai sumir passa para o botão que o esconde. */
function returnFocus(
  hiding: RefObject<HTMLElement | null>,
  target: RefObject<HTMLButtonElement | null>,
) {
  const active = document.activeElement;
  if (active && hiding.current?.contains(active)) {
    target.current?.focus();
  }
}

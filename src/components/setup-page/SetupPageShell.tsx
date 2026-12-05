"use client";

import {
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { LightingSetting, QualitySetting, ViewSetting } from "@/components/panel/SceneSettings";
import { DEFAULT_CAMERA_VIEW, type CameraViewId } from "@/components/scene/camera";
import { useMediaQuery } from "@/components/scene/marker-hooks";
import { useQualityMotion } from "@/components/scene/useViewPreferences";
import { SharedSetupScene, type SharedSetupSceneData } from "@/components/share/SharedSetupScene";
import { HeaderSceneControls } from "@/components/shell/HeaderSceneControls";
import { PanelsToggle } from "@/components/shell/PanelsToggle";
import { useChromeSizes, type ChromeElements } from "@/components/shell/useChromeSizes";
import { useShellShortcuts } from "@/components/shell/useShellShortcuts";
import { HeaderBar } from "@/components/ui/HeaderBar";
import { SiteFooter } from "@/components/ui/SiteFooter";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { MEDIA } from "@/lib/ui/breakpoints";
import { readMotionTiming, type MotionTiming } from "@/lib/ui/motion-tokens";
import { panelsCookie, panelsStateOf, type PanelsState } from "@/lib/ui/panels";
import { stageInsets, type StageFrame } from "@/lib/ui/stage-insets";
import { headingSize } from "./heading-size";
import styles from "./SetupPageShell.module.css";

/** Nome do painel das peças, que também é o título dele. */
export const SETUP_PANEL_TITLE = "Peças do setup";

/** Nome da alça da gaveta do celular (o estado vai no `aria-expanded`). */
export const SETUP_DRAWER_HANDLE = "Peças";

interface SetupPageShellProps {
  /** Preferência do painel no computador, lida do cookie no servidor (a mesma do editor). */
  initialPanels: PanelsState;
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
  scene: SharedSetupSceneData;
}

/**
 * A casca da página do setup, com o mesmo palco do editor: a cena ocupa a
 * janela inteira e a interface fica por cima, nas bordas. Em cima, o aviso
 * e o título grande, com as ações ao lado. Nada fica por cima da cena.
 *
 * No computador, vista e luz ficam no cabeçalho, sempre à mostra, no mesmo
 * controle do editor; à esquerda, o painel "Peças do setup", com a
 * qualidade presa à base, que o botão de menu (ou `\`) mostra e esconde,
 * com a preferência no mesmo cookie do editor. No celular, o painel é uma
 * gaveta inferior com a alça "Peças", que sempre começa recolhida (estado
 * só desta visita, separado do editor); vista, luz e qualidade ficam no fim
 * dela, porque o cabeçalho de 390 px não tem lugar. `V` e `L` alternam vista
 * e luz em qualquer estado. A câmera recentra o setup no espaço livre,
 * medido do DOM, no mesmo passo do painel.
 */
export function SetupPageShell({
  initialPanels,
  account,
  heading,
  notice,
  actions,
  panelTools,
  panel,
  scene,
}: SetupPageShellProps) {
  const drawerMode = useMediaQuery(MEDIA.drawer);
  const [panelsOpen, setPanelsOpen] = useState(initialPanels === "abertos");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [view, setView] = useState<CameraViewId>(DEFAULT_CAMERA_VIEW);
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
  const footer = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const panelTop = useRef<HTMLDivElement>(null);
  const panelContent = useRef<HTMLDivElement>(null);
  const noPanel = useRef<HTMLElement>(null);
  const elements = useMemo<ChromeElements>(
    () => ({
      header,
      notice: band,
      footer,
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

  /** O painel do computador, com a escolha guardada no cookie do editor. */
  function setPanels(open: boolean) {
    if (!open) {
      returnFocus(panelRef, toggleRef);
    }
    setMotion(panelMotion(open));
    setPanelsOpen(open);
    document.cookie = panelsCookie(panelsStateOf(open), {
      secure: window.location.protocol === "https:",
    });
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
    if (drawerMode) {
      setDrawer(!drawerOpen);
    } else {
      setPanels(!panelsOpen);
    }
  }

  const announcement = useShellShortcuts({ onTogglePanels: toggle, view, onViewChange: setView });

  const bandStyle = { "--band-height": `${sizes.notice}px` } as CSSProperties;

  return (
    <div
      className={styles.shell}
      style={bandStyle}
      data-panels={panelsStateOf(panelsOpen)}
      data-drawer={drawerOpen ? "aberta" : "recolhida"}
    >
      <HeaderBar
        ref={header}
        className={styles.header}
        start={
          <PanelsToggle
            ref={toggleRef}
            expanded={drawerMode ? drawerOpen : panelsOpen}
            controls={panelId}
            onToggle={toggle}
          />
        }
      >
        <HeaderSceneControls view={view} onViewChange={setView} />
        <ThemeToggle />
        {account}
      </HeaderBar>
      <main className={styles.main}>
        <p role="status" className={styles.visuallyHidden}>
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
        <SharedSetupScene {...scene} view={view} frame={frame} framed={framed} />
        <aside
          ref={panelRef}
          id={panelId}
          aria-labelledby={panelTitleId}
          className={styles.panel}
        >
          <div ref={panelTop} className={styles.panelTop}>
            <button
              ref={handleRef}
              type="button"
              className={styles.handle}
              aria-label={SETUP_DRAWER_HANDLE}
              aria-expanded={drawerOpen}
              aria-controls={contentId}
              onClick={() => setDrawer(!drawerOpen)}
            >
              <span className={styles.grip} aria-hidden="true" />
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
            <div className={styles.settings}>
              {/* No computador, vista e luz moram no cabeçalho. */}
              <div className={styles.drawerSettings}>
                <ViewSetting legendClassName={styles.label} value={view} onChange={setView} />
                <LightingSetting legendClassName={styles.label} />
              </div>
              <QualitySetting legendClassName={styles.label} />
            </div>
          </div>
        </aside>
      </main>
      <SiteFooter ref={footer} className={styles.footer} />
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

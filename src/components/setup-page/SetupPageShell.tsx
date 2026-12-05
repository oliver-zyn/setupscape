"use client";

import {
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { useMediaQuery } from "@/components/scene/marker-hooks";
import { useQualityMotion } from "@/components/scene/useViewPreferences";
import { SharedSetupScene, type SharedSetupSceneData } from "@/components/share/SharedSetupScene";
import { PanelsToggle } from "@/components/shell/PanelsToggle";
import { useChromeSizes, type ChromeElements } from "@/components/shell/useChromeSizes";
import { HeaderBar } from "@/components/ui/HeaderBar";
import { SiteFooter } from "@/components/ui/SiteFooter";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { MEDIA } from "@/lib/ui/breakpoints";
import { readMotionTiming, type MotionTiming } from "@/lib/ui/motion-tokens";
import {
  drawerHandleLabel,
  isPanelsShortcut,
  panelsCookie,
  panelsStateOf,
  type PanelsState,
} from "@/lib/ui/panels";
import { stageInsets, type StageFrame } from "@/lib/ui/stage-insets";
import { headingSize } from "./heading-size";
import styles from "./SetupPageShell.module.css";

/** Nome do painel das peças, que também é o título dele. */
export const SETUP_PANEL_TITLE = "Peças do setup";

interface SetupPageShellProps {
  /** Preferência dos painéis lida do cookie no servidor (a mesma do editor). */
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
 * e o título grande, com as ações ao lado; à esquerda, o painel "Peças do
 * setup", que o botão de menu (ou `\`) mostra e esconde, com a preferência
 * guardada no mesmo cookie do editor. No celular, o painel é uma gaveta
 * inferior com alça. A câmera recentra o setup no espaço livre, medido do
 * DOM, no mesmo passo dos painéis.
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
  const [open, setOpen] = useState(initialPanels === "abertos");
  // Na Baixa, nada anima: o painel, a gaveta e a câmera trocam direto.
  useQualityMotion();
  const [motion, setMotion] = useState<MotionTiming | null>(null);

  const panelId = useId();
  const bodyId = useId();
  const panelTitleId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const handleRef = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);
  const band = useRef<HTMLDivElement>(null);
  const footer = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const panelTop = useRef<HTMLDivElement>(null);
  const panelBody = useRef<HTMLDivElement>(null);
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
    () => stageInsets(sizes, { drawerMode, panelsOpen: open, drawerOpen: open }),
    [sizes, drawerMode, open],
  );
  const frame = useMemo<StageFrame>(() => ({ insets, motion }), [insets, motion]);

  /** Mostra ou esconde, com a câmera indo junto na mesma duração e curva. */
  function setPanel(next: boolean) {
    if (!next) {
      // No celular, o cabeçalho do painel continua à mostra na gaveta recolhida.
      returnFocus(drawerMode ? panelBody : panelRef, drawerMode ? handleRef : toggleRef);
    }
    setMotion(panelMotion(next));
    setOpen(next);
    if (!drawerMode) {
      document.cookie = panelsCookie(panelsStateOf(next), {
        secure: window.location.protocol === "https:",
      });
    }
  }

  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (isPanelsShortcut(event)) {
      event.preventDefault();
      setPanel(!open);
    }
  });

  useEffect(() => {
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  const bandStyle = { "--band-height": `${sizes.notice}px` } as CSSProperties;

  return (
    <div className={styles.shell} style={bandStyle} data-panels={panelsStateOf(open)}>
      <HeaderBar
        ref={header}
        className={styles.header}
        start={
          <PanelsToggle
            ref={toggleRef}
            expanded={open}
            controls={panelId}
            onToggle={() => setPanel(!open)}
          />
        }
      >
        <ThemeToggle />
        {account}
      </HeaderBar>
      <main className={styles.main}>
        <div ref={band} className={styles.band}>
          <div className={styles.notice}>{notice}</div>
          <div className={styles.heading}>
            <h1 className={styles.title} data-tamanho={headingSize(heading)}>
              {heading}
            </h1>
            <div className={styles.actions}>{actions}</div>
          </div>
        </div>
        <SharedSetupScene {...scene} frame={frame} framed={framed} />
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
              aria-label={drawerHandleLabel(open)}
              aria-expanded={open}
              aria-controls={bodyId}
              onClick={() => setPanel(!open)}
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
          <div ref={panelBody} id={bodyId} className={styles.panelBody}>
            {panel}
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

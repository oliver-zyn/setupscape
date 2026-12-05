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
import { ModelManifestContext } from "@/components/panel/manifest-context";
import { ScenePanel } from "@/components/panel/ScenePanel";
import { useSceneProducts } from "@/components/panel/useSceneProducts";
import {
  CAMERA_VIEW_IDS,
  CAMERA_VIEWS,
  DEFAULT_CAMERA_VIEW,
  type CameraViewId,
} from "@/components/scene/camera";
import { useMediaQuery } from "@/components/scene/marker-hooks";
import { SceneErrorBoundary } from "@/components/scene/SceneErrorBoundary";
import { SceneReveal } from "@/components/scene/SceneReveal";
import { EditableSceneView } from "@/components/scene/SceneView";
import { SlotPanel } from "@/components/scene/SlotPanel";
import { useQualityMotion } from "@/components/scene/useViewPreferences";
import { BaseSceneNotice } from "@/components/share/BaseSceneNotice";
import { SaveSetupPopover } from "@/components/share/SaveSetupPopover";
import { HeaderBar } from "@/components/ui/HeaderBar";
import { SiteFooter } from "@/components/ui/SiteFooter";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { LIGHTING_LABELS, LIGHTING_MODES } from "@/lib/scene/lighting";
import type { SlotGroupId } from "@/lib/scene/slots";
import type { ModelManifest } from "@/lib/models/manifest";
import type { BaseScene } from "@/lib/setups/shared-setup";
import { SITE_NAME } from "@/lib/site";
import { MEDIA } from "@/lib/ui/breakpoints";
import { readMotionTiming, type MotionTiming } from "@/lib/ui/motion-tokens";
import { panelShown, type PanelsLayout, type PanelTab } from "@/lib/ui/panel-visibility";
import { isPanelsShortcut, panelsCookie, panelsStateOf, type PanelsState } from "@/lib/ui/panels";
import { nextOption, sceneShortcutOf } from "@/lib/ui/scene-shortcuts";
import { stageInsets, type StageFrame } from "@/lib/ui/stage-insets";
import { accentZone, type WorkArea } from "@/store/accent-zone";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { useViewStore } from "@/store/view-store";
import { DrawerBar, DrawerTabPanel } from "./DrawerBar";
import { HeaderSceneControls } from "./HeaderSceneControls";
import { PanelsToggle } from "./PanelsToggle";
import { useChromeSizes, type ChromeElements } from "./useChromeSizes";
import styles from "./EditorShell.module.css";

interface EditorShellProps {
  /** Preferência lida do cookie no servidor: a primeira pintura já vem certa. */
  initialPanels: PanelsState;
  /** Aviso de cópia ("Montar o meu"), no topo do palco. */
  baseStatus: BaseScene["status"];
  /** Entrar ou a conta, renderizada no servidor. */
  account: ReactNode;
  manifest: ModelManifest | null;
  signedIn: boolean;
}

/**
 * A casca do editor: a cena ocupa a janela inteira e a interface fica por
 * cima, nas bordas. No computador, dois painéis de vidro nas laterais, que o
 * botão de menu (ou `\`) mostra e esconde; no celular, uma gaveta inferior
 * com as abas "Peças" e "Cena". O canvas nunca muda de tamanho: a câmera
 * recentra o setup no espaço que sobra, medido do DOM.
 *
 * Nada flutua sobre a cena além dos marcadores: vista, luz e qualidade
 * moram no painel da cena; com os painéis escondidos, vista e luz vão para o
 * cabeçalho, e os atalhos `V` e `L` alternam as duas em qualquer estado.
 *
 * A casca acende na zona de onde a pessoa está mexendo (`data-accent`, veja
 * `accentZone`): o grupo aberto, o `ambiente` no painel da cena ou o
 * `neutro`. Cabeçalho, popover de salvar, painéis e gaveta ficam dentro dela.
 */
export function EditorShell({
  initialPanels,
  baseStatus,
  account,
  manifest,
  signedIn,
}: EditorShellProps) {
  const scene = useSceneStore((state) => state.scene);
  const selectedGroup = useSceneStore((state) => state.selectedGroup);
  const selectGroup = useSceneStore((state) => state.selectGroup);
  const products = useSceneProducts();
  const [view, setView] = useState<CameraViewId>(DEFAULT_CAMERA_VIEW);

  const drawerMode = useMediaQuery(MEDIA.drawer);
  const [panelsOpen, setPanelsOpen] = useState(initialPanels === "abertos");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [tab, setTab] = useState<PanelTab>("pecas");
  const [motion, setMotion] = useState<MotionTiming | null>(null);
  const [area, setArea] = useState<WorkArea>("pecas");
  /** O que os atalhos `V` e `L` acabaram de trocar, para o leitor de tela. */
  const [announcement, setAnnouncement] = useState("");
  // Na Baixa, nada anima (a troca de zona, os painéis, a câmera). Na hidratação vale falso.
  const directMotion = useQualityMotion();

  const leftId = useId();
  const rightId = useId();
  const pickerId = useId();
  const tabIds = {
    pecas: { tab: useId(), panel: useId() },
    cena: { tab: useId(), panel: useId() },
  };
  /** A coluna do seletor de peça, ao lado do painel de peças (na gaveta, no lugar dele). */
  const [pickerHost, setPickerHost] = useState<HTMLDivElement | null>(null);
  const panelIds = { pecas: leftId, cena: rightId };
  const toggleRef = useRef<HTMLButtonElement>(null);
  const handleRef = useRef<HTMLButtonElement>(null);
  const headerControls = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLElement>(null);
  const notice = useRef<HTMLDivElement>(null);
  const footer = useRef<HTMLElement>(null);
  const leftPanel = useRef<HTMLElement>(null);
  const rightPanel = useRef<HTMLElement>(null);
  const drawerBar = useRef<HTMLDivElement>(null);
  const drawer = useRef<HTMLDivElement>(null);
  const elements = useMemo<ChromeElements>(
    () => ({ header, notice, footer, leftPanel, rightPanel, drawerBar, drawer }),
    [],
  );

  const { sizes, framed } = useChromeSizes(elements, drawerMode);
  const insets = useMemo(
    () => stageInsets(sizes, { drawerMode, panelsOpen, drawerOpen }),
    [sizes, drawerMode, panelsOpen, drawerOpen],
  );
  const frame = useMemo<StageFrame>(() => ({ insets, motion }), [insets, motion]);
  const expanded = drawerMode ? drawerOpen : panelsOpen;
  const layout: PanelsLayout = { drawerMode, panelsOpen, drawerOpen, tab };
  const zone = accentZone({
    group: selectedGroup,
    area,
    scenePanelShown: panelShown(layout, "cena"),
  });

  /**
   * Mostra ou esconde, com a câmera indo junto na mesma duração e curva. O
   * foco no que vai sumir (os painéis e o seletor ao lado, ou, ao mostrar,
   * vista e luz do cabeçalho) passa para o botão que mostra e esconde.
   */
  function reveal(open: boolean, apply: () => void) {
    const leaving = open
      ? [headerControls.current]
      : [leftPanel.current, rightPanel.current, pickerHost];
    moveFocusOut(leaving, drawerMode ? handleRef : toggleRef);
    setMotion(panelMotion(open));
    apply();
  }

  function setPanels(open: boolean) {
    reveal(open, () => setPanelsOpen(open));
    document.cookie = panelsCookie(panelsStateOf(open), {
      secure: window.location.protocol === "https:",
    });
  }

  function setDrawer(open: boolean) {
    reveal(open, () => setDrawerOpen(open));
  }

  function toggle() {
    if (drawerMode) {
      setDrawer(!drawerOpen);
    } else {
      setPanels(!panelsOpen);
    }
  }

  /** Marcador clicado: o grupo abre no painel de peças, que aparece se estava escondido. */
  function showGroup(groupId: SlotGroupId) {
    selectGroup(groupId);
    setArea("pecas");
    if (drawerMode) {
      setTab("pecas");
      if (!drawerOpen) {
        setDrawer(true);
      }
    } else if (!panelsOpen) {
      setPanels(true);
    }
  }

  function chooseTab(next: PanelTab) {
    setTab(next);
    setArea(next);
    if (!drawerOpen) {
      setDrawer(true);
    }
  }

  /** `V` e `L`: a vista e a luz trocam, e o leitor de tela ouve a escolha nova. */
  function runSceneShortcut(shortcut: "vista" | "luz") {
    if (shortcut === "vista") {
      const next = nextOption(CAMERA_VIEW_IDS, view);
      setView(next);
      setAnnouncement(`Vista: ${CAMERA_VIEWS[next].spokenHint ?? CAMERA_VIEWS[next].label}`);
      return;
    }
    const { lighting, setLighting } = useViewStore.getState();
    const next = nextOption(LIGHTING_MODES, lighting);
    setLighting(next);
    setAnnouncement(`Luz: ${LIGHTING_LABELS[next]}`);
  }

  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (isPanelsShortcut(event)) {
      event.preventDefault();
      toggle();
      return;
    }
    const shortcut = sceneShortcutOf(event);
    if (shortcut !== null) {
      event.preventDefault();
      runSceneShortcut(shortcut);
    }
  });

  useEffect(() => {
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  const noticeStyle = { "--notice-height": `${sizes.notice}px` } as CSSProperties;

  return (
    <div
      className={styles.shell}
      style={noticeStyle}
      data-panels={panelsStateOf(panelsOpen)}
      data-drawer={drawerOpen ? "aberta" : "recolhida"}
      data-tab={tab}
      data-accent={zone}
      data-movimento={directMotion ? "direto" : undefined}
    >
      <HeaderBar
        ref={header}
        className={styles.header}
        start={
          <PanelsToggle
            ref={toggleRef}
            expanded={expanded}
            controls={`${leftId} ${rightId}`}
            onToggle={toggle}
          />
        }
      >
        {!panelsOpen && (
          <HeaderSceneControls ref={headerControls} view={view} onViewChange={setView} />
        )}
        <ThemeToggle />
        {account}
        <SaveSetupPopover signedIn={signedIn} />
      </HeaderBar>
      <main className={styles.main}>
        <h1 className={styles.visuallyHidden}>{SITE_NAME}</h1>
        <p role="status" className={styles.visuallyHidden}>
          {announcement}
        </p>
        <div ref={notice} className={styles.notice}>
          <BaseSceneNotice status={baseStatus} />
        </div>
        <section className={styles.stage} aria-label="Cena 3D do setup">
          <SceneErrorBoundary>
            <SceneReveal framed={framed}>
              {(onReady) => (
                <EditableSceneView
                  scene={scene}
                  view={view}
                  manifest={manifest}
                  selectedGroup={selectedGroup}
                  frame={frame}
                  panelId={leftId}
                  onSlotSelect={showGroup}
                  onReady={onReady}
                  waiting={products.status === "loading"}
                />
              )}
            </SceneReveal>
          </SceneErrorBoundary>
        </section>
        <div ref={drawer} className={styles.drawer}>
          <DrawerBar
            ref={drawerBar}
            handleRef={handleRef}
            open={drawerOpen}
            tab={tab}
            panelIds={panelIds}
            tabIds={tabIds}
            onToggle={() => setDrawer(!drawerOpen)}
            onTab={chooseTab}
          />
          <aside
            ref={leftPanel}
            id={leftId}
            aria-label="Painel do setup"
            className={`${styles.panel} ${styles.left}`}
            onFocus={() => setArea("pecas")}
            onPointerDown={() => setArea("pecas")}
          >
            <DrawerTabPanel ids={tabIds.pecas} inDrawer={drawerMode}>
              <ModelManifestContext value={manifest}>
                {/* Sem o painel de peças à mostra, sem coluna: o seletor aberto fecha. */}
                <SlotPanel
                  selectedGroup={selectedGroup}
                  products={products}
                  pickerHost={panelShown(layout, "pecas") ? pickerHost : null}
                />
              </ModelManifestContext>
            </DrawerTabPanel>
          </aside>
          {/* O seletor de peça aberto chega aqui por portal; vazia, a coluna não aparece. */}
          <div ref={setPickerHost} id={pickerId} className={styles.picker} />
          <aside
            ref={rightPanel}
            id={rightId}
            aria-label="Cena"
            className={`${styles.panel} ${styles.right}`}
            onFocus={() => setArea("cena")}
            onPointerDown={() => setArea("cena")}
          >
            <DrawerTabPanel ids={tabIds.cena} inDrawer={drawerMode}>
              <ScenePanel active={zone === "ambiente"} view={view} onViewChange={setView} />
            </DrawerTabPanel>
          </aside>
        </div>
      </main>
      <SiteFooter ref={footer} className={styles.footer} />
    </div>
  );
}

/**
 * Duração e curva da entrada (`--ease-out`) ou da saída (`--ease-in`) dos
 * painéis, lidas dos tokens: a câmera recentra no mesmo passo. Um objeto
 * novo a cada abrir ou fechar; com menos movimento, `null` (troca direta).
 */
function panelMotion(open: boolean): MotionTiming | null {
  return readMotionTiming(
    getComputedStyle(document.documentElement),
    "--dur-panel",
    open ? "--ease-out" : "--ease-in",
  );
}

/** O foco em algo que vai sumir passa para `target`, para não se perder na página. */
function moveFocusOut(
  leaving: readonly (HTMLElement | null)[],
  target: RefObject<HTMLButtonElement | null>,
) {
  const active = document.activeElement;
  if (active && leaving.some((element) => element?.contains(active))) {
    target.current?.focus();
  }
}

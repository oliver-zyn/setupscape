"use client";

import {
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { ModelManifestContext } from "@/components/panel/manifest-context";
import { ScenePanel } from "@/components/panel/ScenePanel";
import { useSceneProducts } from "@/components/panel/useSceneProducts";
import { DEFAULT_CAMERA_VIEW, type CameraViewId } from "@/components/scene/camera";
import { useMediaQuery } from "@/components/scene/marker-hooks";
import { SceneErrorBoundary } from "@/components/scene/SceneErrorBoundary";
import { EditableSceneView } from "@/components/scene/SceneView";
import { SlotPanel } from "@/components/scene/SlotPanel";
import { BaseSceneNotice } from "@/components/share/BaseSceneNotice";
import { SaveSetupPopover } from "@/components/share/SaveSetupPopover";
import { HeaderBar } from "@/components/ui/HeaderBar";
import { SiteFooter } from "@/components/ui/SiteFooter";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { deviceQualityLevel } from "@/lib/scene/device-profile";
import { resolveQualityLevel } from "@/lib/scene/quality";
import type { SlotGroupId } from "@/lib/scene/slots";
import type { ModelManifest } from "@/lib/models/manifest";
import type { BaseScene } from "@/lib/setups/shared-setup";
import { SITE_NAME } from "@/lib/site";
import { MEDIA } from "@/lib/ui/breakpoints";
import { readMotionTiming, type MotionTiming } from "@/lib/ui/motion-tokens";
import { isPanelsShortcut, panelsCookie, panelsStateOf, type PanelsState } from "@/lib/ui/panels";
import { stageInsets, type StageFrame } from "@/lib/ui/stage-insets";
import { accentZone, type WorkArea } from "@/store/accent-zone";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { useViewStore } from "@/store/view-store";
import { DrawerBar, type PanelTab } from "./DrawerBar";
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
  const directMotion = useLowQuality();

  const leftId = useId();
  const rightId = useId();
  const pickerId = useId();
  /** A coluna do seletor de peça, ao lado do painel de peças (na gaveta, no lugar dele). */
  const [pickerHost, setPickerHost] = useState<HTMLDivElement | null>(null);
  const panelIds = { pecas: leftId, cena: rightId };
  const toggleRef = useRef<HTMLButtonElement>(null);
  const handleRef = useRef<HTMLButtonElement>(null);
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

  const sizes = useChromeSizes(elements, drawerMode);
  const insets = useMemo(
    () => stageInsets(sizes, { drawerMode, panelsOpen, drawerOpen }),
    [sizes, drawerMode, panelsOpen, drawerOpen],
  );
  const frame = useMemo<StageFrame>(() => ({ insets, motion }), [insets, motion]);
  const expanded = drawerMode ? drawerOpen : panelsOpen;
  const zone = accentZone({
    group: selectedGroup,
    area,
    scenePanelShown: drawerMode ? drawerOpen && tab === "cena" : panelsOpen,
  });

  /** Mostra ou esconde, com a câmera indo junto na mesma duração e curva. */
  function reveal(open: boolean, apply: () => void) {
    if (!open) {
      returnFocusFromPanels(drawerMode ? handleRef : toggleRef, [
        leftPanel.current,
        rightPanel.current,
        pickerHost,
      ]);
    }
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

  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (isPanelsShortcut(event)) {
      event.preventDefault();
      toggle();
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
        <ThemeToggle />
        {account}
        <SaveSetupPopover signedIn={signedIn} />
      </HeaderBar>
      <main className={styles.main}>
        <h1 className={styles.visuallyHidden}>{SITE_NAME}</h1>
        <div ref={notice} className={styles.notice}>
          <BaseSceneNotice status={baseStatus} />
        </div>
        <section className={styles.stage} aria-label="Cena 3D do setup">
          <SceneErrorBoundary>
            <EditableSceneView
              scene={scene}
              view={view}
              manifest={manifest}
              selectedGroup={selectedGroup}
              frame={frame}
              panelId={leftId}
              onViewChange={setView}
              onSlotSelect={showGroup}
            />
          </SceneErrorBoundary>
        </section>
        <div ref={drawer} className={styles.drawer}>
          <DrawerBar
            ref={drawerBar}
            handleRef={handleRef}
            open={drawerOpen}
            tab={tab}
            panelIds={panelIds}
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
            <ModelManifestContext value={manifest}>
              <SlotPanel selectedGroup={selectedGroup} products={products} pickerHost={pickerHost} />
            </ModelManifestContext>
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
            <ScenePanel active={zone === "ambiente"} />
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

/**
 * A cena está na qualidade Baixa: a troca de zona fica direta, como a câmera.
 * A qualidade vem do navegador (preferência guardada e aparelho), então no
 * servidor e na hidratação vale falso, e o valor certo chega logo depois.
 */
function useLowQuality(): boolean {
  return useSyncExternalStore(
    useViewStore.subscribe,
    () => {
      const { quality, effectsFailed } = useViewStore.getState();
      return resolveQualityLevel(quality, deviceQualityLevel(), effectsFailed) === "low";
    },
    () => false,
  );
}

/** O foco num painel (ou no seletor ao lado) que vai sumir passa para o botão que o esconde. */
function returnFocusFromPanels(
  target: RefObject<HTMLButtonElement | null>,
  panels: readonly (HTMLElement | null)[],
) {
  const active = document.activeElement;
  if (active && panels.some((panel) => panel?.contains(active))) {
    target.current?.focus();
  }
}

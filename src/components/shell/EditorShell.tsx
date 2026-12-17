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
import { ModelManifestContext } from "@/components/panel/manifest-context";
import { PartPickerProvider, usePartPickerState } from "@/components/panel/PartPicker";
import { pickerOfGroup, pickerOfItem, type PickerTarget } from "@/components/panel/picker-keys";
import { ScenePanel } from "@/components/panel/ScenePanel";
import { DEFAULT_CAMERA_VIEW, type CameraViewId } from "@/components/scene/camera";
import { useMediaQuery } from "@/components/scene/marker-hooks";
import { SceneErrorBoundary } from "@/components/scene/SceneErrorBoundary";
import { SceneReveal } from "@/components/scene/SceneReveal";
import { EditableSceneView } from "@/components/scene/SceneView";
import { SlotPanel } from "@/components/scene/SlotPanel";
import { useQualityMotion } from "@/components/scene/useViewPreferences";
import { BaseSceneNotice } from "@/components/share/BaseSceneNotice";
import { SaveSetupPopover } from "@/components/share/SaveSetupPopover";
import { HeaderBar } from "@/components/ui/HeaderBar";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import type { AssembledItem } from "@/lib/scene/assembly";
import type { SlotGroupId } from "@/lib/scene/slots";
import type { ModelManifest } from "@/lib/models/manifest";
import type { BaseScene } from "@/lib/setups/shared-setup";
import { SITE_NAME } from "@/lib/site";
import { MEDIA } from "@/lib/ui/breakpoints";
import { readMotionTiming, type MotionTiming } from "@/lib/ui/motion-tokens";
import { panelShown, type PanelsLayout, type PanelTab } from "@/lib/ui/panel-visibility";
import { panelsCookie, panelsStateOf, type PanelsState } from "@/lib/ui/panels";
import {
  pickerColumnChange,
  stageInsets,
  type ShellLayout,
  type StageFrame,
} from "@/lib/ui/stage-insets";
import { accentZone, type WorkArea } from "@/store/accent-zone";
import { useSceneStore } from "@/store/SceneStoreProvider";
import { DrawerBar, DrawerTabPanel } from "./DrawerBar";
import { HeaderSceneControls } from "./HeaderSceneControls";
import { InteriorBar } from "./InteriorBar";
import { PanelsToggle } from "./PanelsToggle";
import { useChromeSizes, type ChromeElements } from "./useChromeSizes";
import { useShellShortcuts } from "./useShellShortcuts";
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
 *
 * O seletor de peça mora aqui (`usePartPickerState`): aberto na coluna ao
 * lado do painel de peças, ele também tira espaço do palco, e a câmera
 * recentra o setup no que sobra, no passo da coluna. Clicar numa peça ou num
 * marcador da cena abre o grupo e o seletor dela.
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
  const interiorOpen = useSceneStore((state) => state.interiorView);
  const setInteriorView = useSceneStore((state) => state.setInteriorView);
  const [view, setFixedView] = useState<CameraViewId>(DEFAULT_CAMERA_VIEW);
  /** Escolher uma vista (no painel, no cabeçalho ou com `V`) também sai do "Ver por dentro". */
  const setView = useCallback(
    (next: CameraViewId) => {
      setFixedView(next);
      setInteriorView(false);
    },
    [setInteriorView],
  );

  const drawerMode = useMediaQuery(MEDIA.drawer);
  const [panelsOpen, setPanelsOpen] = useState(initialPanels === "abertos");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [tab, setTab] = useState<PanelTab>("pecas");
  const [motion, setMotion] = useState<MotionTiming | null>(null);
  const [area, setArea] = useState<WorkArea>("pecas");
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
  const picker = useRef<HTMLDivElement | null>(null);
  const pickerRef = useCallback((element: HTMLDivElement | null) => {
    picker.current = element;
    setPickerHost(element);
  }, []);
  const panelIds = { pecas: leftId, cena: rightId };
  const toggleRef = useRef<HTMLButtonElement>(null);
  const handleRef = useRef<HTMLButtonElement>(null);
  const headerControls = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLElement>(null);
  const notice = useRef<HTMLDivElement>(null);
  const leftPanel = useRef<HTMLElement>(null);
  const rightPanel = useRef<HTMLElement>(null);
  const drawerBar = useRef<HTMLDivElement>(null);
  const drawer = useRef<HTMLDivElement>(null);
  const elements = useMemo<ChromeElements>(
    () => ({ header, notice, leftPanel, rightPanel, picker, drawerBar, drawer }),
    [],
  );

  const layout: PanelsLayout = { drawerMode, panelsOpen, drawerOpen, tab };
  // Sem o painel de peças à mostra, sem coluna: o seletor aberto fecha.
  const partPicker = usePartPickerState(panelShown(layout, "pecas") ? pickerHost : null);
  const pickerOpen = partPicker.active !== null;
  const shellLayout: ShellLayout = { drawerMode, panelsOpen, drawerOpen, pickerOpen };

  // A coluna do seletor abriu ou fechou: a câmera vai junto, no passo dela.
  const [seenLayout, setSeenLayout] = useState(shellLayout);
  if (
    seenLayout.drawerMode !== drawerMode ||
    seenLayout.panelsOpen !== panelsOpen ||
    seenLayout.pickerOpen !== pickerOpen
  ) {
    setSeenLayout(shellLayout);
    const change = pickerColumnChange(seenLayout, shellLayout);
    if (change !== null) {
      setMotion(pickerMotion(change === "abriu"));
    }
  }

  const { sizes, framed } = useChromeSizes(elements, drawerMode);
  const insets = useMemo(
    () => stageInsets(sizes, { drawerMode, panelsOpen, drawerOpen, pickerOpen }),
    [sizes, drawerMode, panelsOpen, drawerOpen, pickerOpen],
  );
  const frame = useMemo<StageFrame>(() => ({ insets, motion }), [insets, motion]);
  const expanded = drawerMode ? drawerOpen : panelsOpen;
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

  /**
   * Clique na cena: o grupo abre no painel de peças, que aparece se estava
   * escondido, e, no marcador dos extras, "Adicionar extra" abre na coluna
   * ao lado (na gaveta, no lugar do painel). Esc ou "Fechar" devolvem o foco
   * a quem abriu (o rótulo do marcador) ou, sem ele (o disco 3D), ao botão
   * do cartão.
   */
  function openFromScene({ group, key }: PickerTarget, opener: HTMLElement | null) {
    selectGroup(group);
    setArea("pecas");
    if (drawerMode) {
      setTab("pecas");
      if (!drawerOpen) {
        setDrawer(true);
      }
    } else if (!panelsOpen) {
      setPanels(true);
    }
    if (key) {
      partPicker.open(key, opener);
    }
  }

  function chooseTab(next: PanelTab) {
    setTab(next);
    setArea(next);
    if (!drawerOpen) {
      setDrawer(true);
    }
  }

  /** Sai do "Ver por dentro" pela faixa: o foco, que estava no botão dela, vai para o de menu. */
  function exitInterior() {
    moveFocusOut([notice.current], drawerMode ? handleRef : toggleRef);
    setInteriorView(false);
  }

  /** O que os atalhos `V` e `L` acabaram de trocar, para o leitor de tela. */
  const announcement = useShellShortcuts({
    onTogglePanels: toggle,
    view,
    onViewChange: setView,
    interiorOpen,
    onExitInterior: () => setInteriorView(false),
  });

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
        <h1 className="visually-hidden">{SITE_NAME}</h1>
        <p role="status" className="visually-hidden">
          {announcement}
        </p>
        <div ref={notice} className={styles.notice}>
          <BaseSceneNotice status={baseStatus} />
          {interiorOpen && <InteriorBar onExit={exitInterior} />}
        </div>
        <section className={styles.stage} aria-label="Cena 3D do setup" data-shortcut-scope="">
          <SceneErrorBoundary>
            <SceneReveal framed={framed}>
              {(onReady) => (
                <EditableSceneView
                  scene={scene}
                  view={view}
                  manifest={manifest}
                  selectedGroup={selectedGroup}
                  frame={frame}
                  panelId={`${leftId} ${pickerId}`}
                  onSlotSelect={(groupId: SlotGroupId, opener: HTMLElement | null) =>
                    openFromScene(pickerOfGroup(groupId), opener)
                  }
                  onItemSelect={(item: AssembledItem) => openFromScene(pickerOfItem(item), null)}
                  onReady={onReady}
                  interiorOpen={interiorOpen}
                />
              )}
            </SceneReveal>
          </SceneErrorBoundary>
        </section>
        <div ref={drawer} className={styles.drawer} data-shortcut-scope="">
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
                <PartPickerProvider picker={partPicker}>
                  <SlotPanel selectedGroup={selectedGroup} />
                </PartPickerProvider>
              </ModelManifestContext>
            </DrawerTabPanel>
          </aside>
          {/* O seletor de peça aberto chega aqui por portal; vazia, a coluna não aparece. */}
          <div ref={pickerRef} id={pickerId} className={styles.picker} />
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
 * A coluna do seletor entra (`--ease-out`) ou sai (`--ease-in`) em
 * `--dur-base`, como a animação dela no CSS: a câmera recentra no mesmo passo.
 */
function pickerMotion(open: boolean): MotionTiming | null {
  return readMotionTiming(
    getComputedStyle(document.documentElement),
    "--dur-base",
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

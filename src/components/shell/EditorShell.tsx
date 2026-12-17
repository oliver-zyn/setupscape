"use client";

import { Drawer } from "@base-ui/react/drawer";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { CameraBar, INSIDE_VIEW, type CameraBarView } from "@/components/editor/CameraBar";
import { GroupCard, type ScrollArea } from "@/components/editor/GroupCard";
import { GroupDock } from "@/components/editor/GroupDock";
import { PresetGallery } from "@/components/editor/PresetGallery";
import { SettingsMenu } from "@/components/editor/SettingsMenu";
import { UndoNotice, type UndoMessage } from "@/components/editor/UndoNotice";
import { useEditorChrome, type EditorChromeElements } from "@/components/editor/useEditorChrome";
import { ModelManifestContext } from "@/components/groups/manifest-context";
import type { PcTab } from "@/components/groups/PcGroup";
import { useMediaQuery } from "@/components/scene/marker-hooks";
import { SceneErrorBoundary } from "@/components/scene/SceneErrorBoundary";
import { SceneReveal } from "@/components/scene/SceneReveal";
import { EditableSceneView } from "@/components/scene/SceneView";
import { useCameraHintShown, useLightingPreference, useQualityMotion } from "@/components/scene/useViewPreferences";
import { BaseSceneNotice } from "@/components/share/BaseSceneNotice";
import { SaveSetupPopover } from "@/components/share/SaveSetupPopover";
import { Button } from "@/components/ui/Button";
import { HeaderBar } from "@/components/ui/HeaderBar";
import { EyeIcon, GridIcon, PencilIcon } from "@/components/ui/icons";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import {
  groupOfMarker,
  groupOfSlot,
  zoneOfEditorGroup,
  type EditorGroupId,
} from "@/lib/editor/groups";
import type { ModelManifest } from "@/lib/models/manifest";
import type { EditorPreset } from "@/lib/presets/schema";
import type { AssembledItem } from "@/lib/scene/assembly";
import { SceneEditError } from "@/lib/scene/edit";
import type { LightingMode } from "@/lib/scene/lighting-mode";
import { LIGHT_OF_LIGHTING, sceneLighting } from "@/lib/scene/scene-light";
import { createEmptyScene, type Scene } from "@/lib/scene/schema";
import type { SlotGroupId } from "@/lib/scene/slots";
import type { BaseScene } from "@/lib/setups/shared-setup";
import { SITE_NAME } from "@/lib/site";
import { MEDIA } from "@/lib/ui/breakpoints";
import { editorInsets, editorLayoutChange, type EditorLayout } from "@/lib/ui/editor-insets";
import { readMotionTiming, type MotionTiming } from "@/lib/ui/motion-tokens";
import { BACKSLASH_SHORTCUT } from "@/lib/ui/shortcuts";
import type { StageFrame } from "@/lib/ui/stage-insets";
import { applyPreset } from "@/store/apply-preset";
import { useSceneStore, useSceneStoreApi } from "@/store/SceneStoreProvider";
import { useViewStore } from "@/store/view-store";
import { CameraHint } from "./CameraHint";
import { useCameraChoice } from "./useCameraChoice";
import { useShellShortcuts } from "./useShellShortcuts";
import styles from "./EditorShell.module.css";

/** O cartão do grupo aberto (a folha, no celular), para os testes de ponta a ponta. */
const CARD_TEST_ID = "cartao-do-grupo";
/** A alça da folha do celular (só visual), para os testes de ponta a ponta. */
const SHEET_HANDLE_TEST_ID = "alca-da-folha";

interface EditorShellProps {
  /** Aviso de cópia ("Montar o meu"), no topo do palco. */
  baseStatus: BaseScene["status"];
  /** Entrar ou a conta, renderizada no servidor. */
  account: ReactNode;
  manifest: ModelManifest | null;
  signedIn: boolean;
  /** Primeira visita: a galeria de setups prontos abre sozinha. */
  galleryOnArrival: boolean;
}

/**
 * A casca do editor: a cena ocupa a janela inteira e a interface flutua por
 * cima. No computador, o cartão do grupo no canto de cima, à esquerda, e,
 * embaixo, a doca dos grupos com a barra da câmera (vista e luz); com o
 * cartão aberto, a câmera centra o setup no espaço à direita dele. No
 * celular, a doca fica na base e o grupo abre numa folha não modal até a
 * metade, com a barra da câmera por cima; arrastar a folha para baixo a
 * fecha. O canvas nunca muda de tamanho: a câmera recentra o setup no
 * espaço que sobra, medido do DOM.
 *
 * "Visualizar" (ou `\`) esconde tudo menos a cena e o botão "Editar"; Esc,
 * `\` ou "Editar" voltam. Não é guardado: o editor sempre abre com a
 * interface.
 *
 * A casca acende na zona do grupo aberto (`data-accent`); sem grupo, o
 * neutro. Cabeçalho, menus, cartão, folha e doca ficam dentro dela.
 */
export function EditorShell({ baseStatus, account, manifest, signedIn, galleryOnArrival }: EditorShellProps) {
  const store = useSceneStoreApi();
  const scene = useSceneStore((state) => state.scene);
  const openGroup = useSceneStore((state) => state.selectedGroup);
  const selectGroup = useSceneStore((state) => state.selectGroup);
  const interiorOpen = useSceneStore((state) => state.interiorView);
  const setInteriorView = useSceneStore((state) => state.setInteriorView);
  const setSceneLight = useSceneStore((state) => state.setSceneLight);
  const replaceScene = useSceneStore((state) => state.replaceScene);
  const hasPc = scene.itens.some((item) => item.slot === "pc");

  const camera = useCameraChoice();
  const { markMoved } = camera;
  const hintShown = useCameraHintShown();
  const markHintSeen = useViewStore((state) => state.markCameraHintSeen);
  /** A pessoa girou ou aproximou: a dica some; fora do "Por dentro", nenhuma vista fica marcada. */
  const handleCameraMove = useCallback(
    (spot: "fora" | "dentro") => {
      markHintSeen();
      if (spot === "fora") markMoved();
    },
    [markHintSeen, markMoved],
  );
  const preference = useLightingPreference();
  const setLightingPreference = useViewStore((state) => state.setLighting);
  const lighting = sceneLighting(scene, preference);

  const sheetMode = useMediaQuery(MEDIA.sheet);
  const [viewMode, setViewMode] = useState(false);
  const [motion, setMotion] = useState<MotionTiming | null>(null);
  // Na Baixa, nada anima (a troca de zona, o cartão, a câmera). Na hidratação vale falso.
  const directMotion = useQualityMotion();
  const [galleryOpen, setGalleryOpen] = useState(galleryOnArrival);
  const [galleryError, setGalleryError] = useState<string | null>(null);
  const [undo, setUndo] = useState<UndoMessage | null>(null);
  const dismissUndo = useCallback(() => setUndo(null), []);

  /** O último grupo aberto: o cartão (e a folha) o mostram enquanto saem. */
  const [shownGroup, setShownGroup] = useState<EditorGroupId | null>(openGroup);
  if (openGroup !== null && openGroup !== shownGroup) {
    setShownGroup(openGroup);
  }
  const cardOpen = openGroup !== null && !viewMode;

  const cardId = useId();
  const titleId = useId();
  const main = useRef<HTMLElement>(null);
  const header = useRef<HTMLElement>(null);
  const notice = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const sheetRuler = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const viewButton = useRef<HTMLButtonElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const [sheetHost, setSheetHost] = useState<HTMLDivElement | null>(null);
  const elements = useMemo<EditorChromeElements>(
    () => ({ main, header, notice, card, bottom, sheet: sheetRuler }),
    [],
  );

  // O cartão abriu ou fechou, ou o modo de visualização mudou: a câmera vai junto, no passo deles.
  const layout: EditorLayout = { sheetMode, groupOpen: openGroup !== null, viewMode };
  const [seenLayout, setSeenLayout] = useState(layout);
  if (
    seenLayout.sheetMode !== layout.sheetMode ||
    seenLayout.groupOpen !== layout.groupOpen ||
    seenLayout.viewMode !== layout.viewMode
  ) {
    setSeenLayout(layout);
    const change = editorLayoutChange(seenLayout, layout);
    if (change !== null) setMotion(panelMotion(change === "abriu"));
  }

  const { chrome, framed } = useEditorChrome(elements, sheetMode);
  const insets = useMemo(
    () => editorInsets(chrome, { sheetMode, groupOpen: openGroup !== null, viewMode }),
    [chrome, sheetMode, openGroup, viewMode],
  );
  const frame = useMemo<StageFrame>(() => ({ insets, motion }), [insets, motion]);

  /**
   * Para onde o foco vai depois da troca que acabou de pedir uma pintura (o
   * título do grupo novo, o botão que volta): o efeito roda depois dela.
   */
  const focusNext = useRef<RefObject<HTMLElement | null> | null>(null);
  useEffect(() => {
    const target = focusNext.current;
    if (target === null) return;
    focusNext.current = null;
    target.current?.focus({ preventScroll: true });
  });

  function dockButton(group: EditorGroupId | null): HTMLElement | null {
    if (group === null) return null;
    return dock.current?.querySelector<HTMLElement>(`[data-group="${group}"]`) ?? null;
  }

  /** Abre o cartão de um grupo; sair do PC fecha o interior dele. */
  function openCard(group: EditorGroupId) {
    if (group !== "pc" && interiorOpen) setInteriorView(false);
    selectGroup(group);
  }

  /** Fecha o cartão; o foco que estava nele volta ao botão do grupo na doca. */
  function closeCard() {
    const closing = openGroup;
    const active = document.activeElement;
    const focusInCard = active !== null && (card.current?.contains(active) || sheetHost?.contains(active));
    selectGroup(null);
    if (focusInCard && !sheetMode) dockButton(closing)?.focus();
  }

  function toggleCard(group: EditorGroupId) {
    if (openGroup === group) closeCard();
    else openCard(group);
  }

  function goToNext(group: EditorGroupId) {
    openCard(group);
    focusNext.current = title;
  }

  function changePcTab(tab: PcTab) {
    setInteriorView(tab === "dentro");
  }

  /**
   * Frente ou 3/4 levam a câmera de volta à vista (mesmo a de agora, depois
   * de girar) e saem do interior; "Por dentro" entra nele e abre o PC na aba dele.
   */
  function changeView(next: CameraBarView) {
    if (next === INSIDE_VIEW) {
      setInteriorView(true);
      openCard("pc");
      return;
    }
    camera.choose(next);
    setInteriorView(false);
  }

  /** A luz fica gravada no setup (o `/s` e o card abrem nela) e vira a preferência daqui. */
  function changeLighting(next: LightingMode) {
    setSceneLight(LIGHT_OF_LIGHTING[next]);
    setLightingPreference(next);
  }

  function enterViewMode() {
    setViewMode(true);
    // Só o "Editar" fica: o aviso de desfazer vai embora com o resto.
    setUndo(null);
    focusNext.current = editButton;
  }

  function exitViewMode() {
    setViewMode(false);
    focusNext.current = viewButton;
  }

  function openFromMarker(groupId: SlotGroupId) {
    openCard(groupOfMarker(groupId));
  }

  function openFromItem(item: AssembledItem) {
    openCard(groupOfSlot(item.slot));
  }

  /** Troca a cena inteira, com o aviso e o "Desfazer" (que devolve a de antes). */
  function swapScene(apply: () => string) {
    const before: Scene = store.getState().scene;
    const text = apply();
    setGalleryOpen(false);
    setUndo({ id: Date.now(), text, undo: () => replaceScene(before) });
  }

  function choosePreset(preset: EditorPreset) {
    try {
      setGalleryError(null);
      swapScene(() => applyPreset(store, preset));
      setInteriorView(false);
    } catch (failure) {
      if (!(failure instanceof SceneEditError)) throw failure;
      setGalleryError(`Não deu para aplicar o ${preset.nome}. Tente outro.`);
    }
  }

  /** "Montar do zero": o quarto vazio e a Mesa aberta, para começar por ela. */
  function startEmpty() {
    setGalleryError(null);
    if (store.getState().scene.itens.length === 0) {
      setGalleryOpen(false);
    } else {
      swapScene(() => {
        replaceScene(createEmptyScene());
        return "Quarto vazio. Comece pela mesa.";
      });
    }
    openCard("mesa");
  }

  /** O que os atalhos `V` e `L` acabaram de trocar, para o leitor de tela. */
  const announcement = useShellShortcuts({
    onBackslash: () => (viewMode ? exitViewMode() : enterViewMode()),
    view: camera.view,
    viewMoved: camera.selected === null,
    onViewChange: (next) => changeView(next),
    lighting,
    onLightingChange: changeLighting,
    interiorOpen,
    onExitInterior: () => setInteriorView(false),
    onEscape: () => {
      if (viewMode) {
        exitViewMode();
        return true;
      }
      if (interiorOpen) {
        setInteriorView(false);
        return true;
      }
      const active = document.activeElement;
      if (!sheetMode && openGroup !== null && active !== null && card.current?.contains(active)) {
        closeCard();
        return true;
      }
      return false;
    },
  });

  // As faixas cobertas, para as mensagens da cena e o carregamento ficarem no espaço livre.
  const shellStyle = {
    "--stage-inset-top": `${insets.top}px`,
    "--stage-inset-right": `${insets.right}px`,
    "--stage-inset-bottom": `${insets.bottom}px`,
    "--stage-inset-left": `${insets.left}px`,
    "--bottom-height": `${chrome.bottom}px`,
  } as CSSProperties;
  const cameraView: CameraBarView | null = interiorOpen ? INSIDE_VIEW : camera.selected;
  const pcTab: PcTab = interiorOpen ? "dentro" : "fora";
  const groupCard = (group: EditorGroupId, top?: ReactNode, scrollArea?: ScrollArea) => (
    <GroupCard
      key={group}
      group={group}
      titleId={titleId}
      titleRef={title}
      pcTab={pcTab}
      onPcTabChange={changePcTab}
      onClose={closeCard}
      onNext={goToNext}
      top={top}
      scrollArea={scrollArea}
    />
  );

  return (
    <div
      className={styles.shell}
      style={shellStyle}
      data-card={cardOpen ? "aberto" : "fechado"}
      data-view={viewMode ? "visualizar" : "editar"}
      data-accent={zoneOfEditorGroup(openGroup)}
      data-movimento={directMotion ? "direto" : undefined}
    >
      <HeaderBar ref={header} className={styles.header} inert={viewMode}>
        <Button
          variant="ghost"
          icon={<GridIcon />}
          aria-haspopup="dialog"
          onClick={() => {
            setGalleryError(null);
            setGalleryOpen(true);
          }}
        >
          <span className={styles.label}>Setups prontos</span>
        </Button>
        <Button
          ref={viewButton}
          variant="ghost"
          icon={<EyeIcon />}
          aria-keyshortcuts={BACKSLASH_SHORTCUT}
          onClick={enterViewMode}
        >
          <span className={styles.label}>Visualizar</span>
        </Button>
        <span className={styles.separator} aria-hidden="true" />
        <SettingsMenu signedIn={signedIn} />
        <ThemeToggle />
        <div className={styles.account}>{account}</div>
        <SaveSetupPopover signedIn={signedIn} />
      </HeaderBar>
      <main ref={main} className={styles.main}>
        <h1 className="visually-hidden">{SITE_NAME}</h1>
        <p role="status" className="visually-hidden">
          {announcement}
        </p>
        <div ref={notice} className={styles.notice} inert={viewMode}>
          <BaseSceneNotice status={baseStatus} />
        </div>
        <section className={styles.stage} aria-label="Cena 3D do setup" data-shortcut-scope="">
          <SceneErrorBoundary>
            <SceneReveal framed={framed}>
              {(onReady) => (
                <EditableSceneView
                  scene={scene}
                  view={camera.view}
                  viewRequest={camera.request}
                  onCameraMove={handleCameraMove}
                  manifest={manifest}
                  lighting={lighting}
                  selectedGroup={openGroup}
                  frame={frame}
                  panelId={cardId}
                  onSlotSelect={openFromMarker}
                  onItemSelect={openFromItem}
                  onReady={onReady}
                  interiorOpen={interiorOpen}
                  viewOnly={viewMode}
                />
              )}
            </SceneReveal>
          </SceneErrorBoundary>
        </section>
        <ModelManifestContext value={manifest}>
          <section
            ref={card}
            id={sheetMode ? undefined : cardId}
            className={styles.card}
            aria-labelledby={sheetMode ? undefined : titleId}
            inert={!cardOpen || sheetMode}
            data-testid={sheetMode ? undefined : CARD_TEST_ID}
            data-shortcut-scope=""
          >
            {!sheetMode && shownGroup !== null && groupCard(shownGroup)}
          </section>
          {sheetMode && (
            <Drawer.Root
              open={cardOpen}
              onOpenChange={(open) => {
                if (!open) closeCard();
              }}
              modal={false}
              disablePointerDismissal
              swipeDirection="down"
            >
              <Drawer.Portal container={sheetHost}>
                <Drawer.Viewport className={styles.sheetViewport}>
                  <Drawer.Popup
                    id={cardId}
                    className={styles.sheet}
                    aria-labelledby={titleId}
                    data-testid={CARD_TEST_ID}
                    initialFocus={title}
                    finalFocus={() => dockButton(shownGroup)}
                    data-shortcut-scope=""
                  >
                    {/*
                     * Só a parte que rola fica no `Drawer.Content`: a Base UI
                     * ignora o arrasto do mouse que começa dentro dele (para
                     * selecionar e rolar), e a alça e o cabeçalho, fora dele,
                     * arrastam a folha com o mouse também.
                     */}
                    {shownGroup !== null &&
                      groupCard(
                        shownGroup,
                        <div className={styles.handle} data-testid={SHEET_HANDLE_TEST_ID} aria-hidden="true">
                          <span />
                        </div>,
                        Drawer.Content,
                      )}
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.Root>
          )}
        </ModelManifestContext>
        <div ref={setSheetHost} className={styles.sheetHost} />
        <div ref={sheetRuler} className={styles.sheetRuler} aria-hidden="true" />
        <div ref={bottom} className={styles.bottom} inert={viewMode} data-shortcut-scope="">
          <div className={styles.dock}>
            <GroupDock ref={dock} open={cardOpen ? openGroup : null} cardId={cardId} onToggle={toggleCard} />
          </div>
          <div className={styles.camera}>
            {hintShown && <CameraHint className={styles.hint} />}
            <CameraBar
              view={cameraView}
              onViewChange={changeView}
              canGoInside={hasPc}
              lighting={lighting}
              onLightingChange={changeLighting}
            />
          </div>
        </div>
        {viewMode && (
          <button
            ref={editButton}
            type="button"
            className={styles.edit}
            aria-keyshortcuts={`Escape ${BACKSLASH_SHORTCUT}`}
            data-shortcut-scope=""
            onClick={exitViewMode}
          >
            <PencilIcon />
            Editar
          </button>
        )}
        <UndoNotice message={undo} onDismiss={dismissUndo} />
      </main>
      <PresetGallery
        open={galleryOpen}
        onOpenChange={(open) => {
          setGalleryOpen(open);
          if (!open) setGalleryError(null);
        }}
        sceneEmpty={scene.itens.length === 0}
        error={galleryError}
        onChoose={choosePreset}
        onStartEmpty={startEmpty}
      />
    </div>
  );
}

/**
 * Duração e curva da entrada (`--ease-out`) ou da saída (`--ease-in`) do
 * cartão, lidas dos tokens: a câmera recentra no mesmo passo. Um objeto
 * novo a cada abrir ou fechar; com menos movimento, `null` (troca direta).
 */
function panelMotion(open: boolean): MotionTiming | null {
  return readMotionTiming(
    getComputedStyle(document.documentElement),
    "--dur-panel",
    open ? "--ease-out" : "--ease-in",
  );
}

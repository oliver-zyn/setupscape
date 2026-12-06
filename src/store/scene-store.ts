import { createStore, type StoreApi } from "zustand/vanilla";
import type { PublicProduct } from "@/lib/catalog/api";
import type { ModelManifest } from "@/lib/models/manifest";
import type { KeyboardFormat } from "@/lib/models/keyboard-layouts";
import type { DeskModelId } from "@/lib/scene/desks";
import * as edit from "@/lib/scene/edit";
import { addExtraWhereItFits, moveExtraWhereItFits } from "@/lib/scene/extra-fit";
import type { LedStripPlace } from "@/lib/scene/led-strips";
import { allowsPortrait, type MonitorIndex } from "@/lib/scene/monitors";
import { parseScene, type LightBarColor, type PcRgb, type RoomDecorPiece, type Scene } from "@/lib/scene/schema";
import type {
  DeskmatPattern,
  DrawerSide,
  MonitorOrientation,
  MonitorStand,
  MonitorWallpaper,
  PcPosition,
  SceneSurface,
  SlotGroupId,
} from "@/lib/scene/slots";

export interface SceneStoreState {
  /** A cena em edição: única fonte de verdade para renderizar e salvar. */
  scene: Scene;
  /** Grupo de slots aberto no painel. */
  selectedGroup: SlotGroupId | null;
  /** Peças já vistas nesta sessão (buscas e cargas por id), por id. */
  products: ReadonlyMap<string, PublicProduct>;
}

export interface SceneStoreActions {
  selectGroup(group: SlotGroupId | null): void;
  /**
   * Põe a peça onde a categoria manda: no slot (gabinete, monitor, teclado,
   * mouse, cadeira), no config do PC (armazenamento soma mais uma unidade) ou
   * nos extras. Assim nenhuma peça cai no slot errado.
   */
  chooseProduct(product: PublicProduct): void;
  setSlotItem(slot: edit.MainSlotId, produtoId: string): void;
  removeSlotItem(slot: edit.MainSlotId): void;
  /**
   * Acrescenta o extra na `superficie` (sem ela, na primeira que cabe, a
   * padrão primeiro). Não cabendo, recusa com o motivo (`SceneEditError`).
   * Com o `manifest`, decide com as medidas dos modelos, como a cena.
   */
  addExtra(product: PublicProduct, superficie?: SceneSurface, manifest?: ModelManifest | null): void;
  /** Leva o extra para outra superfície ("Onde fica"), se ele cabe lá; senão recusa com o motivo. */
  setExtraSurface(produtoId: string, superficie: SceneSurface, manifest?: ModelManifest | null): void;
  removeExtra(produtoId: string): void;
  setSlotColor(slot: edit.ColorableSlotId, cor: string | null): void;
  setExtraColor(produtoId: string, cor: string | null): void;
  setWallColor(cor: string): void;
  /** Cor da luz do quarto; a primeira liga a luz com a intensidade padrão. */
  setRoomLightColor(cor: string): void;
  /** Intensidade da luz do quarto, de 0 a 1 (só com uma cor escolhida). */
  setRoomLightIntensity(intensidade: number): void;
  /** "Sem luz colorida": tira a luz do quarto da cena. */
  removeRoomLight(): void;
  /** Liga ou apaga a fita de LED de um lugar; apagar a última tira as fitas da cena. */
  setLedStrip(place: LedStripPlace, on: boolean): void;
  /** Cor própria das fitas (só com alguma fita acesa). */
  setLedStripColor(cor: string): void;
  /** "Seguir a luz do quarto": tira a cor própria das fitas. */
  followRoomLightWithStrips(): void;
  /** Põe ou tira a prateleira da parede; tirar leva o painel e a fita dela. */
  setWallShelf(on: boolean): void;
  /** Cor da tábua da prateleira (só com ela na cena). */
  setWallShelfColor(cor: string): void;
  /** A prateleira volta ao branco padrão. */
  resetWallShelfColor(): void;
  /** Liga ou apaga o painel hexagonal sob a prateleira. */
  setHexPanel(on: boolean): void;
  /** Cor própria do painel hexagonal (só com ele ligado). */
  setHexPanelColor(cor: string): void;
  /** "Seguir a luz do quarto": tira a cor própria do painel. */
  followRoomLightWithHexPanel(): void;
  /** Põe ou tira o tapete felpudo, o banquinho ou o painel ripado. */
  setRoomDecor(piece: RoomDecorPiece, on: boolean): void;
  /** Cor da peça do quarto vestido (só com ela na cena). */
  setRoomDecorColor(piece: RoomDecorPiece, cor: string): void;
  /** A peça do quarto vestido volta à cor do catálogo. */
  resetRoomDecorColor(piece: RoomDecorPiece): void;
  setDeskColor(cor: string): void;
  /** Outra mesa: as peças seguem para os encaixes dela. */
  setDeskModel(modelo: DeskModelId): void;
  setDrawerSide(lado: DrawerSide): void;
  /** Peça do monitor `index`; um ultrawide fica em paisagem. */
  setMonitor(index: MonitorIndex, product: PublicProduct): void;
  /** O segundo monitor, uma cópia do principal em paisagem. */
  addSecondMonitor(): void;
  removeMonitor(index: MonitorIndex): void;
  /** Põe ou tira a barra de luz no topo do monitor 1. */
  setLightBar(on: boolean): void;
  /** Cor da barra de luz: `#rrggbb`, `ambiente` (segue a luz do quarto) ou `null` (a branca quente padrão). */
  setLightBarColor(cor: LightBarColor | null): void;
  setMonitorOrientation(index: MonitorIndex, orientacao: MonitorOrientation): void;
  /** Pé ou braço, para todos os monitores; o segundo que chegar depois herda. */
  setMonitorStand(suporte: MonitorStand): void;
  /** Papel de parede da tela do monitor `index`; `null` volta à tela padrão. */
  setMonitorWallpaper(index: MonitorIndex, papel: MonitorWallpaper | null): void;
  /** Outro tamanho do tapete, com a cor escolhida mantida. */
  setDeskmatSize(product: PublicProduct): void;
  /** Formato do teclado; `null` volta ao "Auto" (o que o catálogo inferiu). */
  setKeyboardFormat(formato: KeyboardFormat | null): void;
  /** Liga ou tira o apoio de pulso do teclado. */
  setWristRest(on: boolean): void;
  /** Cor do apoio de pulso (só com ele ligado). */
  setWristRestColor(cor: string): void;
  /** O apoio de pulso volta à cor do catálogo. */
  resetWristRestColor(): void;
  /** Desenho na face de cima do tapete; "liso" volta ao tapete numa cor só. */
  setDeskmatPattern(desenho: DeskmatPattern): void;
  setPcPart(key: edit.PcPartKey, produtoId: string | null): void;
  setPcPosition(posicao: PcPosition | null): void;
  /** Cor do RGB do PC: `#rrggbb`, `ambiente` (segue a luz do quarto) ou `null` (o azul padrão). */
  setPcRgb(rgb: PcRgb | null): void;
  addPcStorage(produtoId: string): void;
  removePcStorage(index: number): void;
  /** Guarda as peças no cache, trocando a versão antiga do mesmo id. */
  rememberProducts(products: readonly PublicProduct[]): void;
  /**
   * Troca a cena inteira (um modelo de "Começar de um modelo"), validada, e
   * guarda as peças dela no cache, num aviso só; o grupo aberto fecha. Cena
   * inválida lança `SceneEditError` sem mudar nada.
   */
  replaceScene(scene: Scene, products: readonly PublicProduct[]): void;
}

export type SceneStore = SceneStoreState & SceneStoreActions;
export type SceneStoreApi = StoreApi<SceneStore>;

type ProductCache = SceneStoreState["products"];

/**
 * Um store por tela de edição, criado com a cena recebida por props (nunca um
 * store global: no servidor ele seria dividido entre pedidos). As ações só
 * chamam as funções puras de `edit.ts`; argumento inválido lança
 * `SceneEditError` sem mudar o estado, e ação sem efeito não avisa ninguém.
 * `initialProducts` já entram no cache (peças lidas no servidor, como na
 * página pública).
 */
export function createSceneStore(
  initialScene: Scene,
  initialProducts: readonly PublicProduct[] = [],
): SceneStoreApi {
  return createStore<SceneStore>()((set) => {
    const change = (apply: (scene: Scene) => Scene) =>
      set((state) => {
        const scene = apply(state.scene);
        return scene === state.scene ? state : { scene };
      });

    /** Edita com a peça no cache (se ainda não estava), num aviso só. */
    const changeWith = (
      product: PublicProduct,
      apply: (scene: Scene, lookup: (id: string) => PublicProduct | undefined) => Scene,
    ) =>
      set((state) => {
        const products = withProduct(state.products, product);
        const scene = apply(state.scene, (id) => products.get(id));
        if (scene === state.scene && products === state.products) return state;
        return { scene, products };
      });

    return {
      scene: initialScene,
      selectedGroup: null,
      products: new Map(initialProducts.map((product) => [product.id, product])),

      selectGroup: (group) =>
        set((state) => (state.selectedGroup === group ? state : { selectedGroup: group })),
      chooseProduct: (product) => changeWith(product, (scene, lookup) => placeProduct(scene, product, lookup)),
      setSlotItem: (slot, produtoId) => change((scene) => edit.setSlotItem(scene, slot, produtoId)),
      removeSlotItem: (slot) => change((scene) => edit.removeSlotItem(scene, slot)),
      addExtra: (product, superficie, manifest = null) =>
        changeWith(product, (scene, lookup) => addExtraWhereItFits(scene, product, lookup, manifest, superficie)),
      setExtraSurface: (produtoId, superficie, manifest = null) =>
        set((state) => {
          const product = state.products.get(produtoId);
          if (!product) {
            throw new edit.SceneEditError("a peça do extra ainda não carregou: tente de novo em instantes");
          }
          const lookup = (id: string) => state.products.get(id);
          const scene = moveExtraWhereItFits(state.scene, product, lookup, manifest, superficie);
          return scene === state.scene ? state : { scene };
        }),
      removeExtra: (produtoId) => change((scene) => edit.removeExtra(scene, produtoId)),
      setSlotColor: (slot, cor) => change((scene) => edit.setSlotColor(scene, slot, cor)),
      setExtraColor: (produtoId, cor) =>
        change((scene) => edit.setExtraColor(scene, produtoId, cor)),
      setWallColor: (cor) => change((scene) => edit.setWallColor(scene, cor)),
      setRoomLightColor: (cor) => change((scene) => edit.setRoomLightColor(scene, cor)),
      setRoomLightIntensity: (intensidade) =>
        change((scene) => edit.setRoomLightIntensity(scene, intensidade)),
      removeRoomLight: () => change(edit.removeRoomLight),
      setLedStrip: (place, on) => change((scene) => edit.setLedStrip(scene, place, on)),
      setLedStripColor: (cor) => change((scene) => edit.setLedStripColor(scene, cor)),
      followRoomLightWithStrips: () => change(edit.followRoomLightWithStrips),
      setWallShelf: (on) => change((scene) => edit.setWallShelf(scene, on)),
      setWallShelfColor: (cor) => change((scene) => edit.setWallShelfColor(scene, cor)),
      resetWallShelfColor: () => change(edit.resetWallShelfColor),
      setHexPanel: (on) => change((scene) => edit.setHexPanel(scene, on)),
      setHexPanelColor: (cor) => change((scene) => edit.setHexPanelColor(scene, cor)),
      followRoomLightWithHexPanel: () => change(edit.followRoomLightWithHexPanel),
      setRoomDecor: (piece, on) => change((scene) => edit.setRoomDecor(scene, piece, on)),
      setRoomDecorColor: (piece, cor) => change((scene) => edit.setRoomDecorColor(scene, piece, cor)),
      resetRoomDecorColor: (piece) => change((scene) => edit.resetRoomDecorColor(scene, piece)),
      setDeskColor: (cor) => change((scene) => edit.setDeskColor(scene, cor)),
      setDeskModel: (modelo) => change((scene) => edit.setDeskModel(scene, modelo)),
      setDrawerSide: (lado) => change((scene) => edit.setDrawerSide(scene, lado)),
      setMonitor: (index, product) =>
        changeWith(product, (scene) => placeMonitor(scene, index, product)),
      addSecondMonitor: () => change(edit.addSecondMonitor),
      removeMonitor: (index) => change((scene) => edit.removeMonitor(scene, index)),
      setLightBar: (on) => change((scene) => edit.setLightBar(scene, on)),
      setLightBarColor: (cor) => change((scene) => edit.setLightBarColor(scene, cor)),
      setMonitorOrientation: (index, orientacao) =>
        change((scene) => edit.setMonitorOrientation(scene, index, orientacao)),
      setMonitorStand: (suporte) => change((scene) => edit.setMonitorStand(scene, suporte)),
      setMonitorWallpaper: (index, papel) =>
        change((scene) => edit.setMonitorWallpaper(scene, index, papel)),
      setDeskmatSize: (product) =>
        changeWith(product, (scene) => edit.setDeskmatSize(scene, product.id)),
      setKeyboardFormat: (formato) => change((scene) => edit.setKeyboardFormat(scene, formato)),
      setWristRest: (on) => change((scene) => edit.setWristRest(scene, on)),
      setWristRestColor: (cor) => change((scene) => edit.setWristRestColor(scene, cor)),
      resetWristRestColor: () => change(edit.resetWristRestColor),
      setDeskmatPattern: (desenho) => change((scene) => edit.setDeskmatPattern(scene, desenho)),
      setPcPart: (key, produtoId) => change((scene) => edit.setPcPart(scene, key, produtoId)),
      setPcPosition: (posicao) => change((scene) => edit.setPcPosition(scene, posicao)),
      setPcRgb: (rgb) => change((scene) => edit.setPcRgb(scene, rgb)),
      addPcStorage: (produtoId) => change((scene) => edit.addPcStorage(scene, produtoId)),
      removePcStorage: (index) => change((scene) => edit.removePcStorage(scene, index)),

      rememberProducts: (products) => {
        if (products.length === 0) return;
        set((state) => {
          const next = new Map(state.products);
          for (const product of products) next.set(product.id, product);
          return { products: next };
        });
      },
      replaceScene: (scene, products) => {
        const parsed = parseScene(scene);
        if (!parsed.ok) throw new edit.SceneEditError(`cena inválida: ${parsed.error}`);
        set((state) => {
          const next = new Map(state.products);
          for (const product of products) next.set(product.id, product);
          return { scene: parsed.scene, products: next, selectedGroup: null };
        });
      },
    };
  });
}

function placeProduct(
  scene: Scene,
  product: PublicProduct,
  lookup: (id: string) => PublicProduct | undefined,
): Scene {
  const placement = edit.placementOf(product.categoria);
  switch (placement.kind) {
    case "slot":
      return placement.slot === "monitor"
        ? placeMonitor(scene, 0, product)
        : edit.setSlotItem(scene, placement.slot, product.id);
    case "pc_config":
      return placement.key === "armazenamento"
        ? edit.addPcStorage(scene, product.id)
        : edit.setPcPart(scene, placement.key, product.id);
    case "extra":
      return addExtraWhereItFits(scene, product, lookup, null);
  }
}

/** O monitor no lugar `index`, em paisagem se a peça não fica em retrato. */
export function placeMonitor(scene: Scene, index: MonitorIndex, product: PublicProduct): Scene {
  const orientacao = allowsPortrait(product) ? undefined : "paisagem";
  return edit.setMonitorProduct(scene, index, product.id, orientacao);
}

/**
 * O cache com a peça. Se o id já está, fica a versão do cache (as buscas e
 * cargas por id já a atualizam) e o mapa não muda.
 */
function withProduct(products: ProductCache, product: PublicProduct): ProductCache {
  return products.has(product.id) ? products : new Map(products).set(product.id, product);
}

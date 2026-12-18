import { createStore, type StoreApi } from "zustand/vanilla";
import type { ModelManifest } from "@/lib/models/manifest";
import type { KeyboardFormat } from "@/lib/models/keyboard-layouts";
import type {
  CaseFanCount,
  CaseSide,
  CaseSize,
  CaseStyle,
  ChairType,
  DeskmatSize,
  GpuFanCount,
  MonitorFormat,
} from "@/lib/pieces/options";
import type {
  BoardSize,
  CoolerType,
  FanCount,
  FanPlace,
  GpuKind,
  GpuMount,
  PumpFace,
  RadiatorPlace,
  RadiatorSize,
  RamCount,
} from "@/lib/pieces/interior";
import type { EditorGroupId } from "@/lib/editor/groups";
import type { DeskModelId } from "@/lib/scene/desks";
import * as edit from "@/lib/scene/edit";
import * as interior from "@/lib/scene/edit-interior";
import { addExtraWhereItFits, moveExtraWhereItFits, setExtraVariantWhereItFits } from "@/lib/scene/extra-fit";
import type { LedStripPlace } from "@/lib/scene/led-strips";
import type { MonitorIndex } from "@/lib/scene/monitors";
import {
  parseScene,
  type LightBarColor,
  type PcRgb,
  type RoomDecorPiece,
  type Scene,
  type SceneLight,
} from "@/lib/scene/schema";
import type {
  DeskmatPattern,
  DrawerSide,
  MonitorOrientation,
  MonitorStand,
  MonitorWallpaper,
  PcPosition,
  SceneSurface,
  SecondMonitorSide,
} from "@/lib/scene/slots";

export interface SceneStoreState {
  /** A cena em edição: única fonte de verdade para renderizar e salvar. */
  scene: Scene;
  /** Grupo do editor aberto no cartão (ou na folha, no celular). */
  selectedGroup: EditorGroupId | null;
  /** "Ver por dentro" aberto: a câmera no interior do PC. Fecha quando o PC sai ou a cena troca. */
  interiorView: boolean;
}

export interface SceneStoreActions {
  selectGroup(group: EditorGroupId | null): void;
  /** Abre ou fecha o "Ver por dentro"; sem PC na cena, fica fechado. */
  setInteriorView(open: boolean): void;
  /** Põe a peça padrão do slot ("Adicionar"); com o slot ocupado, não muda nada. */
  addSlotItem(slot: edit.MainSlotId): void;
  removeSlotItem(slot: edit.MainSlotId): void;
  /**
   * Acrescenta um extra do tipo (e da variante) na `superficie` (sem ela, na
   * primeira que cabe, a padrão primeiro). Não cabendo, recusa com o motivo
   * (`SceneEditError`). Com o `manifest`, decide com as medidas dos modelos,
   * como a cena.
   */
  addExtra(extra: edit.ExtraChoice, superficie?: SceneSurface, manifest?: ModelManifest | null): void;
  /** Leva o extra `index` para outra superfície ("Onde fica"), se ele cabe lá; senão recusa com o motivo. */
  setExtraSurface(index: number, superficie: SceneSurface, manifest?: ModelManifest | null): void;
  removeExtra(index: number): void;
  /**
   * A variante do extra `index` ("Estilo", "Tamanho"): fica onde está se cabe,
   * senão na primeira superfície da regra em que cabe; não cabendo, recusa com
   * o motivo.
   */
  setExtraVariant(index: number, variante: string, manifest?: ModelManifest | null): void;
  setSlotColor(slot: edit.ColorableSlotId, cor: string | null): void;
  setExtraColor(index: number, cor: string | null): void;
  setWallColor(cor: string): void;
  /** A luz em que o setup abre e fica salvo: de dia ou de noite. */
  setSceneLight(luz: SceneLight): void;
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
  /** A peça do quarto vestido volta à cor padrão. */
  resetRoomDecorColor(piece: RoomDecorPiece): void;
  setDeskColor(cor: string): void;
  /** Outra mesa: as peças seguem para os encaixes dela. */
  setDeskModel(modelo: DeskModelId): void;
  setDrawerSide(lado: DrawerSide): void;
  /** Formato do monitor `index`; sem monitor, o principal entra nele. */
  setMonitorFormat(index: MonitorIndex, formato: MonitorFormat): void;
  /** Polegadas do monitor `index`, entre as do formato dele. */
  setMonitorSize(index: MonitorIndex, tamanho: number): void;
  setMonitorColor(index: MonitorIndex, cor: string | null): void;
  /** O segundo monitor, uma cópia do principal em paisagem. */
  addSecondMonitor(): void;
  removeMonitor(index: MonitorIndex): void;
  /** De que lado do principal fica o segundo monitor ("direita" tira o campo). */
  setSecondMonitorSide(lado: SecondMonitorSide): void;
  /** Põe ou tira a barra de luz no topo do monitor 1. */
  setLightBar(on: boolean): void;
  /** Cor da barra de luz: `#rrggbb`, `ambiente` (segue a luz do quarto) ou `null` (a branca quente padrão). */
  setLightBarColor(cor: LightBarColor | null): void;
  setMonitorOrientation(index: MonitorIndex, orientacao: MonitorOrientation): void;
  /** Pé ou braço, para todos os monitores; o segundo que chegar depois herda. */
  setMonitorStand(suporte: MonitorStand): void;
  /** Papel de parede da tela do monitor `index`; `null` volta à tela padrão. */
  setMonitorWallpaper(index: MonitorIndex, papel: MonitorWallpaper | null): void;
  /** Outro tamanho do tapete, com a cor e o desenho mantidos. */
  setDeskmatSize(tamanho: DeskmatSize): void;
  setKeyboardFormat(formato: KeyboardFormat): void;
  /** Liga ou tira o apoio de pulso do teclado. */
  setWristRest(on: boolean): void;
  /** Cor do apoio de pulso (só com ele ligado). */
  setWristRestColor(cor: string): void;
  /** O apoio de pulso volta à cor padrão. */
  resetWristRestColor(): void;
  /** Desenho na face de cima do tapete; "liso" volta ao tapete numa cor só. */
  setDeskmatPattern(desenho: DeskmatPattern): void;
  setChairType(tipo: ChairType): void;
  setCaseSize(tamanho: CaseSize): void;
  setCaseStyle(estilo: CaseStyle): void;
  setCaseSide(lateral: CaseSide): void;
  setCaseFans(ventoinhas: CaseFanCount): void;
  /** Põe ou tira a placa de vídeo do PC. */
  setGpu(on: boolean): void;
  setGpuFans(ventoinhas: GpuFanCount): void;
  setGpuColor(cor: string | null): void;
  /** O tipo da placa de vídeo: 1, 2 ou 3 ventoinhas, ou a de turbina. */
  setGpuKind(kind: GpuKind): void;
  setGpuMount(montagem: GpuMount): void;
  setGpuRgb(on: boolean): void;
  /** "Luz colorida" do gabinete: o RGB de todas as peças de dentro, aceso ou apagado. */
  setPcLights(on: boolean): void;
  /*
   * O interior do PC (`edit-interior.ts`): o que não cabe no gabinete é
   * recusado com o motivo do painel; o padrão tira o campo.
   */
  setBoardSize(tamanho: BoardSize): void;
  setBoardColor(cor: string | null): void;
  setCoolerType(tipo: CoolerType): void;
  setRadiatorSize(radiador: RadiatorSize): void;
  setRadiatorPlace(lugar: RadiatorPlace): void;
  setPumpFace(bomba: PumpFace): void;
  setCoolerColor(cor: string | null): void;
  setCoolerRgb(on: boolean): void;
  setRamCount(pentes: RamCount): void;
  setRamRgb(on: boolean): void;
  setRamColor(cor: string | null): void;
  setPsuColor(cor: string | null): void;
  setFanCount(lugar: FanPlace, quantidade: FanCount): void;
  setFansRgb(on: boolean): void;
  setFansColor(cor: string | null): void;
  setCables(on: boolean): void;
  setCablesColor(cor: string | null): void;
  setPcPosition(posicao: PcPosition | null): void;
  /** Cor do RGB do PC: `#rrggbb`, `ambiente` (segue a luz do quarto) ou `null` (o azul padrão). */
  setPcRgb(rgb: PcRgb | null): void;
  /**
   * Troca a cena inteira (um modelo de "Começar de um modelo"), validada; o
   * grupo aberto fecha. Cena inválida lança `SceneEditError` sem mudar nada.
   */
  replaceScene(scene: Scene): void;
}

export type SceneStore = SceneStoreState & SceneStoreActions;
export type SceneStoreApi = StoreApi<SceneStore>;

/**
 * Um store por tela de edição, criado com a cena recebida por props (nunca um
 * store global: no servidor ele seria dividido entre pedidos). As ações só
 * chamam as funções puras de `edit.ts`; argumento inválido lança
 * `SceneEditError` sem mudar o estado, e ação sem efeito não avisa ninguém.
 */
export function createSceneStore(initialScene: Scene): SceneStoreApi {
  return createStore<SceneStore>()((set) => {
    const change = (apply: (scene: Scene) => Scene) =>
      set((state) => {
        const scene = apply(state.scene);
        return scene === state.scene ? state : { scene };
      });

    return {
      scene: initialScene,
      selectedGroup: null,
      interiorView: false,

      selectGroup: (group) =>
        set((state) => (state.selectedGroup === group ? state : { selectedGroup: group })),
      setInteriorView: (open) =>
        set((state) => {
          const next = open && state.scene.itens.some((item) => item.slot === "pc");
          return state.interiorView === next ? state : { interiorView: next };
        }),
      addSlotItem: (slot) => change((scene) => edit.addSlotItem(scene, slot)),
      removeSlotItem: (slot) =>
        set((state) => {
          const scene = edit.removeSlotItem(state.scene, slot);
          if (scene === state.scene) return state;
          return slot === "pc" ? { scene, interiorView: false } : { scene };
        }),
      addExtra: (extra, superficie, manifest = null) =>
        change((scene) => addExtraWhereItFits(scene, extra, manifest, superficie)),
      setExtraSurface: (index, superficie, manifest = null) =>
        change((scene) => moveExtraWhereItFits(scene, index, manifest, superficie)),
      removeExtra: (index) => change((scene) => edit.removeExtra(scene, index)),
      setExtraVariant: (index, variante, manifest = null) =>
        change((scene) => setExtraVariantWhereItFits(scene, index, variante, manifest)),
      setSlotColor: (slot, cor) => change((scene) => edit.setSlotColor(scene, slot, cor)),
      setExtraColor: (index, cor) => change((scene) => edit.setExtraColor(scene, index, cor)),
      setWallColor: (cor) => change((scene) => edit.setWallColor(scene, cor)),
      setSceneLight: (luz) => change((scene) => edit.setSceneLight(scene, luz)),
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
      setMonitorFormat: (index, formato) => change((scene) => edit.setMonitorFormat(scene, index, formato)),
      setMonitorSize: (index, tamanho) => change((scene) => edit.setMonitorSize(scene, index, tamanho)),
      setMonitorColor: (index, cor) => change((scene) => edit.setMonitorColor(scene, index, cor)),
      addSecondMonitor: () => change(edit.addSecondMonitor),
      removeMonitor: (index) => change((scene) => edit.removeMonitor(scene, index)),
      setSecondMonitorSide: (lado) => change((scene) => edit.setSecondMonitorSide(scene, lado)),
      setLightBar: (on) => change((scene) => edit.setLightBar(scene, on)),
      setLightBarColor: (cor) => change((scene) => edit.setLightBarColor(scene, cor)),
      setMonitorOrientation: (index, orientacao) =>
        change((scene) => edit.setMonitorOrientation(scene, index, orientacao)),
      setMonitorStand: (suporte) => change((scene) => edit.setMonitorStand(scene, suporte)),
      setMonitorWallpaper: (index, papel) =>
        change((scene) => edit.setMonitorWallpaper(scene, index, papel)),
      setDeskmatSize: (tamanho) => change((scene) => edit.setDeskmatSize(scene, tamanho)),
      setKeyboardFormat: (formato) => change((scene) => edit.setKeyboardFormat(scene, formato)),
      setWristRest: (on) => change((scene) => edit.setWristRest(scene, on)),
      setWristRestColor: (cor) => change((scene) => edit.setWristRestColor(scene, cor)),
      resetWristRestColor: () => change(edit.resetWristRestColor),
      setDeskmatPattern: (desenho) => change((scene) => edit.setDeskmatPattern(scene, desenho)),
      setChairType: (tipo) => change((scene) => edit.setChairType(scene, tipo)),
      setCaseSize: (tamanho) => change((scene) => edit.setCaseSize(scene, tamanho)),
      setCaseStyle: (estilo) => change((scene) => edit.setCaseStyle(scene, estilo)),
      setCaseSide: (lateral) => change((scene) => edit.setCaseSide(scene, lateral)),
      setCaseFans: (ventoinhas) => change((scene) => edit.setCaseFans(scene, ventoinhas)),
      setGpu: (on) => change((scene) => edit.setGpu(scene, on)),
      setGpuFans: (ventoinhas) => change((scene) => edit.setGpuFans(scene, ventoinhas)),
      setGpuColor: (cor) => change((scene) => edit.setGpuColor(scene, cor)),
      setGpuKind: (kind) => change((scene) => interior.setGpuKind(scene, kind)),
      setGpuMount: (montagem) => change((scene) => interior.setGpuMount(scene, montagem)),
      setGpuRgb: (on) => change((scene) => interior.setGpuRgb(scene, on)),
      setPcLights: (on) => change((scene) => interior.setPcLights(scene, on)),
      setBoardSize: (tamanho) => change((scene) => interior.setBoardSize(scene, tamanho)),
      setBoardColor: (cor) => change((scene) => interior.setBoardColor(scene, cor)),
      setCoolerType: (tipo) => change((scene) => interior.setCoolerType(scene, tipo)),
      setRadiatorSize: (radiador) => change((scene) => interior.setRadiatorSize(scene, radiador)),
      setRadiatorPlace: (lugar) => change((scene) => interior.setRadiatorPlace(scene, lugar)),
      setPumpFace: (bomba) => change((scene) => interior.setPumpFace(scene, bomba)),
      setCoolerColor: (cor) => change((scene) => interior.setCoolerColor(scene, cor)),
      setCoolerRgb: (on) => change((scene) => interior.setCoolerRgb(scene, on)),
      setRamCount: (pentes) => change((scene) => interior.setRamCount(scene, pentes)),
      setRamRgb: (on) => change((scene) => interior.setRamRgb(scene, on)),
      setRamColor: (cor) => change((scene) => interior.setRamColor(scene, cor)),
      setPsuColor: (cor) => change((scene) => interior.setPsuColor(scene, cor)),
      setFanCount: (lugar, quantidade) => change((scene) => interior.setFanCount(scene, lugar, quantidade)),
      setFansRgb: (on) => change((scene) => interior.setFansRgb(scene, on)),
      setFansColor: (cor) => change((scene) => interior.setFansColor(scene, cor)),
      setCables: (on) => change((scene) => interior.setCables(scene, on)),
      setCablesColor: (cor) => change((scene) => interior.setCablesColor(scene, cor)),
      setPcPosition: (posicao) => change((scene) => edit.setPcPosition(scene, posicao)),
      setPcRgb: (rgb) => change((scene) => edit.setPcRgb(scene, rgb)),
      replaceScene: (scene) => {
        const parsed = parseScene(scene);
        if (!parsed.ok) throw new edit.SceneEditError(`cena inválida: ${parsed.error}`);
        set({ scene: parsed.scene, selectedGroup: null, interiorView: false });
      },
    };
  });
}

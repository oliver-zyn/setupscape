import type { SlotId } from "@/lib/scene/slots";

/**
 * Categorias das peças desenhadas na cena: cada uma tem a caixa genérica
 * (a peça sem modelo no manifesto vira uma caixa na cor da categoria) e o
 * rótulo da lista de peças e do card. As peças de dentro do PC que ainda não
 * são desenhadas (processador, memória, armazenamento, fonte) não entram.
 */
export const CATEGORY_IDS = [
  "pc_case",
  "gpu",
  "monitor",
  "keyboard",
  "mouse",
  "deskmat",
  "chair",
  "headset",
  "lamp",
  "plant",
  "poster",
  "monitor_arm",
  "led_strip",
  "monitor_light_bar",
  "wall_shelf",
  "hex_panel",
  "clock",
  "speaker",
  "mic_arm",
  "webcam",
  "headset_stand",
  "gamepad",
  "figure",
  "rug",
  "stool",
  "slat_panel",
  "dreamcatcher",
  "star_projector",
  "wrist_rest",
] as const;

export type CategoryId = (typeof CATEGORY_IDS)[number];

export interface CategoryInfo {
  label: string;
  /** Slot da cena de onde a peça vem (a placa de vídeo, do PC; o braço, do monitor). */
  slot: SlotId;
  /** Cor da caixa genérica usada quando a peça não tem modelo 3D. */
  boxColor: string;
}

export const CATEGORIES: Readonly<Record<CategoryId, Readonly<CategoryInfo>>> = {
  pc_case: { label: "Gabinete", slot: "pc", boxColor: "#4a4e69" },
  gpu: { label: "Placa de vídeo", slot: "pc", boxColor: "#3d5afe" },
  monitor: { label: "Monitor", slot: "monitor", boxColor: "#22223b" },
  keyboard: { label: "Teclado", slot: "teclado", boxColor: "#8d99ae" },
  mouse: { label: "Mouse", slot: "mouse", boxColor: "#adb5bd" },
  deskmat: { label: "Mousepad ou desk mat", slot: "tapete", boxColor: "#5c677d" },
  chair: { label: "Cadeira", slot: "cadeira", boxColor: "#e76f51" },
  headset: { label: "Headset", slot: "extra", boxColor: "#f4a261" },
  lamp: { label: "Luminária", slot: "extra", boxColor: "#ffd166" },
  plant: { label: "Planta", slot: "extra", boxColor: "#52b788" },
  poster: { label: "Pôster", slot: "extra", boxColor: "#c9ada7" },
  // O braço entra pelo suporte do monitor.
  monitor_arm: { label: "Suporte do monitor", slot: "monitor", boxColor: "#5c5f6e" },
  // A fita de LED entra pelos interruptores "Fitas de LED" do painel da cena.
  led_strip: { label: "Fita de LED", slot: "extra", boxColor: "#c4c7cc" },
  // A barra de luz entra pelo interruptor "Barra de luz" do grupo do monitor, no topo do monitor 1.
  monitor_light_bar: { label: "Barra de luz", slot: "monitor", boxColor: "#5c5f6e" },
  // A prateleira e o painel hexagonal entram pelo grupo "Prateleira" do painel da cena.
  wall_shelf: { label: "Prateleira", slot: "extra", boxColor: "#d8d2c8" },
  hex_panel: { label: "Painel hexagonal de LED", slot: "extra", boxColor: "#7b6cf6" },
  clock: { label: "Relógio", slot: "extra", boxColor: "#e8735c" },
  speaker: { label: "Caixas de som", slot: "extra", boxColor: "#b08968" },
  mic_arm: { label: "Microfone", slot: "extra", boxColor: "#6d6875" },
  webcam: { label: "Webcam", slot: "extra", boxColor: "#495057" },
  headset_stand: { label: "Suporte de headset", slot: "extra", boxColor: "#9d8189" },
  gamepad: { label: "Controle", slot: "extra", boxColor: "#5e548e" },
  figure: { label: "Figura", slot: "extra", boxColor: "#b8c0ff" },
  // O tapete, o banquinho e o painel ripado entram pelo grupo "Decoração" do painel da cena.
  rug: { label: "Tapete felpudo", slot: "extra", boxColor: "#e9e4f0" },
  stool: { label: "Banquinho", slot: "extra", boxColor: "#9a8c98" },
  slat_panel: { label: "Painel ripado", slot: "extra", boxColor: "#b08968" },
  dreamcatcher: { label: "Apanhador de sonhos", slot: "extra", boxColor: "#d8c3a5" },
  star_projector: { label: "Projetor de estrelas", slot: "extra", boxColor: "#3c3a52" },
  // Entra pelo interruptor "Apoio de pulso" do teclado, na frente dele.
  wrist_rest: { label: "Apoio de pulso", slot: "teclado", boxColor: "#4a4e69" },
};

/** Categorias dos extras escolhidos em "Adicionar extra" (`EXTRA_TYPES` de `options.ts`). */
export const EXTRA_CATEGORY_IDS = [
  "headset",
  "lamp",
  "plant",
  "poster",
  "clock",
  "speaker",
  "mic_arm",
  "webcam",
  "headset_stand",
  "gamepad",
  "figure",
  "dreamcatcher",
  "star_projector",
] as const satisfies readonly CategoryId[];

export type ExtraCategoryId = (typeof EXTRA_CATEGORY_IDS)[number];

export function isExtraCategory(categoria: CategoryId): categoria is ExtraCategoryId {
  return (EXTRA_CATEGORY_IDS as readonly CategoryId[]).includes(categoria);
}

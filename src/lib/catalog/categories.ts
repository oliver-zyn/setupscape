export const CATEGORY_IDS = [
  "pc_case",
  "cpu",
  "gpu",
  "ram",
  "storage",
  "psu",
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

/** Slot da cena onde a peça entra (mesmos ids de `src/lib/scene/slots.ts`). */
export type CatalogSlot = "pc" | "monitor" | "teclado" | "mouse" | "tapete" | "cadeira" | "extra";

/** Chave do `config` do PC na cena (`src/lib/scene/schema.ts`). */
export type PcConfigKey = "cpu" | "gpu" | "ram" | "armazenamento" | "fonte";

export interface CategoryInfo {
  label: string;
  slot: CatalogSlot;
  /** Presente nas peças que entram na configuração do PC, não na mesa. */
  pcConfigKey?: PcConfigKey;
  /** Cor da caixa genérica usada quando a peça não tem modelo 3D. */
  boxColor: string;
  /**
   * Peça que a montagem põe sozinha (o braço do monitor, pelo `suporte` do
   * monitor; a fita de LED, pelas `fitas` da cena; a prateleira e o painel
   * hexagonal, pela `prateleira` da cena; o tapete felpudo, o banquinho e o
   * painel ripado, pela `decoracao` da cena; o apoio de pulso, pelo
   * `apoio_pulso` do teclado): fica fora dos seletores e da busca do catálogo.
   */
  hidden?: true;
}

export const CATEGORIES: Readonly<Record<CategoryId, Readonly<CategoryInfo>>> = {
  pc_case: { label: "Gabinete", slot: "pc", boxColor: "#4a4e69" },
  cpu: { label: "Processador", slot: "pc", pcConfigKey: "cpu", boxColor: "#9a8c98" },
  gpu: { label: "Placa de vídeo", slot: "pc", pcConfigKey: "gpu", boxColor: "#3d5afe" },
  ram: { label: "Memória RAM", slot: "pc", pcConfigKey: "ram", boxColor: "#2a9d8f" },
  storage: {
    label: "Armazenamento",
    slot: "pc",
    pcConfigKey: "armazenamento",
    boxColor: "#e9c46a",
  },
  psu: { label: "Fonte", slot: "pc", pcConfigKey: "fonte", boxColor: "#6c757d" },
  monitor: { label: "Monitor", slot: "monitor", boxColor: "#22223b" },
  keyboard: { label: "Teclado", slot: "teclado", boxColor: "#8d99ae" },
  mouse: { label: "Mouse", slot: "mouse", boxColor: "#adb5bd" },
  deskmat: { label: "Mousepad ou desk mat", slot: "tapete", boxColor: "#5c677d" },
  chair: { label: "Cadeira", slot: "cadeira", boxColor: "#e76f51" },
  headset: { label: "Headset", slot: "extra", boxColor: "#f4a261" },
  lamp: { label: "Luminária", slot: "extra", boxColor: "#ffd166" },
  plant: { label: "Planta", slot: "extra", boxColor: "#52b788" },
  poster: { label: "Pôster", slot: "extra", boxColor: "#c9ada7" },
  monitor_arm: { label: "Suporte do monitor", slot: "monitor", boxColor: "#5c5f6e", hidden: true },
  // A fita de LED entra pelos interruptores "Fitas de LED" do painel da cena.
  led_strip: { label: "Fita de LED", slot: "extra", boxColor: "#c4c7cc", hidden: true },
  // A barra de luz entra pelo interruptor "Barra de luz" do grupo do monitor, no topo do monitor 1.
  monitor_light_bar: { label: "Barra de luz", slot: "monitor", boxColor: "#5c5f6e", hidden: true },
  // A prateleira e o painel hexagonal entram pelo grupo "Prateleira" do painel da cena.
  wall_shelf: { label: "Prateleira", slot: "extra", boxColor: "#d8d2c8", hidden: true },
  hex_panel: { label: "Painel hexagonal de LED", slot: "extra", boxColor: "#7b6cf6", hidden: true },
  // Acessórios da rodada 3b: extras escolhidos nas abas de "Adicionar extra".
  clock: { label: "Relógio", slot: "extra", boxColor: "#e8735c" },
  speaker: { label: "Caixas de som", slot: "extra", boxColor: "#b08968" },
  mic_arm: { label: "Microfone", slot: "extra", boxColor: "#6d6875" },
  webcam: { label: "Webcam", slot: "extra", boxColor: "#495057" },
  headset_stand: { label: "Suporte de headset", slot: "extra", boxColor: "#9d8189" },
  gamepad: { label: "Controle", slot: "extra", boxColor: "#5e548e" },
  figure: { label: "Figura", slot: "extra", boxColor: "#b8c0ff" },
  // O quarto vestido (rodada 3b): o tapete, o banquinho e o painel ripado entram pelo grupo
  // "Decoração" do painel da cena; o apanhador de sonhos e o projetor de estrelas são extras.
  rug: { label: "Tapete felpudo", slot: "extra", boxColor: "#e9e4f0", hidden: true },
  stool: { label: "Banquinho", slot: "extra", boxColor: "#9a8c98", hidden: true },
  slat_panel: { label: "Painel ripado", slot: "extra", boxColor: "#b08968", hidden: true },
  dreamcatcher: { label: "Apanhador de sonhos", slot: "extra", boxColor: "#d8c3a5" },
  star_projector: { label: "Projetor de estrelas", slot: "extra", boxColor: "#3c3a52" },
  // Entra pelo interruptor "Apoio de pulso" do teclado, na frente dele.
  wrist_rest: { label: "Apoio de pulso", slot: "teclado", boxColor: "#4a4e69", hidden: true },
};

/** Categorias que os seletores e a busca oferecem (todas, menos as `hidden`). */
export const SEARCHABLE_CATEGORY_IDS: readonly CategoryId[] = CATEGORY_IDS.filter(
  (id) => CATEGORIES[id].hidden !== true,
);

/** Categorias importadas da buildcores-open-db. As demais são só manuais. */
export const IMPORTED_CATEGORY_IDS = [
  "pc_case",
  "cpu",
  "gpu",
  "ram",
  "storage",
  "psu",
  "monitor",
  "keyboard",
  "mouse",
  "chair",
  "headset",
] as const satisfies readonly CategoryId[];

export type ImportedCategoryId = (typeof IMPORTED_CATEGORY_IDS)[number];

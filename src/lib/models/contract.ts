/**
 * Constantes do "Contrato com o site" do STYLE_KIT.md, sem Zod: este módulo
 * entra no navegador junto com os componentes da cena.
 */

/** Categorias de modelo aceitas no `public/models/manifest.json`. */
export const MODEL_CATEGORIES = [
  "desk",
  "room",
  "pc_case",
  "monitor",
  "keyboard",
  "deskmat",
  "mouse",
  "chair",
  "gpu",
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
  // Peças internas do PC (tarefa 012), montadas como instaladas no gabinete:
  // contrato em STYLE_KIT.md, "Interior do PC", e ids em interior-models.ts.
  "motherboard",
  "cpu_cooler",
  "radiator",
  "ram",
  "psu",
  "case_fan",
  "cable",
  "gpu_riser",
] as const;

export type ModelCategory = (typeof MODEL_CATEGORIES)[number];

/** Eixos no sistema do site: Y para cima, frente para +Z. */
export const MODEL_AXES = ["x", "y", "z"] as const;

export type ModelAxis = (typeof MODEL_AXES)[number];

/**
 * Faixa de escala por eixo aceita pelo catálogo (`params_3d.escala`) e
 * aplicada pelo site. Mais que isso deforma os modelos-base.
 */
export const SCALE_MIN = 0.25;
export const SCALE_MAX = 4;

/** Pasta pública dos GLBs e do manifesto. */
export const MODELS_BASE_URL = "/models/";

/** Material que o site recolore em cada modelo. */
export const PAINT_MATERIAL_NAME = "paint_main";

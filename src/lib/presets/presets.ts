import aconchegante from "../../../data/presets/aconchegante.json";
import gamerVermelho from "../../../data/presets/gamer-vermelho.json";
import minimalistaBranco from "../../../data/presets/minimalista-branco.json";
import neon from "../../../data/presets/neon.json";
import pretoComRgb from "../../../data/presets/preto-com-rgb.json";
import roxoSonhador from "../../../data/presets/roxo-sonhador.json";
import sleeper from "../../../data/presets/sleeper.json";
import streamer from "../../../data/presets/streamer.json";
import tudoBranco from "../../../data/presets/tudo-branco.json";
import { PresetSchema, type EditorPreset, type Preset } from "./schema";
import { presetSwatch } from "./swatch";

/** Os arquivos de `data/presets`, na ordem da lista "Começar de um modelo". */
export const PRESET_FILES: readonly unknown[] = [
  roxoSonhador,
  gamerVermelho,
  minimalistaBranco,
  streamer,
  aconchegante,
  neon,
  tudoBranco,
  pretoComRgb,
  sleeper,
];

/** Valida cada arquivo; o primeiro inválido para tudo, com o motivo (o teste dos modelos pega antes). */
export function parsePresets(files: readonly unknown[]): Preset[] {
  return files.map((file, index) => {
    const result = PresetSchema.safeParse(file);
    if (!result.success) {
      const issue = result.error.issues[0];
      throw new Error(`modelo ${index + 1} inválido: ${issue?.path.join(".") ?? ""} ${issue?.message ?? ""}`.trim());
    }
    return result.data;
  });
}

/** Os modelos de um clique, validados. */
export const PRESETS: readonly Preset[] = parsePresets(PRESET_FILES);

/** Os modelos com a amostra de cores, como a lista "Começar de um modelo" os mostra. */
export const EDITOR_PRESETS: readonly EditorPreset[] = PRESETS.map((preset) => ({
  ...preset,
  amostra: presetSwatch(preset.cena),
}));

import { DEFAULT_ROOM_LIGHT_COLOR } from "@/lib/panel/colors";
import { PC_RGB_FOLLOWS_ROOM, type Scene } from "./schema";

/**
 * A cor do RGB do gabinete (`rgb` do PC): a escolhida; com
 * `ambiente`, a da luz do quarto, senão o roxo padrão dela (como as fitas de
 * LED). `null` sem PC ou sem escolha: o azul padrão de docs/MODELOS_3D.md, com a luz
 * de sempre.
 */
export function pcRgbColor(scene: Scene): string | null {
  const pc = scene.itens.find((item) => item.slot === "pc");
  const rgb = pc?.slot === "pc" ? pc.rgb : undefined;
  if (rgb === undefined) return null;
  return rgb === PC_RGB_FOLLOWS_ROOM ? (scene.ambiente?.cor ?? DEFAULT_ROOM_LIGHT_COLOR) : rgb;
}

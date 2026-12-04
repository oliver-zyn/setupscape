import {
  QUALITY_PREFERENCE_LABELS,
  type QualityLevel,
  type QualityPreference,
} from "@/lib/scene/quality";

/**
 * O menu fecha quando o foco sai dele para outro ponto da página. Foco para
 * lugar nenhum (`relatedTarget` nulo) não fecha: no Safari, no iOS e no
 * Firefox do macOS, clicar num botão não dá foco a ele, e o clique na
 * engrenagem fecharia pelo blur e reabriria pelo clique. O clique fora já é
 * tratado pelo `pointerdown`.
 */
export function closesOnFocusLeave(
  next: EventTarget | null,
  isInside: (target: EventTarget) => boolean,
): boolean {
  return next !== null && !isInside(next);
}

/**
 * Rótulo da engrenagem com a escolha e o nível que vale, quando são
 * diferentes: "Qualidade da cena: Automática, Média" ou, depois de uma
 * falha, "Qualidade da cena: Alta, Baixa".
 */
export function qualityTriggerLabel(preference: QualityPreference, level: QualityLevel): string {
  const chosen = QUALITY_PREFERENCE_LABELS[preference];
  const effective = preference === level ? "" : `, ${QUALITY_PREFERENCE_LABELS[level]}`;
  return `Qualidade da cena: ${chosen}${effective}`;
}

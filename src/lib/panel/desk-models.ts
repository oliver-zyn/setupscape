import type { DeskModelId } from "@/lib/scene/desks";

export interface DeskOption {
  id: DeskModelId;
  /** Nome curto no cartão: o tipo e, nas retas, a largura. */
  label: string;
  /** Nome por extenso, ao lado do rótulo "Tipo": o tipo e as medidas do tampo. */
  full: string;
}

/** Os tipos de mesa do grupo Mesa, da menor para a maior, e as diferentes no fim. */
export const DESK_OPTIONS: readonly DeskOption[] = [
  { id: "desk_120", label: "Reta 120", full: "Reta, 120 × 60 cm" },
  { id: "desk_140", label: "Reta 140", full: "Reta, 140 × 70 cm" },
  { id: "desk_160", label: "Reta 160", full: "Reta, 160 × 70 cm" },
  { id: "desk_120_drawers", label: "Gaveteiro", full: "Com gaveteiro, 120 × 60 cm" },
  { id: "desk_160_drawers", label: "2 gaveteiros", full: "Com dois gaveteiros, 160 × 70 cm" },
  { id: "desk_l", label: "Em L", full: "Em L, 160 cm, braço à esquerda" },
];

export function deskOption(id: DeskModelId): DeskOption {
  const option = DESK_OPTIONS.find((candidate) => candidate.id === id);
  if (!option) throw new Error(`mesa desconhecida: ${id}`);
  return option;
}

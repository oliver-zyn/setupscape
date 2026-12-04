import type { DeskModelId } from "@/lib/scene/desks";

export interface DeskOption {
  id: DeskModelId;
  /** Nome no painel: as medidas do tampo, que é o que muda entre as mesas. */
  label: string;
}

/** As mesas do painel "Mesa", da menor para a maior, e as diferentes no fim. */
export const DESK_OPTIONS: readonly DeskOption[] = [
  { id: "desk_120", label: "120 × 60 cm" },
  { id: "desk_140", label: "140 × 70 cm" },
  { id: "desk_160", label: "160 × 70 cm" },
  { id: "desk_120_drawers", label: "120 × 60 cm com gaveteiro" },
  { id: "desk_l", label: "Em L (160 cm, braço à esquerda)" },
];

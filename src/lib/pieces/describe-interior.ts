import type { ItemOf } from "@/lib/scene/schema";
import { colorName, named, type PieceText } from "./describe";
import {
  BOARD_SIZE_LABELS,
  FAN_PLACES,
  resolveInterior,
  type FanPlace,
  type ResolvedInterior,
} from "./interior";

/*
 * As peças de dentro do PC em português, pelo interior resolvido (o que a
 * cena desenha: as escolhas e os padrões do gabinete): o nome da lista de
 * peças, do card e do painel ("Placa-mãe ATX preta", "Water cooler preto de
 * 360 mm no teto"). Os pentes e as ventoinhas vão no singular, com a
 * quantidade à parte, como os monitores iguais ("2× Pente de memória preto").
 */

/** As peças de dentro que a lista mostra, na ordem do painel. */
export type InteriorPieceId = "placa_mae" | "cooler" | "memoria" | "ventoinhas" | "fonte" | "cabos";

export interface InteriorPieceText {
  id: InteriorPieceId;
  text: PieceText;
  /** A cor principal da peça (o `paint_main`), para a bolinha da lista. */
  color: string;
  /** Unidades: os pentes e as ventoinhas; as outras peças, 1. */
  quantity: number;
}

const PLACE_PHRASES: Readonly<Record<FanPlace, string>> = {
  frente: "na frente",
  topo: "no topo",
  traseira: "atrás",
  piso: "no piso",
};

const RGB_OFF = "RGB apagado";

export function describeBoard(interior: ResolvedInterior): PieceText {
  return {
    label: "Placa-mãe",
    name: named(`Placa-mãe ${BOARD_SIZE_LABELS[interior.board.size]}`, interior.board.color, "f"),
    measure: null,
    details: [],
  };
}

export function describeCooler(interior: ResolvedInterior): PieceText {
  const { cooler } = interior;
  const details = cooler.rgb ? [] : [RGB_OFF];
  if (cooler.type === "water_cooler") {
    const radiator = cooler.radiator;
    const where = radiator ? `de ${radiator.size} mm ${radiator.place === "teto" ? "no teto" : "na frente"}` : "";
    return {
      label: "Cooler",
      name: named("Water cooler", cooler.color, "m", where),
      measure: null,
      details: [...(cooler.pump === "tela" ? ["bomba com tela"] : []), ...details],
    };
  }
  const heads = { torre: "Cooler de torre", torre_dupla: "Cooler de torre dupla", baixo: "Cooler baixo" } as const;
  return { label: "Cooler", name: named(heads[cooler.type], cooler.color, "m"), measure: null, details };
}

/** Um pente de memória (a quantidade é `ram.count`). */
export function describeMemory(interior: ResolvedInterior): PieceText {
  const { ram } = interior;
  return {
    label: "Memória",
    name: named("Pente de memória", ram.color, "m", ram.rgb ? "com RGB" : ""),
    measure: null,
    details: [],
  };
}

export function describePsu(interior: ResolvedInterior): PieceText | null {
  if (!interior.psu) return null;
  return {
    label: "Fonte",
    name: named(`Fonte ${interior.psu.model === "psu_sfx" ? "SFX" : "ATX"}`, interior.psu.color, "f"),
    measure: null,
    details: [],
  };
}

/** Quantas ventoinhas o interior tem, somando os lugares. */
export function fanTotal(interior: ResolvedInterior): number {
  return FAN_PLACES.reduce((sum, place) => sum + interior.fans.sockets[place].length, 0);
}

/**
 * Uma ventoinha do gabinete (a quantidade é `fanTotal`), com a cor e o RGB;
 * quantas em cada lugar nos detalhes. Sem nenhuma, `null`.
 */
export function describeFans(interior: ResolvedInterior): PieceText | null {
  if (fanTotal(interior) === 0) return null;
  const { fans } = interior;
  const places = FAN_PLACES.filter((place) => fans.sockets[place].length > 0).map(
    (place) => `${fans.sockets[place].length} ${PLACE_PHRASES[place]}`,
  );
  return {
    label: "Ventoinhas",
    name: named("Ventoinha", fans.color, "f", fans.rgb ? "com RGB" : ""),
    measure: null,
    details: places,
  };
}

export function describeCables(interior: ResolvedInterior): PieceText | null {
  if (!interior.cables) return null;
  return {
    label: "Cabos",
    name: `Cabos extensores ${colorName(interior.cables.color, "mp")}`,
    measure: null,
    details: [],
  };
}

/** O nome com a quantidade na frente, como no painel e na lista ("2× Pente de memória preto"). */
export function countedName(name: string, quantity: number): string {
  return quantity > 1 ? `${quantity}× ${name}` : name;
}

/** As peças de dentro do PC descritas, na ordem do painel (sem as que a cena não tem). */
export function describeInterior(pc: ItemOf<"pc">): InteriorPieceText[] {
  const interior = resolveInterior(pc);
  const pieces: (InteriorPieceText | null)[] = [
    piece("placa_mae", describeBoard(interior), interior.board.color),
    piece("cooler", describeCooler(interior), interior.cooler.color),
    piece("memoria", describeMemory(interior), interior.ram.color, interior.ram.count),
    piece("ventoinhas", describeFans(interior), interior.fans.color, fanTotal(interior)),
    piece("fonte", describePsu(interior), interior.psu?.color),
    piece("cabos", describeCables(interior), interior.cables?.color),
  ];
  return pieces.filter((entry): entry is InteriorPieceText => entry !== null);
}

function piece(
  id: InteriorPieceId,
  text: PieceText | null,
  color: string | undefined,
  quantity = 1,
): InteriorPieceText | null {
  return text && color ? { id, text, color, quantity } : null;
}

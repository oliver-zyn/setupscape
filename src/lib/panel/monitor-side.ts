import type { ModelManifest } from "@/lib/models/manifest";
import { isDeskPosition } from "@/lib/panel/pc-position";
import { monitorsFit, pcDeskFit } from "@/lib/scene/assembly";
import { findItem } from "@/lib/scene/assembly-body";
import { setSecondMonitorSide } from "@/lib/scene/edit";
import { monitorItems, secondMonitorSide } from "@/lib/scene/monitors";
import type { Scene } from "@/lib/scene/schema";
import type { PcDeskPosition, SecondMonitorSide } from "@/lib/scene/slots";

/** Os rótulos da opção "Lado" do segundo monitor. */
export const SECOND_SIDE_LABELS: Readonly<Record<SecondMonitorSide, string>> = {
  esquerda: "Esquerda",
  direita: "Direita",
};

const SIDE_PHRASES: Readonly<Record<SecondMonitorSide, string>> = {
  esquerda: "à esquerda",
  direita: "à direita",
};

/** O motivo curto do lado em que o gabinete escolhido na mesa ficaria sem lugar. */
export const CASE_WOULD_MOVE = "O gabinete ficaria sem lugar";

/** Por que o segundo monitor não vai para um lado. */
export type SecondSideBlock =
  /** O par não cabe daquele lado. */
  | { kind: "par" }
  /** O gabinete pedido num lado do tampo, que cabe hoje, ficaria sem lugar. */
  | { kind: "gabinete"; posicao: PcDeskPosition };

function otherSide(lado: SecondMonitorSide): SecondMonitorSide {
  return lado === "esquerda" ? "direita" : "esquerda";
}

/**
 * Por que o segundo monitor não pode ir para `lado`; `null` se pode (ou se já
 * está lá, ou sem o segundo). O par precisa caber daquele lado, e o gabinete
 * que a pessoa pôs num lado do tampo não perde o lugar por causa da troca: o
 * site não mexe no que ela escolheu sem ela pedir.
 */
export function secondSideBlock(
  scene: Scene,
  lado: SecondMonitorSide,
  manifest: ModelManifest | null,
): SecondSideBlock | null {
  if (monitorItems(scene).length < 2 || lado === secondMonitorSide(scene)) return null;
  const next = setSecondMonitorSide(scene, lado);
  if (!monitorsFit(next, manifest)) return { kind: "par" };
  const posicao = findItem(scene, "pc")?.posicao;
  if (!isDeskPosition(posicao) || pcDeskFit(scene, manifest)?.[posicao] !== null) return null;
  return pcDeskFit(next, manifest)?.[posicao] ? { kind: "gabinete", posicao } : null;
}

/** A frase do bloqueio do lado, para o foco e o leitor de tela. */
export function secondSideBlockedReason(lado: SecondMonitorSide, block: SecondSideBlock): string {
  if (block.kind === "par") return `O segundo monitor não cabe ${SIDE_PHRASES[lado]} do principal nesta mesa.`;
  const place = block.posicao === "mesa_esquerda" ? "esquerda" : "direita";
  return `Com o segundo monitor ${SIDE_PHRASES[lado]}, o gabinete, na mesa ${SIDE_PHRASES[place]}, ficaria sem lugar. Mude a posição do gabinete antes.`;
}

/**
 * O outro lado, quando o gabinete pedido num lado do tampo não cabe nesta
 * cena e caberia com o segundo monitor lá (o par cabendo também); senão
 * `null`. É o caso em que trocar o lado resolve o que deixou de caber: o
 * encaixe do par não depende do lado (`assembly-monitors.test.ts`), então o
 * segundo que não cabe de um lado também não cabe do outro.
 */
export function sideFreeingCase(scene: Scene, manifest: ModelManifest | null): SecondMonitorSide | null {
  const posicao = findItem(scene, "pc")?.posicao;
  if (monitorItems(scene).length < 2 || !isDeskPosition(posicao) || !pcDeskFit(scene, manifest)?.[posicao]) return null;
  const other = otherSide(secondMonitorSide(scene));
  const next = setSecondMonitorSide(scene, other);
  return monitorsFit(next, manifest) && pcDeskFit(next, manifest)?.[posicao] === null ? other : null;
}

/** O complemento do aviso do gabinete que não cabe, quando trocar o lado do segundo monitor o faz caber. */
export function caseFitsWithSide(lado: SecondMonitorSide): string {
  return `Com o segundo monitor ${SIDE_PHRASES[lado]}, ele cabe.`;
}

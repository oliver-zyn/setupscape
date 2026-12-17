import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { HOSE } from "@/lib/models/interior-models";
import { parseModelManifest, type ModelManifest } from "@/lib/models/manifest";
import { buildPartsList } from "@/lib/parts/parts-list";
import { fitInterior } from "@/lib/pieces/interior";
import { formatAllowsPortrait } from "@/lib/pieces/options";
import {
  assembleScene,
  MONITOR_ARM_KEY,
  monitorsFit,
  pcDeskFit,
  wristRestFit,
  type AssembledItem,
  type ItemBody,
} from "@/lib/scene/assembly";
import { monitorItems } from "@/lib/scene/monitors";
import { roomDecorShownOf } from "@/lib/scene/room-decor";
import { parseScene, SceneSchema, type Scene } from "@/lib/scene/schema";
import { wallShelfShownOf } from "@/lib/scene/wall-shelf";
import { PRESET_FILES, PRESETS } from "./presets";
import { PresetSchema } from "./schema";

const ROOT = process.cwd();
const MAX_TRIANGLES = 100_000;
/** Uma caixa genérica (12 triângulos), para peça sem modelo. */
const BOX_TRIANGLES = 12;
/** Uma mangueira do water cooler (`TubeGeometry`: 2 triângulos por segmento e lado). */
const HOSE_TRIANGLES = HOSE.tubularSegments * HOSE.radialSegments * 2;

const MANIFEST: ModelManifest = (() => {
  const raw = JSON.parse(readFileSync(path.join(ROOT, "public", "models", "manifest.json"), "utf8")) as unknown;
  const result = parseModelManifest(raw);
  if (!result.ok) throw new Error(result.error);
  return result.manifest;
})();

function bodyTriangles(body: ItemBody): number {
  if (body.kind !== "model") return BOX_TRIANGLES;
  const attached = body.attachments.reduce((sum, attachment) => sum + bodyTriangles(attachment.body), 0);
  return body.model.triangles + attached + interiorTriangles(body);
}

/** As peças de dentro do PC e as mangueiras, como a qualidade Alta desenha (sem tirar o interior simplificado). */
function interiorTriangles(body: Extract<ItemBody, { kind: "model" }>): number {
  if (!body.interior) return 0;
  const { layout, models } = body.interior;
  const parts = layout.parts.reduce((sum, part) => sum + (models[part.modelId]?.triangles ?? BOX_TRIANGLES), 0);
  return parts + layout.hoses.length * HOSE_TRIANGLES;
}

function modelTriangles(id: string): number {
  return MANIFEST.models.find((model) => model.id === id)?.triangles ?? BOX_TRIANGLES;
}

/** Triângulos de tudo que a cena desenha: quarto, mesa, peças, prateleira, quarto vestido e fitas. */
function sceneTriangles(scene: Scene): number {
  const assembled = assembleScene(scene, MANIFEST);
  const pieces = [
    ...assembled.items.map((item: AssembledItem) => item.body),
    ...[assembled.wallShelf.shelf, assembled.wallShelf.panel].flatMap((piece) => (piece ? [piece.body] : [])),
    ...[assembled.roomDecor.rug, assembled.roomDecor.stool, assembled.roomDecor.slatPanel].flatMap((piece) =>
      piece ? [piece.body] : [],
    ),
    ...assembled.ledStrips.items.map((strip) => strip.body),
  ];
  const fixed = modelTriangles(scene.quarto.modelo) + modelTriangles(scene.mesa.modelo);
  return pieces.reduce((sum, body) => sum + bodyTriangles(body), fixed);
}

/**
 * Tudo o que a cena recusa ou esconde: monitor que não cabe ou em retrato
 * proibido, extra sem lugar, prateleira, painel, fita,
 * quarto vestido, apoio de pulso, barra de luz, braço, posição do gabinete e
 * peças que não aparecem. Vazio: o modelo abre e cabe inteiro.
 */
function fitIssues(scene: Scene): string[] {
  const issues: string[] = [];
  if (!monitorsFit(scene, MANIFEST)) issues.push("os monitores não cabem na mesa");
  for (const item of monitorItems(scene)) {
    if (item.orientacao === "retrato" && !formatAllowsPortrait(item.formato)) {
      issues.push(`monitor ${item.formato} em retrato não pode`);
    }
  }
  const assembled = assembleScene(scene, MANIFEST);
  for (const outcome of assembled.extras) {
    if (outcome.blocker !== null) issues.push(`extra ${outcome.index} recusado: ${outcome.blocker}`);
  }
  const extras = scene.itens.filter((item) => item.slot === "extra").length;
  if (assembled.extras.length !== extras) issues.push(`${extras - assembled.extras.length} extra(s) sem desfecho`);
  for (const slot of ["pc", "monitor", "teclado", "mouse", "tapete", "cadeira"] as const) {
    const asked = scene.itens.filter((item) => item.slot === slot).length;
    const drawn = assembled.items.filter((item) => item.slot === slot && item.key !== MONITOR_ARM_KEY).length;
    if (slot === "monitor" ? drawn < asked : asked > 0 && drawn === 0) issues.push(`${slot}: ${asked} pedido(s), ${drawn} desenhado(s)`);
  }
  if (monitorItems(scene).some((item) => item.suporte === "braco") && !assembled.items.some((item) => item.key === MONITOR_ARM_KEY)) {
    issues.push("o braço do monitor não aparece");
  }
  const shelf = wallShelfShownOf(scene, assembled.wallShelf.layout);
  if (scene.prateleira && !shelf.shelf) issues.push(`prateleira recusada: ${assembled.wallShelf.layout.shelfBlocker}`);
  if (scene.prateleira?.painel && !shelf.panel) issues.push(`painel recusado: ${assembled.wallShelf.layout.panelBlocker}`);
  if (scene.fitas?.prateleira && !shelf.strip) issues.push("a fita da prateleira não aparece");
  const strips = new Set(assembled.ledStrips.items.map((strip) => strip.place));
  if (scene.fitas?.mesa && !strips.has("mesa")) issues.push("a fita da mesa não aparece");
  if (scene.fitas?.monitor && !strips.has("monitor")) issues.push("a fita do monitor não aparece");
  const decor = roomDecorShownOf(scene, assembled.roomDecor.layout);
  for (const piece of ["tapete", "banquinho", "painel_ripado"] as const) {
    if (scene.decoracao?.[piece] && !decor[piece]) issues.push(`${piece} recusado`);
  }
  const keyboard = scene.itens.find((item) => item.slot === "teclado");
  if (keyboard?.apoio_pulso) {
    const blocker = wristRestFit(scene, MANIFEST).blocker;
    if (blocker !== null) issues.push(`apoio de pulso recusado: ${blocker}`);
  }
  if (scene.barra_luz && assembled.lightBar === null) issues.push("a barra de luz não aparece");
  const pc = scene.itens.find((item) => item.slot === "pc");
  if (pc?.posicao && pc.posicao !== "chao") {
    const blocker = pcDeskFit(scene, MANIFEST)?.[pc.posicao];
    if (blocker !== null) issues.push(`gabinete na ${pc.posicao} recusado: ${String(blocker)}`);
  }
  if (pc && JSON.stringify(fitInterior(pc)) !== JSON.stringify(pc)) issues.push("o interior do PC não cabe no gabinete");
  const projector = scene.itens.some((item) => item.slot === "extra" && item.tipo === "projetor_de_estrelas");
  if (projector && !assembled.starProjector) issues.push("o projetor de estrelas não acende");
  return issues;
}

describe("modelos de um clique", () => {
  it("são nove, com ids e nomes únicos", () => {
    expect(PRESETS.map((preset) => preset.nome)).toEqual([
      "Roxo sonhador",
      "Gamer vermelho",
      "Minimalista branco",
      "Streamer",
      "Aconchegante",
      "Neon",
      "Tudo branco",
      "Preto com RGB",
      "Sleeper",
    ]);
    expect(new Set(PRESETS.map((preset) => preset.id)).size).toBe(PRESETS.length);
  });

  it.each(PRESET_FILES.map((file, index) => [index, file] as const))(
    "o arquivo %i passa no schema do modelo e a cena no da cena",
    (_index, file) => {
      const preset = PresetSchema.parse(file);
      expect(SceneSchema.safeParse(preset.cena).success).toBe(true);
      expect(parseScene(preset.cena)).toEqual({ ok: true, scene: preset.cena });
    },
  );

  describe.each(PRESETS.map((preset) => [preset.nome, preset] as const))("%s", (_nome, preset) => {
    it("está na versão 4 e a lista de peças dá nome a cada peça", () => {
      expect(preset.cena.versao).toBe(4);
      const lines = buildPartsList(preset.cena).flatMap((group) => group.lines);
      expect(lines.length).toBeGreaterThan(0);
      for (const line of lines) {
        expect(line.name, line.key).toMatch(/^\p{Lu}/u);
      }
    });

    it("abre e cabe: nenhuma peça recusada nem escondida", () => {
      expect(fitIssues(preset.cena)).toEqual([]);
    });

    it(`desenha menos de ${MAX_TRIANGLES} triângulos`, () => {
      expect(sceneTriangles(preset.cena)).toBeLessThan(MAX_TRIANGLES);
    });
  });
});

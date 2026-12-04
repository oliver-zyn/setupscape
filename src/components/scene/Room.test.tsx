import { readFileSync } from "node:fs";
import path from "node:path";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseModelManifest, type ModelEntry } from "@/lib/models/manifest";
import {
  ROOM_FLOOR_FINISH,
  ROOM_PATCHES,
  ROOM_TRIM_FINISH,
  SURROUND_BASEBOARDS,
  SURROUND_PATCHES,
  type RoomPatch,
} from "@/lib/scene/room-surfaces";
import { Room } from "./Room";

/**
 * O GLB não carrega fora do Canvas. Este `ModelInstance` mostra o que o de
 * verdade mostra: os filhos com o GLB carregado (aqui, sem o GLB em si) e o
 * substituto sem modelo, enquanto carrega ou depois de uma falha.
 */
vi.mock("./models/ModelInstance", () => ({
  ModelInstance: ({ model, fallback, children }: { model: unknown; fallback: ReactNode; children?: ReactNode }) =>
    model ? (children ?? null) : fallback,
}));

const WALL_COLOR = "#4a3f6b";

function roomModel(): ModelEntry {
  const file = path.join(process.cwd(), "public", "models", "manifest.json");
  const result = parseModelManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
  if (!result.ok) throw new Error(result.error);
  const entry = result.manifest.models.find((model) => model.id === "room_basic");
  if (!entry) throw new Error("manifesto sem o room_basic");
  return entry;
}

/**
 * As superfícies desenhadas (geometria, centro, medidas e cor), como texto
 * comparável: a continuação na cor da parede da cena e no chão do GLB, sem emenda.
 */
function drawn(markup: string): string[] {
  const meshes = markup.matchAll(
    /<mesh([^>]*)><(planeGeometry|boxGeometry) args="([^"]*)"><\/\2><meshStandardMaterial([^>]*)>/g,
  );
  return [...meshes]
    .map(([, meshAttributes = "", geometry, args, materialAttributes = ""]) => {
      const position = /position="([^"]*)"/.exec(meshAttributes)?.[1];
      const color = /color="([^"]*)"/.exec(materialAttributes)?.[1];
      return `${geometry} @${position} ${args} ${color}`;
    })
    .sort();
}

function plane({ kind, position, size }: RoomPatch): string {
  const color = kind === "floor" ? ROOM_FLOOR_FINISH.color : WALL_COLOR;
  return `planeGeometry @${position.join()} ${size.join()} ${color}`;
}

function render(model: ModelEntry | null): string[] {
  return drawn(renderToStaticMarkup(<Room model={model} wallColor={WALL_COLOR} />));
}

describe("Room", () => {
  beforeEach(() => {
    // O react-dom não conhece os elementos do R3F e avisa da caixa dos nomes.
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("com o GLB carregado, continua o chão, as paredes e o rodapé além dele", () => {
    const baseboards = SURROUND_BASEBOARDS.map(
      ({ position, size }) => `boxGeometry @${position.join()} ${size.join()} ${ROOM_TRIM_FINISH.color}`,
    );
    expect(render(roomModel())).toEqual([...SURROUND_PATCHES.map(plane), ...baseboards].sort());
  });

  it("sem o GLB (sem modelo, carregando ou com falha), desenha o quarto em planos e a mesma continuação", () => {
    expect(render(null)).toEqual([...ROOM_PATCHES, ...SURROUND_PATCHES].map(plane).sort());
  });
});

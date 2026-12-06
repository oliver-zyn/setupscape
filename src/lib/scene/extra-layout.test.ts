import { describe, expect, it } from "vitest";
import { ROOM } from "./anchors";
import { createEmptyScene, type Scene } from "./schema";
import type { PublicProduct } from "@/lib/catalog/api";
import { extraPlaceOptions, addExtraWhereItFits, nominalExtra } from "./extra-fit";
import { nearestFree, shelfSpot, wallSpot } from "./extra-layout";
import { SceneEditError } from "./edit";
import type { ShelfPlacement } from "./wall-shelf";

const SHELF: ShelfPlacement = { position: [0, 1.5, ROOM.backWallZ], width: 0.8 };

describe("nearestFree", () => {
  it("à direita, o primeiro lugar livre a partir do centro; à esquerda, o mais perto dele", () => {
    const blocked = [{ min: -0.31, max: 0.31 }];
    expect(nearestFree(0.2, 0, 1, [{ min: -0.6, max: 0.6 }], blocked)).toBeCloseTo(0.41, 9);
    expect(nearestFree(0.2, 0, -1, [{ min: -0.6, max: 0.6 }], blocked)).toBeCloseTo(-0.41, 9);
    expect(nearestFree(0.3, 0, 1, [{ min: -0.6, max: 0.6 }], blocked)).toBeNull();
  });
});

describe("shelfSpot", () => {
  it("enche da esquerda para a direita; o objeto largo ocupa dois encaixes vizinhos", () => {
    const first = shelfSpot([0.15, 0.2, 0.15], "topo", SHELF, new Set(), ROOM.wallHeight);
    expect(first).toMatchObject({ sockets: ["socket_item_1"] });
    const wide = shelfSpot([0.3, 0.2, 0.15], "topo", SHELF, new Set(["socket_item_1"]), ROOM.wallHeight);
    expect(wide).toMatchObject({ sockets: ["socket_item_2", "socket_item_3"] });
    if (typeof wide !== "string") expect(wide.position[0]).toBeCloseTo(0, 9);
  });

  it("cheia, sem vizinhos livres, grande ou alta demais", () => {
    const all = new Set(["socket_item_1", "socket_item_2", "socket_item_3", "socket_item_4"] as const);
    expect(shelfSpot([0.1, 0.1, 0.1], "topo", SHELF, all, ROOM.wallHeight)).toBe("cheia");
    expect(shelfSpot([0.3, 0.1, 0.1], "topo", SHELF, new Set(["socket_item_2", "socket_item_4"]), ROOM.wallHeight)).toBe(
      "sem_espaco",
    );
    expect(shelfSpot([0.1, 0.1, 0.25], "topo", SHELF, new Set(), ROOM.wallHeight)).toBe("grande");
    expect(shelfSpot([0.1, 0.5, 0.1], "topo", SHELF, new Set(), ROOM.wallHeight)).toBe("grande");
  });

  it("pendurado: nos ganchos, com o topo na face de baixo da prateleira", () => {
    const spot = shelfSpot([0.1, 0.3, 0.1], "pendurado", SHELF, new Set(), ROOM.wallHeight);
    expect(spot).toMatchObject({ sockets: ["socket_hang_left"] });
    if (typeof spot !== "string") expect(spot.position[1]).toBeCloseTo(1.2, 9);
    expect(shelfSpot([0.1, 0.3, 0.1], "pendurado", SHELF, new Set(["socket_hang_left", "socket_hang_right"]), 2.8)).toBe(
      "cheia",
    );
  });
});

describe("wallSpot", () => {
  it("o pôster vai ao lado do 1º, primeiro à direita, sem cruzar o que está na faixa dele", () => {
    const first = { minX: -0.65, maxX: -0.35, minY: 1.3, maxY: 1.72 };
    const shelf = { minX: -0.25, maxX: 0.55, minY: 1.45, maxY: 1.97 };
    expect(wallSpot(0.3, 0.42, 1.3, -0.5, { min: -1.15, max: 0.6 }, [first])).toBeCloseTo(-0.15, 9);
    expect(wallSpot(0.3, 0.42, 1.3, -0.5, { min: -1.15, max: 0.6 }, [first, shelf])).toBeCloseTo(-0.85, 9);
  });
});

describe("extraPlaceOptions e addExtraWhereItFits", () => {
  const lamp: PublicProduct = {
    id: "luminaria",
    categoria: "lamp",
    nome: "Luminária",
    marca: "Genérica",
    specs: {},
    modelo_3d_id: "lamp_desk",
    params_3d: {},
  };
  const lookup = (id: string) => (id === lamp.id ? lamp : undefined);

  it("sem a prateleira, ela fica bloqueada com o motivo; com ela, as duas cabem", () => {
    const scene = createEmptyScene();
    expect(extraPlaceOptions(scene, nominalExtra("lamp"), lookup, null)).toEqual([
      { superficie: "mesa", blocker: null },
      { superficie: "prateleira", blocker: "sem_prateleira" },
    ]);
    const withShelf: Scene = { ...scene, prateleira: {} };
    expect(extraPlaceOptions(withShelf, nominalExtra("lamp"), lookup, null)).toEqual([
      { superficie: "mesa", blocker: null },
      { superficie: "prateleira", blocker: null },
    ]);
  });

  it("recusa a superfície cheia com a explicação e põe na padrão sem pedido", () => {
    const scene = createEmptyScene();
    expect(() => addExtraWhereItFits(scene, lamp, lookup, null, "prateleira")).toThrow(SceneEditError);
    expect(addExtraWhereItFits(scene, lamp, lookup, null).itens).toEqual([{ slot: "extra", produto_id: "luminaria" }]);
  });
});

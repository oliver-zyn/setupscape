import { describe, expect, it } from "vitest";
import { CATEGORIES, CATEGORY_IDS, type CategoryId } from "@/lib/catalog/categories";
import {
  addPcStorage,
  placementOf,
  removePcStorage,
  removeSlotItem,
  SceneEditError,
  setPcPart,
  setSlotItem,
} from "@/lib/scene/edit";
import { createEmptyScene, parseScene, type Scene } from "@/lib/scene/schema";
import { PC_MAX_STORAGE_DRIVES } from "@/lib/scene/slots";
import { categoryName, mainSlotCategory } from "./categories";
import {
  PC_CONFIG_HINT,
  PC_CONFIG_PARTS,
  pcPartCount,
  pcRemoveNotice,
  storageDrives,
  storageStatus,
} from "./pc-config";

type PcConfig = Extract<Scene["itens"][number], { slot: "pc" }>["config"];

function storageOf(scene: Scene): readonly string[] {
  const pc = scene.itens.find((item) => item.slot === "pc");
  return pc?.slot === "pc" ? (pc.config.armazenamento ?? []) : [];
}

function pcConfigOf(scene: Scene): PcConfig {
  const pc = scene.itens.find((item) => item.slot === "pc");
  if (pc?.slot !== "pc") throw new Error("cena sem PC");
  return pc.config;
}

/** PC com o gabinete e as unidades na ordem dada (ids repetidos valem). */
function pcWithStorage(ids: readonly string[]): Scene {
  return ids.reduce(addPcStorage, setSlotItem(createEmptyScene(), "pc", "gabinete"));
}

/** O que o cartão do armazenamento faz ao remover a linha `drive`. */
function removeDriveRow(scene: Scene, row: number): Scene {
  const drive = storageDrives(storageOf(scene))[row];
  if (!drive) throw new Error(`linha ${row} não existe`);
  return removePcStorage(scene, drive.index);
}

describe("peças do PC no painel", () => {
  it("seguem a ordem da lista de peças, uma por chave do config", () => {
    expect(PC_CONFIG_PARTS).toEqual([
      { key: "cpu", categoria: "cpu" },
      { key: "gpu", categoria: "gpu" },
      { key: "ram", categoria: "ram" },
      { key: "armazenamento", categoria: "storage" },
      { key: "fonte", categoria: "psu" },
    ]);
  });

  it("toda categoria com chave no config tem um cartão, e o gabinete fica fora", () => {
    const withKey = CATEGORY_IDS.filter((id) => CATEGORIES[id].pcConfigKey !== undefined);
    expect(PC_CONFIG_PARTS.map((part) => part.categoria)).toEqual(withKey);
    expect(new Set(PC_CONFIG_PARTS.map((part) => part.key)).size).toBe(PC_CONFIG_PARTS.length);
    expect(PC_CONFIG_PARTS.some((part) => part.categoria === "pc_case")).toBe(false);
  });

  it("as chaves dos cartões são as que o schema aceita no config", () => {
    const config = Object.fromEntries(
      PC_CONFIG_PARTS.map((part) => [part.key, part.key === "armazenamento" ? ["ssd"] : "peca"]),
    );
    const scene = {
      ...createEmptyScene(),
      itens: [{ slot: "pc", produto_id: "gabinete", config }],
    };
    expect(parseScene(scene).ok).toBe(true);
  });

  it("a busca de cada cartão põe a peça na chave do próprio cartão", () => {
    for (const part of PC_CONFIG_PARTS) {
      expect(placementOf(part.categoria)).toEqual({ kind: "pc_config", key: part.key });
    }
  });
});

describe("dica sem gabinete", () => {
  it("lista as peças em português, na ordem dos cartões", () => {
    expect(PC_CONFIG_HINT).toBe(
      "Escolha um gabinete para configurar processador, placa de vídeo, memória RAM, " +
        "armazenamento e fonte.",
    );
  });

  it("vale para a cena vazia e para a cena depois de remover o gabinete", () => {
    const empty = createEmptyScene();
    expect(empty.itens.some((item) => item.slot === "pc")).toBe(false);
    expect(() => addPcStorage(empty, "ssd")).toThrow(SceneEditError);

    // Remover o gabinete leva as peças junto: o painel volta à dica.
    const removed = removeSlotItem(pcWithStorage(["ssd", "hd"]), "pc");
    expect(removed.itens.some((item) => item.slot === "pc")).toBe(false);
    expect(storageOf(removed)).toEqual([]);
  });
});

describe("nome da categoria no meio da frase", () => {
  const expected: Record<CategoryId, string> = {
    pc_case: "gabinete",
    cpu: "processador",
    gpu: "placa de vídeo",
    ram: "memória RAM",
    storage: "armazenamento",
    psu: "fonte",
    monitor: "monitor",
    keyboard: "teclado",
    mouse: "mouse",
    deskmat: "mousepad ou desk mat",
    chair: "cadeira",
    headset: "headset",
    lamp: "luminária",
    plant: "planta",
    poster: "pôster",
    monitor_arm: "suporte do monitor",
    led_strip: "fita de LED",
    monitor_light_bar: "barra de luz",
    wall_shelf: "prateleira",
    hex_panel: "painel hexagonal de LED",
    clock: "relógio",
    speaker: "caixas de som",
    mic_arm: "microfone",
    webcam: "webcam",
    headset_stand: "suporte de headset",
    gamepad: "controle",
    figure: "figura",
    rug: "tapete felpudo",
    stool: "banquinho",
    slat_panel: "painel ripado",
    dreamcatcher: "apanhador de sonhos",
    star_projector: "projetor de estrelas",
    wrist_rest: "apoio de pulso",
  };

  it.each(CATEGORY_IDS)("%s: só a primeira letra fica minúscula, com acento e sigla", (id) => {
    expect(categoryName(id)).toBe(expected[id]);
  });

  it("nenhum nome sai vazio, com \"undefined\" ou com a sigla em minúsculas", () => {
    for (const id of CATEGORY_IDS) {
      const name = categoryName(id);
      expect(name.trim()).not.toBe("");
      expect(name).not.toMatch(/undefined|null/i);
      expect(name).not.toMatch(/\bram\b/);
    }
  });

  it("os títulos dos cartões do PC começam com maiúscula", () => {
    for (const part of PC_CONFIG_PARTS) {
      const { label } = CATEGORIES[part.categoria];
      expect(label.charAt(0)).toBe(label.charAt(0).toUpperCase());
      expect(label).not.toMatch(/undefined/);
    }
  });
});

describe("config do PC vazia ou com peças fora do catálogo", () => {
  it("gabinete sem peças: nenhuma unidade e adicionar liberado", () => {
    const scene = setSlotItem(createEmptyScene(), "pc", "gabinete");
    const pc = scene.itens.find((item) => item.slot === "pc");
    expect(pc?.slot === "pc" ? pc.config : undefined).toEqual({});
    expect(storageDrives(storageOf(scene))).toEqual([]);
    expect(storageStatus(storageOf(scene).length).canAdd).toBe(true);
  });

  it("unidades com ids que o catálogo não conhece continuam listadas e removíveis", () => {
    const scene = pcWithStorage(["sumiu-do-catalogo", "ssd", "outro-sumido"]);
    expect(storageDrives(storageOf(scene)).map((drive) => drive.produtoId)).toEqual([
      "sumiu-do-catalogo",
      "ssd",
      "outro-sumido",
    ]);
    expect(storageOf(removeDriveRow(scene, 0))).toEqual(["ssd", "outro-sumido"]);
  });
});

describe("unidades de armazenamento", () => {
  it("cada unidade tem posição, número e chave própria, mesmo com id repetido", () => {
    expect(storageDrives(["ssd-a", "ssd-a", "hd-b"])).toEqual([
      { key: "0:ssd-a", produtoId: "ssd-a", index: 0, label: "Unidade 1" },
      { key: "1:ssd-a", produtoId: "ssd-a", index: 1, label: "Unidade 2" },
      { key: "2:hd-b", produtoId: "hd-b", index: 2, label: "Unidade 3" },
    ]);
    expect(storageDrives([])).toEqual([]);
  });

  it("4 unidades iguais: 4 linhas com chaves, posições e números diferentes", () => {
    const drives = storageDrives(["ssd", "ssd", "ssd", "ssd"]);
    expect(new Set(drives.map((drive) => drive.key)).size).toBe(4);
    expect(drives.map((drive) => drive.index)).toEqual([0, 1, 2, 3]);
    expect(drives.map((drive) => drive.label)).toEqual([
      "Unidade 1",
      "Unidade 2",
      "Unidade 3",
      "Unidade 4",
    ]);
  });

  it("ids alternados (a, b, a, b): cada linha aponta a própria posição", () => {
    const drives = storageDrives(["ssd", "hd", "ssd", "hd"]);
    expect(drives.map((drive) => [drive.produtoId, drive.index])).toEqual([
      ["ssd", 0],
      ["hd", 1],
      ["ssd", 2],
      ["hd", 3],
    ]);
    expect(new Set(drives.map((drive) => drive.key)).size).toBe(4);
  });

  it("remover a 2ª de 4 iguais deixa 3, renumeradas de 1 a 3", () => {
    const scene = removeDriveRow(pcWithStorage(["ssd", "ssd", "ssd", "ssd"]), 1);
    expect(storageOf(scene)).toEqual(["ssd", "ssd", "ssd"]);
    expect(storageDrives(storageOf(scene)).map((drive) => drive.label)).toEqual([
      "Unidade 1",
      "Unidade 2",
      "Unidade 3",
    ]);
    expect(storageStatus(storageOf(scene).length)).toEqual({
      text: "3 de 4 unidades.",
      canAdd: true,
    });
  });

  it("com ids alternados, remove a ocorrência da linha, não a primeira igual", () => {
    const scene = pcWithStorage(["ssd", "hd", "ssd", "hd"]);
    expect(storageOf(removeDriveRow(scene, 2))).toEqual(["ssd", "hd", "hd"]);
    expect(storageOf(removeDriveRow(scene, 3))).toEqual(["ssd", "hd", "ssd"]);
    expect(storageOf(removeDriveRow(scene, 1))).toEqual(["ssd", "ssd", "hd"]);
  });

  it("depois de remover, as linhas de antes mantêm a chave e nenhuma chave repete", () => {
    const scene = pcWithStorage(["ssd", "hd", "ssd", "hd"]);
    const before = storageDrives(storageOf(scene));
    const after = storageDrives(storageOf(removeDriveRow(scene, 2)));
    expect(after.slice(0, 2).map((drive) => drive.key)).toEqual(
      before.slice(0, 2).map((drive) => drive.key),
    );
    expect(new Set(after.map((drive) => drive.key)).size).toBe(after.length);
  });

  it("remover todas, uma a uma pela 1ª linha, volta à config vazia", () => {
    let scene = pcWithStorage(["ssd", "ssd", "hd", "ssd"]);
    for (let left = 4; left > 0; left -= 1) {
      expect(storageOf(scene)).toHaveLength(left);
      scene = removeDriveRow(scene, 0);
    }
    expect(storageOf(scene)).toEqual([]);
    expect(storageStatus(0).canAdd).toBe(true);
  });
});

describe("contagem do armazenamento", () => {
  it.each([
    [0, "Nenhuma unidade escolhida. Cabem até 4.", true],
    [1, "1 de 4 unidades.", true],
    [2, "2 de 4 unidades.", true],
    [3, "3 de 4 unidades.", true],
    [4, "4 de 4 unidades: o PC não aceita mais.", false],
  ])("%i unidade(s): %j", (count, text, canAdd) => {
    expect(storageStatus(count)).toEqual({ text, canAdd });
  });

  it("no limite bloqueia adicionar, como addPcStorage", () => {
    let scene = setSlotItem(createEmptyScene(), "pc", "gabinete");
    for (let added = 0; added < PC_MAX_STORAGE_DRIVES; added += 1) {
      expect(storageStatus(storageOf(scene).length).canAdd).toBe(true);
      scene = addPcStorage(scene, "ssd");
    }
    expect(storageStatus(storageOf(scene).length).canAdd).toBe(false);
    expect(() => addPcStorage(scene, "ssd")).toThrow(SceneEditError);
  });

  it.each([5, 6, 50])("dados corrompidos com %i unidades: bloqueia e não oferece vaga", (count) => {
    const status = storageStatus(count);
    expect(status.canAdd).toBe(false);
    expect(status.text).toContain("não aceita mais");
    expect(status.text).not.toMatch(/Cabem|undefined|NaN/);
  });

  it("o schema recusa 5 unidades: o excesso só chega por dado corrompido", () => {
    const withDrives = (count: number) => ({
      ...createEmptyScene(),
      itens: [
        {
          slot: "pc",
          produto_id: "gabinete",
          config: { armazenamento: Array<string>(count).fill("ssd") },
        },
      ],
    });
    expect(parseScene(withDrives(PC_MAX_STORAGE_DRIVES)).ok).toBe(true);
    expect(parseScene(withDrives(PC_MAX_STORAGE_DRIVES + 1)).ok).toBe(false);
  });
});

describe("peças que saem com o gabinete", () => {
  it("sem peças (só a cor, por exemplo), nada a avisar", () => {
    expect(pcPartCount({})).toBe(0);
    expect(pcPartCount({ cor: "#ffffff" })).toBe(0);
    expect(pcRemoveNotice({ cor: "#ffffff" })).toBeNull();
  });

  it("conta processador, placa de vídeo, memória e fonte, uma cada", () => {
    let scene = setSlotItem(createEmptyScene(), "pc", "gabinete");
    const parts = [
      ["cpu", "ryzen"],
      ["gpu", "rtx"],
      ["ram", "ddr5"],
      ["fonte", "750w"],
    ] as const;
    parts.forEach(([key, id], index) => {
      scene = setPcPart(scene, key, id);
      expect(pcPartCount(pcConfigOf(scene))).toBe(index + 1);
    });
  });

  it("cada unidade de armazenamento conta, mesmo repetida", () => {
    const scene = setPcPart(pcWithStorage(["ssd", "ssd", "hd"]), "gpu", "rtx");
    expect(pcPartCount(pcConfigOf(scene))).toBe(4);
  });

  it("o aviso diz quantas peças saem, no singular com uma", () => {
    const one = "Remover o gabinete tira também a peça do PC.";
    expect(pcRemoveNotice({ cpu: "ryzen" })).toBe(one);
    expect(pcRemoveNotice({ armazenamento: ["ssd"] })).toBe(one);
    expect(pcRemoveNotice({ cpu: "ryzen", gpu: "rtx", armazenamento: ["ssd", "ssd", "hd"] })).toBe(
      "Remover o gabinete tira também as 5 peças do PC.",
    );
  });
});

describe("categoria de cada slot de item único", () => {
  it("cada slot escolhe uma categoria; o PC, o gabinete", () => {
    expect(mainSlotCategory("pc")).toBe("pc_case");
    expect(mainSlotCategory("monitor")).toBe("monitor");
    expect(mainSlotCategory("teclado")).toBe("keyboard");
    expect(mainSlotCategory("mouse")).toBe("mouse");
    expect(mainSlotCategory("cadeira")).toBe("chair");
  });
});

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { CATALOG_DIR } from "../files";
import { CATALOG_PRODUCT_FILES } from "../file-repository";
import { CatalogFileSchema, type Product } from "../product";
import { cardName, displayName, registerGroupNames } from ".";

/** Peças reais de data/catalog, com os nomes de grupo registrados como no servidor. */
const projectRoot = fileURLToPath(new URL("../../../../", import.meta.url));
const dir = path.resolve(projectRoot, CATALOG_DIR);
const products: Product[] = CATALOG_PRODUCT_FILES.flatMap(
  (name) => CatalogFileSchema.parse(JSON.parse(readFileSync(path.join(dir, name), "utf8"))).produtos,
);
const byId = new Map(products.map((product) => [product.id, product]));

beforeAll(() => registerGroupNames(products));

function nameOf(id: string): string {
  const product = byId.get(id);
  if (!product) throw new Error(`peça ${id} saiu do catálogo`);
  return cardName(product);
}

function nameOfNamed(nome: string): string {
  const product = products.find((candidate) => candidate.nome === nome);
  if (!product) throw new Error(`peça "${nome}" saiu do catálogo`);
  return cardName(product);
}

/** O nome como o card de imagem mostra (`cardParts`): com a capacidade do SSD e da memória. */
function cardNameOf(id: string): string {
  const product = byId.get(id);
  if (!product) throw new Error(`peça ${id} saiu do catálogo`);
  return cardName(product, { capacity: true });
}

describe("cardName: tira cor, material e descrição", () => {
  it("cadeiras: o que vem depois do ' - ' e 'Gaming Chair' saem", () => {
    expect(
      [
        "ad184199-7f48-4223-a4b8-46a5f815ed5b", // ... Gaming Chair - Fabric Black/Grey
        "3faa3b0c-a422-4381-8707-d9ba19dac9a7", // CORSAIR ... - Fabric Grey/Black
        "2437c927-c0be-402a-85ee-e98edb452271", // ... - Leatherette Black/Black
      ].map(nameOf),
    ).toEqual(["Corsair TC100 RELAXED", "Corsair TC100 RELAXED", "Corsair TC100 RELAXED"]);
    expect(nameOf("0268b68b-d801-485d-a0e9-392ed42a1b58")).toBe("Corsair TC500 LUXE");
    // "Razer Iskur V2 X - Counter-Strike 2 Edition - Fabric": a edição também é variante.
    expect(nameOf("a071b00b-2d07-4540-962f-0bfb72eaa2c9")).toBe("Razer Iskur V2 X");
  });

  it("placas de vídeo: descrições saem e o chip fica", () => {
    // "PNY GeForce RTX 4080 16GB XLR8 Gaming VERTO EPIC-X RGB Overclocked Triple Fan DLSS 3":
    // "Triple Fan" fica (a XFX Swift tem Dual Fan e Triple Fan), "DLSS 3" sai.
    expect(nameOf("3570e718-7040-478b-b45f-dc7a3f30a349")).toBe(
      "PNY XLR8 VERTO EPIC-X RGB Triple Fan RTX 4080",
    );
    expect(nameOfNamed("Inno3D GeForce RTX 4070 iChill X3 12GB GDDR6X Black/Gray")).toBe("Inno3D iChill X3 RTX 4070");
    // O chip colado de novo na série sai: "TUF-RTX3080-10G-GAMING".
    expect(nameOf("1fa72c48-d662-42ee-a270-bdee6d34b72c")).toBe("ASUS TUF Gaming 10G RTX 3080");
  });

  it("gabinetes: lateral de vidro, tinta e código de fábrica saem", () => {
    // "Corsair Crystal Series 570X RGB CC-9011098-WW Steel / Tempered Glass ATX Mid Tower Case":
    // desde a T94 o nome curto já sai sem o part number; sem ele cabe numa linha e "Series" fica.
    expect(nameOf("81ad8bbc-6b65-4232-84c0-4691ed19a1ec")).toBe("Corsair Crystal Series 570X RGB");
    expect(nameOfNamed("Fractal Design Meshify 3 White TG Clear Tint")).toBe(
      "Fractal Design Meshify 3",
    );
  });

  it("monitores sem modelo no nome ficam com a marca, a categoria e o tamanho (T94)", () => {
    // "KOORUI Curved 27-inch QHD Monitor, 180Hz, HDR10, VESA Adaptive-Sync": o resto só
    // repete a linha de características (27" · QHD · 180 Hz · curvo).
    const koorui = byId.get("5226aeba-3c98-4451-8480-9a9ca8909453");
    expect(koorui && displayName(koorui)).toBe("KOORUI Monitor");
    expect(nameOf("5226aeba-3c98-4451-8480-9a9ca8909453")).toBe('KOORUI Monitor 27"');
    // Dois KTC genéricos de tamanhos diferentes não saem iguais no card.
    expect(nameOfNamed("KTC 24-inch FHD IPS Monitor, 240Hz, VESA Adaptive-Sync")).toBe('KTC Monitor 24"');
    expect(nameOfNamed("KTC 24.5-inch FHD IPS Monitor, 240Hz, FreeSync")).toBe('KTC Monitor 24,5"');
  });

  it("monitores: nenhum código de sufixo da Acer chega ao card (T94)", () => {
    expect(nameOfNamed('Acer ED270R Sbiipx 27" 1080p 165Hz VA Curved Monitor')).toBe("Acer ED270R");
    expect(nameOfNamed('Acer AOPEN 34HC5CUR Pbmiiphx 34" 3440x1440 144Hz VA Curved Monitor')).toBe(
      "Acer AOPEN 34HC5CUR",
    );
    expect(cardNameOf("8a8391dd-aa50-4970-bfe5-64bfbe81517e")).toBe("Acer AOPEN 25XV2Q");
  });

  it("periféricos: switch, conexão, acessório e marca repetida saem", () => {
    expect(nameOf("ff9d16ab-ee15-47f9-81dc-c3db3611b08c")).toBe("Logitech G915 X");
    expect(nameOf("90952261-e77c-4d94-aa00-4ea1c0585322")).toBe("Das Keyboard Model S Ultimate");
    expect(nameOfNamed("HP HyperX Cloud Stinger - PS5/PS4 Headset")).toBe("HyperX Cloud Stinger");
    expect(
      nameOfNamed(
        "SOLAKAKA SM809 Gaming Mouse for MMO,24000 DPI,16 Programmable,RGB PC Gaming Mice,Black",
      ),
    ).toBe("SOLAKAKA SM809");
  });

  it("processador e armazenamento: specs saem, a capacidade do nome fica", () => {
    expect(nameOf("6c0ac2b9-20b2-40f8-b206-06877dc8f047")).toBe("AMD Ryzen 7 5800X3D");
    // "Inland 1TB Performance 1TB SSD M.2-2280 PCIe 4.0 x4 NVMe"
    expect(nameOf("bb22078b-59e4-4d01-b2d3-feed050a1e78")).toBe("Inland 1TB Performance");
    expect(nameOf("54279588-d85b-4f5b-8497-c15d645a58c4")).toBe("Samsung 990 Pro");
  });
});

describe("cardName: o que não muda", () => {
  it.each([
    ["0955b58d-7aec-40de-93c6-16c35224d97c", "ASUS ROG Astral BTF RTX 5090"],
    ["dd420741-832c-4a73-9dd2-893aac9ae124", "ASUS ROG Astral BTF RTX 5090"],
    ["687a65ed-557d-4774-99e6-8ef308c9a1ba", "Lian Li LANCOOL 216"],
    // T94: sem a cor colada ao código ("-B") e sem o painel, que vai na linha de características.
    ["8a4fc066-57bd-4bf0-ba02-25a109877e39", "LG 27GR95QE"],
    ["96a56703-3f5b-4115-b3f9-b72525fb9c9a", "Samsung 990 Pro"],
    ["4dcfffec-423b-4052-8aca-db6c0f84bb43", "AMD Ryzen 7 7800X3D"],
    ["3982a815-8d4f-4963-b217-05e38b449545", "AULA V9 +"],
    ["luminaria-articulada-azul", "Luminária articulada azul"],
  ])("%s fica %s, igual ao nome curto", (id, expected) => {
    const product = byId.get(id);
    if (!product) throw new Error(`peça ${id} saiu do catálogo`);
    expect(cardName(product)).toBe(expected);
    expect(cardName(product)).toBe(displayName(product));
  });

  it("modelo depois do nome da categoria fica: 'Microsoft Comfort Mouse 4500'", () => {
    expect(nameOfNamed("Microsoft Comfort Mouse 4500")).toBe("Microsoft Comfort Mouse 4500");
  });
});

describe("cardName: o modelo nunca sai", () => {
  it("o 'x' de parceria não apaga o 'X' do modelo", () => {
    expect(
      [
        "3e61fb14-8597-44fd-8035-e41d5a84dd41", // LAMZU x Fnatic MAYA X 8K
        "38da0a64-08e4-412d-8f72-a7b15dc561b7", // LAMZU x Fnatic MAYA 8K
        "fb7f7d4b-6fb6-4aa8-a76a-be7ff7809db8", // LAMZU x Aimlabs MAYA X
      ].map(nameOf),
    ).toEqual(["LAMZU x Fnatic MAYA X 8K", "LAMZU x Fnatic MAYA 8K", "LAMZU x Aimlabs MAYA X"]);
  });

  it("'2280' sai como formato do SSD, mas não de dentro do modelo", () => {
    expect(nameOf("d6ba2cbc-c3fd-4fd5-99aa-d25b23368f86")).toBe("KingSpec NE-2280");
    expect(nameOf("52b91d00-8dad-41f6-aa76-b80b262698c1")).toBe("KingSpec NX-2280");
  });

  it("número curto depois do nome da categoria é modelo; dois algarismos são polegadas", () => {
    expect(nameOfNamed("Xiaomi Wireless Mouse 3")).toBe("Xiaomi Wireless Mouse 3");
    // "Pulsar ZywOo The Chosen Mouse Gen.2 - Medium": o tamanho volta depois do " - ".
    expect(nameOf("8f4d7433-ded7-47e6-bfdf-fd805f8bfbc4")).toBe("Pulsar ZywOo The Chosen Mouse Gen.2 Medium");
    expect(nameOf("653163c1-7eaa-4550-a5b0-f51d625962ff")).toBe("IKEA FLINTAN"); // Office chair 28
    expect(nameOf("6c65cdba-daab-4d95-9d21-6561b708e98f")).toBe("IKEA MARKUS"); // Office chair 23 5/8
  });

  it("o código de fábrica que é o único código do modelo fica", () => {
    expect(nameOfNamed("Inno3D GeForce RTX 5060 Ti N506T2-16D7X-191073W 16GB GDDR7 White / Silver")).toBe(
      "Inno3D N506T2-16D7X-191073W RTX 5060 Ti",
    );
  });

  it.each([
    // Sufixos e linhas que separam placas do mesmo chip; nome longo quebra no card, não perde nada.
    ["3c8a80df-f4a9-4417-97ce-3fc016bddb01", "Gigabyte WINDFORCE MAX RTX 4070 Ti SUPER"],
    ["7d80cd7e-4559-4c80-8526-145fde1194b9", "Gigabyte WINDFORCE RTX 5060 Ti"],
    ["435657bc-e693-4ed6-a353-cad3a7487769", "Gigabyte WINDFORCE MAX RTX 5060 Ti"],
    ["49e58224-fcae-481c-9f98-042dd2969e5a", "Zotac AMP Extreme INFINITY ULTRA RTX 5080"],
    ["6454de04-f280-4c86-a92f-0c46e5275ab4", "XFX Speedster QICK 308 ULTRA RX 6650 XT"],
    ["cc0b4cda-23ac-4bb7-879a-feed559a91ba", "Gigabyte AORUS XTREME WATERFORCE RTX 4090"],
    ["5268b219-d96d-40e3-93a8-343ebcc7aaee", "PowerColor Hellhound Spectral RX 7900 XTX"],
    ["38fba0cb-4910-414f-a9f8-6da8a40478f9", "XFX Speedster SWFT 210 Core 2 RX 7800 XT"],
    ["706a50d5-0718-4d39-a8fe-70f067050619", "XFX Swift Dual Fan RX 9060 XT"],
    ["69d826d4-ac5d-4495-a6f2-c7662196f095", "XFX Swift Triple Fan RX 9060 XT"],
    // "288 Pin" sai, o "Za" da série fica.
    ["0a128e8c-f2b1-4b49-829c-239ab3826c79", "TEAMGROUP Team T-Force Dark Za DDR4"],
    ["b5eba319-742f-43c8-8555-1344a6a5f8d8", "Patriot Viper Steel DDR4"],
    // "Vertical" e "Mechanical" são o modelo.
    ["490e912f-e8f1-4567-9da6-e62992a5b244", "Razer Pro Click V2 Vertical"],
    ["e9ab351e-7b62-40ae-8c3e-e54c51acdf87", "Razer Pro Click V2"],
    ["7016d2a1-0565-42ae-8920-005caf50ca6f", "Logitech MX Mechanical Mini Wireless Slim"],
    // A peça é o suporte: o nome da categoria antes dela não corta.
    ["202de455-af25-4a89-97e0-0e575dc3f84b", "Razer Mouse Bungee V3 Chroma DeathAdder"],
  ])("%s fica %s", (id, expected) => {
    expect(nameOf(id)).toBe(expected);
  });
});

describe("cardName: o que separa uma peça da outra fica", () => {
  it.each([
    // Mesma série, chips que só diferem no sufixo.
    ["d0353240-c4df-441f-90d0-2fdd51be3227", "Sapphire PULSE RX 7900 XT"],
    ["5598d9a4-06d5-47c7-b54c-03930c2e83b0", "Sapphire PULSE RX 7900 XTX"],
    ["0da50e28-f4a2-46ee-8165-bc60b06dc88d", "Sapphire PULSE RX 7900 GRE"],
    ["b40df593-5ca6-4848-be9e-54643628279d", "Gigabyte WINDFORCE RTX 4070"],
    ["c74f32ad-e871-4e36-aea9-252b33f29f5a", "Gigabyte WINDFORCE RTX 4070 Ti"],
    ["2c95d8b2-c31a-4384-8d99-f678c3ed6ef8", "Gigabyte WINDFORCE RTX 4070 SUPER"],
    ["11b4bad6-ce13-4f30-ba9e-7058f0040a6a", "Gigabyte WINDFORCE RTX 4070 Ti SUPER"],
    // "Pro" e "OC-V" da série da placa ficam.
    ["75f1326f-7df2-489e-90f6-7bacc5403125", "ASRock Challenger Pro RX 9060 XT"],
    ["c44eea82-9c41-4ed8-9384-c251587f71e1", "Colorful iGame Neptune OC-V RTX 4080"],
    // Nome longo perde "GAMING", nunca o "Ti SUPER" do chip.
    ["bfea1a9d-13be-4f60-8dd7-8bd9e8c2773e", "ASUS ROG STRIX RTX 4070 Ti SUPER"],
  ])("placa de vídeo %s fica %s", (id, expected) => {
    expect(nameOf(id)).toBe(expected);
  });

  it("'Pro' e 'XT' de outras peças continuam separando os modelos", () => {
    expect(
      [
        "07cb6fdd-4e77-4742-a6c8-f57445436506", // Corsair HS70 7.1 Channel Closed-Back Gaming Headset
        "f07140ef-15c5-49ba-977d-5fe6fbac9262", // Corsair HS70 PRO 7.1 Channel Gaming Headset
        "300ca6c2-71bd-4081-9514-f5990f1909ab", // Corsair MP600 1TB M.2 SSD PCIe 4.0 NVMe
        "9df81db0-f15c-4ceb-81a2-da8880e398f0", // Corsair MP600 PRO 1TB SSD ...
        "96700e4f-460a-480e-9fed-fbd5d7280c6c", // Corsair MP600 PRO XT 1TB M.2 SSD ...
      ].map(nameOf),
    ).toEqual([
      "Corsair HS70",
      "Corsair HS70 PRO",
      "Corsair MP600",
      "Corsair MP600 PRO",
      "Corsair MP600 PRO XT",
    ]);
  });

  it("para no ' - ' mesmo quando o que vem depois não é cor nem descrição", () => {
    expect(
      [
        "0e6bd636-34cd-4770-a2a2-d305ad2a957d", // Razer DeathAdder V2 - Halo Infinite
        "02ffbe51-2eca-463c-865c-c5cda33fc07c", // SteelSeries Sensei - Fnatic
        "c1b44cbc-12c7-4368-b409-77210e12874e", // Thermaltake Toughpower GF1 - TT Premium
        "7d22d887-87fc-4580-b1f6-4c861bf04674", // ... Limited Edition - HELM OF DOMINATION
      ].map(nameOf),
    ).toEqual([
      "Razer DeathAdder V2",
      "SteelSeries Sensei",
      "Thermaltake Toughpower GF1",
      "GTPLAYER 2022 Wrath of the Lich King",
    ]);
  });

  it("nome longo demais corta a série, mas não o código do modelo", () => {
    // "FFF Smart Life Connected G-Storategy NV470 w/Heatsink": a marca encolhe, o NV470 fica.
    expect(nameOf("00472748-f37c-4f2a-91e0-9ad23f6c0423")).toBe("FFF G-Storategy NV470");
  });

  it("separador logo depois da marca só sai: 'WD - BLACK SN750'", () => {
    expect(nameOf("db38921a-fda3-4a6d-b2aa-fdffa12e0945")).toBe("WD BLACK SN750");
  });
});

describe("cardName: tamanho, capacidade e latência ficam; só cor e acabamento saem", () => {
  it("Pulsar ZywOo: Mini e Medium voltam depois do ' - ' e separam os dois", () => {
    expect(
      [
        "734a28b3-8a4f-435b-9d3d-c292b1f21b41", // Pulsar ZywOo The Chosen Mouse - Medium
        "8f4d7433-ded7-47e6-bfdf-fd805f8bfbc4", // Pulsar ZywOo The Chosen Mouse Gen.2 - Medium
        "a1f541ed-0981-4149-b71e-6d5b487d9ef5", // Pulsar ZywOo The Chosen Mouse Gen.2 - Mini
      ].map(nameOf),
    ).toEqual([
      "Pulsar ZywOo The Chosen Medium",
      "Pulsar ZywOo The Chosen Mouse Gen.2 Medium",
      "Pulsar ZywOo The Chosen Mouse Gen.2 Mini",
    ]);
  });

  it("KINGBANK Soarblade RGB: o kit de 2 × 16 GB e o de 64 GB saem com a capacidade no card", () => {
    // "… UDIMM 6400MHz-16GX2 White" (32 GB no total) e "… 6000MHz-64GB(32GBx2) WHITE".
    const kit16 = "7259411e-34c7-4947-bf0a-01470c219446";
    const kit64 = "5692c51f-4b21-4cac-9744-ffb63ca96ff6";
    expect([kit16, kit64].map(cardNameOf)).toEqual([
      "KINGBANK Soarblade RGB DDR5 32 GB",
      "KINGBANK Soarblade RGB DDR5 64 GB",
    ]);
    // "16GX2" escrito no nome sai: a capacidade vem dos specs, uma vez só.
    expect(cardNameOf("af9264e9-a2bf-4d4a-9e46-ec76cc6515a6")).toBe("KINGBANK Soarblade RGB DDR5 32 GB");
    // Sem a opção (lista de peças e painel, que já mostram a capacidade ao lado), não entra.
    expect([kit16, kit64].map(nameOf)).toEqual(["KINGBANK Soarblade RGB DDR5", "KINGBANK Soarblade RGB DDR5"]);
  });

  it("Vengeance RGB PRO: C16 e C18 ficam, porque é o que separa os dois grupos; a cor sai", () => {
    const c16Black = "c9b24fb1-7687-4327-939f-8673509a6951"; // 16GB … 3200MHz C16 Memory Kit — Black
    const c16White = "bfa61c70-b6b6-4e15-a44f-c9386226c941"; // 32GB … 3200MHz C16 Memory Kit — White
    const c18Black = "da30d622-e868-4a70-a1a1-a2fa5b9dc157"; // 32GB … 3600MHz C18 Memory Kit — Black
    expect([c16Black, c16White, c18Black].map(nameOf)).toEqual([
      "Corsair VENGEANCE RGB PRO C16 DDR4",
      "Corsair VENGEANCE RGB PRO C16 DDR4",
      "Corsair VENGEANCE RGB PRO C18 DDR4",
    ]);
    expect([c16Black, c16White, c18Black].map(cardNameOf)).toEqual([
      "Corsair VENGEANCE RGB PRO C16 DDR4 16 GB",
      "Corsair VENGEANCE RGB PRO C16 DDR4 32 GB",
      "Corsair VENGEANCE RGB PRO C18 DDR4 32 GB",
    ]);
  });

  it("SSD: a capacidade dos specs vai para o fim, no lugar da escrita no nome", () => {
    expect(
      [
        "705c0135-a16e-4564-85db-ffbb8ee50544", // Acer FA100 1TB SSD M.2-2280 PCIe 3.0 X4 NVMe
        "ac796918-a85d-4e4b-afdf-1912d047cc61", // Acer FA100 2TB SSD M.2 PCIe 3.0 NVMe
        "bb22078b-59e4-4d01-b2d3-feed050a1e78", // Inland 1TB Performance 1TB SSD …
        "ae5a3d21-ec52-433b-85da-d67ecb82faac", // Silicon Power 1TB NVMe … (1.024 GB)
        "fd9a6658-af22-4d1e-a5e1-631cb3fbb6c1", // Western Digital Black 1TB M.2 SSD …
      ].map(cardNameOf),
    ).toEqual([
      "Acer FA100 1 TB",
      "Acer FA100 2 TB",
      "Inland Performance 1 TB",
      "Silicon Power 1 TB",
      "Western Digital Black 1 TB",
    ]);
  });

  it("a capacidade só entra no SSD e na memória", () => {
    for (const id of [
      "8f4d7433-ded7-47e6-bfdf-fd805f8bfbc4", // mouse
      "d0353240-c4df-441f-90d0-2fdd51be3227", // placa de vídeo com 20 GB
      "6c0ac2b9-20b2-40f8-b206-06877dc8f047", // processador
    ]) {
      expect(cardNameOf(id)).toBe(nameOf(id));
    }
  });

  it("'Mesh' do modelo fica na cadeira; 'Office chair' de descrição sai", () => {
    expect(
      [
        "c4688068-5e9b-4936-9181-16c978eb5e24", // ThunderX3 CORE Mesh Mesh Black Gaming Chair
        "d6a38c71-3cb6-441b-861c-bf85c58d1081", // ThunderX3 CORE Racer Black Gaming Chair
        "653163c1-7eaa-4550-a5b0-f51d625962ff", // IKEA FLINTAN Office chair 28
      ].map(nameOf),
    ).toEqual(["ThunderX3 CORE Mesh", "ThunderX3 CORE Racer", "IKEA FLINTAN"]);
  });
});

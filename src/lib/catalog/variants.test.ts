import { describe, expect, it } from "vitest";
import { PRODUCT_NAME_MAX, type Product } from "./product";
import { labelVariants } from "./variants";

const BLACK = "#1e1f24";
const WHITE = "#f1f1f1";

function pcCase(id: string, nome: string, painel: string | undefined, cor?: string): Product {
  return {
    id: `00000000-0000-4000-8000-${id.padStart(12, "0")}`,
    categoria: "pc_case",
    nome,
    marca: "Exemplo",
    specs: painel === undefined ? { formato: "ATX Mid Tower" } : { formato: "ATX Mid Tower", painel_lateral: painel },
    modelo_3d_id: "pc_case_mid",
    params_3d: cor === undefined ? {} : { cor },
    fonte: "buildcores-open-db",
  };
}

const names = (products: readonly Product[]) => products.map((p) => p.nome);

describe("labelVariants", () => {
  it("gabinetes com o mesmo nome e painéis diferentes ganham o painel entre parênteses", () => {
    const products = [
      pcCase("1", "Fractal Design North XL ATX Full Tower Black", "Mesh", BLACK),
      pcCase("2", "Fractal Design North XL ATX Full Tower Black", "Tinted Tempered Glass", BLACK),
      pcCase("3", "Outro Gabinete", "Mesh", BLACK),
    ];
    expect(names(labelVariants("pc_case", products))).toEqual([
      "Fractal Design North XL ATX Full Tower Black (Mesh)",
      "Fractal Design North XL ATX Full Tower Black (Tinted Tempered Glass)",
      "Outro Gabinete",
    ]);
  });

  it("só a cor diferente (cortada junto com o 'with') entra como cor; maiúsculas não importam", () => {
    const products = [
      pcCase("1", "Montech Sky 3 ATX Mid Tower", "Tempered Glass", WHITE),
      pcCase("2", "MONTECH SKY 3 ATX MID TOWER", "Tempered Glass", BLACK),
    ];
    expect(names(labelVariants("pc_case", products))).toEqual([
      "Montech Sky 3 ATX Mid Tower (White)",
      "MONTECH SKY 3 ATX MID TOWER (Black)",
    ]);
  });

  it("painel e cor diferentes entram os dois; atributo ausente fica de fora do rótulo", () => {
    const products = [
      pcCase("1", "Gabinete X", "Tempered Glass", WHITE),
      pcCase("2", "Gabinete X", "Mesh", BLACK),
      pcCase("3", "Gabinete X", undefined, BLACK),
    ];
    expect(names(labelVariants("pc_case", products))).toEqual([
      "Gabinete X (Tempered Glass, White)",
      "Gabinete X (Mesh, Black)",
      "Gabinete X (Black)",
    ]);
  });

  it("peças iguais no painel e na cor continuam com o mesmo nome (a deduplicação junta)", () => {
    const products = [
      pcCase("1", "TRYX Luca L70", "Tempered Glass", BLACK),
      pcCase("2", "TRYX Luca L70", "Tempered Glass", BLACK),
    ];
    expect(labelVariants("pc_case", products)).toEqual(products);
  });

  it("não depende da ordem das peças", () => {
    const products = [
      pcCase("1", "Gabinete X", "Solid"),
      pcCase("2", "Gabinete X", "Acrylic"),
      pcCase("3", "Gabinete X", "Solid", WHITE),
    ];
    const forward = labelVariants("pc_case", products);
    const backward = labelVariants("pc_case", [...products].reverse()).reverse();
    expect(backward).toEqual(forward);
  });

  it.each(["gpu", "monitor"] as const)(
    "%s: cores diferentes com o mesmo nome ganham a cor; cores iguais continuam juntas",
    (categoria) => {
      const piece = (id: string, cor: string): Product => ({
        ...pcCase(id, "Peça X", undefined, cor),
        categoria,
        modelo_3d_id: null,
      });
      const products = [piece("1", BLACK), piece("2", WHITE), piece("3", BLACK)];
      expect(names(labelVariants(categoria, products))).toEqual([
        "Peça X (Black)",
        "Peça X (White)",
        "Peça X (Black)",
      ]);
    },
  );

  describe.each(["gpu", "monitor"] as const)("%s: casos de borda da cor", (categoria) => {
    const piece = (id: string, nome: string, cor?: string): Product => ({
      ...pcCase(id, nome, undefined, cor),
      categoria,
      modelo_3d_id: null,
    });

    it("todas com a mesma cor continuam com o mesmo nome (a deduplicação junta)", () => {
      const products = [piece("1", "Peça X", BLACK), piece("2", "PEÇA X", BLACK), piece("3", "Peça X", BLACK)];
      expect(labelVariants(categoria, products)).toEqual(products);
    });

    it("todas sem cor continuam com o mesmo nome", () => {
      const products = [piece("1", "Peça X"), piece("2", "Peça X")];
      expect(labelVariants(categoria, products)).toEqual(products);
    });

    it("cor ausente fica sem rótulo e as com cor ganham a cor", () => {
      const products = [piece("1", "Peça X", BLACK), piece("2", "Peça X"), piece("3", "Peça X", WHITE)];
      expect(names(labelVariants(categoria, products))).toEqual([
        "Peça X (Black)",
        "Peça X",
        "Peça X (White)",
      ]);
    });

    it("maiúsculas no nome não separam o grupo e o nome original é mantido", () => {
      const products = [piece("1", "Peça X", BLACK), piece("2", "PEÇA X", WHITE)];
      expect(names(labelVariants(categoria, products))).toEqual(["Peça X (Black)", "PEÇA X (White)"]);
    });

    it("peça sozinha com cor não ganha rótulo", () => {
      const products = [piece("1", "Peça X", BLACK), piece("2", "Peça Y", WHITE)];
      expect(labelVariants(categoria, products)).toEqual(products);
    });

    it("não muda id, cor nem outros campos, só o nome", () => {
      const products = [piece("1", "Peça X", BLACK), piece("2", "Peça X", WHITE)];
      const labeled = labelVariants(categoria, products);
      labeled.forEach((product, index) => {
        expect({ ...product, nome: products[index]?.nome }).toEqual(products[index]);
      });
    });
  });

  it("outras categorias não mudam de nome", () => {
    const mouse = (id: string, cor: string): Product => ({
      ...pcCase(id, "Mouse X", undefined, cor),
      categoria: "mouse",
      modelo_3d_id: "mouse_basic",
    });
    const products = [mouse("1", BLACK), mouse("2", WHITE)];
    expect(labelVariants("mouse", products)).toEqual(products);
  });

  it("rótulo que passaria do limite do nome não é aplicado", () => {
    const long = "G".repeat(PRODUCT_NAME_MAX - " (Mesh)".length);
    const products = [pcCase("1", long, "Mesh"), pcCase("2", long, "Tempered Glass")];
    expect(names(labelVariants("pc_case", products))).toEqual([`${long} (Mesh)`, long]);
  });
});

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { chipAccessibleName, ProductSearchFilters } from "./ProductSearchFilters";
import { ProductSearchSort } from "./ProductSearchSort";

const noop = () => {};

/** Os chips de monitor. */
function render(active: readonly string[], counts: ReadonlyMap<string, number> | null) {
  return renderToStaticMarkup(
    <ProductSearchFilters categoria="monitor" active={active} counts={counts} onToggle={noop} onClear={noop} />,
  );
}

/** A tag de abertura do chip cujo `aria-label` começa com `label`. */
function chip(markup: string, label: string): string {
  const match = new RegExp(`<button[^>]*aria-label="${label}[^"]*"[^>]*>`).exec(markup);
  if (!match) throw new Error(`chip ${label} não encontrado`);
  return match[0];
}

const COUNTS = new Map([
  ["ultrawide", 171],
  ["curvo", 1],
  ["4k", 0],
  ["qhd", 0],
  ["240hz", 1030],
  ["27pol", 5],
]);

describe("chipAccessibleName", () => {
  it("põe a contagem no nome, no singular e no plural", () => {
    expect(chipAccessibleName("Curvo", 151)).toBe("Curvo, 151 resultados");
    expect(chipAccessibleName("Curvo", 1)).toBe("Curvo, 1 resultado");
    expect(chipAccessibleName("Curvo", 0)).toBe("Curvo, nenhum resultado");
    expect(chipAccessibleName("Curvo", 1030)).toBe("Curvo, 1.030 resultados");
    expect(chipAccessibleName("Curvo", undefined)).toBe("Curvo");
  });
});

describe("ProductSearchFilters", () => {
  it("um grupo com rótulo e um botão de alternância por chip", () => {
    const markup = render([], COUNTS);
    expect(markup).toContain('role="group" aria-label="Filtrar monitores"');
    expect(markup.match(/aria-pressed="false"/g)).toHaveLength(6);
    expect(chip(markup, "Ultrawide")).toContain('aria-label="Ultrawide, 171 resultados"');
    expect(markup).not.toContain("Limpar filtros");
  });

  it("chip com zero fica apagado e anunciado, a não ser que esteja ligado", () => {
    const markup = render(["qhd"], COUNTS);
    expect(chip(markup, "4K")).toContain('aria-disabled="true"');
    expect(chip(markup, "4K")).toContain('aria-label="4K, nenhum resultado"');
    expect(chip(markup, "QHD")).toContain('aria-pressed="true"');
    expect(chip(markup, "QHD")).not.toContain("aria-disabled");
    expect(chip(markup, "Curvo")).not.toContain("aria-disabled");
  });

  it('"Limpar filtros" aparece com algum chip ligado', () => {
    expect(render(["curvo"], COUNTS)).toContain("Limpar filtros");
  });

  it("antes da primeira resposta, os chips ficam sem contagem e habilitados", () => {
    const markup = render([], null);
    expect(chip(markup, "Curvo")).toContain('aria-label="Curvo"');
    expect(markup).not.toContain("aria-disabled");
  });

  it("nada nas categorias sem chips", () => {
    const markup = renderToStaticMarkup(
      <ProductSearchFilters categoria="gpu" active={[]} counts={null} onToggle={noop} onClear={noop} />,
    );
    expect(markup).toBe("");
  });
});

describe("ProductSearchSort", () => {
  it("oferece Relevância e Tamanho nos monitores, com rótulo", () => {
    const markup = renderToStaticMarkup(
      <ProductSearchSort categoria="monitor" value="tamanho" onChange={noop} />,
    );
    expect(markup).toContain("Ordenar por");
    expect(markup).toContain(">Relevância</option>");
    expect(markup).toMatch(/<option value="tamanho" selected="">Tamanho<\/option>/);
  });

  it("some onde só há uma ordem", () => {
    expect(renderToStaticMarkup(<ProductSearchSort categoria="pc_case" value="relevancia" onChange={noop} />)).toBe("");
  });
});

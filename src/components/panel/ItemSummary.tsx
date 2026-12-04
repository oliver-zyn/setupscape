import type { PublicProduct } from "@/lib/catalog/api";
import { shortSpecs } from "@/lib/parts/specs";
import panel from "./panel.module.css";

interface ItemSummaryProps {
  /** A peça no cache; `undefined` enquanto carrega ou se saiu do catálogo. */
  product: PublicProduct | undefined;
  loading: boolean;
}

/** Nome, marca e até 3 specs curtos da peça escolhida (os mesmos da lista de peças). */
export function ItemSummary({ product, loading }: ItemSummaryProps) {
  if (!product) {
    return (
      <p className={panel.muted}>{loading ? "Carregando a peça…" : "Peça fora do catálogo."}</p>
    );
  }
  const specs = shortSpecs(product);
  return (
    <div className={panel.summary}>
      <p className={panel.itemName}>{product.nome}</p>
      <p className={panel.itemBrand}>{product.marca}</p>
      {specs.length > 0 && (
        <ul className={panel.specs} aria-label="Especificações">
          {specs.map((spec) => (
            <li key={spec}>{spec}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

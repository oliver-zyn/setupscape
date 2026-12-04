import type { PublicProduct } from "@/lib/catalog/api";
import { displayName, productLine } from "@/lib/catalog/display";
import { isMeasure } from "@/lib/ui/measure";
import panel from "./panel.module.css";

interface ItemSummaryProps {
  /** A peça no cache; `undefined` enquanto carrega ou se saiu do catálogo. */
  product: PublicProduct | undefined;
  loading: boolean;
}

/**
 * Nome curto (marca + série + chip) e a segunda linha da peça escolhida:
 * variante (OC, cor) e specs curtos, os mesmos da lista de peças.
 */
export function ItemSummary({ product, loading }: ItemSummaryProps) {
  if (!product) {
    return (
      <p className={panel.muted}>{loading ? "Carregando a peça…" : "Peça fora do catálogo."}</p>
    );
  }
  const specs = productLine(product);
  return (
    <div className={panel.summary}>
      <p className={panel.itemName}>{displayName(product)}</p>
      {specs.length > 0 && (
        <ul className={panel.specs} aria-label="Especificações">
          {specs.map((spec) => (
            <li key={spec} className={isMeasure(spec) ? panel.measure : undefined}>
              {spec}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

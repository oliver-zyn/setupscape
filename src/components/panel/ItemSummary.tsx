import type { PublicProduct } from "@/lib/catalog/api";
import { displayName, productLine } from "@/lib/catalog/display";
import { isMeasure } from "@/lib/ui/measure";
import panel from "./panel.module.css";

/** `lead`: a peça principal do cartão (nome grande); `ui`: itens de lista (peças do PC, extras). */
export type SummarySize = "lead" | "ui";

interface ItemSummaryProps {
  /** A peça no cache; `undefined` enquanto carrega ou se saiu do catálogo. */
  product: PublicProduct | undefined;
  loading: boolean;
  size?: SummarySize;
}

/**
 * Nome curto (marca + série + chip) e a segunda linha da peça escolhida:
 * variante (OC, cor) e specs curtos, os mesmos da lista de peças, com as
 * medidas na mono.
 */
export function ItemSummary({ product, loading, size = "lead" }: ItemSummaryProps) {
  if (!product) {
    return loading ? (
      <p className={panel.muted}>Carregando a peça…</p>
    ) : (
      <p className={panel.notice}>Peça fora do catálogo.</p>
    );
  }
  const specs = productLine(product);
  return (
    <div className={panel.summary}>
      <p className={panel.itemName} data-size={size}>
        {displayName(product)}
      </p>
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

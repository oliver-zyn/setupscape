import type { PublicProduct } from "@/lib/catalog/api";
import { displayName, officialName, productLine } from "@/lib/catalog/display";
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
 * Nome curto (marca + série + chip), o nome oficial do catálogo com o código
 * do fabricante (texto secundário, quando diz mais que o curto) e a linha
 * de características da peça escolhida: variante (OC, cor) e specs curtos,
 * os mesmos da lista de peças, separados por ponto e com as medidas na mono.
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
  const official = officialName(product);
  return (
    <div className={panel.summary}>
      <p className={panel.itemName} data-size={size}>
        {displayName(product)}
      </p>
      {official !== undefined && (
        <p className={panel.officialName}>
          <span className="visually-hidden">Nome oficial: </span>
          {official}
        </p>
      )}
      {specs.length > 0 && (
        <ul className={panel.specs} aria-label="Especificações">
          {specs.map((spec, index) => (
            <li key={spec}>
              {index > 0 && (
                <span className={panel.separator} aria-hidden="true">
                  ·
                </span>
              )}
              <span className={isMeasure(spec) ? panel.measure : undefined}>{spec}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

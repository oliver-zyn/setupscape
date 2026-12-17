import type { PieceText } from "@/lib/pieces/describe";
import panel from "./panel.module.css";

/** `lead`: a peça principal do cartão (nome grande); `ui`: itens de lista (placa de vídeo, extras). */
export type SummarySize = "lead" | "ui";

interface ItemSummaryProps {
  /** A peça descrita pelas opções (`describe.ts`). */
  text: PieceText;
  size?: SummarySize;
}

/**
 * O nome da peça em português, com a cor ("Teclado 65% preto"), e a linha
 * de características: a medida principal na mono e os detalhes, os mesmos
 * da lista de peças, separados por ponto.
 */
export function ItemSummary({ text, size = "lead" }: ItemSummaryProps) {
  const specs = [
    ...(text.measure === null ? [] : [{ text: text.measure, measure: true }]),
    ...text.details.map((detail) => ({ text: detail, measure: false })),
  ];
  return (
    <div className={panel.summary}>
      <p className={panel.itemName} data-size={size}>
        {text.name}
      </p>
      {specs.length > 0 && (
        <ul className={panel.specs} aria-label="Características">
          {specs.map((spec, index) => (
            <li key={`${index}:${spec.text}`}>
              {index > 0 && (
                <span className={panel.separator} aria-hidden="true">
                  ·
                </span>
              )}
              <span className={spec.measure ? panel.measure : undefined}>{spec.text}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

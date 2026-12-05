import { useId } from "react";
import { LOADING_TEXT, type PartsLine } from "@/lib/parts/parts-list";
import { isMeasure } from "@/lib/ui/measure";
import styles from "./PartsList.module.css";

/**
 * Uma peça na lista da página do setup: a categoria e, à direita, a medida
 * principal na mono ("27\"", "12 GB GDDR6X"); embaixo, o nome curto em
 * largura condensada, com o "2×" na frente quando há mais de uma. A linha não
 * é um controle: ao passar o mouse ou focar com o teclado, uma dica mostra o
 * nome completo, as especificações e a cor escolhida (e o leitor de tela as lê
 * como descrição da linha).
 */
export function PartsLineRow({ line }: { line: PartsLine }) {
  const tipId = useId();

  if (line.status === "loading") {
    return (
      <div className={styles.line}>
        <dt className={styles.category}>{line.categoryLabel}</dt>
        <dd className={styles.loading}>{LOADING_TEXT}</dd>
      </div>
    );
  }

  const measure = line.specs.find(isMeasure);
  return (
    <div className={styles.line}>
      <dt className={styles.category}>{line.categoryLabel}</dt>
      <dd className={styles.row} tabIndex={0} aria-describedby={tipId}>
        <span className={styles.name}>
          {line.quantity > 1 && <span className={styles.quantity}>{line.quantity}× </span>}
          {line.shortName}
        </span>
        {measure !== undefined && <span className={styles.measure}>{measure}</span>}
      </dd>
      <dd id={tipId} role="tooltip" className={styles.tip}>
        <p className={styles.fullName}>{line.fullName}</p>
        {line.specs.length > 0 && (
          <ul className={styles.specs} aria-label="Especificações">
            {line.specs.map((spec, index) => (
              <li key={`${index}:${spec}`}>
                {index > 0 && (
                  <span className={styles.separator} aria-hidden="true">
                    ·
                  </span>
                )}
                <span className={isMeasure(spec) ? styles.mono : undefined}>{spec}</span>
              </li>
            ))}
          </ul>
        )}
        {line.color && (
          <p className={styles.color}>
            <span className={styles.swatch} style={{ backgroundColor: line.color }} aria-hidden="true" />
            cor <span className={styles.mono}>{line.color}</span>
          </p>
        )}
      </dd>
    </div>
  );
}

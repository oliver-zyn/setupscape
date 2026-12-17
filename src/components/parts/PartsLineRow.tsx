import { useId } from "react";
import type { PartsLine } from "@/lib/parts/parts-list";
import styles from "./PartsList.module.css";

/**
 * Uma peça na lista da página do setup: a categoria e, à direita, a medida
 * principal na mono ("27\"", "90 × 40 cm"); embaixo, o nome em largura
 * condensada, com o "2×" na frente quando há mais de uma. A linha não é um
 * controle: ao passar o mouse ou focar com o teclado, uma dica mostra o nome,
 * os detalhes e a cor (e o leitor de tela os lê como descrição da linha).
 */
export function PartsLineRow({ line }: { line: PartsLine }) {
  const tipId = useId();

  return (
    <div className={styles.line}>
      <dt className={styles.category}>{line.categoryLabel}</dt>
      <dd className={styles.row} tabIndex={0} aria-describedby={tipId}>
        <span className={styles.name}>
          {line.quantity > 1 && <span className={styles.quantity}>{line.quantity}× </span>}
          {line.name}
        </span>
        {line.measure !== null && <span className={styles.measure}>{line.measure}</span>}
      </dd>
      <dd id={tipId} role="tooltip" className={styles.tip}>
        <p className={styles.fullName}>{line.name}</p>
        {line.details.length > 0 && (
          <ul className={styles.specs} aria-label="Detalhes">
            {line.details.map((detail, index) => (
              <li key={`${index}:${detail}`}>
                {index > 0 && (
                  <span className={styles.separator} aria-hidden="true">
                    ·
                  </span>
                )}
                {detail}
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

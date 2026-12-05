import { useId, useState } from "react";
import type { PublicProduct } from "@/lib/catalog/api";
import type { ProductGroup, ProductOption } from "@/lib/catalog/display";
import { isMeasure } from "@/lib/ui/measure";
import styles from "./ProductSearch.module.css";

interface ResultGroupProps {
  group: ProductGroup<PublicProduct>;
  /** Peças que já estão no lugar: aparecem como atuais, sem escolher de novo. */
  chosenIds: ReadonlySet<string>;
  /** Aviso ligado a cada botão de escolha (ex.: substituição de extra). */
  describedBy: string | undefined;
  onChoose: (product: PublicProduct) => void;
}

/**
 * Um item da busca. Peça sem variantes é um botão só; um grupo (OC ou não,
 * cores) abre a lista de opções e cada opção escolhe a peça específica.
 */
export function ResultGroup({ group, chosenIds, describedBy, onChoose }: ResultGroupProps) {
  const [single] = group.options;
  if (single && group.options.length === 1) {
    const chosen = chosenIds.has(single.product.id);
    return (
      <button
        type="button"
        data-result="peca"
        className={styles.result}
        aria-disabled={chosen || undefined}
        aria-describedby={chosen ? undefined : describedBy}
        onClick={chosen ? undefined : () => onChoose(single.product)}
      >
        <span className={styles.resultName}>{group.name}</span>
        <ResultDetails parts={group.line} />
        {chosen && <span className={styles.badge}>Atual</span>}
      </button>
    );
  }
  return (
    <OptionsDisclosure
      group={group}
      chosenIds={chosenIds}
      describedBy={describedBy}
      onChoose={onChoose}
    />
  );
}

/** Botão do grupo com `aria-expanded` e a lista de opções logo abaixo. */
function OptionsDisclosure({ group, chosenIds, describedBy, onChoose }: ResultGroupProps) {
  const optionsId = useId();
  const hasChosen = group.options.some((option) => chosenIds.has(option.product.id));
  // O grupo da peça atual já abre mostrando qual opção está escolhida.
  const [open, setOpen] = useState(hasChosen);
  return (
    <div className={styles.group}>
      <button
        type="button"
        data-result="peca"
        className={styles.result}
        aria-expanded={open}
        aria-controls={optionsId}
        onClick={() => setOpen((value) => !value)}
      >
        <span className={styles.resultName}>{group.name}</span>
        <ResultDetails parts={group.line} />
        <span className={styles.groupHint} aria-hidden="true">
          {open ? "Esconder opções" : `Ver ${group.options.length} opções`}
        </span>
        {hasChosen && <span className={styles.badge}>Atual</span>}
      </button>
      <ul
        id={optionsId}
        className={styles.options}
        aria-label={`Opções de ${group.name}`}
        hidden={!open}
      >
        {group.options.map((option) => (
          <li key={option.product.id}>
            <OptionButton
              option={option}
              groupName={group.name}
              chosen={chosenIds.has(option.product.id)}
              describedBy={describedBy}
              onChoose={onChoose}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

interface OptionButtonProps {
  option: ProductOption<PublicProduct>;
  groupName: string;
  chosen: boolean;
  describedBy: string | undefined;
  onChoose: (product: PublicProduct) => void;
}

function OptionButton({ option, groupName, chosen, describedBy, onChoose }: OptionButtonProps) {
  const labelParts = new Set(option.label.split(" · "));
  const details = option.line.filter((part) => !labelParts.has(part));
  return (
    <button
      type="button"
      data-result="opcao"
      className={`${styles.result} ${styles.option}`}
      aria-disabled={chosen || undefined}
      aria-describedby={chosen ? undefined : describedBy}
      onClick={chosen ? undefined : () => onChoose(option.product)}
    >
      <span className={styles.resultName}>
        {option.label.split(" · ").join(", ")}
        <span className="visually-hidden">, {groupName}</span>
      </span>
      <ResultDetails parts={details} />
      {chosen && <span className={styles.badge}>Atual</span>}
    </button>
  );
}

/**
 * A linha de características do resultado (`27" · Full HD · 165 Hz · IPS`):
 * cada spec separado por um ponto, as medidas na mono. O ponto é só visual;
 * para o leitor de tela, uma vírgula entre elas.
 */
function ResultDetails({ parts }: { parts: readonly string[] }) {
  if (parts.length === 0) return null;
  return (
    <span className={styles.resultDetails}>
      {parts.map((part, index) => (
        <span key={`${index}:${part}`}>
          {index > 0 && (
            <span className={styles.separator} aria-hidden="true">
              ·
            </span>
          )}
          <span className={isMeasure(part) ? styles.measure : undefined}>{part}</span>
          {index < parts.length - 1 && <span className="visually-hidden">,</span>}
        </span>
      ))}
    </span>
  );
}

import { useId } from "react";
import styles from "./SegmentedControl.module.css";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  /** Complemento lido só pelo leitor de tela, quando o rótulo é abreviado ("3/4"). */
  spokenHint?: string;
}

interface SegmentedControlProps<T extends string> {
  /** Nome do grupo, na legenda. */
  legend: string;
  /** Aparência da legenda: o rótulo de seção do painel, ou escondida (no cabeçalho). */
  legendClassName?: string;
  options: readonly SegmentedOption<T>[];
  /** A opção escolhida; `null`, nenhuma (escolher qualquer uma avisa `onChange`). */
  value: T | null;
  onChange: (value: T) => void;
  /**
   * fill: as opções dividem a largura toda, em partes iguais (painel).
   * fit: a pílula do tamanho das opções (cabeçalho).
   */
  layout?: "fill" | "fit";
  /** Tecla que alterna o grupo, dita no `aria-keyshortcuts` e no `title`. */
  shortcut?: string;
  /** Texto de apoio do grupo (o nível do automático, uma falha). */
  describedBy?: string;
}

/**
 * Pílula segmentada (veja "Componentes" em `docs/UI_DIRECTION.md`): um trilho
 * com as opções dentro, a escolhida na superfície elevada e no acento. Por
 * baixo, rádios nativos com o mesmo nome: Tab entra no escolhido, as setas
 * trocam, e o leitor de tela lê o grupo pela legenda.
 */
export function SegmentedControl<T extends string>({
  legend,
  legendClassName,
  options,
  value,
  onChange,
  layout = "fill",
  shortcut,
  describedBy,
}: SegmentedControlProps<T>) {
  const name = useId();
  return (
    <fieldset
      className={styles.group}
      data-layout={layout}
      aria-describedby={describedBy}
      aria-keyshortcuts={shortcut}
      title={shortcut ? `${legend} (${shortcut})` : undefined}
    >
      <legend className={legendClassName}>{legend}</legend>
      <div className={styles.track}>
        {options.map((option) => (
          <label key={option.value} className={styles.option}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            {/* O texto e, invisível por baixo, o mesmo em negrito: escolher não mexe na largura. */}
            <span className={styles.text}>
              <span>{option.label}</span>
              <span className={styles.bold} aria-hidden="true">
                {option.label}
              </span>
            </span>
            {option.spokenHint && (
              <span className="visually-hidden">{` (${option.spokenHint})`}</span>
            )}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

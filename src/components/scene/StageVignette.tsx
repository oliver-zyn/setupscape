import styles from "./StageVignette.module.css";

/**
 * A vinheta do palco (decoração, sem papel acessível): o palco inteiro, com
 * o holofote no espaço livre entre a interface. Fica por cima do canvas e
 * por baixo dos marcadores, e também atrás do carregamento. Só CSS: fica
 * fora da captura do card.
 */
export function StageVignette({ testId }: { testId: string }) {
  return <div className={styles.vignette} aria-hidden="true" data-testid={testId} />;
}

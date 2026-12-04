import { DeskCard } from "./DeskCard";
import { RoomColors } from "./RoomColors";
import panel from "./panel.module.css";
import styles from "./ScenePanel.module.css";

/**
 * Conteúdo do painel direito, "Cena": as cores do quarto e a mesa. Vista,
 * luz e qualidade entram aqui na T64; por ora ficam sobre a cena.
 */
export function ScenePanel() {
  return (
    <div className={panel.cards}>
      <h2 className={styles.title}>Cena</h2>
      <RoomColors />
      <DeskCard />
    </div>
  );
}

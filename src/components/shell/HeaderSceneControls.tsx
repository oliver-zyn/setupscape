import type { Ref } from "react";
import { LightingSetting, ViewSetting } from "@/components/panel/SceneSettings";
import type { CameraViewId } from "@/components/scene/camera";
import styles from "./HeaderSceneControls.module.css";

interface HeaderSceneControlsProps {
  view: CameraViewId;
  onViewChange: (view: CameraViewId) => void;
  ref?: Ref<HTMLDivElement>;
}

/**
 * Vista e luz no cabeçalho, à direita e antes do tema: a cena fica limpa e
 * os dois controles continuam a um clique (e nos atalhos `V` e `L`). No
 * editor, só com os painéis escondidos (com eles à mostra, estão no painel
 * da cena); na página do setup, sempre. A qualidade fica só no painel. No
 * celular não aparecem: lá vão para a gaveta, que o cabeçalho de 390 px não
 * tem lugar.
 */
export function HeaderSceneControls({ view, onViewChange, ref }: HeaderSceneControlsProps) {
  return (
    <div ref={ref} className={styles.controls}>
      <ViewSetting
        layout="fit"
        legendClassName={styles.visuallyHidden}
        value={view}
        onChange={onViewChange}
      />
      <LightingSetting layout="fit" legendClassName={styles.visuallyHidden} />
    </div>
  );
}

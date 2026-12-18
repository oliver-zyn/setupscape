import type { Ref } from "react";
import type { CameraViewId } from "@/components/scene/camera-views";
import type { LightingMode } from "@/lib/scene/lighting-mode";
import { LightingSetting, ViewSetting } from "./SceneSettings";
import styles from "./HeaderSceneControls.module.css";

interface HeaderSceneControlsProps {
  /** A vista marcada; `null` depois que a pessoa gira ou aproxima a câmera. */
  view: CameraViewId | null;
  onViewChange: (view: CameraViewId) => void;
  lighting: LightingMode;
  onLightingChange: (lighting: LightingMode) => void;
  ref?: Ref<HTMLDivElement>;
}

/** Vista e luz no cabeçalho da página do setup; no celular vão para a gaveta, que o cabeçalho não tem lugar. */
export function HeaderSceneControls({
  view,
  onViewChange,
  lighting,
  onLightingChange,
  ref,
}: HeaderSceneControlsProps) {
  return (
    <div ref={ref} className={styles.controls}>
      <ViewSetting
        layout="fit"
        legendClassName="visually-hidden"
        value={view}
        onChange={onViewChange}
      />
      <LightingSetting layout="fit" legendClassName="visually-hidden" value={lighting} onChange={onLightingChange} />
    </div>
  );
}

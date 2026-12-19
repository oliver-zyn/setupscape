"use client";

import { Menu } from "@base-ui/react/menu";
import { useId } from "react";
import { useQualityChoice } from "@/components/scene/useViewPreferences";
import { qualityNote } from "@/components/shell/SceneSettings";
import { buttonClassName } from "@/components/ui/Button";
import { CheckIcon, GearIcon } from "@/components/ui/icons";
import {
  QUALITY_PREFERENCE_LABELS,
  QUALITY_PREFERENCES,
  isQualityPreference,
} from "@/lib/scene/quality";
import { useViewStore } from "@/store/view-store";
import styles from "./SettingsMenu.module.css";

/** "Ajustes" no cabeçalho: a qualidade da cena, guardada no navegador. */
export function SettingsMenu() {
  const noteId = useId();
  const quality = useQualityChoice();
  const setQuality = useViewStore((state) => state.setQuality);
  const note = qualityNote(quality);
  return (
    <Menu.Root>
      <Menu.Trigger
        className={buttonClassName({ variant: "ghost", iconOnly: true })}
        aria-label="Ajustes"
        title="Ajustes"
      >
        <GearIcon />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner className={styles.positioner} side="bottom" align="end" sideOffset={8}>
          <Menu.Popup className={styles.popup}>
            <Menu.Group>
              <Menu.GroupLabel className={styles.groupLabel}>Qualidade da cena</Menu.GroupLabel>
              <Menu.RadioGroup
                value={quality.preference}
                onValueChange={(value) => {
                  if (isQualityPreference(value)) setQuality(value);
                }}
                aria-describedby={note ? noteId : undefined}
              >
                {QUALITY_PREFERENCES.map((preference) => (
                  <Menu.RadioItem key={preference} value={preference} className={styles.item}>
                    <span>{QUALITY_PREFERENCE_LABELS[preference]}</span>
                    <Menu.RadioItemIndicator className={styles.indicator}>
                      <CheckIcon />
                    </Menu.RadioItemIndicator>
                  </Menu.RadioItem>
                ))}
              </Menu.RadioGroup>
            </Menu.Group>
            {note && (
              <p id={noteId} className={styles.note}>
                {note}
              </p>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

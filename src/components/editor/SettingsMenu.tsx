"use client";

import { Menu } from "@base-ui/react/menu";
import { usePathname, useSearchParams } from "next/navigation";
import { useId, useTransition } from "react";
import { signOutAction } from "@/app/entrar/actions";
import { useQualityChoice } from "@/components/scene/useViewPreferences";
import { qualityNote } from "@/components/shell/SceneSettings";
import { buttonClassName } from "@/components/ui/Button";
import { CheckIcon, GearIcon, UserIcon } from "@/components/ui/icons";
import { loginHref } from "@/lib/auth/return-to";
import {
  QUALITY_PREFERENCE_LABELS,
  QUALITY_PREFERENCES,
  isQualityPreference,
} from "@/lib/scene/quality";
import { useViewStore } from "@/store/view-store";
import styles from "./SettingsMenu.module.css";

interface SettingsMenuProps {
  /** Há sessão: no celular, o menu traz "Sair"; sem ela, "Entrar". */
  signedIn: boolean;
}

/**
 * "Ajustes" (⚙) no cabeçalho: a qualidade da cena (Auto, Alta, Média ou
 * Baixa, guardada no navegador), com a nota do que o Auto escolheu. No
 * celular, a conta mora aqui também (o cabeçalho não tem espaço para ela).
 */
export function SettingsMenu({ signedIn }: SettingsMenuProps) {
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
            <div className={styles.account}>
              <Menu.Separator className={styles.separator} />
              {signedIn ? <SignOutItem /> : <SignInItem />}
            </div>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

/** "Entrar", que volta para cá depois do login. */
function SignInItem() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  return (
    <Menu.LinkItem className={styles.item} href={loginHref(search ? `${pathname}?${search}` : pathname)}>
      <UserIcon />
      <span>Entrar</span>
    </Menu.LinkItem>
  );
}

function SignOutItem() {
  const [pending, startTransition] = useTransition();
  return (
    <Menu.Item
      className={styles.item}
      disabled={pending}
      onClick={() => startTransition(() => signOutAction())}
    >
      <UserIcon />
      <span>Sair da conta</span>
    </Menu.Item>
  );
}

"use client";

import {
  createContext,
  use,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import type { SlotGroupId } from "@/lib/scene/slots";
import { zoneOfGroup, type AccentZone } from "@/store/accent-zone";
import { useSceneStore, useSceneStoreApi } from "@/store/SceneStoreProvider";
import type { PickerFocus, PickerKey } from "./picker-keys";

interface ActivePicker {
  key: PickerKey;
  /** O grupo aberto quando o seletor abriu: trocar de grupo o fecha. */
  group: SlotGroupId;
  /** A linha ou o botão que abriu: recebe o foco de volta. */
  opener: HTMLElement | null;
  /** Para onde vai o foco ao abrir (veja `sceneOpenFocus`). */
  focus: PickerFocus;
}

export interface PartPickerContextValue {
  /** A coluna onde o seletor aberto aparece (uma só, ao lado do painel de peças). */
  host: HTMLElement | null;
  active: ActivePicker | null;
  /** Sem `focus`, o foco vai à busca. */
  open(key: PickerKey, opener: HTMLElement | null, focus?: PickerFocus): void;
  close(): void;
}

const NO_PICKER: PartPickerContextValue = {
  host: null,
  active: null,
  open: () => {},
  close: () => {},
};

const PartPickerContext = createContext<PartPickerContextValue>(NO_PICKER);

interface PickerSurroundings {
  host: HTMLElement | null;
  selectedGroup: SlotGroupId | null;
}

/**
 * O seletor aberto continua aberto enquanto o grupo dele está aberto e a
 * coluna dele está na casca. Trocar de grupo (outra linha, um marcador,
 * "Fechar grupo") fecha; a coluna sair também (a casca escondeu os painéis
 * ou, no celular, recolheu a gaveta ou trocou para a aba "Cena"): ao voltar,
 * o seletor não reaparece sozinho.
 */
export function pickerStaysOpen(
  active: Pick<ActivePicker, "group">,
  { host, selectedGroup }: PickerSurroundings,
): boolean {
  return host !== null && active.group === selectedGroup;
}

/**
 * Um seletor de peça por vez, na casca do editor: ela sabe se a coluna está
 * aberta (a câmera abre espaço para ela) e abre o seletor da peça clicada na
 * cena. Quem escolhe (um cartão do painel) abre o seu e o desenha na coluna
 * (`host`) com um portal: a busca fica ao lado do painel, sobre o palco, e o
 * cartão continua à mostra. Trocar de grupo (outra linha, um marcador,
 * "Fechar grupo") fecha o seletor do grupo anterior, e esconder o painel de
 * peças também (veja `pickerStaysOpen`).
 *
 * `host` é o elemento da coluna, posto pela casca ao lado do painel de peças;
 * `null` enquanto o painel de peças não está à mostra.
 */
export function usePartPickerState(host: HTMLElement | null): PartPickerContextValue {
  const store = useSceneStoreApi();
  const selectedGroup = useSceneStore((state) => state.selectedGroup);
  const [active, setActive] = useState<ActivePicker | null>(null);

  // O grupo mudou ou a coluna saiu: o seletor fecha, sem mexer no foco (a pessoa já está em outro lugar).
  if (active !== null && !pickerStaysOpen(active, { host, selectedGroup })) {
    setActive(null);
  }

  return useMemo<PartPickerContextValue>(
    () => ({
      host,
      active,
      open: (key, opener, focus = "busca") => {
        const group = store.getState().selectedGroup;
        if (group !== null) {
          setActive({ key, group, opener, focus });
        }
      },
      close: () => setActive(null),
    }),
    [host, active, store],
  );
}

interface PartPickerProviderProps {
  /** O estado da casca (`usePartPickerState`). */
  picker: PartPickerContextValue;
  children: ReactNode;
}

/** Leva o seletor da casca aos cartões do painel de peças. */
export function PartPickerProvider({ picker, children }: PartPickerProviderProps) {
  return <PartPickerContext value={picker}>{children}</PartPickerContext>;
}

/** Abre o seletor de um grupo pela linha dele (que recebe o foco de volta). */
export function useOpenPicker(): PartPickerContextValue["open"] {
  return use(PartPickerContext).open;
}

/** Para onde vai o foco quando o seletor aberto aparece: a busca, ou o título. */
export function usePickerOpenFocus(): PickerFocus {
  return use(PartPickerContext).active?.focus ?? "busca";
}

/** Pedido de foco depois que o React aplica a mudança; um objeto novo a cada pedido. */
interface FocusRequest {
  opener: HTMLElement | null;
}

/**
 * O seletor de um cartão: abrir, fechar, o portal para a coluna e o foco.
 * Ao fechar (Esc, "Fechar" ou depois de escolher), o foco volta a quem abriu
 * (a linha do grupo ou o botão do cartão) se ele ainda estiver à mostra; senão
 * (a linha some na gaveta do celular com um grupo aberto), ao botão do cartão.
 * Depois de remover uma peça, o foco vai ao botão do cartão, que mudou de nome.
 */
export function usePartPicker(key: PickerKey) {
  const { host, active, open, close } = use(PartPickerContext);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const fieldRef = useRef<HTMLInputElement>(null);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const isOpen = host !== null && active?.key === key;

  useEffect(() => {
    if (!focusRequest) return;
    const target = [focusRequest.opener, triggerRef.current].find(isShown);
    target?.focus();
  }, [focusRequest]);

  function closePicker() {
    setFocusRequest({ opener: active?.opener ?? null });
    close();
  }

  return {
    open: isOpen,
    triggerRef,
    fieldRef,
    /** Id da coluna, para o `aria-controls` do botão que a abre. */
    controls: host?.id,
    /** A zona do grupo que abriu: a busca acende na cor dele. */
    zone: (active ? zoneOfGroup(active.group) : "neutro") satisfies AccentZone,
    /** O botão do cartão: abre o seletor, ou fecha o que já está aberto. */
    toggle: () => (isOpen ? closePicker() : open(key, triggerRef.current)),
    close: closePicker,
    /** Esc no botão do cartão fecha o seletor aberto, como dentro dele. */
    closeOnEscape: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key === "Escape" && isOpen) {
        event.preventDefault();
        closePicker();
      }
    },
    focusAfterChange: () => setFocusRequest({ opener: null }),
    /** O conteúdo do seletor na coluna, só quando é o deste cartão. */
    portal: (content: ReactNode) => (isOpen && host ? createPortal(content, host) : null),
  };
}

/** Ainda na página e desenhado (não está dentro de algo escondido com `display: none`). */
function isShown(element: HTMLElement | null): element is HTMLElement {
  return element !== null && element.isConnected && element.getClientRects().length > 0;
}

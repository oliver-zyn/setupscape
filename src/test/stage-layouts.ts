// Só para testes: os formatos do canvas e a interface por cima do palco, com
// os tamanhos do `globals.css`, para conferir o que a câmera mostra em cada um.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BREAKPOINTS, MEDIA } from "@/lib/ui/breakpoints";
import { editorInsets } from "@/lib/ui/editor-insets";
import { NO_INSETS, stageInsets, type StageInsets, type StageSize } from "@/lib/ui/stage-insets";

/**
 * Formatos do canvas sem interface por cima: celular em pé, os cards (story
 * 9:16 e feed 4:5, que nunca levam o deslocamento), quadrado, a cena do link
 * público e telas largas até 2560 × 1080.
 */
export const ASPECTS = [390 / 844, 9 / 16, 4 / 5, 1, 4 / 3, 912 / 480, 16 / 9, 2560 / 1080];
/** Tamanho virtual do canvas dos formatos acima. */
export const CANVAS_HEIGHT = 1000;

const GLOBALS = readFileSync(fileURLToPath(new URL("../app/globals.css", import.meta.url)), "utf8");

/** Valor de um token em px, no `:root` ou dentro da media query dada; rem a 16 px e dvh da altura. */
function tokenPx(name: string, height: number, media?: string): number {
  const block = media ? GLOBALS.slice(GLOBALS.indexOf(`@media ${media} {`)) : GLOBALS;
  const value = new RegExp(`${name}:\\s*([\\d.]+)(px|rem|dvh);`).exec(block);
  if (!value) throw new Error(`token ${name} não achado`);
  const amount = Number(value[1]);
  return value[2] === "rem" ? amount * 16 : value[2] === "dvh" ? (amount / 100) * height : amount;
}

/** O aviso de cópia sob o cabeçalho (até três linhas no celular): altura folgada. */
const NOTICE = 54;

export interface StageLayout {
  name: string;
  size: StageSize;
  insets: StageInsets;
}

/**
 * A doca com a barra da câmera embaixo, medidas no navegador (com folga):
 * no computador, a pílula da doca, a barra e os respiros; no celular, a
 * doca opaca (`--dock-height`) e a barra de 44 px acima dela.
 */
const EDITOR_BOTTOM = 120;
const PHONE_CAMERA_BAR = 60;

/**
 * O editor com a interface por cima, com os tamanhos do `globals.css`:
 * janelas a partir de 720 px com o cartão do grupo fechado e aberto (e o
 * celular deitado, que já usa o cartão); celular em pé com a folha fechada
 * e aberta; com e sem o aviso de cópia.
 */
export function editorLayouts(): StageLayout[] {
  const card = [
    { width: 720, height: 600 },
    { width: 844, height: 390 },
    { width: 1280, height: 800 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
    { width: 2560, height: 1080 },
  ];
  const sheet = [
    { width: 390, height: 844 },
    { width: 360, height: 640 },
  ];
  const layouts: StageLayout[] = [];
  for (const notice of [0, NOTICE]) {
    for (const size of card) {
      const header = tokenPx("--header-height", size.height, size.width < BREAKPOINTS.desk ? MEDIA.drawer : undefined);
      const chrome = {
        header,
        notice,
        cardRight: tokenPx("--space-l", size.height) + tokenPx("--card-width", size.height),
        bottom: EDITOR_BOTTOM,
        sheet: tokenPx("--sheet-height", size.height),
      };
      for (const groupOpen of [false, true]) {
        layouts.push({
          name: `editor ${size.width}×${size.height} cartão ${groupOpen ? "aberto" : "fechado"}${notice ? " e aviso" : ""}`,
          size,
          insets: editorInsets(chrome, { sheetMode: false, groupOpen, viewMode: false }),
        });
      }
    }
    for (const size of sheet) {
      const chrome = {
        header: tokenPx("--header-height", size.height, MEDIA.drawer),
        notice,
        cardRight: 0,
        bottom: tokenPx("--dock-height", size.height) + PHONE_CAMERA_BAR,
        sheet: tokenPx("--sheet-height", size.height),
      };
      for (const groupOpen of [false, true]) {
        layouts.push({
          name: `editor ${size.width}×${size.height} folha ${groupOpen ? "aberta" : "fechada"}${notice ? " e aviso" : ""}`,
          size,
          insets: editorInsets(chrome, { sheetMode: true, groupOpen, viewMode: false }),
        });
      }
    }
  }
  return layouts;
}

/**
 * A página do setup com a interface por cima, com os tamanhos do
 * `globals.css`: janelas da mesa (900 a 2560 px de largura) com os painéis
 * abertos e escondidos; celular, tablet em pé e celular deitado com a gaveta
 * recolhida e aberta; com e sem o aviso de cópia.
 */
export function setupPageLayouts(): StageLayout[] {
  const desk = [
    { width: 900, height: 600 },
    { width: 1280, height: 800 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
    { width: 2560, height: 1080 },
  ];
  const drawer = [
    { width: 390, height: 844 },
    { width: 360, height: 640 },
    { width: 768, height: 1024 },
    { width: 844, height: 390 },
  ];
  const layouts: StageLayout[] = [];
  for (const notice of [0, NOTICE]) {
    for (const size of desk) {
      const wide = size.width >= BREAKPOINTS.wide ? MEDIA.wide : undefined;
      const sizes = {
        header: tokenPx("--header-height", size.height),
        notice,
        leftPanel: tokenPx("--panel-left-width", size.height, wide),
        rightPanel: tokenPx("--panel-right-width", size.height, wide),
        drawerPeek: 0,
        drawerOpen: 0,
      };
      for (const panelsOpen of [true, false]) {
        layouts.push({
          name: `${size.width}×${size.height} ${panelsOpen ? "com painéis" : "sem painéis"}${notice ? " e aviso" : ""}`,
          size,
          insets: stageInsets(sizes, { drawerMode: false, panelsOpen, drawerOpen: false }),
        });
      }
    }
    for (const size of drawer) {
      const sizes = {
        header: tokenPx("--header-height", size.height, MEDIA.drawer),
        notice,
        leftPanel: 0,
        rightPanel: 0,
        drawerPeek: tokenPx("--drawer-peek", size.height),
        drawerOpen: tokenPx("--drawer-open", size.height),
      };
      for (const drawerOpen of [false, true]) {
        layouts.push({
          name: `${size.width}×${size.height} gaveta ${drawerOpen ? "aberta" : "recolhida"}${notice ? " e aviso" : ""}`,
          size,
          insets: stageInsets(sizes, { drawerMode: true, panelsOpen: true, drawerOpen }),
        });
      }
    }
  }
  return layouts;
}

/** Um formato sem interface por cima. */
export function plainLayout(aspect: number): StageLayout {
  return {
    name: `${aspect.toFixed(2)} sem interface`,
    size: { width: CANVAS_HEIGHT * aspect, height: CANVAS_HEIGHT },
    insets: NO_INSETS,
  };
}

/** Todos os formatos: sem interface, no editor e na página do setup. */
export const LAYOUTS: readonly StageLayout[] = [...ASPECTS.map(plainLayout), ...editorLayouts(), ...setupPageLayouts()];

/** Uma faixa abrindo ou fechando no mesmo canvas: de `from` a `to`. */
export interface StageToggle {
  name: string;
  size: StageSize;
  from: StageInsets;
  to: StageInsets;
}

/** O cartão, a folha e os painéis abrindo e fechando, e a gaveta subindo e descendo: o mesmo canvas, outra faixa. */
export const TOGGLES: readonly StageToggle[] = [...editorLayouts(), ...setupPageLayouts()].flatMap((layout, _, all) => {
  const closed = all.find(
    (other) =>
      other !== layout &&
      other.size === layout.size &&
      other.insets.top === layout.insets.top &&
      (other.insets.left < layout.insets.left || other.insets.bottom < layout.insets.bottom),
  );
  return closed ? [{ name: layout.name, size: layout.size, from: closed.insets, to: layout.insets }] : [];
});

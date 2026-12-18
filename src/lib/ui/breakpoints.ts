/** Pontos de quebra (`docs/UI_DIRECTION.md`); variável CSS não vale em media query, então se repetem no CSS. */
export const BREAKPOINTS = {
  /** Editor: a partir daqui, o cartão flutuante e a doca no palco; abaixo, a folha e a doca na base. */
  sheet: 720,
  /** Página do setup: a partir daqui, o painel na lateral, sobre o palco; abaixo, a gaveta. */
  desk: 900,
  /** A partir daqui, painéis um pouco mais largos. */
  wide: 1600,
} as const;

/** As media queries prontas, para `matchMedia` e para conferir o CSS. */
export const MEDIA = {
  sheet: `(width < ${BREAKPOINTS.sheet}px)`,
  floating: `(width >= ${BREAKPOINTS.sheet}px)`,
  drawer: `(width < ${BREAKPOINTS.desk}px)`,
  desk: `(width >= ${BREAKPOINTS.desk}px)`,
  wide: `(width >= ${BREAKPOINTS.wide}px)`,
} as const;

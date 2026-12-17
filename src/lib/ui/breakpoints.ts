/**
 * Pontos de quebra da interface (`docs/UI_DIRECTION.md`). Variáveis CSS não
 * valem dentro de media query, então os números moram aqui e, iguais, nas
 * media queries do `globals.css` e dos módulos (sintaxe de faixa).
 */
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
  /** Editor no celular: o cartão do grupo vira folha inferior, com a doca na base. */
  sheet: `(width < ${BREAKPOINTS.sheet}px)`,
  floating: `(width >= ${BREAKPOINTS.sheet}px)`,
  /** Página do setup no celular e no tablet em pé: o painel vira gaveta inferior. */
  drawer: `(width < ${BREAKPOINTS.desk}px)`,
  desk: `(width >= ${BREAKPOINTS.desk}px)`,
  wide: `(width >= ${BREAKPOINTS.wide}px)`,
} as const;

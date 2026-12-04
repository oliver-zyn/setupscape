/**
 * Pontos de quebra da interface (`docs/UI_DIRECTION.md`). Variáveis CSS não
 * valem dentro de media query, então os números moram aqui e, iguais, nas
 * media queries do `globals.css` e dos módulos (sintaxe de faixa).
 */
export const BREAKPOINTS = {
  /** A partir daqui, os dois painéis nas laterais, sobre o palco; abaixo, a gaveta. */
  desk: 900,
  /** A partir daqui, painéis um pouco mais largos. */
  wide: 1600,
} as const;

/** As media queries prontas, para `matchMedia` e para conferir o CSS. */
export const MEDIA = {
  /** Celular e tablet em pé: os painéis viram gaveta inferior. */
  drawer: `(width < ${BREAKPOINTS.desk}px)`,
  desk: `(width >= ${BREAKPOINTS.desk}px)`,
  wide: `(width >= ${BREAKPOINTS.wide}px)`,
} as const;

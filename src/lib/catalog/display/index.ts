/**
 * Camada de apresentação do catálogo: nome curto, segunda linha e grupos de
 * variantes. Não altera os dados importados; a cena continua guardando o
 * `produto_id` de uma peça específica.
 */
export {
  describeProduct,
  displayName,
  productLine,
  registerGroupNames,
  type DisplayableProduct,
  type ProductDisplay,
} from "./describe";
export {
  DEFAULT_OPTION_LABEL,
  groupProducts,
  type ProductGroup,
  type ProductOption,
} from "./groups";

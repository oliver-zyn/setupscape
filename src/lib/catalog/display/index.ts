/**
 * Camada de apresentação do catálogo: nome curto, nome do card, segunda
 * linha e grupos de variantes. Não altera os dados importados; a cena
 * continua guardando o `produto_id` de uma peça específica.
 */
export { cardName } from "./card-name";
export {
  describeProduct,
  displayName,
  officialName,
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

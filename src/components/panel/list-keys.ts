/**
 * Setas numa lista de botões (as linhas do painel de peças e os resultados
 * do seletor): para onde o foco vai com a tecla. `index` -1 é "antes do
 * primeiro", o campo de busca do seletor: dali, a seta para baixo entra na
 * lista, e a seta para cima no primeiro item volta para ele. A lista não dá a
 * volta: no último item, a seta para baixo fica nele.
 *
 * Devolve `null` quando a tecla não é de lista (ou a lista está vazia): quem
 * chama deixa o evento seguir.
 */
export function listTarget(key: string, index: number, count: number): number | null {
  if (count === 0) {
    return null;
  }
  switch (key) {
    case "ArrowDown":
      return Math.min(index + 1, count - 1);
    case "ArrowUp":
      return Math.max(index - 1, -1);
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}

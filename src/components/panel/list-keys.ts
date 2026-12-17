/**
 * Setas numa lista de botões (as linhas do painel de peças e as opções de
 * "Adicionar extra"): para onde o foco vai com a tecla. A lista não dá a
 * volta: no primeiro item, a seta para cima fica nele; no último, a seta
 * para baixo.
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
      return Math.max(index - 1, 0);
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}

// Substitui o pacote "server-only" nos testes (alias em vitest.config.mts).
// No build e no `next dev` o Next resolve esse import sozinho e quebra o build
// se um componente cliente importar um módulo marcado com ele.
export {};

/** Roda uma vez quando o servidor sobe, antes do primeiro pedido (não roda no `next build`). */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { prepareServer } = await import("./lib/server/startup");
  try {
    await prepareServer(process.env, process.cwd(), console);
  } catch (error) {
    console.error(`[setupscape] o servidor não subiu: ${error instanceof Error ? error.message : String(error)}`);
    // Sair em vez de atender: sem banco, cada "Salvar" falharia, ou gravaria onde não devia.
    process.exit(1);
  }
}

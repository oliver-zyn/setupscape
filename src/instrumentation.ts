/** Roda uma vez quando o servidor sobe, antes do primeiro pedido (não roda no `next build`). */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startServer } = await import("./lib/server/startup");
    await startServer();
  }
}

import type { BaseScene } from "@/lib/setups/shared-setup";
import styles from "./share.module.css";

/** Aviso discreto no editor aberto por "Montar o meu" (`/?base=<slug>`). */
export function BaseSceneNotice({ status }: { status: BaseScene["status"] }) {
  if (status === "none") return null;
  return (
    <p className={styles.baseNotice}>
      {status === "copied"
        ? "Você está editando uma cópia de um setup compartilhado. Salvar cria um link novo; o original não muda."
        : "Não achamos o setup para copiar: confira se o link chegou inteiro. Comece um novo por aqui."}
    </p>
  );
}

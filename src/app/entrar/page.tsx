import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthScreen } from "@/components/auth/AuthScreen";
import { LoginIntro } from "@/components/auth/LoginIntro";
import { LoginRequestForm } from "@/components/auth/LoginRequestForm";
import { getCurrentUser } from "@/lib/auth/current-user";
import { RETURN_TO_PARAM, sanitizeReturnTo } from "@/lib/auth/return-to";

export const metadata: Metadata = { title: "Entrar" };

const TITLE_ID = "login-title";
const LEAD_ID = "login-lead";

/**
 * O diálogo do login em página própria: o "Entrar" sem JavaScript, em nova
 * aba, ou o link "Entre para guardar…" do setup. O `?voltar=` vira o retorno
 * guardado no pedido do link.
 */
export default async function LoginPage({ searchParams }: PageProps<"/entrar">) {
  const value = (await searchParams)[RETURN_TO_PARAM];
  const returnTo = sanitizeReturnTo(Array.isArray(value) ? value[0] : value);
  if (await getCurrentUser()) redirect(returnTo ?? "/");

  return (
    <AuthScreen titleId={TITLE_ID} leadId={LEAD_ID}>
      <LoginIntro level="h1" titleId={TITLE_ID} leadId={LEAD_ID} />
      <LoginRequestForm returnTo={returnTo} />
    </AuthScreen>
  );
}

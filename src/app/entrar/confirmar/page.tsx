import type { Metadata } from "next";
import { cookies } from "next/headers";
import { AuthScreen, AuthTitle } from "@/components/auth/AuthScreen";
import { ConfirmLoginForm } from "@/components/auth/ConfirmLoginForm";
import { ExpiredLinkNotice } from "@/components/auth/ExpiredLinkNotice";
import { getLoginTokenRepository, getSetupRepository } from "@/lib/server/repositories";
import { loadConfirmPageData } from "./confirm-page-data";

export const metadata: Metadata = {
  title: "Confirmar acesso",
  // O token está na URL: o Referer leva só a origem, nunca o caminho e a
  // busca. Com "no-referrer", o POST do formulário sem JavaScript sairia com
  // `Origin: null` e seria recusado (veja isSameOriginRequest).
  referrer: "strict-origin",
  robots: { index: false, follow: false },
};

const TITLE_ID = "confirm-title";

export default async function ConfirmLoginPage({ searchParams }: PageProps<"/entrar/confirmar">) {
  const [query, jar] = await Promise.all([searchParams, cookies()]);
  const data = await loadConfirmPageData(query.token, {
    tokens: getLoginTokenRepository(),
    jar,
    setups: getSetupRepository(),
    env: process.env,
  });

  return (
    <AuthScreen titleId={TITLE_ID}>
      <AuthTitle id={TITLE_ID}>Confirmar acesso</AuthTitle>
      {data.status === "ready" ? (
        <ConfirmLoginForm
          token={data.token}
          maskedEmail={data.maskedEmail}
          offerClaim={data.offerClaim}
        />
      ) : (
        <ExpiredLinkNotice />
      )}
    </AuthScreen>
  );
}

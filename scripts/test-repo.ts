import { execFileSync } from "node:child_process";

/**
 * Só para testes: transforma `dir` num repositório git com tudo o que já está
 * nele commitado e devolve o hash do commit. Sem hooks, assinatura nem
 * conversão de fim de linha, para não depender da configuração da máquina.
 */
export function commitAll(dir: string): string {
  const run = (args: string[]) =>
    execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  run(["init", "--quiet"]);
  const settings = [
    ["core.autocrlf", "false"],
    ["core.hooksPath", ".git/sem-hooks"],
    ["commit.gpgsign", "false"],
    ["user.name", "Teste"],
    ["user.email", "teste@example.invalid"],
  ] as const;
  for (const [key, value] of settings) run(["config", key, value]);
  run(["add", "--all"]);
  run(["commit", "--quiet", "--no-verify", "--allow-empty", "-m", "base de teste"]);
  return run(["rev-parse", "HEAD"]).trim();
}

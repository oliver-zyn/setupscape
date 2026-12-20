# Publicar

O site precisa de um servidor Node com PostgreSQL. Ele roda na imagem Docker do `Dockerfile`, e cada push na `main` testa, gera a imagem e faz o deploy numa VPS pelo GitHub Actions. Hoje está no ar em https://setupscape.oliverzyn.com.

## A imagem

O `Dockerfile` faz o build standalone do Next em três estágios sobre `node:24-alpine` (dependências, build e execução). A imagem final:

- roda `node server.js` com o usuário `node`, sem root; o código fica só para leitura, e o usuário só escreve no cache do Next;
- leva o build, `public/` e as migrações de `db/migrations` (o `.dockerignore` deixa de fora `docs/`, `tools/` e `e2e/`);
- define `NODE_ENV=production`, `HOSTNAME=0.0.0.0` e `PORT=3000`;
- não tem `HEALTHCHECK`: o `GET /` serve para isso.

Para conferir na máquina, o `docker-compose.example.yml` sobe o site e um Postgres (`postgres:18-alpine`), e o site abre em http://localhost:3000:

```bash
docker compose -f docker-compose.example.yml up --build
```

Ele é só para teste local: no servidor, o banco fica só na rede interna, sem porta aberta, o site atrás de um proxy com HTTPS e a senha fora do arquivo.

## Variáveis em produção

| Variável | Valor |
| --- | --- |
| `APP_URL` | A URL pública, com https. Sem ela, a página do setup dá erro em vez de mostrar um link com localhost, e a prévia do link sai sem o endereço. Ela é lida em tempo de execução: a mesma imagem serve para outro endereço. |
| `DATABASE_URL` | O Postgres dos setups. Sem ela, o servidor não sobe. |
| `TRUST_PROXY` | `1` atrás de um proxy reverso (Caddy, Nginx, Traefik), `0` sem proxy. Sem ela, o servidor não sobe. |
| `PORT` | A porta do servidor (padrão 3000). |

Nunca defina `FILE_STORE_IN_PRODUCTION` num servidor de verdade: ela existe só para testar o build sem banco.

Atrás de um proxy que muda o cabeçalho `Host`, configure `experimental.serverActions.allowedOrigins` no `next.config.ts`, ou o Next recusa o salvar.

## Banco

- Ao subir, o servidor aplica as migrações de `db/migrations` que faltam. A tabela `setupscape_migracoes` guarda as aplicadas (nome e checksum), e uma trava (`pg_advisory_xact_lock`) faz duas instâncias esperarem uma à outra. Uma migração já aplicada com o conteúdo mudado é erro.
- Sem `DATABASE_URL`, com o banco fora do ar ou com uma migração com erro, o servidor não sobe e diz o motivo no log.
- O usuário do banco precisa poder criar tabelas no próprio banco, porque as migrações rodam na subida.
- `npm run db:migrate` aplica as migrações sem subir o site.
- Setups e imagens de prévia ficam no mesmo banco (as imagens em `bytea`): o backup dele cobre tudo.

## Deploy automático

Dois workflows em `.github/workflows/`:

- **`ci.yml`:** `npm ci`, `lint`, `typecheck` e `npm test`, com Node 24 e o cache do npm. Roda em cada pull request e é chamado pelo deploy (`workflow_call`). Só lê o repositório (`permissions: contents: read`) e não usa segredo. O e2e fica de fora: veja [DESENVOLVIMENTO.md](DESENVOLVIMENTO.md#testes).
- **`deploy.yml`:** roda a cada push na `main` (ou pelo `workflow_dispatch`, só na `main`), um de cada vez (`concurrency`), e nunca em pull request: o código de um fork não chega aos segredos. Os jobs:
  1. `test`: o `ci.yml`.
  2. `build`: só depois dos testes. Gera a imagem com o cache do GitHub Actions e publica `ghcr.io/oliver-zyn/setupscape:sha-<7 caracteres do commit>` e `:latest` (pacote público).
  3. `deploy`: no ambiente `producao`, entra por SSH no servidor e pede o deploy da tag nova. O `GITHUB_TOKEN` fica sem permissão nenhuma (`permissions: {}`).

Limites de tempo: 15 min nos testes, 30 no build e 30 no deploy. Uma tentativa de deploy leva até uns 15 min no pior caso: a trava do servidor espera até 10 min por outro deploy (de qualquer app), e o deploy em si leva uns 5 (pull, verificação de saúde de 90 s e, se falhar, a volta para a tag anterior). Se a conexão cair no meio, a nova tentativa pode levar outro tanto: 30 min cobrem as duas. Se o tempo estourar, o deploy no servidor vai até o fim do mesmo jeito; só o job fica vermelho.

**SSH.** Os segredos do ambiente `producao` são `DEPLOY_HOST`, `DEPLOY_SSH_KEY` (a chave privada só deste app) e `DEPLOY_KNOWN_HOSTS` (a linha da chave do servidor). No servidor, a chave só roda o deploy deste app com a tag recebida: não abre shell, não faz túnel e não faz deploy de outro app. O `ssh` usa `ConnectTimeout=20`, `ServerAliveInterval=15` e `ServerAliveCountMax=4`.

**Novas tentativas.** O deploy tenta até 3 vezes, com 15 s de pausa, só quando o `ssh` sai com 255 (falha de conexão). Qualquer outro código é a resposta do servidor e falha na hora: se a versão nova não passa na verificação de saúde, o servidor já voltou sozinho para a anterior. Repetir é seguro, porque o deploy no servidor roda desligado da conexão: o que perdeu a conexão vai até o fim e solta a trava, e a nova tentativa espera a trava e repete a mesma tag, que não muda nada. Um pedido mais novo do mesmo app faz o mais antigo desistir.

**Voltar uma versão.** No servidor, faça o deploy da tag anterior (`sha-…`): as tags ficam no GHCR.

## Uso de memória

Medido na produção em 2026-12-19 e 2026-12-20: de ~90 a ~120 MB em uso, com pico de ~160 MB gerando imagens de prévia. O contêiner roda com limite de 384 MB.

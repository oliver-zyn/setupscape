# Desenvolvimento

Referência para quem mexe no código: variáveis de ambiente, scripts, testes, estrutura de pastas e bibliotecas.

## Requisitos

npm e Node.js 22.12 ou mais novo da linha 22, a linha 24 ou 26 em diante, como no campo `engines` do `package.json` (o Vitest não aceita as linhas 23 e 25).

```bash
npm ci
cp .env.example .env.local
npm run dev
```

O site abre em http://localhost:3000. Os modelos 3D e os setups prontos já estão no repositório: não é preciso importar nada para começar. Sem `DATABASE_URL`, os setups salvos ficam em arquivos na pasta `.data`, e não é preciso banco para desenvolver.

O build, o `db:migrate` e o `seed:vitrines` usam dependências de desenvolvimento (`typescript` e `tsx`): não rode `npm ci` com `NODE_ENV=production`.

## Variáveis de ambiente

Ficam em `.env.local`, que o git ignora. O `.env.example` explica cada uma.

| Variável | Para quê |
| --- | --- |
| `APP_URL` | URL pública do site (só a origem conta), usada nos links compartilháveis, no card de imagem e nas imagens de prévia. Sem ela, no desenvolvimento, a página do setup usa o endereço aberto no navegador e o resto usa `http://localhost:3000`. Em produção é obrigatória: sem ela, a página do setup dá erro em vez de mostrar um link com localhost. |
| `DATABASE_URL` | Banco PostgreSQL dos setups e das imagens de prévia (`postgres://usuario:senha@servidor:5432/banco`). Com ela, o site grava no Postgres e aplica as migrações de `db/migrations` ao subir. Em produção é obrigatória: sem ela, o servidor não sobe. |
| `TRUST_PROXY` | Quantos proxies ficam na frente do site: `1` atrás de um proxy reverso, `0` sem proxy. Obrigatória em produção. Acima de 0, o limite de links por IP lê o IP de quem salva no `X-Forwarded-For`; com `0` (ou sem ela, no desenvolvimento), o cabeçalho é ignorado e vale só o limite do site todo. |
| `PORT` | Porta do servidor na imagem Docker (padrão 3000). |
| `DATA_DIR` | Só sem `DATABASE_URL` (desenvolvimento e testes): pasta dos setups (`setups.json`) e, em `setup-images/`, das imagens de prévia. Padrão `.data`, já ignorada pelo git. Precisa ser subpasta do projeto, fora de `public`, `.next`, `src`, `node_modules` e `.git`. |
| `FILE_STORE_IN_PRODUCTION` | Só para testar o build localmente sem banco (o `test:e2e:prod` usa): com `1`, o build de produção grava em arquivo. Nunca defina num servidor de verdade. |

Os testes leem mais três, passadas na linha de comando, e não no `.env.local`:

| Variável | Para quê |
| --- | --- |
| `E2E_PORT` | Porta do servidor dos testes de ponta a ponta (padrão 3210). |
| `TEST_DATABASE_URL` | Banco já aberto para o `npm run test:db`, no lugar do Postgres descartável no Docker. |
| `CI` | No Playwright: um worker, uma nova tentativa por teste, `test.only` proibido e o relatório HTML. |

### Postgres no desenvolvimento

Para conferir o caminho do banco na máquina, ponha a `DATABASE_URL` no `.env.local` (um Postgres local ou o do `docker-compose.example.yml`). As migrações rodam quando o servidor sobe; `npm run db:migrate` aplica as que faltam sem subir o site.

Os adaptadores do servidor ficam no `globalThis`, para o `next dev` não recriá-los a cada recarga. Depois de mexer em salvar ou no armazenamento, reinicie o `next dev` antes de conferir: senão ele serve o código antigo.

## Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção (`output: "standalone"`) |
| `npm start` | Serve o build de produção |
| `npm run lint` | ESLint em todo o projeto, sem tolerar avisos |
| `npm run typecheck` | Gera os tipos de rota do Next.js e roda `tsc --noEmit` |
| `npm test` | Testes de unidade com Vitest |
| `npm run test:db` | Os testes do PostgreSQL (os mesmos testes de contrato dos setups e das imagens, mais as migrações), num Postgres descartável que sobe no Docker; com `TEST_DATABASE_URL`, usa esse banco |
| `npm run test:e2e` | Testes de ponta a ponta com Playwright, contra o `next dev` |
| `npm run test:e2e:prod` | Os mesmos testes contra o build de produção: faz o `next build` e sobe o `next start` |
| `npm run db:migrate` | Aplica as migrações de `db/migrations` no banco da `DATABASE_URL` (o servidor também aplica ao subir) |
| `npm run seed:vitrines` | Grava no `DATA_DIR` as vitrines que o e2e abre (`e2e/vitrines.json`), se faltarem |

Fora do `package.json`, `node scripts/miniaturas-setups-prontos.mjs <endereço>` gera as miniaturas da galeria de setups prontos (veja [PECAS.md](PECAS.md#miniaturas)).

## Testes

Resumo do que rodar:

- **Durante o trabalho:** `npm run lint`, `npm run typecheck` e `npx vitest related --run <arquivos>`.
- **Antes de abrir o pull request:** `npm test` inteiro e, se a mudança mexe no site (`src/`, `public/models/`, `data/` ou `e2e/`), `npm run test:e2e:prod`.
- **No GitHub Actions:** o `.github/workflows/ci.yml` roda `npm ci`, `lint`, `typecheck` e `npm test` (Node 24) em cada pull request e antes de cada deploy. O e2e e o `test:db` ficam de fora: o e2e é pesado e depende do WebGL, desenhado na CPU sem GPU, e o `test:db` precisa do Docker.

### Testes de unidade

`npm test` roda o Vitest em ambiente Node, com os arquivos `src/**/*.test.{ts,tsx}` e `scripts/**/*.test.ts`. Eles cobrem:

- o schema da cena, a recusa das versões antigas e os limites;
- a montagem da cena a partir das opções, nas seis mesas, inclusive peça sem modelo, monitores (pé, braço, lado do segundo), periféricos, extras, prateleira, fitas e o interior do PC;
- os modelos 3D: manifesto, partes, encaixes e medidas conferidas com os GLBs;
- as opções das peças e a descrição em português;
- os setups prontos (que abrem e cabem, abaixo do orçamento de triângulos) e as miniaturas;
- salvar e compartilhar: slug, título, tamanho da cena, limite de links, IP de quem salva, os adaptadores em arquivo (os mesmos testes de contrato do Postgres) e a escolha do armazenamento;
- o card de imagem e a imagem de prévia do link;
- a câmera livre, a cobertura do quarto, a luz, o orçamento de luzes e os níveis de qualidade;
- a interface: atalhos, recuos do palco, tema e o peso do JavaScript inicial (`src/app/first-load.test.ts` reprova se a pilha 3D voltar a ele).

Os testes de unidade nunca tocam a pasta `.data` real nem precisam do Docker. Os do Postgres (`*.db.test.ts`) ficam no `npm run test:db`, que sobe um `postgres:18-alpine` descartável numa porta aleatória.

### Testes de ponta a ponta (Playwright)

Ficam em `e2e/` e rodam só no Chromium, em dois projetos: `desktop` (1280 × 800) e `celular` (390 × 844, com toque). Usam papéis e rótulos acessíveis (ou `data-testid`), nunca classes de CSS.

```bash
npx playwright install chromium   # uma vez, baixa o navegador
npm run test:e2e:prod             # a suíte inteira, contra o build de produção (a mais rápida)
npm run test:e2e                  # a suíte inteira, contra o next dev
npx playwright test e2e/compartilhar.spec.ts -g "Antiga0001"   # um teste, contra o next dev
npx playwright test --project=desktop   # um projeto só
```

- Há duas formas de subir o servidor, com os mesmos testes:
  - `npm run test:e2e:prod` (`playwright.prod.config.ts`): roda o `next build` (gravado em `.next`, como o do `npm run build`) e sobe o `next start`, com `APP_URL` na porta dos testes, `FILE_STORE_IN_PRODUCTION=1`, `DATABASE_URL` vazia e `TRUST_PROXY=1`. É a mais rápida para a suíte inteira, porque o React e o Next de produção gastam menos CPU que os de desenvolvimento, e ainda confere o build.
  - `npm run test:e2e` (`playwright.config.ts`): o `next dev`, que compila cada rota na primeira visita. Use para rodar um spec ou um teste enquanto mexe no código.
- A porta padrão é a 3210. Para outra: `E2E_PORT=3230 npm run test:e2e:prod`. Se a porta já tiver um servidor, ele é reaproveitado como está (e não é encerrado no fim); senão, o Playwright sobe um. Cuidado: um `next start` reaproveitado serve o build antigo, e um `next dev` reaproveitado faz o `test:e2e:prod` rodar contra o modo de desenvolvimento.
- O WebGL é desenhado na CPU (SwiftShader), e quase todos os specs leem os pixels do canvas. Por isso a CPU é o limite: os testes rodam com um worker para cada quatro núcleos lógicos (`workers: "25%"`). Numa máquina de 16 núcleos lógicos sem outra carga, a suíte inteira leva uns 6 minutos com o `test:e2e:prod`. Se outra suíte estiver rodando na mesma máquina, use `--workers=2`.
- Antes dos testes, o `e2e/global-setup.ts` roda o `seed:vitrines` (as cenas ficam em `e2e/vitrines.json`) e confere que o servidor abre as vitrines `/s/Vitrine001`, `/s/Vitrine002` e `/s/Vitrine003` e que a `/s/Antiga0001`, de uma versão antiga da cena, dá "não encontrado". Os servidores dos testes sobem com a `DATABASE_URL` vazia e gravam em arquivo. Se as vitrines não abrirem, o servidor reaproveitado usa outro `DATA_DIR` ou o Postgres: rode `npm run seed:vitrines` e reinicie o servidor sem `DATABASE_URL`.
- A checagem visual da cena (`e2e/regressao-visual.spec.ts`) compara o canvas da Vitrine002 com uma imagem de referência gerada no Windows, então só roda no `win32`. Depois de uma mudança visual intencional: `npx playwright test e2e/regressao-visual.spec.ts --update-snapshots` (uma mudança dentro da tolerância de 2% dos pixels pede `--update-snapshots=all`).
- Em caso de falha, o trace e o print ficam em `test-results/` (abra o trace com `npx playwright show-trace <arquivo>`); com `CI`, o relatório HTML vai para `playwright-report/`. O trace traz as ações, o console, a rede e a tira de prints, mas não os snapshots do DOM, que custavam ~6% da suíte e não mostram o canvas da cena; o `error-context.md` da falha traz a árvore acessível da página.
- Ao contrário dos testes de unidade, o e2e grava os setups que salva na `.data` do `DATA_DIR`.
- Os dois servidores sobem com `TRUST_PROXY=1`, e cada teste manda um IP próprio no `X-Forwarded-For` (`e2e/fixtures.ts`): a suíte salva dezenas de vezes e passaria do limite de links de um IP. O limite do site todo (300 por hora) é por processo: várias execuções seguidas no mesmo servidor reaproveitado podem esbarrar nele, e reiniciar o servidor zera a conta.
- A fixture de `e2e/fixtures.ts` reprova o teste com erro, exceção ou aviso fora da lista no console, esconde o botão do `next dev` e marca a dica da câmera como vista.

## Estrutura de pastas

| Pasta | Conteúdo |
| --- | --- |
| `src/app` | Rotas do Next.js (App Router): editor (`/`), link público (`/s/[slug]`, com a imagem de prévia), a server action de salvar (`s/actions.ts`), o favicon e as fontes locais |
| `src/components/scene` | Cena 3D (React Three Fiber): quarto, mesa, peças e animações, marcadores, câmera livre, luzes, efeitos e captura do card |
| `src/components/shell`, `editor`, `groups` | Casca do editor (cabeçalho, atalhos, modo de visualização), cartão flutuante e folha do celular, doca dos grupos, barra da câmera, menu Ajustes, galeria de setups prontos e o conteúdo de cada grupo |
| `src/components/share`, `parts`, `setup-page`, `ui` | Salvar e card de imagem, lista de peças, casca da página `/s` e componentes base sobre a Base UI |
| `src/lib/pieces` | Opções de cada peça, resolução opção → modelo 3D, descrição em português, categorias e as regras do interior do PC |
| `src/lib/scene` | Schema Zod da cena, mesas e encaixes, montagem e edição da cena, luz e níveis de qualidade |
| `src/lib/models` | Manifesto, parâmetros 3D e as medidas dos modelos (monitores, gabinetes, interior do PC) |
| `src/lib/presets` | Setups prontos: `PresetSchema`, lista dos arquivos e miniaturas |
| `src/lib/setups` | Setups salvos: slug, título, limite de links e os adaptadores em arquivo e no Postgres, com os testes de contrato comuns |
| `src/lib/server` | Escolha do armazenamento, conexão e migrações do Postgres, o que o servidor confere ao subir e o IP de quem salva |
| `src/lib/share-card`, `editor`, `panel`, `parts`, `theme`, `ui` | Regras puras do card, do editor, do painel, da lista de peças, do tema e da interface |
| `src/store` | Estado no navegador (Zustand): a cena e as preferências de quem olha (luz e qualidade) |
| `db/migrations` | Migrações SQL do PostgreSQL, aplicadas em ordem pelo número |
| `data/presets` | Os setups prontos em JSON, um arquivo por setup |
| `public/models` | Modelos GLB e o `manifest.json`; o decodificador Draco fica em `public/draco/`, sem CDN |
| `public/setups-prontos` | Miniaturas da galeria de setups prontos |
| `tools/blender` | Scripts Python que geram os modelos (veja `tools/blender/README.md`) |
| `scripts` | Migrações, vitrines do e2e e miniaturas dos setups prontos |
| `e2e` | Testes de ponta a ponta (Playwright), as vitrines que eles abrem e os snapshots da regressão visual |
| `.github/workflows` | `ci.yml` (testes) e `deploy.yml` (imagem e deploy) |
| `docs` | Esta documentação, o contrato dos modelos 3D (`MODELOS_3D.md`) e a direção visual (`UI_DIRECTION.md`) |

## Interface

A direção visual fica em `docs/UI_DIRECTION.md`, com os tokens em `src/app/globals.css`. Nenhuma cor, tamanho, raio, sombra ou duração solta nos módulos: tudo pelas variáveis. Os componentes base vêm da Base UI (`@base-ui/react`, sem estilo próprio), com CSS Modules; nada de Tailwind nem de biblioteca com CSS próprio. Fontes só locais e nenhum recurso externo em tempo de execução.

O `src/lib/theme/theme-tokens.test.ts` lê o `docs/UI_DIRECTION.md` e confere que todo token citado nele, os apelidos inclusive, existe no `globals.css`: mover ou renomear o arquivo quebra o teste.

## Bibliotecas de terceiros

As bibliotecas do site, da cena e dos testes de ponta a ponta, com a licença de cada uma (conferida no `package.json` de cada pacote):

| Biblioteca | Uso | Licença |
| --- | --- | --- |
| `next`, `react`, `react-dom` | Site | MIT |
| `@base-ui/react` | Componentes base da interface, sem estilo | MIT |
| `zod`, `zustand` | Validação da cena e estado no navegador | MIT |
| `three`, `@react-three/fiber`, `@react-three/drei` | Cena 3D | MIT |
| `@react-three/postprocessing` | Efeitos (bloom, oclusão ambiente) | MIT |
| `postprocessing` | Base dos efeitos, exigida pelo pacote acima | Zlib |
| `n8ao` | Oclusão ambiente, dependência do pacote acima | ISC |
| `postgres` | Driver do PostgreSQL | Unlicense |
| `@playwright/test` | Testes de ponta a ponta | Apache-2.0 |

Zlib e ISC são licenças permissivas, como a MIT: permitem uso comercial e só pedem que o aviso de licença não seja removido do código. A Unlicense põe o código em domínio público.

As fontes Archivo e Martian Mono (licença SIL Open Font License 1.1) ficam em `src/app/fonts/`, com a licença de cada uma ao lado do arquivo. Os `.woff2` vieram dos pacotes `@fontsource-variable/archivo` e `@fontsource-variable/martian-mono` 5.3.0, sem dependência instalada; o site as carrega com `next/font/local`, sem CDN. A imagem de prévia dos links (`next/og`) não lê fontes variáveis: usa instâncias estáticas `.ttf` da mesma Archivo, na mesma pasta, geradas pelo `tools/fonts/archivo-instancias.py` (origem e somas em `src/app/fonts/ORIGEM.md`).

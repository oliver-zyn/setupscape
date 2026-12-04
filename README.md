# Setupscape

Monte o setup dos sonhos num quarto 3D, escolha as peças de um catálogo real e compartilhe por link ou por imagem. As regras de trabalho estão em `CLAUDE.md`; a especificação completa (`planejamento.md`) é um arquivo local do dono e não vai para o git.

O que esta versão faz:

- Cena 3D com quarto, mesa e 5 grupos de lugares (PC, monitor, teclado e mouse, cadeira, extras), com duas câmeras fixas (frente e 3/4).
- Escolha de peças por grupo no painel lateral, cores, 1 ou 2 monitores e configuração do PC (processador, placa de vídeo, memória, até 4 unidades de armazenamento e fonte).
- Salvar e compartilhar: link público `/s/<slug>` só de leitura, com a lista das peças e o botão "Montar o meu", que abre uma cópia no editor. Sem conta, o link expira em 7 dias; com conta, fica salvo.
- Login por link mágico (no desenvolvimento, o link aparece no console).
- Card de imagem para redes sociais (story e feed) e imagem de prévia (Open Graph) dos links.

Fora desta versão: preços, links de loja, galeria pública, comentários, vídeo/GIF e verificação completa de compatibilidade.

## Como rodar

Requer npm e Node.js 22.12 ou mais novo da linha 22, a linha 24 ou 26 em diante, como no campo `engines` do `package.json` (o Vitest não aceita as linhas 23 e 25).

```bash
npm install
cp .env.example .env.local
npm run dev
```

O site abre em http://localhost:3000. O catálogo de peças e os modelos 3D já estão no repositório; não é preciso importar nada para começar.

### Variáveis de ambiente

Ficam em `.env.local`, que o git ignora. O `.env.example` explica cada uma.

| Variável | Para quê |
| --- | --- |
| `APP_URL` | URL pública do site, usada nos links compartilháveis, nos links de login e nas imagens de prévia. Sem ela, o desenvolvimento usa `http://localhost:3000` e a produção recusa mandar links. |
| `DATA_DIR` | Pasta dos dados gravados pelos adaptadores em arquivo (setups, contas, tokens, sessões e a caixa de saída de e-mail). Padrão `.data`, já ignorada pelo git. Precisa ficar dentro do projeto. |
| `DEV_MAIL_IN_PRODUCTION` | Só para testar o build localmente: com `1`, o e-mail de desenvolvimento funciona em produção. Nunca defina num servidor de verdade. |

### Entrar no desenvolvimento

Não há envio de e-mail nesta versão. Ao pedir o link em `/entrar`, ele aparece no console do `npm run dev` e numa linha nova de `.data/mail-outbox.jsonl`. Abra o link e clique em "Entrar".

## Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção |
| `npm start` | Serve o build de produção |
| `npm run lint` | ESLint em todo o projeto, sem tolerar avisos |
| `npm run typecheck` | Gera os tipos de rota do Next.js e roda `tsc --noEmit` |
| `npm test` | Testes de unidade com Vitest |
| `npm run fetch:opendb` | Baixa a buildcores-open-db, no commit fixado, para `.data/opendb/` |
| `npm run seed:catalog` | Gera `data/catalog/` a partir da base baixada |
| `npm run limpar:expirados` | Apaga setups sem dono expirados, tokens de login e sessões vencidos (para agendar no servidor) |

## Como cadastrar peças

O catálogo fica em `data/catalog/`, um JSON por categoria. O site lê esses arquivos na primeira consulta e guarda na memória: depois de mudar o catálogo, reinicie o `npm run dev` (ou o servidor de produção).

- **Peças importadas** (`<categoria>.json`): geradas pelo seed, não edite à mão. Para atualizar, rode `npm run fetch:opendb` e depois `npm run seed:catalog`. A importação está fixada no commit da base que ainda é ODC-By (veja "Dados de peças" abaixo); os filtros e os motivos de cada descarte ficam em `data/catalog/source.json`.
- **Correções** (`data/catalog/overrides.json`): por id da peça importada, troca nome, marca, modelo 3D ou `params_3d`, mescla specs ou tira a peça (`"excluir": true`). O próprio arquivo explica o formato no campo `_leia_me`. Rode `npm run seed:catalog` depois de editar.
- **Peças novas** (`data/catalog/manual.json`): peças cadastradas à mão (luminárias, plantas e pôsteres genéricos, por exemplo). O id é um slug (`luminaria-articulada-azul`), sem marcas reais. O seed não sobrescreve esse arquivo.

Cada peça aponta para um modelo 3D (`modelo_3d_id`, um id do `public/models/manifest.json`) e pode trazer `params_3d`:

- `cor`: hexadecimal;
- `escala`: razão por eixo, de 0,25 a 4, sobre a medida nominal do modelo;
- `partes`: partes `part_*` visíveis ou escondidas.

Peça sem modelo aparece como uma caixa na cor da categoria. Depois de qualquer mudança, `npm test` valida o catálogo inteiro contra o schema.

## Como gerar os modelos 3D

Os modelos são gerados por scripts Python no Blender, nunca baixados de bancos prontos. Cada modelo tem um script em `tools/blender/<id>.py`, que usa o kit comum `tools/blender/style_kit.py` (paleta, materiais, geometria e exportação).

```bash
blender --background --factory-startup --python tools/blender/desk_120.py
```

Cada execução grava `public/models/<id>.glb` (glTF com compressão Draco), atualiza a linha do modelo em `public/models/manifest.json` e salva uma prévia em `tools/blender/previews/`. As regras de estilo, as medidas e o contrato com o site (encaixes, partes, cor aplicável) estão em `STYLE_KIT.md`; parâmetros, variantes e o uso dentro de um Blender aberto estão em `tools/blender/README.md`. O site só lê os GLBs e o manifesto: nunca depende do Blender em tempo de execução. O decodificador Draco fica em `public/draco/`, sem CDN.

## Como publicar

1. Defina no servidor `APP_URL` (a URL pública, com https) e `DATA_DIR` (uma pasta persistente dentro do projeto). A `APP_URL` precisa existir também na hora do `npm run build`, porque a base das imagens de prévia é lida quando o site é montado.
2. `npm ci && npm run build && npm start`. O build e o `limpar:expirados` usam dependências de desenvolvimento (`typescript`, `tsx`): não defina `NODE_ENV=production` antes do `npm ci`, ou use `npm ci --include=dev`. O build inclui o manifesto dos modelos e o catálogo (`outputFileTracingIncludes` em `next.config.ts`).
3. Agende `npm run limpar:expirados` uma vez por dia, por exemplo com cron: `0 4 * * * cd /caminho/do/setupscape && npm run limpar:expirados`.
4. Atrás de um proxy que muda o cabeçalho Host, configure `experimental.serverActions.allowedOrigins` no `next.config.ts`, ou o Next recusa os formulários (salvar, entrar, sair).

Limites desta versão, que dependem de credenciais que ainda não existem:

- **Dados em arquivo.** Os adaptadores gravam JSON em `DATA_DIR` e servem a uma instância só. Para mais de uma instância ou para serverless, falta o adaptador de Postgres. As interfaces `SetupRepository`, `CatalogRepository`, `UserRepository`, `LoginTokenRepository` e `SessionRepository` já estão prontas para ele; a troca é feita nas fábricas de `src/lib/server/repositories.ts`.
- **E-mail.** Não há envio real: o `MailSender` de desenvolvimento se recusa a rodar em produção. O adaptador de e-mail de verdade entra no mesmo lugar.

## Desempenho

A cena tem três níveis de qualidade, definidos em `src/lib/scene/quality.ts`:

| | Alta | Média | Baixa |
| --- | --- | --- | --- |
| Pós-processamento | sim, MSAA 4x | sim, MSAA 2x | não (antisserrilhado do próprio canvas) |
| Oclusão ambiente (N8AO, meia resolução) | sim | não | não |
| Bloom nos emissivos (desfoque em mipmap) | 7 níveis | 5 níveis | não |
| Mapa de sombra da luz principal | 1024 px | 512 px | não |
| Sombras de contato (chão e tampo) | 512 e 256 px | 256 e 128 px | não |
| Densidade de pixels máxima | 2 | 1,75 | 1,5 |
| Vidro fosco do site | sim | sim | não (`--glass-filter: none` no `<html>`) |

Alguns pontos valem para todos os níveis:

- A cena só desenha quando algo pede (`frameloop="demand"`).
- O mapa de sombra e as sombras de contato só são desenhados de novo quando a cena muda: uma peça entra, sai, se mexe ou termina de carregar. Trocar a vista ou a luz não redesenha as sombras (`src/lib/scene/scene-signature.ts`).
- Com o pós-processamento, o canvas fica sem antisserrilhado próprio; ligar ou desligar o compositor recria o canvas.
- O bloom segue a luz: de dia, o limiar fica acima do corpo claro das peças e da janela, e quase nada brilha; à noite, as telas, o RGB e a lâmpada ganham halo.
- As sombras de contato liberam os alvos de desenho ao trocar de nível, então trocar várias vezes não vaza memória da GPU.

**Escolha automática** (`chooseQualityLevel`, lida uma vez por página em `src/lib/scene/device-profile.ts`):

- **Baixa:** sem WebGL; contexto que só abre sem `failIfMajorPerformanceCaveat`; renderer em software pelo `WEBGL_debug_renderer_info` (SwiftShader, llvmpipe, softpipe, Microsoft Basic Render Driver); até 2 núcleos (`hardwareConcurrency`); ou até 2 GB (`deviceMemory`).
- **Média:** ponteiro grosso (`pointer: coarse`, celular e tablet); até 4 núcleos; menos de 8 GB; ou mais pixels físicos que uma tela 4K, contando a densidade até 2.
- **Alta:** o resto.

O que o navegador não informa não pesa na escolha. `prefers-reduced-motion` não muda o nível: só tira as animações.

**Seletor.** A engrenagem abaixo de Dia/Noite abre "Qualidade: Automática / Alta / Média / Baixa", no editor e no `/s`. A opção Automática mostra o nível escolhido entre parênteses. A preferência fica no `localStorage` (`setupscape:qualidade-da-cena`).

**Queda para a Baixa.** Se o navegador não desenha em alvos de ponto flutuante, a cena cai para a Baixa ao criar o canvas. Se a cena lança um erro ao montar com efeitos ligados (WebGL ou criação do compositor), o `SceneErrorBoundary` cai para a Baixa e monta a cena de novo. Só se a cena falhar também na Baixa aparece o aviso. Um erro dentro do laço de desenho (`useFrame`, `composer.render`) não chega ao boundary, porque o R3F roda o laço fora do React. A queda vale até a pessoa escolher outro nível no seletor.

**Números medidos.** Medidos em `/s/Vitrine002` com 846 × 718 px de canvas e densidade 1, durante a troca de vista. O navegador era o Chrome headless com SwiftShader, que desenha na CPU. Os números só servem para comparar os níveis entre si e não representam uma GPU real.

| Nível | Luz | Draw calls por quadro | Tempo de quadro (mediana, esperando a GPU) |
| --- | --- | --- | --- |
| Alta | dia | 79 | 676 ms |
| Alta | noite | 79 | 637 ms |
| Média | dia | 62 | 243 ms |
| Média | noite | 62 | 254 ms |
| Baixa | dia | 49 | 104 ms |
| Baixa | noite | 49 | 115 ms |

**Como medir num aparelho real.**

1. Abra `/s/<slug>` e escolha o nível na engrenagem.
2. No Chrome, abra DevTools > Performance e grave enquanto troca Frente/3/4 e Dia/Noite. O tempo de cada quadro aparece em "Frames".
3. Para contar as draw calls, use a extensão Spector.js e capture um quadro.
4. O `chrome://gpu` mostra qual renderer o automático viu.

## Testes

`npm test` roda os testes de unidade (Vitest, ambiente Node). Eles cobrem:

- o schema da cena;
- a montagem da cena a partir das peças e dos modelos;
- a expiração dos links;
- a importação do catálogo;
- o login;
- salvar e compartilhar;
- o painel e a lista de peças;
- o card de imagem.

Os testes de unidade nunca tocam a pasta `.data` real.

### Testes de ponta a ponta (Playwright)

Ficam em `e2e/` e rodam só no Chromium, em dois projetos: `desktop` (1280 × 800) e `celular` (390 × 844, com toque).

```bash
npx playwright install chromium   # uma vez, baixa o navegador
npm run seed:vitrines             # grava /s/Vitrine001 e /s/Vitrine002 no DATA_DIR, se faltarem
npm run test:e2e                  # a suíte inteira
npx playwright test --project=desktop   # um projeto só
```

- O servidor é o `next dev` da porta 3210. Se ele já estiver de pé, é reaproveitado (e não é encerrado no fim); senão, o Playwright sobe um. Para outra porta: `E2E_PORT=3230 npm run test:e2e`.
- Antes dos testes, o `e2e/global-setup.ts` roda o `seed:vitrines` (as cenas ficam em `e2e/vitrines.json`) e confere que o servidor abre as duas vitrines. Se não abrir, o servidor usa outro `DATA_DIR`: rode `npm run seed:vitrines` e reinicie o servidor.
- A checagem visual da cena (`e2e/regressao-visual.spec.ts`) compara o canvas da Vitrine002 com uma imagem de referência gerada no Windows, então só roda no `win32`. Depois de uma mudança visual intencional, ou numa plataforma nova: `npx playwright test e2e/regressao-visual.spec.ts --update-snapshots`.
- Em caso de falha, o trace e o print ficam em `test-results/` (abra o trace com `npx playwright show-trace <arquivo>`); com `CI`, o relatório HTML vai para `playwright-report/`.
- Ao contrário dos testes de unidade, o e2e grava na `.data` do `DATA_DIR`: setups sem conta (expiram em 7 dias, como qualquer outro), contas e sessões de teste com e-mails `e2e-…@example.test` e as linhas desses logins na `mail-outbox.jsonl`. Nenhum e-mail é enviado.

## Estrutura de pastas

| Pasta | Conteúdo |
| --- | --- |
| `src/app` | Rotas do Next.js (App Router): editor (`/`), link público (`/s/[slug]`), login (`/entrar`) e API do catálogo |
| `src/components/scene` | Cena 3D (React Three Fiber): quarto, mesa, peças, marcadores e câmera |
| `src/components/panel` | Painel lateral: escolha de peças por grupo e configuração do PC |
| `src/components/share` | Salvar, página pública, botões de copiar e o card de imagem |
| `src/components/parts` | Lista das peças escolhidas |
| `src/components/auth` | Cabeçalho, formulários de entrar e sair |
| `src/components/ui` | Rodapé com a atribuição e utilidades de interface |
| `src/lib/scene` | Schema Zod da cena, encaixes e montagem da cena a partir das peças |
| `src/lib/catalog` | Tipos, importação e `CatalogRepository` |
| `src/lib/setups` | `SetupRepository`, slugs, expiração e cookie de edição |
| `src/lib/auth` | Login por link mágico, sessões e `MailSender` |
| `src/lib/models` | Leitura do manifesto e parâmetros 3D |
| `src/lib/panel`, `src/lib/parts`, `src/lib/share-card` | Regras puras do painel, da lista de peças e do card |
| `src/lib/server` | Fábricas dos adaptadores e limpeza dos expirados |
| `src/store` | Estado da cena no navegador (Zustand) |
| `scripts` | Scripts de linha de comando (importação do catálogo, limpeza) |
| `data/catalog` | Catálogo de peças em JSON |
| `public/models` | Modelos GLB e o manifesto |
| `tools/blender` | Scripts Python que geram os modelos |

## Bibliotecas de terceiros

As bibliotecas da cena e dos testes de ponta a ponta, com a licença de cada uma (conferida no `package.json` de cada pacote):

| Biblioteca | Uso | Licença |
| --- | --- | --- |
| `three`, `@react-three/fiber`, `@react-three/drei` | Cena 3D | MIT |
| `@react-three/postprocessing` | Efeitos (bloom, oclusão ambiente) | MIT |
| `postprocessing` | Base dos efeitos, exigida pelo pacote acima | Zlib |
| `n8ao` | Oclusão ambiente, dependência do pacote acima | ISC |
| `@playwright/test` | Testes de ponta a ponta | Apache-2.0 |

Zlib e ISC são licenças permissivas, como a MIT: permitem uso comercial e só pedem que o aviso de licença não seja removido do código.

## Dados de peças

Os dados de peças vêm da [buildcores-open-db](https://github.com/buildcores/buildcores-open-db), licença [ODC-By 1.0](https://opendatacommons.org/licenses/by/1-0/). A atribuição fica visível no rodapé do site. A base mudou de licença para conteúdo novo (CC BY-NC-SA 4.0) em outubro de 2026, por isso a importação está fixada no commit `2ec94628fa91bcd175742da900b89d56ddcb810d`, publicado sob ODC-By. Não atualize para commits mais novos sem rever a licença (detalhes no `RELATORIO.md`). Cópias do `LICENSE.txt` e do `README.md` da base nesse commit, com os hashes e a data em que foram obtidas, ficam em `data/catalog/licenca/`.

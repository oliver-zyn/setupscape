# Setupscape: regras de trabalho

A especificação do produto está em `planejamento.md`. Leia inteira antes de começar e siga a seção "Instruções para a IA que vai desenvolver". Este arquivo define COMO trabalhar. Se os dois divergirem sobre escopo, vale o `planejamento.md`; sobre processo, vale este arquivo.

## Escopo desta rodada (rodada 3c)

Estado em 05/12/2026: rodada 3c entregue (T93 a T101, backlog em `BACKLOG_RODADA3C.md`, relatório em `RELATORIO_RODADA3C.md`); a próxima é a 3b. A rodada 3a foi entregue (relatório em `RELATORIO_RODADA3A.md`). A 3c rodou antes da 3b: a T84 da 3b (ventoinhas RGB na frente do PC) usa as famílias de gabinete criadas aqui (`case_mid_glass`, `case_panoramic` e `case_full` já têm `part_fan_1..3` em `emissive_rgb`, e `specs.ventoinhas_frontais` vem do catálogo). As regras de design (tokens de `docs/UI_DIRECTION.md`, fontes locais, sem biblioteca de componentes, acessibilidade) continuam valendo.

A rodada 3c é de catálogo e variedade. Resolve duas queixas do dono: nomes de peças confusos (códigos de fabricante como "Sbiipx" no nome) e falta de variedade (gabinetes de tipos diferentes, monitores curvos e ultrawide). As tarefas estão no `BACKLOG.md`, com a ordem e as prioridades do `BACKLOG_RODADA3C.md`:

- Auditoria do catálogo (T93): campos reais de monitores e gabinetes, cobertura e nomes confusos em `docs/CATALOGO_AUDITORIA.md`; orienta as tarefas seguintes.
- Nomes e filtros (T94, T95): nome de exibição legível, sem sufixo de código de fabricante, com uma linha de características (`27" · Full HD · 165 Hz · IPS`), e o nome oficial nos detalhes; chips de filtro com contagem, busca que entende tamanho e resolução e ordenação no seletor de peças.
- Monitores (T99, T98): proporção pela resolução, curvo por campo, nome ou linha de produto, painel; modelos 3D 16:9 plano e curvo, 21:9 plano e curvo e 32:9 curvo.
- Gabinetes (T96, T97): tipo (`torre_media_malha`, `torre_media_vidro`, `panoramico`, `compacto`, `mini_torre`, `torre_completa`), frente e ventoinhas frontais; modelos 3D por tipo.
- Lacunas (T100): peças genéricas em `data/catalog/manual.json` só se a base não cobrir um tipo.

Regras desta rodada:

- Classificação orientada a dados: campos da base no commit fixado, depois regras por nome e tabelas fechadas de linhas de produto, com correção por `specs.*` em `data/catalog/overrides.json`. Nunca atualizar o commit fixado da buildcores-open-db. Cada classificação tem um script `npx tsx scripts/...` com a contagem por classe e a lista de peças sem pista.
- Modelos 3D genéricos, com nomes neutros (`case_panoramic`, `monitor_ultrawide_curved`), sem marca e sem copiar o desenho de um produto real. Seguem o `STYLE_KIT.md` (`paint_main`, `part_*`, `socket_*`, `emissive_*`) e os orçamentos de triângulos do backlog.
- Setups salvos e links antigos abrem iguais. Peças que mudam de tipo ou de modelo 3D mantêm o produto; um card antigo pode mostrar o modelo novo. Se o schema da cena mudar, subir `versao` e escrever a migração, com testes.
- As regras de encaixe e os avisos de espaço da T38 continuam valendo: monitor que não cabe é recusado com explicação, e ultrawide nunca vai para retrato.
- Nada da rodada 3b: luz ambiente, fitas de LED, braço de monitor, decoração, presets, conteúdo nas telas.
- Nenhuma cor ou tamanho solto: tudo pelas variáveis de `docs/UI_DIRECTION.md`. Nada de biblioteca de componentes pronta: CSS Modules e variáveis. Fontes só locais. Nada de recurso externo em tempo de execução.
- Nenhuma funcionalidade some: catálogo agrupado, regras e avisos de monitor, seletor de mesa, tema do site, dia/noite, qualidade, marcadores, salvar, card, login e links antigos.
- Acessibilidade: contraste 4,5:1 no texto, contornos de controle 3:1, foco visível, teclado e leitor de tela nos filtros e no seletor de peças, `prefers-reduced-motion` respeitado.
- Os testes de ponta a ponta usam papéis e rótulos acessíveis (ou `data-testid`), nunca classes de CSS.
- Reiniciar o servidor de desenvolvimento antes de conferir login ou salvar: ele guarda os repositórios no `globalThis` e pode servir código velho.
- Conferir o celular em 390 px e o computador em 1280 e 1920 px. Cena abaixo de ~100 mil triângulos e três níveis de qualidade.

Fora do escopo (não implementar):

- O que já estava fora: preços, links de loja, afiliados, LLM dentro do site, arrastar e soltar livre, galeria pública, comentários, vídeo/GIF, verificação completa de compatibilidade.
- Rodada 3b: luz ambiente colorida, fitas de LED, barra de luz do monitor, braço de monitor, gabinete sobre a mesa, prateleira e painel hexagonal, vários extras por superfície (schema v3), acessórios, conteúdo nas telas, quarto vestido, desk mat temático e presets de um clique.
- Desta rodada: gabinetes de estrutura aberta elaborados, monitores 16:10 e touch, placas de vídeo com modelos por fabricante, fotos reais das peças.

## Orquestração

- A sessão principal é o orquestrador: lê o planejamento, mantém o `BACKLOG.md`, delega tarefas aos subagentes em `.claude/agents/` e é a ÚNICA que faz commit.
- Subagentes: `blender-modeler` (modelos 3D, único com acesso ao MCP do Blender), `frontend-dev` (código do site), `tester` (testes), `reviewer` (revisão somente leitura).
- Cada subagente trabalha só nos arquivos da sua tarefa. Duas tarefas paralelas nunca mexem no mesmo arquivo.
- Só o orquestrador edita o `BACKLOG.md` (todo, doing, done, blocked, com uma frase do que foi feito): os subagentes devolvem a nota no relatório. O `BACKLOG.md` e os relatórios (`RELATORIO*.md` e a pasta de prints) ficam só locais, no `.gitignore`.

## Ciclo de cada tarefa

1. Orquestrador marca `doing` e delega.
2. Subagente implementa e escreve ou atualiza os testes.
3. `tester` faz a verificação da tarefa (veja "Verificação"). Tudo precisa passar.
4. `reviewer` revisa o diff só nas tarefas que mexem em lógica de negócio, schema, login e segurança, catálogo, câmera e luz, ou em telas novas e grandes do redesign. Tarefas pequenas (texto, nome, limpeza, ajuste de cor) vão só com o tester. Problemas importantes voltam ao subagente.
5. Orquestrador marca `done` e faz UM commit.
6. Se a tarefa falhar 3 vezes seguidas, marcar `blocked` com o motivo e seguir para a próxima.

## Verificação

Em dois níveis, sempre conferindo o código de saída de cada comando, sem esconder atrás de pipes:

- **Por tarefa:** lint e checagem de tipos no projeto todo (são rápidos) e só os testes dos arquivos tocados e dos que dependem deles (`npx vitest related --run <arquivos>`).
- **Suíte completa** (todos os testes de unidade e os e2e do Playwright): a cada 4 ou 5 tarefas concluídas, antes de qualquer mudança de schema, de login ou de catálogo, e no fim da rodada. Se falhar, corrigir antes de seguir para a próxima tarefa e registrar no relatório qual tarefa causou.
- **Prints de conferência visual:** só nas tarefas que mudam a aparência, em dois tamanhos (1280 e 390 px).
- O relatório da rodada diz quais tarefas passaram pelo reviewer.

## Commits

- Padrão Conventional Commits, uma linha só: `tipo(escopo opcional): descrição`. Descrição em português, no imperativo, minúscula, sem ponto final, até 72 caracteres no total.
- Tipos: `feat` (funcionalidade nova), `fix` (correção de bug), `test` (testes), `refactor` (reorganização sem mudar comportamento), `docs` (documentação e backlog), `style` (formatação), `chore` (configuração, dependências, ferramentas), `perf` (desempenho), `build`, `ci`.
- Para modelos 3D, use `feat(modelos): ...` ou `fix(modelos): ...`.
- Exemplos: `feat(cena): adiciona schema da cena com zod`, `fix(link): corrige expiração de setups sem conta`, `test(catalogo): cobre importação da base aberta`, `chore: configura vitest e eslint`.
- Sem corpo, sem rodapé, sem Co-Authored-By, sem menção a Claude ou IA.
- Um commit por tarefa concluída, nunca com testes falhando.
- Trabalhar direto na branch `main`. Pode fazer push a cada tarefa concluída. Nunca usar `push --force` nem `reset --hard`.

## Stack (do planejamento)

Next.js + React + TypeScript estrito, React Three Fiber + drei, Zustand, Zod, Vitest para testes de unidade, Playwright para os testes de ponta a ponta, `@react-three/postprocessing` para os efeitos. A direção visual da interface fica em `docs/UI_DIRECTION.md`.

## Sem credenciais

Não há chaves de Supabase, e-mail ou outros serviços nesta rodada. Portanto:

- Persistência atrás de uma interface (`SetupRepository`, `CatalogRepository`) com adaptador em arquivo JSON local para desenvolvimento. O adaptador de Postgres entra depois, quando houver credenciais.
- Login por link mágico atrás de uma interface (`MailSender`) com adaptador de desenvolvimento que imprime o link no console e guarda o token em arquivo. O envio real de e-mail entra depois.
- Nunca colocar chaves no código nem no navegador. Variáveis em `.env.local` (ignorado pelo git) com um `.env.example` documentado.

## Modelos 3D

- Todos os modelos são gerados pelo `blender-modeler` seguindo o `STYLE_KIT.md`. Nada de bancos de modelos prontos.
- Entregas em `public/models/<id>.glb`, scripts reproduzíveis em `tools/blender/<id>.py` e registro em `public/models/manifest.json`.
- O site NUNCA depende do Blender em tempo de execução. Peça sem modelo usa a caixa genérica na cor da categoria.
- O frontend carrega os GLBs pelo manifesto e aplica cor, escala e partes visíveis a partir de `params_3d`.
- Enquanto um modelo não existir, usar caixas genéricas e trocar depois.

## Qualidade

- TypeScript estrito, componentes pequenos, nomes claros, sem código morto.
- Testes para: schema da cena e migração entre versões, montagem da cena a partir das peças, expiração do link, importação do catálogo.
- README com como rodar, como cadastrar peças, como gerar modelos e como publicar.
- Atribuição da buildcores-open-db (ODC-By) visível no rodapé do site.

## Economia de tempo e de uso

### Blender em lote
- Gere cada modelo como script Python em `tools/blender/` e rode em segundo plano: `blender --background --python tools/blender/<modelo>.py -- <argumentos>`. Use o MCP do Blender só para conferir o resultado visualmente, não para construir.
- Scripts em modo de linha de comando podem rodar em paralelo (um processo por modelo). A regra de "uma tarefa por vez" vale só para o uso do MCP.
- Gere as variantes de uma mesma família (por exemplo, os tipos de gabinete ou os monitores plano e curvo) num único script parametrizado, e não um script por variante.
- No máximo 2 rodadas de ajuste visual por modelo. Passou disso, aceite o resultado se estiver dentro do orçamento de triângulos e do contrato do STYLE_KIT, anote no relatório o que ficou por melhorar e siga.

### Prints
- Só em tarefas que mudam a aparência, em 1280 e 390, e só as vistas afetadas.
- Conjunto final da rodada: no máximo 8 prints, escolhidos para mostrar o antes e depois mais importante. Os prints por tarefa ficam em pasta própria e não são refeitos no final.

### Esforço e modelo por tipo de tarefa
- Tarefas mecânicas (limpeza, renomeação, texto, ajuste de token, atualização de contagem em teste) vão para um subagente com esforço baixo ou Sonnet 5.5, só com o tester.
- Lógica de negócio, schema, login, catálogo, câmera e luz e telas novas grandes usam o modelo e o esforço padrão, com reviewer.
- Não releia arquivos grandes inteiros: leia só os trechos necessários.

### Ordem do trabalho
- Faça as tarefas pesadas (modelos 3D, mudança de schema, migração) no começo da rodada, enquanto o limite de uso está folgado.
- Antes de parar por limite, termine ou reverta a tarefa em andamento, atualize o relatório e faça o commit final.

## Ao terminar

Escrever o relatório da rodada na raiz (`RELATORIO_RODADA3C.md` nesta rodada, mantendo os relatórios anteriores): o que foi feito, o que falhou ou ficou bloqueado, decisões que precisam do dono (com as listas de peças sem pista), como rodar, o que conferir primeiro e prints antes e depois (seletor de monitores e de gabinetes e cada família em cena), em `RELATORIO_RODADA3C/`. Atualizar o `BACKLOG.md`. Se a lista acabar ou o tempo/uso apertar, escrever o relatório antes de parar.

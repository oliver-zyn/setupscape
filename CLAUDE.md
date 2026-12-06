# Setupscape: regras de trabalho

A especificação do produto está em `planejamento.md`. Leia inteira antes de começar e siga a seção "Instruções para a IA que vai desenvolver". Este arquivo define COMO trabalhar. Se os dois divergirem sobre escopo, vale o `planejamento.md`; sobre processo, vale este arquivo.

## Escopo desta rodada (rodada 3b)

Estado em 06/12/2026: rodada 3b entregue (T79 a T92, backlog em `BACKLOG_RODADA3B.md`, relatório em `RELATORIO_RODADA3B.md`). As rodadas 3a e 3c também foram entregues (relatórios em `RELATORIO_RODADA3A.md` e `RELATORIO_RODADA3C.md`). A 3b usa as famílias de gabinete e de monitor da 3c (`case_*`, `monitor_*_curved`, `monitor_ultrawide_*`, `monitor_superwide_curved`). As regras de design (tokens de `docs/UI_DIRECTION.md`, fontes locais, sem biblioteca de componentes, acessibilidade) continuam valendo.

A rodada 3b é de conteúdo e clima: levar a cena ao nível da foto de referência (`docs/referencias/dream-setup-roxo.png`, só inspiração interna; se o arquivo não estiver no projeto, seguir pela descrição do `BACKLOG_RODADA3B.md`). As tarefas estão no `BACKLOG.md`. Por decisão do dono, a T82 (braço de monitor) vem primeiro, junto com o schema v3; depois segue a ordem do `BACKLOG_RODADA3B.md` (T79, T80, T88, T83 a T87, T89, T90, T81, T91 e T92 por último):

- Schema v3 (T82 e T86): vários extras por superfície e o campo `suporte` do monitor (`pe` ou `braco`), com migração da v2 e testes sobre as montagens guardadas, os setups salvos e os links antigos. Campos novos (`suporte`, `ambiente`, papel de parede e outros) entram como opcionais.
- Monitor e PC (T82, T83, T84): braço articulado simples e duplo preso na borda traseira do tampo; gabinete sobre a mesa e gaveteiro à direita; cor do RGB das ventoinhas.
- Luz e clima (T79, T80, T81): luz ambiente colorida do quarto, fitas de LED e barra de luz do monitor.
- Superfícies e objetos (T85, T86, T87, T89, T90): prateleira com painel hexagonal, vários extras por superfície, acessórios, quarto vestido, desk mat temático e apoio de pulso.
- Telas e presets (T88, T91): papéis de parede gerados em código e presets de um clique.

Regras desta rodada:

- Setups salvos e links antigos abrem iguais (com pé, sem luz ambiente e sem os itens novos). A migração v1→v2→v3 tem testes.
- Orçamento de luz: além da luz principal, no máximo 4 luzes dinâmicas; brilho por `emissive_*`, bloom e decalques aditivos. Sombras só da luz principal. Qualidade Baixa sem bloom, sem estrelas e sem decalques de brilho; Média sem estrelas animadas; `prefers-reduced-motion`: nada cintila.
- Cena abaixo de ~100 mil triângulos, com os orçamentos por modelo do `BACKLOG_RODADA3B.md`.
- Modelos e itens genéricos, sem marca e sem copiar produto real nem a foto de referência; peças novas em `data/catalog/manual.json` com `modelo_3d_id` e `params_3d`; sockets e `emissive_*` documentados no `STYLE_KIT.md`. Papéis de parede, estrelas e desenhos do desk mat gerados em código, sem imagem externa.
- As regras de encaixe e os avisos de espaço da T38 continuam valendo: monitor que não cabe é recusado com explicação, e ultrawide e curvo nunca vão para retrato.
- Nenhuma cor ou tamanho solto: tudo pelas variáveis de `docs/UI_DIRECTION.md`. Nada de biblioteca de componentes pronta: CSS Modules e variáveis. Fontes só locais. Nada de recurso externo em tempo de execução.
- Nenhuma funcionalidade some: catálogo agrupado, filtros, nomes legíveis, famílias de monitor e gabinete, regras e avisos de monitor, seletor de mesa, tema do site, dia/noite, qualidade, marcadores, salvar, card, login e links antigos.
- Acessibilidade: contraste 4,5:1 no texto, contornos de controle 3:1, foco visível, teclado e leitor de tela nos controles novos, `prefers-reduced-motion` respeitado.
- Os testes de ponta a ponta usam papéis e rótulos acessíveis (ou `data-testid`), nunca classes de CSS.
- Reiniciar o servidor de desenvolvimento antes de conferir login ou salvar: ele guarda os repositórios no `globalThis` e pode servir código velho.
- Conferir o celular em 390 px e o computador em 1280 e 1920 px, nos três níveis de qualidade.

Fora do escopo (não implementar):

- O que já estava fora: preços, links de loja, afiliados, LLM dentro do site, arrastar e soltar livre, galeria pública, comentários, vídeo/GIF, verificação completa de compatibilidade.
- Desta rodada: vídeo ou GIF girando, mais mesas, quartos de formatos diferentes, contas com galeria de setups.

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

Escrever o relatório da rodada na raiz (`RELATORIO_RODADA3B.md` nesta rodada, mantendo os relatórios anteriores): o que foi feito, o que falhou ou ficou bloqueado, decisões que precisam do dono, como rodar, o que conferir primeiro, desempenho medido nas qualidades Alta, Média e Baixa e prints antes e depois das mesmas vistas (com o preset "Roxo sonhador"), em `RELATORIO_RODADA3B/`. Atualizar o `BACKLOG.md`. Se a lista acabar ou o tempo/uso apertar, escrever o relatório antes de parar.

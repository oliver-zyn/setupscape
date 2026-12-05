# Setupscape: regras de trabalho

A especificação do produto está em `planejamento.md`. Leia inteira antes de começar e siga a seção "Instruções para a IA que vai desenvolver". Este arquivo define COMO trabalhar. Se os dois divergirem sobre escopo, vale o `planejamento.md`; sobre processo, vale este arquivo.

## Escopo desta rodada (rodada 2.5)

Estado em 05/12/2026: rodada 2.5 entregue (T51 a T68 na `main`). O que ficou para decidir está no `RELATORIO_RODADA2_5.md`. A próxima rodada substitui esta seção; as regras de design (tokens de `docs/UI_DIRECTION.md`, fontes locais, sem biblioteca de componentes, acessibilidade) continuam valendo.

A rodada 2 entregou a luz da cena, os modelos novos e os testes de ponta a ponta. A rodada 2.5 corrige os defeitos apontados pelo dono (T51 a T58) e redesenha a interface (T59 a T68), que estava genérica. As tarefas estão no `BACKLOG.md`, com a ordem e as prioridades do `BACKLOG_RODADA2_5.md`:

- Correções da cena: quina branca no canto, contraste da cadeira e da parede de dia, bloom e telas à noite.
- Catálogo e lógica: nome curto nos cards, seletor de formato do teclado (campo opcional da cena), cadeiras que não são de mesa fora do catálogo, login sem mover setup sem confirmação (CSRF com `retorno`), limpeza das sugestões da rodada 2.
- Interface: direção visual e tokens em `docs/UI_DIRECTION.md` antes de qualquer tela; a cena como palco com painéis laterais recolhíveis (gaveta no celular); cor de destaque por categoria; wordmark, fontes locais e botões novos; painel de peças, painel da cena, login em sobreposição, página `/s/[slug]` redesenhada; micro-interações e fundo.

Regras desta rodada:

- Design primeiro: a T59 vem antes de qualquer tarefa de tela. Nenhuma cor ou tamanho solto: tudo pelas variáveis da T59.
- Nada de biblioteca de componentes pronta (nem shadcn, nem Material, nem Radix estilizado). CSS Modules e variáveis, como já está.
- Fontes só pelo `next/font` com arquivos locais. Nada de recurso externo em tempo de execução: nenhum HDRI, fonte de CDN nem preset do `Environment` do drei.
- Nenhuma funcionalidade some no redesign: catálogo agrupado, regras e avisos de monitor, seletor de mesa, tema do site, dia/noite, qualidade, marcadores, salvar, card, login e links antigos.
- Setups salvos e links já criados continuam abrindo. Se o schema da cena mudar, subir `versao` e escrever a migração, com testes. O formato do teclado entra como campo opcional da versão atual.
- Acessibilidade: texto com contraste 4,5:1, contornos de controle 3:1 quando o controle depende deles, foco visível, navegação por teclado nos painéis e no seletor de peças, `prefers-reduced-motion` respeitado.
- Os testes de ponta a ponta usam papéis e rótulos acessíveis (ou `data-testid`), nunca classes de CSS.
- Conferir o celular em 390 px e o computador em 1280 e 1920 px. Desempenho como na rodada 2: cena abaixo de ~100 mil triângulos e três níveis de qualidade.
- O Blender só entra se a T52 precisar mudar material de modelo; a preferência é ajustar luz e material pelo site.

Fora do escopo (não implementar):

- O que já estava fora: preços, links de loja, afiliados, LLM dentro do site, arrastar e soltar livre, galeria pública, comentários, vídeo/GIF, verificação completa de compatibilidade.
- A lista da rodada 3:
  - decoração e ambiente (prateleira, painel ripado, pisos, mais plantas, quadros, suporte de controle, figuras);
  - barra de luz do monitor, microfone, caixas de som, braço de monitor;
  - presets de um clique;
  - vários extras por superfície.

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

## Ao terminar

Escrever o relatório da rodada na raiz (`RELATORIO_RODADA2_5.md` nesta rodada, mantendo os relatórios anteriores): o que foi feito, o que falhou ou ficou bloqueado, decisões que precisam do dono, como rodar, o que conferir primeiro e prints antes e depois (editor, `/s/Vitrine002`, login, painéis escondidos e celular), em `RELATORIO_RODADA2_5/`. Atualizar o `BACKLOG.md`. Se a lista acabar ou o tempo/uso apertar, escrever o relatório antes de parar.

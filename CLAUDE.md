# Setupscape: regras de trabalho

A especificação do produto está em `planejamento.md`. Leia inteira antes de começar e siga a seção "Instruções para a IA que vai desenvolver". Este arquivo define COMO trabalhar. Se os dois divergirem sobre escopo, vale o `planejamento.md`; sobre processo, vale este arquivo.

## Escopo desta rodada (rodada 2)

A rodada 1 entregou o MVP (fase 1 e o núcleo da fase 2). A rodada 2 eleva a qualidade visual e a experiência, sem copiar modelos, cores ou assets de nenhum jogo. As tarefas são a T29 a T50 do `BACKLOG.md`:

- Iluminação da cena (luz principal, preenchimento, ambiente, sombras de contato, oclusão ambiente, tone mapping) com estados dia e noite, e bloom nos materiais emissivos.
- Tema claro e escuro do site, controle separado do dia/noite da cena, animações e micro-interações, marcadores que não cobrem os objetos.
- Modelos novos: teclados por formato, desk mat, mesas `desk_140`, `desk_160`, `desk_120_drawers` e `desk_l`, cadeira ergonômica; escala conferida e cor padrão clara.
- No site: escolha de mesa, mousepad, tipo de cadeira, segundo monitor e monitor em retrato.
- Catálogo agrupado na apresentação.
- Correções da v1: card, slug sem caracteres parecidos, e-mail mascarado no login, cópia da licença da base.
- Testes de ponta a ponta com Playwright.

Regras desta rodada:

- Dependências novas autorizadas: `@react-three/postprocessing` (com o `postprocessing`) e Playwright, com o download do navegador. A licença precisa ser MIT ou Apache-2.0, registrada no `README.md`.
- Nada de recurso externo em tempo de execução: nenhum HDRI nem fonte de CDN, e nada de presets do `Environment` do drei. Use luzes e `Lightformer` procedurais ou um arquivo local pequeno em `public/`.
- Setups salvos e links já criados continuam abrindo. Se o schema da cena mudar, subir `versao` e escrever a migração da versão 1, com testes.
- Desempenho:
  - cena abaixo de ~100 mil triângulos;
  - três níveis de qualidade (alto, médio, baixo), escolhidos pelo dispositivo e trocáveis pelo usuário;
  - respeito a `prefers-reduced-motion`.
- O Blender é uma instância só: o `blender-modeler` faz uma tarefa por vez, e o frontend avança em paralelo.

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
3. `tester` roda: lint, checagem de tipos e testes. Tudo precisa passar.
4. `reviewer` revisa o diff e devolve problemas. Problemas importantes voltam ao subagente.
5. Orquestrador marca `done` e faz UM commit.
6. Se a tarefa falhar 3 vezes seguidas, marcar `blocked` com o motivo e seguir para a próxima.

## Commits

- Padrão Conventional Commits, uma linha só: `tipo(escopo opcional): descrição`. Descrição em português, no imperativo, minúscula, sem ponto final, até 72 caracteres no total.
- Tipos: `feat` (funcionalidade nova), `fix` (correção de bug), `test` (testes), `refactor` (reorganização sem mudar comportamento), `docs` (documentação e backlog), `style` (formatação), `chore` (configuração, dependências, ferramentas), `perf` (desempenho), `build`, `ci`.
- Para modelos 3D, use `feat(modelos): ...` ou `fix(modelos): ...`.
- Exemplos: `feat(cena): adiciona schema da cena com zod`, `fix(link): corrige expiração de setups sem conta`, `test(catalogo): cobre importação da base aberta`, `chore: configura vitest e eslint`.
- Sem corpo, sem rodapé, sem Co-Authored-By, sem menção a Claude ou IA.
- Um commit por tarefa concluída, nunca com testes falhando.
- Trabalhar direto na branch `main`. Pode fazer push a cada tarefa concluída. Nunca usar `push --force` nem `reset --hard`.

## Stack (do planejamento)

Next.js + React + TypeScript estrito, React Three Fiber + drei, Zustand, Zod, Vitest para testes de unidade, Playwright para os testes de ponta a ponta, `@react-three/postprocessing` para os efeitos.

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

Escrever o relatório da rodada na raiz (`RELATORIO_RODADA2.md` nesta rodada, mantendo o `RELATORIO.md` da anterior): o que foi feito, o que falhou ou ficou bloqueado, decisões que precisam do dono, como rodar, o que conferir primeiro e prints da cena antes e depois. Atualizar o `BACKLOG.md`. Se a lista acabar ou o tempo/uso apertar, escrever o relatório antes de parar.

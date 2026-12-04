# Relatório da rodada

## O que foi feito

A fase 1 inteira e o núcleo da fase 2, como pede o `CLAUDE.md`. Cada tarefa passou por implementação, testes (lint, tipos e Vitest) e revisão antes de virar um commit na `main`, já enviado ao `origin` (as exceções estão em "Desvios conhecidos"). O `BACKLOG.md` tem a nota de cada tarefa.

- **Cena 3D** (T03, T04, T07, T11): quarto em canto, mesa de 1,20 m e 5 grupos de lugares clicáveis (PC, monitor, teclado e mouse, cadeira, extras), com câmeras frente e 3/4. As peças viram modelos 3D pelo manifesto, com cor, escala e partes vindas do catálogo; peça sem modelo vira uma caixa na cor da categoria. O gabinete aparece espelhado com o vidro para a câmera e a placa de vídeo dentro. Monitores grandes ou dois monitores mandam o gabinete para baixo da mesa e a luminária para a frente.
- **Modelos 3D** (T05, T06, T16, T21, T22): 13 modelos gerados por script no Blender, seguindo o `STYLE_KIT.md`: mesa, quarto, monitor, teclado, mouse, gabinete, duas placas de vídeo, cadeira, headset, luminária, planta e pôster. Os GLBs saem idênticos a cada execução, e o site nunca depende do Blender.
- **Catálogo** (T08, T23): 17.458 peças importadas da buildcores-open-db (commit ODC-By fixado), mais 7 manuais, com atribuição no rodapé. Detalhes em "Cobertura do catálogo".
- **Painel** (T10, T24, T20, T25): busca e escolha de peças por grupo, trocar, remover, cores, 1 ou 2 monitores, extras por superfície e configuração do PC (processador, placa de vídeo, memória, até 4 unidades de armazenamento, fonte). Dá para usar tudo só com o teclado.
- **Salvar e compartilhar** (T09, T13): cena em JSON validada por Zod, link público `/s/<slug>` só de leitura com a lista de peças, "Montar o meu", expiração de 7 dias sem conta e o setup passando para a conta ao entrar.
- **Login** (T14): link mágico com adaptadores em arquivo. No desenvolvimento, o link sai no console e em `.data/mail-outbox.jsonl`.
- **Lista de peças e card** (T12, T15): lista agrupada com "Copiar lista", card de imagem story e feed gerado da cena e imagem de prévia (Open Graph) dos links.
- **Acabamento** (T17, T27): visual minimalista único (cores, tipografia, botões e foco por variáveis CSS) e página 404 em português.
- **Manutenção** (T26): `npm run limpar:expirados`, para agendar no servidor.
- **README** (T19): como rodar, cadastrar peças, gerar modelos e publicar.
- **Build de produção** (T28): `npm run build` (Turbopack) passa sem avisos do projeto, com todas as rotas dinâmicas. Com `next start`, conferi editor, link público, 404, imagem OG (PNG, cache de 1 h), API de busca, manifesto e decodificador Draco.

Números: 2.327 testes de unidade em 78 arquivos, todos passando no último commit de código; lint sem avisos; tipos estritos sem erro. São 28 commits na `main`, todos no `origin`.

## O que conferir primeiro

1. `npm install`, `cp .env.example .env.local` e `npm run dev`, depois abrir http://localhost:3000 **num navegador normal**. Toda a conferência visual desta rodada foi feita no Chrome headless com WebGL por software; a cena deve ficar igual, só mais suave.
2. Montar um setup: clicar nos marcadores, escolher monitor (testar 2 monitores), gabinete com placa de vídeo, teclado, mouse, cadeira e um extra; trocar as câmeras.
3. "Salvar e compartilhar" sem conta: abrir o link `/s/...`, "Baixar card (story)" e "Montar o meu".
4. Entrar pelo link da página do setup (o link de login aparece no console) e conferir que o aviso de expiração some.
5. Decidir os pontos de "Decisões que precisam do dono", abaixo.

## O que falhou ou ficou bloqueado

- **Nenhuma tarefa ficou bloqueada.** Várias foram reprovadas no portão e corrigidas na volta seguinte:
  - T09: o claim deixava tomar o setup e havia exposição de dados;
  - T10: listeners disparados sem mudança e um cancelamento compartilhado;
  - T11: monitores grandes atravessavam o gabinete;
  - T13: o slug aceitava uma lista no lugar de texto;
  - T14: redirecionamento aberto depois do login, confirmado no navegador;
  - T21: a luminária atravessava o monitor;
  - T22: as folhas atravessavam o vaso.
- **T18 (testes de ponta a ponta com Playwright) não foi feita.** Era "se sobrar tempo" e exigiria uma dependência nova e o download de navegadores. Os fluxos principais foram conferidos à mão em cada tarefa, com o Chrome headless controlado por script: montar, salvar, link público, montar o meu, login e sair, card, teclado e celular. Fica como próximo passo recomendado.

## Como rodar

```bash
npm install
cp .env.example .env.local
npm run dev          # http://localhost:3000
npm test             # testes de unidade
npm run lint && npm run typecheck
```

Mais detalhes (catálogo, modelos e publicação) no `README.md`.

## Decisões que precisam do dono

1. **Licença da buildcores-open-db mudou.** Desde 05/10/2026 o repositório oficial aplica CC BY-NC-SA 4.0 (não comercial e compartilha igual) a todo o conteúdo novo, o que conflita com os planos de afiliados. A própria nota de licença (commit `80c21e10f1`) diz que o material publicado antes sob ODC-By 1.0 mantém essa licença, inclusive para uso comercial, e aponta como base o commit `2ec94628fa91bcd175742da900b89d56ddcb810d` (04/09/2026). **Decisão tomada:** a importação foi fixada nesse commit, sob ODC-By, com a atribuição no rodapé citando o commit de origem. Conferir com calma (de preferência com alguém da área jurídica) antes de lançar, e não atualizar a base para commits mais novos sem rever a licença.
2. **Luminária e headset juntos.** Hoje a mesa tem um lugar para extra: luminária **ou** headset (escolher um substitui o outro, com aviso). Ter os dois exige um segundo encaixe na mesa e um ajuste no modelo de extras.
3. **Cor padrão das peças.** Na cor padrão (corpo escuro), gabinete, monitor, teclado e cadeira ficam quase pretos sobre a parede azul-escura. Há uma prévia em cor clara (`tools/blender/previews/pilot_set_light.png`) para comparar; trocar a cor padrão é uma linha na paleta do kit e uma regeração dos modelos.
4. **Link de login de outra pessoa.** Como em todo login por link mágico, alguém pode pedir um link para o próprio e-mail e mandá-lo para outra pessoa; se ela clicar em "Entrar", fica logada na conta de quem mandou, e um setup salvo sem conta naquele navegador pode passar para essa conta (se o link voltar para a página do setup). O impacto é baixo (o setup já é público), mas dá para mostrar o e-mail mascarado na tela de confirmação do login. Fica a seu critério.

## Pendências de ambiente

- **Conferência visual:** a extensão do Chrome não abriu o servidor local (página de erro em `localhost:3210`, embora o `curl` respondesse 200). A conferência passou a ser feita com o Chrome instalado em modo headless (`--headless=new --use-angle=swiftshader --screenshot`), com WebGL por software: o quarto, a mesa e os marcadores renderizam. Ainda vale abrir a página num navegador normal e olhar antes de qualquer outra coisa. O `--screenshot` direto do Chrome captura antes de o canvas se ajustar ao tamanho da janela e mostra uma faixa vazia embaixo da cena que não existe no navegador; os prints confiáveis saem pelo protocolo de depuração (CDP).
- Os servidores que subi para as conferências (`next dev` na 3210 e `next start` na 3299) foram encerrados no fim. No Windows, parar a tarefa encerrava só o `npx` e deixava o processo do Next vivo; conferi pelo log que era o meu e encerrei o processo também. Nenhuma porta ficou ocupada.
- Existe um `package-lock.json` solto em `C:\Users\olive\Documents\dev` (a pasta acima do projeto). O Next avisa no build que o ignorou. Não é do projeto e não mexi nele; apagar esse arquivo tira o aviso.

## Desvios conhecidos

- O commit `ed6cd2c` (`feat(modelos): adiciona mouse, headset e luminária com glb determinístico`) tem 73 caracteres, acima do limite de 72 do CLAUDE.md. Já tinha ido para o `origin`, e corrigir exigiria reescrever o histórico com `push --force`, o que está proibido. Os commits seguintes passam por uma checagem de tamanho antes.
- O rascunho deste relatório entrou no commit da T13 (`3c2ebca`) junto com o código; a versão final vai no último commit.
- Três tarefas pequenas não tiveram tester e revisor separados:
  - T17 (só CSS): conferida pelo orquestrador com lint, tipos, testes e prints em 320, 390, 1280 e 1440 px.
  - T26 (script de limpeza): lida e conferida pelo orquestrador numa cópia isolada.
  - T28 (duas linhas para o build): conferida com lint, tipos, testes, os arquivos de rastreamento do build e o `next start`.
- A última volta da T27 (o "2×" sozinho na imagem OG e três ajustes pequenos) passou pelos testes do tester e por uma leitura do diff pelo orquestrador, sem nova revisão completa.

## Cobertura do catálogo (T08)

Importado do commit ODC-By `2ec9462` da buildcores-open-db: 17.458 peças, mais 7 manuais (3 luminárias, 2 plantas, 2 pôsteres genéricos). O catálogo inteiro ocupa 5,5 MB em `data/catalog/`, nenhum arquivo acima de 1,5 MB. A base não tem imagens, só especificações.

- **CPUs: 259** (148 Intel, 111 AMD), lançadas de 2019 a 2026 (2019: 51, 2020: 37, 2021: 26, 2022: 31, 2023: 45, 2024: 42, 2025: 19, 2026: 6).
- **GPUs: 2.631**: RTX 20 (321), RTX 30 (548), RTX 40 (564), RTX 50 (476), RX 5000 (137), RX 6000 (266), RX 7000 (149), RX 9000 (120), Arc (46), contados antes de separar as variantes de cor, que somaram mais 4.
- Demais: gabinetes 3.239, RAM 2.312, SSD NVMe 1.011, fontes 1.584, monitores 1.523, teclados 1.845, mouses 2.013, cadeiras 220, headsets 821.
- Filtros para o catálogo ficar pequeno e atual: CPU de 2019 em diante; GPU das gerações acima; RAM em kits de 2 módulos de 16 a 96 GB (DDR4 3200+ e DDR5 5600+); só SSD NVMe de 1 a 8 TB; fontes ATX/SFX de 650 a 1600 W, 80+ Gold ou melhor; só gabinetes torre; monitores de 23" a 49" com 144 Hz ou mais; teclados, mouses e headsets com indicação de uso gamer. Os motivos de cada descarte ficam em `data/catalog/source.json`.
- Variantes de cor de gabinete, GPU e monitor viram peças separadas, com a cor no nome. Quando um registro da base não tem cor e outro de mesmo nome é preto, os dois ficam (4 pares de monitor que provavelmente são o mesmo produto: Alienware AW2525HM, Asus ROG Strix XG279Q, Asus VP249QGR, Dell S2722DGM). Para juntar, a regra de variantes em `src/lib/catalog/variants.ts` precisaria tratar "sem cor" como igual à única cor do grupo; ficou como no gabinete por simplicidade.
- Correções manuais vão em `data/catalog/overrides.json` e peças novas em `data/catalog/manual.json`; os arquivos de categoria são gerados e não devem ser editados à mão.

## Para quando houver banco e e-mail de verdade

- O limite de pedidos de link de login é só por e-mail (1 a cada 60 s, em memória do processo). Com o adaptador de Postgres, acrescentar limite por IP e guardar o limite fora do processo; senão, pedidos para muitos e-mails diferentes fazem a tabela de tokens crescer.
- Não há limite de salvamentos por IP; cada setup salvo sem conta também cria um cookie de ~80 bytes por 7 dias. Com o adaptador de Postgres, limitar por IP.

## Sugestões para depois (da revisão final)

Nada disso bloqueia o uso; são melhorias baratas.

- As classes de botão (`primaryButton` e afins) moram em `share.module.css` e são importadas pelas páginas 404. Seria mais limpo movê-las para um módulo comum de interface. Na mesma linha, o `.card` e o `letter-spacing: -0.01em` se repetem e podem virar variáveis ou uma classe comum.
- O painel lateral do editor (`SlotPanel`) pode ganhar o mesmo `role="region"` com `tabIndex={0}` que a coluna do `/s` ganhou, para rolar pelo teclado em qualquer navegador.
- `PLANNED_MODEL_IDS` (`src/lib/catalog/models3d.ts`) só é usado no teste dos dados, e o comentário fala de GLBs que ainda não existiriam: hoje os 13 existem. Dá para mover a lista para o teste.
- Na imagem OG, tirar um emoji colado entre duas palavras junta as palavras ("RTX🔥4090" vira "RTX4090"). É raro nos nomes do catálogo.
- A cena do `/s` não tem altura máxima e cresce em telas muito altas, como a do editor.
- Testes de ponta a ponta (T18).

## Decisões tomadas durante a rodada

- A branch local era `master` e o repositório não tinha commits; foi renomeada para `main`, como pedido.
- Os subagentes não editam o `BACKLOG.md`: devolvem a nota e o orquestrador atualiza, para que duas tarefas em paralelo nunca mexam no mesmo arquivo.
- O formato do `public/models/manifest.json` e as posições dos slots da mesa foram fixados no `STYLE_KIT.md` (seção "Contrato com o site"), para o site e os modelos andarem em paralelo.
- No Blender, o modelador trabalha numa cena própria (`setupscape_build`) sem tocar nos objetos que já estavam abertos (Camera, Cube, Cubo_1m, Light). O arquivo do Blender não foi salvo.
- Estilos com CSS Modules e variáveis CSS, sem Tailwind, para manter poucas dependências.
- Base: Next.js 16.5 (App Router, `src/`), React 19.3, three 0.187, R3F 9.8, drei 10.7, Zustand 5.1, Zod 4.6, Vitest 5.1, ESLint 10 (os plugins de react/import/jsx-a11y ainda não declaram suporte ao ESLint 10 e o `npm install` mostra avisos de peer dependency, sem erro), TypeScript 5.9 (o typescript-eslint ainda não aceita o 6+).
- `next.config.ts` sem `cacheComponents`: modelo clássico de renderização, mais simples para leitura de cookies e arquivos no link público e no login.
- `npm run typecheck` roda `next typegen` antes do `tsc`, porque os tipos de rota do Next são gerados e não vão para o git.
- Fontes do sistema em vez de Google Fonts, para o build não depender de rede.
- Modelos exportados com compressão Draco (obrigatória nos GLBs). O decodificador fica em `public/draco/` para o site não depender de CDN.
- Os empties `socket_*` marcam só posição; a rotação da cadeira (180°) é aplicada pelo site.
- A origem de cada modelo é o ponto de apoio, não o centro da caixa envolvente (na cadeira, o eixo do pistão). O site posiciona pela origem.
- O piloto saiu com o vidro do gabinete opaco, o que esconderia a GPU. O gabinete foi refeito na T16 com vidro translúcido e lateral sólida como partes alternativas.
- A antiga T16 foi dividida em T16 (kit, gabinete e GPUs), T21 (mouse, headset, luminária) e T22 (quarto, planta, pôster), porque o Blender é uma instância só e não dá para rodar dois modeladores ao mesmo tempo.
- Extras por superfície: no máximo um na mesa (luminária **ou** headset), um no chão (planta) e um na parede (pôster). Escolher um extra para uma superfície ocupada substitui o anterior. Ter luminária e headset juntos exigiria um segundo encaixe na mesa: decisão de produto para o dono.
- O extra da mesa (luminária ou headset) fica no canto esquerdo do fundo, mas monitores de 32" para cima e o par de monitores ocupam esse espaço. Regra: o extra fica no canto do fundo quando cabe ao lado dos monitores e, se não couber, vai para a frente à esquerda da mesa. O alcance da cúpula da luminária foi encurtado para caber ao lado de monitores maiores.
- O GLB do gabinete mudou de bytes sem mudar de forma: o kit gerava a mesma geometria com as faces em ordem variável. Agora os GLBs saem idênticos byte a byte a cada execução.
- Gabinete × monitores grandes: com o monitor centralizado, um 32", um 34" ultrawide ou dois 27" atravessariam o gabinete sobre a mesa (dois 27" somam 1,25 m numa mesa de 1,20 m). Regra: o gabinete fica sobre a mesa quando cabe à direita dos monitores; senão desce para o chão, embaixo do lado direito da mesa. Os marcadores da cena seguem onde as peças ficaram de fato.
- O link de edição sem conta usa um segredo próprio (só o hash vai para o disco; o segredo fica num cookie httpOnly do navegador que criou o setup), e o setup só pode ser assumido por quem tem esse segredo e está logado. As respostas públicas nunca levam o dono nem o segredo.
- O adaptador de e-mail de desenvolvimento (imprime o link no console e grava em arquivo) se recusa a rodar em produção, a não ser com `DEV_MAIL_IN_PRODUCTION=1`, para nunca publicar o link de login num log de servidor por engano.
- O cabeçalho mostra "Entrar" ou o e-mail da conta, então o layout lê o cookie de sessão e todas as páginas passam a ser renderizadas no servidor a cada pedido. Para o MVP isso é aceitável (a página principal é interativa e o link público lê o arquivo do setup de qualquer jeito); se a página inicial precisar de cache, o cabeçalho pode buscar a sessão no navegador.
- Salvar sempre cria um setup novo (não há edição do setup salvo nesta rodada). Sem conta, o segredo de edição fica num cookie httpOnly por setup (`setupscape_edicao_<slug>`), que expira junto com o link. O setup passa para a conta no navegador que tem esse cookie: ao entrar a partir da página do setup, ou pelo botão "Guardar na minha conta". Abrir o link mágico em outro aparelho não assume o setup, porque o segredo nunca é guardado no servidor.
- A página pública `/s/[slug]` não é indexada (`noindex`), já que não há galeria pública. Peças que saíram do catálogo somem da lista com uma nota, em vez de ficar "carregando".
- Remover o gabinete apaga as peças do PC junto (é como a configuração é guardada); o painel avisa quantas peças vão junto antes do clique.
- O card para redes sociais é gerado no navegador, a partir da cena que a pessoa está vendo (vista escolhida, sem `preserveDrawingBuffer`), em dois formatos: story 1080×1920 e feed 1080×1350. A imagem Open Graph dos links é tipográfica (título e até 4 peças, sem a cena), porque renderizar a cena 3D no servidor exigiria um navegador ou GPU no servidor. A fonte é a que vem com o Next, e os textos são filtrados para nunca baixar nada da internet.
- Em desenvolvimento, o Next sempre aponta o `og:image` para `localhost:<porta>`, ignorando a `APP_URL`; em produção ele usa a `APP_URL`, que precisa existir também na hora do build.
- O build não segue o caminho do catálogo (`turbopackIgnore`), para não levar o projeto inteiro para o servidor; os arquivos do catálogo e o manifesto entram por `outputFileTracingIncludes` no `next.config.ts`.

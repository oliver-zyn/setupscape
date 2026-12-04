# Relatório da rodada (rascunho em andamento)

## Decisões que precisam do dono

1. **Licença da buildcores-open-db mudou.** Desde 05/10/2026 o repositório oficial aplica CC BY-NC-SA 4.0 (não comercial e compartilha igual) a todo o conteúdo novo, o que conflita com os planos de afiliados. A própria nota de licença (commit `80c21e10f1`) diz que o material publicado antes sob ODC-By 1.0 mantém essa licença, inclusive para uso comercial, e aponta como base o commit `2ec94628fa91bcd175742da900b89d56ddcb810d` (04/09/2026). **Decisão tomada:** a importação foi fixada nesse commit, sob ODC-By, com a atribuição no rodapé citando o commit de origem. Conferir com calma (de preferência com alguém da área jurídica) antes de lançar, e não atualizar a base para commits mais novos sem rever a licença.

2. **Link de login de outra pessoa.** Como em todo login por link mágico, alguém pode pedir um link para o próprio e-mail e mandá-lo para outra pessoa; se ela clicar em "Entrar", fica logada na conta de quem mandou, e um setup salvo sem conta naquele navegador pode passar para essa conta (se o link voltar para a página do setup). O impacto é baixo (o setup já é público), mas dá para mostrar o e-mail mascarado na tela de confirmação do login. Fica a seu critério.

## Pendências de ambiente

- **Conferência visual:** a extensão do Chrome não abriu o servidor local (página de erro em `localhost:3210`, embora o `curl` respondesse 200). A conferência passou a ser feita com o Chrome instalado em modo headless (`--headless=new --use-angle=swiftshader --screenshot`), com WebGL por software: o quarto, a mesa e os marcadores renderizam. Ainda vale abrir a página num navegador normal e olhar antes de qualquer outra coisa. O `--screenshot` direto do Chrome captura antes de o canvas se ajustar ao tamanho da janela e mostra uma faixa vazia embaixo da cena que não existe no navegador; os prints confiáveis saem pelo protocolo de depuração (CDP).
- O `next dev` órfão da porta 3210, que não pude encerrar por permissão, caiu sozinho quando o `next.config.ts` mudou. Para as conferências seguintes subi outro pela própria sessão, que encerro ao terminar.

## Desvios conhecidos

- O commit `ed6cd2c` (`feat(modelos): adiciona mouse, headset e luminária com glb determinístico`) tem 75 caracteres, acima do limite de 72 do CLAUDE.md. Já tinha ido para o `origin`, e corrigir exigiria reescrever o histórico com `push --force`, o que está proibido. Os commits seguintes passam por uma checagem de tamanho antes.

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
- Tokens e sessões vencidos têm `deleteExpired` na interface, mas nada chama ainda: agendar uma limpeza junto com a dos setups expirados.

- Não há limite de salvamentos por IP; cada setup salvo sem conta também cria um cookie de ~80 bytes por 7 dias. Com o adaptador de Postgres, limitar por IP.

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
- Na cor padrão (corpo escuro) o conjunto fica quase todo preto; há uma prévia em cor clara (`tools/blender/previews/pilot_set_light.png`) para o dono comparar.

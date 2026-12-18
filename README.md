# Setupscape

Monte o setup dos sonhos num quarto 3D, escolha as peças de um catálogo real e compartilhe por link ou por imagem. As regras de trabalho estão em `CLAUDE.md`; a especificação completa (`planejamento.md`) é um arquivo local do dono e não vai para o git.

O que esta versão faz:

- Cena 3D com quarto, mesa e 5 grupos de lugares (PC, monitor, teclado e mouse, cadeira, extras), com duas câmeras fixas (frente e 3/4).
- A cena ocupa a janela inteira, como um palco. À esquerda, o painel PEÇAS lista os grupos (com o nome curto da peça escolhida) e abre o detalhe do grupo: cores, configuração do PC (processador, placa de vídeo, memória, até 4 unidades de armazenamento e fonte), formato do teclado, orientação dos monitores, tapete e extras. O seletor de peça abre numa coluna ao lado, com busca e navegação por teclado, e a câmera recentra a mesa no espaço que sobra. Clicar num marcador da cena abre o grupo e o seletor da primeira peça dele; clicar numa peça 3D abre o seletor dela. À direita, o painel CENA tem vista, luz, qualidade, mesa e cores do quarto.
- Os dois painéis se escondem pelo botão de menu ou pela tecla `\` (a escolha fica num cookie); escondidos, vista e luz vão para o cabeçalho. Atalhos `V` (Frente ou 3/4) e `L` (Dia ou Noite). Os três atalhos só valem com o foco no palco (a cena é focável), nos painéis ou no cabeçalho, e são ignorados em campos de texto, com modificadores e com um diálogo aberto. No celular (abaixo de 900 px), os painéis viram uma gaveta com as abas Peças e Cena.
- A interface acende na cor do grupo que está sendo mexido (PC, monitor, periféricos, cadeira, extras, ambiente). Fontes Archivo e Martian Mono, servidas do próprio site.
- Cinco mesas, com a cor da estrutura: `desk_120` (120 × 60 cm), `desk_140` (140 × 70 cm), `desk_160` (160 × 70 cm), `desk_120_drawers` (120 × 60 cm com gaveteiro) e `desk_l` (em L, 160 cm, com braço à esquerda). As peças vão para os encaixes da mesa escolhida.
- Teclado no formato da peça: 60%, 65%, 75%, TKL, 96% e completo.
- Mousepad (25 × 21 cm) ou desk mat (80 × 30, 90 × 40 ou 120 × 60 cm), em preto, cinza ou azul, no grupo "Teclado e mouse". O mousepad fica sob o mouse; o desk mat, sob o teclado e o mouse.
- Cadeira gamer ou ergonômica: o modelo 3D segue o tipo da cadeira escolhida no catálogo.
- Monitores planos e curvos em 16:9, ultrawide 21:9 (plano ou curvo) e superwide 32:9 curvo: o modelo 3D segue a proporção (pela resolução) e a curvatura da peça. Até dois monitores, cada um em paisagem ou retrato (só o 16:9 plano vai para retrato; ultrawide e curvo ficam em paisagem, com o motivo no painel). Quando o par não cabe lado a lado na mesa, o painel avisa.
- Gabinetes por tipo: torre média lisa, de malha (com frente de madeira quando a peça tem) ou de vidro com ventoinhas, panorâmico (vidro na frente e na lateral, ventoinhas no piso), compacto (Mini-ITX), mini torre (Micro-ATX) e torre completa. O gabinete fica na mesa quando cabe no tampo sem cobrir monitores nem o mouse; senão vai para o chão, embaixo do lado direito da mesa, afastado da perna pela largura dele. As ventoinhas acendem à noite.
- Nomes legíveis: o nome da peça sai sem o código de recursos do fabricante ("Acer ED270R", e não "Acer ED270R Sbiipx") e com uma linha de características (`27" · Full HD · 165 Hz · IPS · curvo`); o nome oficial completo aparece nos detalhes da peça e no "Copiar lista".
- Iluminação de dia e de noite (no painel da cena do editor e no `/s`), com sombras e bloom nas telas, no RGB e na lâmpada.
- Três níveis de qualidade da cena (alta, média e baixa), escolhidos pelo aparelho e trocáveis pela pessoa (veja "Desempenho").
- Tema claro e escuro do site, separado do dia/noite da cena: segue o sistema e pode ser trocado no cabeçalho.
- Animações na entrada e na troca das peças, nos marcadores e nos painéis. Enquanto a cena carrega, o wordmark pulsa no palco, e a cena só aparece quando o primeiro quadro está pronto. Com `prefers-reduced-motion` ou na qualidade Baixa, nada anima e as peças trocam direto.
- Catálogo agrupado: as variações de uma mesma peça (OC, cor, tamanho) aparecem como um item só, com opções.
- Filtros no seletor de monitores (Ultrawide, Curvo, 4K, QHD, 240 Hz ou mais, 27" ou mais) e de gabinetes (Panorâmico, Malha, Compacto, Mini torre, Torre média, Torre completa, Branco, Preto), cada um com a contagem, combinados entre si e com a busca. A busca entende características: "27 4k", "curvo 34", "165hz", "oled", "panoramico", "itx" viram filtros e continuam achando a palavra no nome; códigos de modelo ("27GN950") continuam busca por nome. Ordem por relevância ou, nos monitores, por tamanho. Filtros e ordem vão para a API (`filtros` e `ordem`, validados) e a contagem é feita no servidor.
- Salvar e compartilhar: link público `/s/<slug>` só de leitura, com a lista das peças e o botão "Montar o meu", que abre uma cópia no editor. A página pública abre com a cena na tela toda: a lista fica num painel fechado, que o botão "Peças do setup" (com a contagem) ou a tecla `\` abrem; no celular, numa gaveta recolhida com o mesmo rótulo na alça. Os grupos vêm na ordem do que se vê (mesa, monitor, periféricos, cadeira, PC e decoração), a mesa entra com o tipo, a medida e a cor da estrutura, e as peças de dentro do PC ficam recolhidas em "Por dentro". Vista e luz ficam no cabeçalho. Sem conta, o link expira em 7 dias; com conta, fica salvo. O setup pode ter um título opcional (até 60 caracteres), mostrado no card, na página pública e na prévia do link.
- Login por link mágico: o "Entrar" do cabeçalho abre um diálogo sobre a cena (sem JavaScript, leva a `/entrar`), e no desenvolvimento o link aparece no console. A tela de confirmação mostra o e-mail mascarado (`fulano@example.com` aparece como `fu***@ex***.com`).
- Card de imagem para redes sociais (story e feed) e imagem de prévia (Open Graph) dos links, no visual escuro do site, com a cena grande enquadrada pelas peças principais (mesa, cadeira, monitores e gabinete), a marca, o título e o link ("Veja em 3D e as peças em"); a lista das peças fica no link. A prévia do link usa a cena capturada ao salvar; um setup salvo antes disso mostra o card só com o texto.

Fora desta versão: preços, links de loja, afiliados, LLM dentro do site, arrastar e soltar livre, galeria pública, comentários, vídeo/GIF e verificação completa de compatibilidade. Ficam para a próxima rodada:

- decoração e ambiente (prateleira, painel ripado, pisos, mais plantas, quadros, suporte de controle, figuras);
- barra de luz do monitor, microfone, caixas de som e braço de monitor;
- presets de um clique;
- vários extras por superfície.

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
| `APP_URL` | URL pública do site (só a origem conta), usada nos links compartilháveis, nos links de login e nas imagens de prévia. Sem ela, no desenvolvimento, a página do setup usa o endereço aberto no navegador e o resto usa `http://localhost:3000`. Em produção é obrigatória: sem ela, o site recusa mandar links de login e a página do setup dá erro em vez de mostrar um link com localhost. |
| `DATA_DIR` | Pasta dos dados gravados pelos adaptadores em arquivo (setups, contas, tokens, sessões, a caixa de saída de e-mail e, em `setup-images/`, as imagens da cena para a prévia dos links). Padrão `.data`, já ignorada pelo git. Precisa ficar dentro do projeto. |
| `DEV_MAIL_IN_PRODUCTION` | Só para testar o build localmente: com `1`, o e-mail de desenvolvimento funciona em produção. Nunca defina num servidor de verdade. |

Os testes de ponta a ponta leem também `E2E_PORT` (a porta do servidor dos testes, padrão 3210), passada na linha de comando, e não no `.env.local` (veja "Testes de ponta a ponta").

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
| `npm run test:e2e` | Testes de ponta a ponta com Playwright, contra o `next dev` (veja "Testes de ponta a ponta") |
| `npm run test:e2e:prod` | Os mesmos testes contra o build de produção: faz o `next build` e sobe o `next start` |
| `npm run seed:vitrines` | Grava no `DATA_DIR` as vitrines que o e2e abre (`/s/Vitrine001` e `/s/Vitrine002`), se faltarem |
| `npm run fetch:opendb` | Baixa a buildcores-open-db, no commit fixado, para `.data/opendb/` |
| `npm run seed:catalog` | Gera `data/catalog/` a partir da base baixada |
| `npm run limpar:expirados` | Apaga setups sem dono expirados (com a imagem de prévia), imagens de prévia órfãs, tokens de login e sessões vencidos (para agendar no servidor) |

## Como cadastrar peças

O catálogo fica em `data/catalog/`, um JSON por categoria. O site lê esses arquivos na primeira consulta e guarda na memória: depois de mudar o catálogo, reinicie o `npm run dev` (ou o servidor de produção).

- **Peças importadas** (`<categoria>.json`): geradas pelo seed, não edite à mão. Para atualizar, rode `npm run fetch:opendb` e depois `npm run seed:catalog`. A importação está fixada no commit da base que ainda é ODC-By (veja "Dados de peças" abaixo); os filtros e os motivos de cada descarte ficam em `data/catalog/source.json`.
- **Correções** (`data/catalog/overrides.json`): por id da peça importada, troca nome, marca, modelo 3D ou `params_3d`, mescla specs ou tira a peça (`"excluir": true`). O próprio arquivo explica o formato no campo `_leia_me`. Rode `npm run seed:catalog` depois de editar.
- **Peças novas** (`data/catalog/manual.json`): peças cadastradas à mão (luminárias, plantas, pôsteres, mousepads e desk mats genéricos, por exemplo). O id é um slug (`luminaria-articulada-azul`), sem marcas reais. O seed não sobrescreve esse arquivo.

Cada peça aponta para um modelo 3D (`modelo_3d_id`, um id do `public/models/manifest.json`) e pode trazer `params_3d`:

- `cor`: hexadecimal;
- `escala`: razão por eixo, de 0,25 a 4, sobre a medida nominal do modelo;
- `partes`: partes `part_*` visíveis ou escondidas.

Peça sem modelo aparece como uma caixa na cor da categoria. Depois de qualquer mudança, `npm test` valida o catálogo inteiro contra o schema.

### Formato do teclado, tipo da cadeira, classe do monitor e tipo do gabinete

O seed deduz o formato de cada teclado, o tipo de cada cadeira, a classe de cada monitor e o tipo de cada gabinete dos dados da base e do nome. Quando erra, corrija pelo id no `overrides.json`:

- **Teclado:** `{ "specs": { "layout": "tkl" } }`, com `layout` `60`, `65`, `75`, `tkl` ou `full`. O seed troca junto o rótulo (`specs.formato`) e o modelo (`keyboard_<layout>`), a não ser que o próprio override traga outros. O 96% é o `full` com `"formato": "96%"` e usa o `keyboard_full` estreitado. Com `layout: null`, o teclado fica sem formato (rótulo e modelo do completo). Além dessa correção, quem monta o setup escolhe o formato no editor (Auto, 60%, 65%, 75%, TKL, 96%, Completo), gravado no campo opcional `formato` do teclado na cena v2; sem o campo, vale o "Auto" (o formato do catálogo).
- **Cadeira:** `{ "specs": { "tipo": "ergonomica" } }`, com `tipo` `gamer` ou `ergonomica`. O seed troca junto o modelo (`chair_gaming` ou `chair_ergonomic`), a não ser que o override traga outro. Com `tipo: null`, a cadeira fica sem tipo (modelo gamer).
- **Monitor:** a proporção sai da resolução (`specs.proporcao`: `16:9`, `21:9`, `32:9`...) e a curvatura do nome (a palavra "Curved", um raio como "1500R") ou de uma tabela fechada de linhas de ultrawide curvo (`src/lib/catalog/monitor-class.ts`). Corrija com `{ "specs": { "curvo": true } }`, `"proporcao"`, `"resolucao"` ou `"tamanho_pol"`: o seed recalcula o modelo (`monitor_27_flat`, `monitor_27_curved`, `monitor_ultrawide_flat`, `monitor_ultrawide_curved` ou `monitor_superwide_curved`) e a escala sobre a tela nominal dele. Todo 32:9 usa o superwide curvo.
- **Gabinete:** o tipo (`specs.tipo`: `panoramico`, `compacto`, `mini_torre`, `torre_completa`, `torre_media_malha`, `torre_media_vidro` ou `torre_media`) sai do nome cru da base, das placas-mãe que o gabinete aceita e de tabelas fechadas de linhas de produto (`src/lib/catalog/case-type.ts`); a frente (`specs.frente`: `malha`, `vidro`, `solida`, `madeira`) e as ventoinhas frontais (`specs.ventoinhas_frontais`, de 0 a 4) só quando o nome diz. Corrija com `{ "specs": { "tipo": "panoramico" } }`, `"frente"` ou `"ventoinhas_frontais"`: o seed recalcula o modelo (`case_panoramic`, `case_compact`, `case_mini`, `case_full`, `case_mid_mesh`, `case_mid_glass` ou `pc_case_mid`) e as partes (ventoinhas e frente de madeira). Torre média sem pista fica no `pc_case_mid`, como antes.

Cadeira no catálogo é só cadeira de mesa: sofás, futons, poltronas reclináveis, lounge chairs, a cadeira monobloco, pufes e bancos saem com `"excluir": true` no `overrides.json`. Com isso, o catálogo tem 203 cadeiras: 127 gamer, 52 ergonômicas e 24 sem tipo (17 peças excluídas).

Para achar o que corrigir, as varreduras contam as peças por formato ou por tipo e listam as que ficaram sem:

```bash
npx tsx scripts/keyboard-layouts.ts
npx tsx scripts/chair-types.ts
npx tsx scripts/monitor-classes.ts
npx tsx scripts/case-types.ts
npx tsx scripts/catalog-audit.ts   # regera docs/CATALOGO_AUDITORIA.md (precisa da base em .data/opendb)
```

Depois de editar, rode `npm run seed:catalog` e `npm test`.

### Grupos do catálogo

O agrupamento só muda a apresentação: os dados importados ficam iguais e a cena guarda o `produto_id` da opção escolhida. Peças importadas da mesma categoria com a mesma marca, série e chip (sem diferenciar maiúsculas e pontuação) viram um grupo, e o nome do grupo é a grafia mais comum desse nome curto (marca + série + chip) entre as peças dele (`src/lib/catalog/display/`). Antes disso, na importação, placas de vídeo, monitores e gabinetes com o mesmo nome que diferem na cor (ou, nos gabinetes, na lateral) ganham esse atributo entre parênteses (`src/lib/catalog/variants.ts`).

## Como gerar os modelos 3D

Os modelos são gerados por scripts Python no Blender, nunca baixados de bancos prontos. Cada modelo tem um script em `tools/blender/<id>.py`, que usa o kit comum `tools/blender/style_kit.py` (paleta, materiais, geometria e exportação).

```bash
blender --background --factory-startup --python tools/blender/desk_120.py
```

Cada execução grava `public/models/<id>.glb` (glTF com compressão Draco), atualiza a linha do modelo em `public/models/manifest.json` e salva uma prévia em `tools/blender/previews/`. As regras de estilo, as medidas e o contrato com o site (encaixes, partes, cor aplicável) estão em `STYLE_KIT.md`; parâmetros, variantes e o uso dentro de um Blender aberto estão em `tools/blender/README.md`. O site só lê os GLBs e o manifesto: nunca depende do Blender em tempo de execução. O decodificador Draco fica em `public/draco/`, sem CDN.

Nesta rodada entraram os teclados `keyboard_60`, `keyboard_65`, `keyboard_75` e `keyboard_tkl`, o `deskmat` (um GLB só: o mousepad e os desk mats saem dele pela escala), as mesas `desk_140`, `desk_160`, `desk_120_drawers` e `desk_l` e a cadeira `chair_ergonomic`. Todas as mesas seguem o contrato da seção "Rodada 2: contrato das mesas" do `STYLE_KIT.md`: tampo a 0,75 m, os mesmos encaixes `socket_*` com a posição de cada um por mesa, e o espaço do gabinete no chão e o vão das pernas da cadeira livres. O `tools/blender/desk_set.py` monta as cinco mesas e confere que nada se cruza.

Na rodada 3c entraram as famílias de monitor (`monitor_27_curved`, `monitor_ultrawide_flat`, `monitor_ultrawide_curved` e `monitor_superwide_curved`, do mesmo script parametrizado `tools/blender/monitor_27_flat.py`, conferidos juntos pelo `monitor_set.py`) e os gabinetes por tipo (`case_mid_mesh`, `case_mid_glass`, `case_panoramic`, `case_compact`, `case_mini` e `case_full`, do script `tools/blender/pc_case_mid.py` com `--kind`, conferidos nas cinco mesas pelo `case_set.py`). São genéricos, sem marca, e seguem as seções "Rodada 3c" do `STYLE_KIT.md`.

## Modelos de um clique

O botão "Começar de um modelo" do editor aplica uma cena pronta. Há seis (Aconchegante, Gamer vermelho, Minimalista branco, Neon, Roxo sonhador e Streamer).

- Cada modelo é um arquivo `data/presets/<id>.json`. O formato é o `PresetSchema`, em `src/lib/presets/schema.ts`: `id`, `nome`, `descricao`, `luz` (`dia` ou `noite`), `cena` (a cena na versão atual) e `pecas`.
- `pecas` descreve cada peça escolhida da cena (categoria, `modelo_3d_id`, specs que contam e cor), sem faltar nem sobrar nenhuma. É o que permite achar a peça equivalente: se o id sair do catálogo, `findEquivalent` (`src/lib/presets/equivalent.ts`) escolhe, de forma determinística, a peça de mesma categoria e modelo 3D com as specs mais próximas; sem equivalente, a peça sai e o resto da cena fica.
- Para criar um novo: copie um arquivo de `data/presets/`, importe-o em `src/lib/presets/presets.ts` (na ordem da lista), troque `id`, `nome` (sem marca), `descricao`, a cena e as `pecas`, e rode `npx vitest run src/lib/presets/presets.test.ts`.
- O teste confere que são seis, com ids e nomes únicos e sem marca; que toda peça existe no catálogo e bate com a descrição; que o modelo "abre e cabe" (monitores na mesa, retrato só onde pode, apoio de pulso e gabinete sem recusa); e que a cena fica abaixo do orçamento de triângulos.
- O código fica em `src/lib/presets`: `presets.ts` lista os arquivos, `equivalent.ts` troca as peças que saíram do catálogo e `presets.server.ts` resolve os modelos com o catálogo no servidor.

## Cenas salvas e compatibilidade

Toda cena vinda de fora (link público, "Montar o meu", o que vai ser gravado) passa pelo `parseScene`, em `src/lib/scene/schema.ts`.

- A cena atual tem `versao: 3`: até dois monitores, cada um com `orientacao` (`paisagem` ou `retrato`) e `suporte` opcional (`pe` ou `braco`; sem o campo, pé), e até 16 extras, cada um com `superficie` opcional (`mesa`, `chao` ou `parede`; sem o campo, a da categoria). O editor ainda põe no máximo 3 extras, um por superfície (`SLOTS`); o limite do schema fica em `SCENE_SLOT_LIMITS`, em `src/lib/scene/slots.ts`.
- As versões antigas são migradas ao ler, em `src/lib/scene/migrate.ts`: a 1 (um item de monitor com `quantidade` 1 ou 2) vira 2 (`quantidade: 2` vira dois monitores iguais em paisagem) e a 2 vira 3 só trocando a versão. A migração v1→v2→v3 nunca grava `suporte`, `superficie` nem os campos novos da v3 (`ambiente`, `papel_de_parede`, `fitas`, `prateleira`, `decoracao`, `barra_luz`, `posicao` e `config.rgb` do PC, `gaveteiro`, `desenho` do tapete e `apoio_pulso`), todos opcionais: setups e links antigos abrem iguais, com pé, sem luz ambiente e sem os itens novos. Cada versão tem o próprio schema estrito (`SceneV1Schema`, `SceneV2Schema`, `SceneSchema`), e a v2 continua recusando os campos da v3.
- A cor da parede fica gravada em cada cena (`quarto.cor_parede`, obrigatória ao ler). Cenas novas abrem com a parede `#41485d`; as salvas, inclusive v1, abrem com a cor que guardaram.
- Ler não regrava: abrir um link ou copiar uma cena antiga não muda o arquivo. Salvar grava sempre a versão atual (3). No adaptador em arquivo, cada gravação reescreve o `setups.json` inteiro, então, depois de qualquer salvamento, os registros antigos que estavam lá também ficam na versão atual e abrem igual.
- Links antigos continuam abrindo, com as peças nos mesmos lugares. O `src/lib/scene/v1-compat.test.ts` compara a montagem de 165 cenas v1 com a que foi guardada antes do schema 2; o e2e abre a `/s/Vitrine001`, gravada na v1. Só mudam, de propósito, os pares de monitores de 49" (32:9), cuja tela entrava na parede da esquerda.
- Se o par de monitores não cabe lado a lado na mesa (link antigo ou mesa trocada), a cena mostra só o principal, o primeiro da lista, e a lista de peças mostra o outro com "(não coube na mesa)". A cena continua guardando os dois: numa mesa maior, o segundo volta.
- Os slugs novos usam o alfabeto `SLUG_ALPHABET` de `src/lib/setups/slug.ts`: base62 sem `0`, `O`, `I` e `l`, que se confundem. Os links aceitam qualquer slug base62 de 10 caracteres, então os antigos (como `Vitrine001`) continuam válidos.

Para criar uma versão 4:

1. Em `schema.ts`, guarde o schema atual como `SceneV3Schema`, só para leitura (como o `SceneV2Schema`), suba `SCENE_VERSION` para 4 e mude o `SceneSchema`.
2. Em `migrate.ts`, escreva a migração da v3 para a v4 e faça as anteriores passarem por ela.
3. No `parseScene`, leia a versão 3 pelo `SceneV3Schema` e migre, como já acontece com a 1 e a 2.
4. Antes de mudar a montagem, guarde as montagens das cenas antigas em `src/lib/scene/fixtures/` e compare num teste como o `v1-compat.test.ts`. Cubra a migração no `migrate.test.ts`.

## Como publicar

1. Defina no servidor `APP_URL` (a URL pública, com https) e `DATA_DIR` (uma pasta persistente dentro do projeto). A `APP_URL` precisa existir também na hora do `npm run build`, porque a base das imagens de prévia é lida quando o site é montado.
2. `npm ci && npm run build && npm start`. O build e o `limpar:expirados` usam dependências de desenvolvimento (`typescript`, `tsx`): não defina `NODE_ENV=production` antes do `npm ci`, ou use `npm ci --include=dev`. O build inclui o manifesto dos modelos e o catálogo (`outputFileTracingIncludes` em `next.config.ts`).
3. Agende `npm run limpar:expirados` uma vez por dia, por exemplo com cron: `0 4 * * * cd /caminho/do/setupscape && npm run limpar:expirados`.
4. Atrás de um proxy que muda o cabeçalho Host, configure `experimental.serverActions.allowedOrigins` no `next.config.ts`, ou o Next recusa os formulários (salvar, entrar, sair).
5. Pedir o link de login, entrar (o botão da confirmação do link) e "Guardar na minha conta" têm uma checagem a mais, em `src/lib/auth/request-origin.ts`. O `Origin` do pedido precisa ser igual ao host encaminhado (`x-forwarded-host`, ou `host` sem ele) ou à origem do `APP_URL`, e um pedido sem `Origin` é recusado, mesmo com um `Referer` do site. Por isso, um segundo domínio que só está no `allowedOrigins` passa pelo Next, mas essas ações o recusam: sirva o site pelo domínio do `APP_URL` ou faça o proxy encaminhar o host público em `x-forwarded-host`.
6. Com `NODE_ENV=production` e o `APP_URL` em https, os cookies de sessão, do pedido de login e de edição dos setups salvos sem conta ganham o prefixo `__Host-` (`__Host-setupscape_sessao`, `__Host-setupscape_pedido_login` e `__Host-setupscape_edicao_<slug>`). O navegador só aceita esses cookies com `Secure`, `Path=/` e sem `Domain`, gravados por uma página https, então um subdomínio ou uma página http não consegue plantar nem trocar a sessão ou o segredo de edição. Isso exige servir o site por https no host exato do `APP_URL` (o cookie não vale em subdomínios). Com o `APP_URL` em http (o build testado localmente) e no desenvolvimento, os nomes ficam sem o prefixo. O nome muda na primeira vez que esta versão sobe em produção com https (ou quando o `APP_URL` passa de http para https): todas as sessões abertas caem uma vez e cada pessoa entra de novo, e os setups salvos sem conta antes disso continuam abrindo até expirar, mas aquele navegador não consegue mais guardá-los na conta.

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

**Orçamento de luz.** Além da luz principal, a cena tem no máximo 4 luzes dinâmicas: o brilho das telas, do RGB e do LED (pontuais) e o spot da barra de luz, sempre montado, com intensidade zero quando a barra não está na cena. No "Ver por dentro", o mesmo spot vira o preenchimento do interior do PC pelo lado do vidro (a barra não aparece nesse modo), sem luz a mais; o modo também sobe o ambiente e os reflexos e, na Alta, leva a oclusão ambiente para a escala das peças. Só a luz principal faz sombra. O resto do brilho vem dos materiais `emissive_*`, do bloom e de decalques aditivos. O teste `src/components/scene/light-budget.test.ts` conta as luzes no código; o `src/lib/scene/light-bar.test.ts` cobre o teto de intensidade da barra, e o `src/lib/scene/lighting.test.ts`, o "Ver por dentro" sem lavar o RGB.

O que cada nível tira das novidades:

- **Baixa:** sem bloom, sem estrelas e sem decalques de brilho (só a tinta das luzes).
- **Média:** com bloom e decalques, sem estrelas (o projetor de estrelas só as desenha na Alta).
- **Alta:** tudo. As estrelas só aparecem à noite, com o projetor na cena, e redesenham a 12 quadros por segundo (`SceneStars.tsx`).
- Com `prefers-reduced-motion`, nada cintila: as estrelas ficam paradas.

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

**Seletor.** No editor, a seção QUALIDADE do painel da cena tem Auto, Alta, Média e Baixa, com o nível que o automático escolheu escrito embaixo. No `/s`, a engrenagem abaixo de Dia/Noite abre "Qualidade: Automática / Alta / Média / Baixa", e a opção Automática mostra o nível escolhido entre parênteses. A preferência fica no `localStorage` (`setupscape:qualidade-da-cena`).

**Queda para a Baixa.** Se o navegador não desenha em alvos de ponto flutuante, a cena cai para a Baixa ao criar o canvas. Se a cena lança um erro ao montar com efeitos ligados (WebGL ou criação do compositor), o `SceneErrorBoundary` cai para a Baixa e monta a cena de novo. Só se a cena falhar também na Baixa aparece o aviso. Um erro dentro do laço de desenho (`useFrame`, `composer.render`) não chega ao boundary, porque o R3F roda o laço fora do React. A queda vale até a pessoa escolher outro nível no seletor.

**Números medidos.** Medidos na rodada 3b com o modelo "Roxo sonhador" (dois monitores, prateleira com painel, fitas, barra de luz, quarto vestido e seis extras; cerca de 13 mil triângulos, perto do Streamer, o mais pesado dos seis com 13,6 mil) no editor, com 1280 × 800 px de canvas e densidade 1, durante a troca de vista. O navegador era o Chrome headless com SwiftShader, que desenha na CPU. Os números só servem para comparar os níveis entre si e não representam uma GPU real. O script fica em `RELATORIO_RODADA3B/perf.mjs` (local): ele conta as draw calls e os triângulos de cada quadro e espera a GPU lendo 1 pixel (`finish()` não espera no Chrome).

| Nível | Luz | Draw calls por quadro | Triângulos por quadro | Tempo de quadro (mediana, esperando a GPU) | Quadros por segundo com a cena parada |
| --- | --- | --- | --- | --- | --- |
| Alta | noite | 166 | 13.208 | 851 ms | 1,4 (estrelas) |
| Alta | dia | 164 | 13.208 | 817 ms | 0 |
| Média | noite | 134 | 13.116 | 322 ms | 0 |
| Média | dia | 134 | 13.116 | 339 ms | 0 |
| Baixa | noite | 110 | 13.079 | 129 ms | 0 |
| Baixa | dia | 110 | 13.079 | 127 ms | 0 |

Na Alta à noite, as estrelas pedem um quadro a cada 1/12 s, então a cena parada continua desenhando: no SwiftShader isso ocupa a CPU o tempo todo (1,4 quadros por segundo, limitado pelo custo do quadro); numa GPU real são 12 quadros por segundo. Por isso o automático nunca escolhe a Alta num renderer em software. Nos outros casos, a cena parada não desenha nada.

**Como medir num aparelho real.**

1. Abra `/s/<slug>` e escolha o nível na engrenagem.
2. No Chrome, abra DevTools > Performance e grave enquanto troca Frente/3/4 e Dia/Noite. O tempo de cada quadro aparece em "Frames".
3. Para contar as draw calls, use a extensão Spector.js e capture um quadro.
4. O `chrome://gpu` mostra qual renderer o automático viu.

## Testes

`npm test` roda os testes de unidade (Vitest, ambiente Node). Eles cobrem:

- o schema da cena e a migração da versão 1 (com as montagens guardadas em `src/lib/scene/fixtures/`);
- a montagem da cena a partir das peças e dos modelos, nas cinco mesas;
- a expiração dos links;
- a importação do catálogo, o formato dos teclados, o tipo das cadeiras, a classe dos monitores, o tipo dos gabinetes, o nome legível, os filtros e a busca por características e os grupos do catálogo;
- o login;
- salvar e compartilhar;
- o painel e a lista de peças;
- a interface: painéis e atalhos, abas da gaveta, linhas e seletor de peças, menu do card, diálogo de login e e-mail mascarado para leitor de tela;
- o card de imagem;
- a luz da cena, os níveis de qualidade e o tema do site.

Os testes de unidade nunca tocam a pasta `.data` real.

### Testes de ponta a ponta (Playwright)

Ficam em `e2e/` e rodam só no Chromium, em dois projetos: `desktop` (1280 × 800) e `celular` (390 × 844, com toque).

```bash
npx playwright install chromium   # uma vez, baixa o navegador
npm run seed:vitrines             # grava /s/Vitrine001 e /s/Vitrine002 no DATA_DIR, se faltarem
npm run test:e2e:prod             # a suíte inteira, contra o build de produção (a mais rápida)
npm run test:e2e                  # a suíte inteira, contra o next dev
npx playwright test e2e/login.spec.ts -g "no link do setup"   # um teste, contra o next dev
npx playwright test --project=desktop   # um projeto só
```

- Há duas formas de subir o servidor, com os mesmos testes:
  - `npm run test:e2e:prod` (`playwright.prod.config.ts`): roda o `next build` (uns 15 s, gravado em `.next` como o do `npm run build`) e sobe o `next start`, com `APP_URL` na porta dos testes e `DEV_MAIL_IN_PRODUCTION=1` para o login. É a mais rápida para a suíte inteira, porque o React e o Next de produção gastam menos CPU que os de desenvolvimento, e ainda confere o build. Use para fechar o trabalho.
  - `npm run test:e2e`: o `next dev`, que compila cada rota na primeira visita. Use para rodar um spec ou um teste enquanto mexe no código: não tem build, e um `npm run dev` já de pé na porta é aproveitado.
- A porta padrão é a 3210. Para outra: `E2E_PORT=3230 npm run test:e2e:prod`. Se a porta já tiver um servidor, ele é reaproveitado como está (e não é encerrado no fim); senão, o Playwright sobe um. Cuidado: um `next start` reaproveitado serve o build antigo, e um `next dev` reaproveitado faz o `test:e2e:prod` rodar contra o modo de desenvolvimento.
- Os testes rodam num worker para cada quatro núcleos lógicos (`workers: "25%"`). O WebGL é desenhado na CPU (SwiftShader), então a CPU é o limite: numa máquina de 8 núcleos (16 lógicos), 4 navegadores ao mesmo tempo é o ponto bom, e 6 já fica mais lento. Se outra suíte estiver rodando na mesma máquina, use `--workers=2`.
- Antes dos testes, o `e2e/global-setup.ts` roda o `seed:vitrines` (as cenas ficam em `e2e/vitrines.json`) e confere que o servidor abre as duas vitrines. Se não abrir, o servidor usa outro `DATA_DIR`: rode `npm run seed:vitrines` e reinicie o servidor.
- A checagem visual da cena (`e2e/regressao-visual.spec.ts`) compara o canvas da Vitrine002 com uma imagem de referência gerada no Windows, então só roda no `win32`. Depois de uma mudança visual intencional, ou numa plataforma nova: `npx playwright test e2e/regressao-visual.spec.ts --update-snapshots`.
- Em caso de falha, o trace e o print ficam em `test-results/` (abra o trace com `npx playwright show-trace <arquivo>`); com `CI`, o relatório HTML vai para `playwright-report/`. O trace traz as ações, o console, a rede e a tira de prints, mas não os snapshots do DOM, que custavam ~6% da suíte e não mostram o canvas da cena; o `error-context.md` da falha traz a árvore acessível da página.
- Ao contrário dos testes de unidade, o e2e grava na `.data` do `DATA_DIR`: setups sem conta (expiram em 7 dias, como qualquer outro), contas e sessões de teste com e-mails `e2e-…@example.test` e as linhas desses logins na `mail-outbox.jsonl`. Nenhum e-mail é enviado.

## Estrutura de pastas

| Pasta | Conteúdo |
| --- | --- |
| `src/app` | Rotas do Next.js (App Router): editor (`/`), link público (`/s/[slug]`, com a imagem de prévia), login (`/entrar` e `/entrar/confirmar`) e API do catálogo |
| `src/components/scene` | Cena 3D (React Three Fiber): quarto, mesa, peças e animações, marcadores, câmera, luzes e efeitos, e os botões de vista, Dia/Noite e qualidade da página pública |
| `src/components/panel` | Painéis do editor: lista de peças por grupo, seletor de peça em coluna, monitores, tapete, configuração do PC e o painel da cena (vista, luz, qualidade, mesa e quarto) |
| `src/components/shell` | Casca do editor: palco, painéis recolhíveis, gaveta do celular e controles do cabeçalho |
| `src/components/setup-page` | Casca da página pública `/s/[slug]` |
| `src/components/share` | Salvar, página pública, botões de copiar e o card de imagem |
| `src/components/parts` | Lista das peças escolhidas |
| `src/components/auth` | Conta no cabeçalho, diálogo de login, formulários de entrar e sair, e-mail mascarado |
| `src/components/ui` | Cabeçalho, wordmark, botões, pílulas segmentadas, rodapé com a atribuição, botão do tema e utilidades de interface |
| `src/lib/scene` | Schema Zod da cena e migração v1→v2→v3, mesas e encaixes, montagem da cena a partir das peças, luz e níveis de qualidade |
| `src/lib/presets` | Modelos de um clique: `PresetSchema`, leitura dos arquivos e peça equivalente |
| `src/lib/scene/fixtures` | Montagens de 165 cenas da versão 1, guardadas antes do schema 2 para o teste de compatibilidade |
| `src/lib/catalog` | Tipos, importação, formato do teclado, tipo da cadeira, classe do monitor, tipo do gabinete, auditoria e `CatalogRepository`; em `display/`, nome curto, nome legível sem código de fabricante e grupos do catálogo |
| `src/lib/setups` | `SetupRepository`, slugs, título, expiração, origem pública dos links e cookie de edição |
| `src/lib/auth` | Login por link mágico, sessões, e-mail mascarado e `MailSender` |
| `src/lib/models` | Leitura do manifesto e parâmetros 3D |
| `src/lib/panel`, `src/lib/parts`, `src/lib/share-card` | Regras puras do painel, da lista de peças e do card |
| `src/lib/theme` | Tema claro e escuro do site |
| `src/lib/ui` | Regras da interface: painéis e atalhos, insets do palco, tempos de movimento, medidas |
| `src/lib/server` | Fábricas dos adaptadores e limpeza dos expirados |
| `src/store` | Estado no navegador (Zustand): a cena e as preferências de luz e qualidade |
| `scripts` | Scripts de linha de comando (importação do catálogo, auditoria do catálogo, varreduras de teclados, cadeiras, monitores e gabinetes, limpeza, vitrines do e2e) |
| `e2e` | Testes de ponta a ponta (Playwright) e as vitrines que eles abrem |
| `data/presets` | Seis modelos de um clique em JSON, um arquivo por modelo |
| `data/catalog` | Catálogo de peças em JSON e, em `licenca/`, a cópia da licença da base |
| `public/models` | Modelos GLB e o manifesto |
| `tools/blender` | Scripts Python que geram os modelos |

## Bibliotecas de terceiros

As bibliotecas do site, da cena e dos testes de ponta a ponta, com a licença de cada uma (conferida no `package.json` de cada pacote):

| Biblioteca | Uso | Licença |
| --- | --- | --- |
| `next`, `react`, `react-dom` | Site | MIT |
| `zod`, `zustand` | Validação da cena e estado no navegador | MIT |
| `three`, `@react-three/fiber`, `@react-three/drei` | Cena 3D | MIT |
| `@react-three/postprocessing` | Efeitos (bloom, oclusão ambiente) | MIT |
| `postprocessing` | Base dos efeitos, exigida pelo pacote acima | Zlib |
| `n8ao` | Oclusão ambiente, dependência do pacote acima | ISC |
| `@playwright/test` | Testes de ponta a ponta | Apache-2.0 |

Zlib e ISC são licenças permissivas, como a MIT: permitem uso comercial e só pedem que o aviso de licença não seja removido do código.

As fontes Archivo e Martian Mono (licença SIL Open Font License 1.1) ficam em `src/app/fonts/`, com a licença de cada uma ao lado do arquivo. Os `.woff2` vieram dos pacotes `@fontsource-variable/archivo` e `@fontsource-variable/martian-mono` 5.3.0, sem dependência instalada; o site as carrega com `next/font/local`, sem CDN. A imagem de prévia dos links (`next/og`) não lê fontes variáveis: usa quatro instâncias estáticas `.ttf` da mesma Archivo, na mesma pasta, geradas pelo `tools/fonts/archivo-instancias.py` (origem e somas em `src/app/fonts/ORIGEM.md`).

## Dados de peças

Os dados de peças vêm da [buildcores-open-db](https://github.com/buildcores/buildcores-open-db), licença [ODC-By 1.0](https://opendatacommons.org/licenses/by/1-0/). A atribuição fica visível no rodapé do site. A base mudou de licença para conteúdo novo (CC BY-NC-SA 4.0) em outubro de 2026, por isso a importação está fixada no commit `2ec94628fa91bcd175742da900b89d56ddcb810d`, publicado sob ODC-By. Não atualize para commits mais novos sem rever a licença. Cópias do `LICENSE.txt` e do `README.md` da base nesse commit ficam em `data/catalog/licenca/`; o `ORIGEM.md` da mesma pasta traz os hashes, a data em que foram obtidas e o motivo da fixação.

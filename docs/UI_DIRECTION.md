# Direção visual da interface (rodada 2.5)

Este documento manda em toda tela do site. As tarefas de interface (T60 a T67) usam só os tokens daqui, que vivem em `src/app/globals.css`. Nenhuma cor, tamanho, raio, sombra ou duração solta nos módulos: se faltar um token, ele entra aqui e no `globals.css` antes.

## A ideia

O Setupscape é o lugar onde a pessoa monta a mesa dos sonhos e mostra para os outros. A interface é o **modo de montagem** desse quarto: a cena é o palco e ocupa a janela; os controles ficam nas bordas, compactos, como o painel de um software de periféricos.

O que torna a interface nossa, e não de um template:

1. **Luz por zona.** Cada grupo de peças tem uma cor, como um perfil de RGB. Quando a pessoa mexe no PC, a interface acende em azul; no monitor, em ciano; e assim por diante. A cor aparece no ponto de estado da linha, na tinta do item escolhido, no anel de foco, no botão principal e no filete de LED sob o wordmark. Sem grupo escolhido, a interface fica em branco e tinta (neutra).
2. **Largura da letra como hierarquia.** Uma família só (Archivo, variável em peso e largura). Expandida e pesada para a marca e os rótulos de seção; normal para ler; um pouco condensada para os nomes de peça, que são longos ("Corsair TC100 Relaxed") e moram em colunas estreitas. Números e medidas em monoespaçada (Martian Mono).
3. **Sem moldura.** Os painéis são colunas de vidro presas às bordas da janela, sem cartão, sem borda e sem sombra. A separação vem do vidro, do peso e do espaço, não de caixas.

A ousadia fica num lugar só: a luz por zona. Todo o resto é quieto.

## Paleta

Os neutros puxam para o índigo da parede padrão do quarto (`#2b2d42`), para a interface parecer parte do mesmo cômodo. Os dois temas têm a mesma personalidade: o escuro é o quarto à noite (vidro fumê, cores de LED claras); o claro é o quarto de dia (vidro leitoso, cores de LED profundas). O tema claro não é o escuro invertido: os acentos mudam de tom, o brilho do botão é menor e a vinheta do palco continua.

O que faz os dois serem o mesmo cômodo:

- **O vidro tem o tom do fundo.** No escuro, painéis, cabeçalho e rodapé são a mesma fumaça índigo. No claro também: o vidro é um leitoso lavanda (`rgb(238 238 246)`), perto do fundo e da faixa do palco, e não uma folha branca por cima da cena.
- **Profundidade pela luz, não por borda.** Em cada tema, quanto mais alto, mais claro: fundo, vidro e, por cima de tudo, a superfície elevada (popover, diálogo), a única quase branca no claro e a única com sombra.
- **Nada de preto puro no claro.** Hover, pressionado, linhas, sombra, véu e vinheta usam a tinta índigo (`rgb(28 30 64)` e `rgb(22 24 48)`), como o escuro usa o branco translúcido.

### Neutros

| Token | Escuro | Claro | Uso |
| --- | --- | --- | --- |
| `--color-bg` | `#14151f` | `#e2e2ec` | base da janela, atrás do palco e das telas sem cena |
| `--color-raised` | `#1e1f2d` | `#fbfbfe` | popover, diálogo, menu |
| `--color-glass-tint` | `rgb(21 22 34 / 0.9)` | `rgb(238 238 246 / 0.9)` | painéis sobre o palco (interno: os módulos usam `--color-glass`) |
| `--color-glass-strong-tint` | `rgb(21 22 34 / 0.96)` | `rgb(238 238 246 / 0.95)` | coluna do seletor de peças, gaveta do celular (interno: os módulos usam `--color-glass-strong`) |
| `--color-text` | `#f2f1f8` | `#161727` | texto (4,5:1 em toda camada: lisa, hover, pressionado e as tintas) |
| `--color-text-muted` | `#bdbcd0` | `#45465e` | texto secundário (4,5:1 só na superfície lisa, no hover e na tinta da seleção) |
| `--color-line` | `rgb(255 255 255 / 0.08)` | `rgb(28 30 64 / 0.1)` | divisória decorativa, rara |
| `--color-line-strong` | `#8e8da6` | `#666783` | contorno de campo e de controle que depende dele (3:1 na superfície lisa e no hover) |
| `--color-hover` | `rgb(255 255 255 / 0.06)` | `rgb(28 30 64 / 0.06)` | fundo no hover de item e botão fantasma |
| `--color-press` | `rgb(255 255 255 / 0.09)` | `rgb(28 30 64 / 0.1)` | fundo pressionado |
| `--color-scrim` | `rgb(8 8 14 / 0.62)` | `rgb(22 24 48 / 0.42)` | atrás do diálogo (cena escurecida) |
| `--color-vignette` | `rgb(8 8 14 / 0.6)` | `rgb(22 24 48 / 0.32)` | bordas do palco (pela `--stage-vignette`) |
| `--color-stage-fade` | `rgb(20 21 31 / 0.88)` | `rgb(226 226 236 / 0.88)` | faixa sob o texto direto sobre o palco (rodapé, título e aviso do /s) |
| `--color-error` | `#ff9a8f` | `#ad241c` | erro (texto, 4,5:1) |
| `--color-success` | `#7fd69b` | `#1e6a34` | confirmação |
| `--color-warning` | `#e0a64a` | `#8a5a00` | faixa e ícone de aviso |
| `--color-warning-bg` | `#2a2418` | `#f7efdc` | fundo de aviso |

- Os módulos usam o vidro por `--color-glass` e `--color-glass-strong`. Os `-tint` são internos: sem `backdrop-filter`, com transparência reduzida ou na qualidade Baixa, o vidro vira a superfície lisa (`--color-raised`) trocando só esses dois.
- O texto secundário só vai sobre superfície lisa (vidro, superfície elevada, fundo), hover e a tinta da seleção. Sobre o pressionado e sobre o botão secundário (tinta forte), só `--color-text`.
- **Fundo do palco**: a `--stage-vignette` (gradiente radial, transparente até 40% e `--color-vignette` nos cantos) escurece as bordas do espaço livre, como um holofote na mesa. Fica por cima do canvas e por baixo dos marcadores e dos controles da cena, entre os painéis (nunca os escurece) e do topo da janela até a gaveta; acompanha os painéis no passo deles. A mesma vinheta fica atrás do carregamento e do /entrar. Só CSS: fica fora da captura do card. No alto contraste do sistema, some.
- Texto direto sobre o palco (rodapé da atribuição, título e aviso do /s) só sobre vidro ou sobre uma faixa de `--color-stage-fade`, por exemplo um gradiente dele para o transparente, com o texto na parte opaca. Ela passa 4,5:1 sobre o branco, o preto, a parede padrão e o chão do quarto.

### Luz por zona (acento)

| Zona (`data-accent`) | Grupo | Escuro | Claro |
| --- | --- | --- | --- |
| `neutro` | nada escolhido | `#f1f0f7` | `#191a26` |
| `pc` | PC e peças internas | `#8c9dff` | `#2f42c8` |
| `monitor` | monitores | `#4fd3e6` | `#085e6c` |
| `perifericos` | teclado, mouse, tapete | `#ff85dc` | `#9a1f7b` |
| `cadeira` | cadeira | `#ffb648` | `#854c00` |
| `extras` | luminária, planta, pôster | `#6fdc9c` | `#166640` |
| `ambiente` | mesa e quarto (painel da cena) | `#c4a6ff` | `#5e3cc2` |

- Cada zona tem a cor em `--color-zone-<zona>` (por exemplo `--color-zone-pc`), nos dois temas.
- Texto sobre o acento (`--color-on-accent`): `#14151f` no escuro (de 7,2:1 a 16:1), `#ffffff` no claro (de 6,9:1 a 17,2:1).
- Cada acento passa 4,5:1 como texto em todas as superfícies do seu tema (vidro e vidro forte sobre branco, sobre preto e sobre o fundo, fundo e superfície elevada) e 3:1 como indicador sobre as próprias tintas. O teste `src/lib/theme/theme-tokens.test.ts` confere todos os pares.
- O acento do momento é `--accent`, registrado com `@property` (sintaxe `<color>`) para poder transicionar. O elemento que define a zona põe `data-accent="<zona>"`; dali para dentro, `--accent` vale a cor da zona. Derivados: `--accent-tint` (fundo do item escolhido, `--tint-amount` do acento: 14% no escuro, 12% no claro), `--accent-tint-strong` (botão secundário, `--tint-amount-strong`: 20% no escuro, 18% no claro) e `--accent-glow` (55%, brilho do botão principal e do LED do wordmark).
- Toda variável que usa o acento ou um derivado é declarada no bloco `:root, [data-accent]` do `globals.css`: declarada em outra regra, ela seria resolvida uma vez e ficaria com o neutro dentro das zonas.
- O ponto de estado de cada linha do painel de peças usa sempre a cor da própria zona, mesmo sem seleção: a pessoa aprende o mapa de cores olhando a lista.
- Erro nunca usa acento: vermelho é só erro, por isso nenhuma zona é vermelha.

#### Quem acende e quando apaga

- A casca do editor (o elemento que envolve cabeçalho, popover de salvar, painéis, gaveta e rodapé) põe a zona ativa em `data-accent`. A regra está em `src/store/accent-zone.ts`, e a lista de zonas de lá é a mesma que o teste dos tokens confere.
- A zona é a do grupo aberto no painel de peças, aberto pela linha da lista ou por um marcador da cena. Quando a pessoa mexe no painel da cena (foco ou toque nele, ou a aba "Cena" da gaveta) e ele está à mostra, a zona vira `ambiente`. Sem nada disso, `neutro`.
- Volta ao `neutro` ao fechar o grupo ("Fechar grupo" ou de novo a linha aberta), ao sair do painel da cena sem grupo aberto (foco ou toque no painel de peças, um marcador, a aba "Peças") e ao esconder o painel da cena sem grupo aberto. Mostrar o painel da cena de novo devolve o `ambiente` a quem estava nele. A zona nunca muda sozinha, por tempo; o cabeçalho (tema, conta, salvar) não muda a zona.
- A troca anima o `--accent` na casca em `--dur-accent` com `--ease-standard`, e tudo o que usa o acento (botão principal, LED do wordmark, tintas, foco) vai junto. Com menos movimento, `--dur-accent` é zero; na qualidade Baixa, a casca ganha `data-movimento="direto"` e os tokens de movimento vão a zero no `<html>` (veja "Movimento"): a troca também é direta.
- Cada linha do painel de peças mora na zona do próprio grupo (`data-accent` na linha): o ponto, a tinta da linha aberta e o anel de foco são da cor dela, seja qual for a zona da casca. A linha aberta tem `aria-pressed="true"`, `--accent-tint` e o ponto cheio. O rótulo "Cena" do painel da direita tem o ponto da zona `ambiente`, cheio quando a casca acende nela.

## Tipografia

Fontes locais em `src/app/fonts/` (woff2, subconjunto latino, licença OFL 1.1 ao lado), carregadas com `next/font/local`. Nada de CDN.

- **Archivo** (variável: peso 100 a 900, largura 62% a 125%). `--font-sans`.
- **Martian Mono** (variável: peso 100 a 800, largura 75% a 112,5%). `--font-mono`. Só para números e medidas: polegadas, centímetros, GB, contagens ("2/4"), atalhos de teclado. Nunca para rótulos de texto.

Larguras (`font-stretch`):

| Token | Valor | Uso |
| --- | --- | --- |
| `--stretch-expanded` | `125%` | wordmark, título grande do /s |
| `--stretch-wide` | `112%` | rótulos de seção em caixa alta |
| `--stretch-normal` | `100%` | texto corrido, botões |
| `--stretch-condensed` | `88%` | nome de peça nas listas e no seletor |

Escala (razão de ~1,25, base de interface de 14 px):

| Token | Tamanho | Peso | Uso |
| --- | --- | --- | --- |
| `--text-label` | 11 px (`0.6875rem`) | 650, caixa alta, espaçamento `--label-tracking` (0.14em) | rótulo de seção: PEÇAS, CENA, VISTA, LUZ |
| `--text-meta` | 12 px (`0.75rem`) | 400 | segunda linha, medidas em mono, rodapé |
| `--text-ui` | 14 px (`0.875rem`) | 450 a 550 | linhas do painel, botões, campos |
| `--text-body` | 16 px (`1rem`) | 400 | texto de diálogo e de página sem cena |
| `--text-lead` | 20 px (`1.25rem`) | 700 | título de diálogo, nome da peça no detalhe |
| `--text-title` | 32 px (`2rem`) | 800 | título do /s no celular |
| `--text-display` | `clamp(2.5rem, 4vw, 3.5rem)` | 850, largura expandida | título do /s no palco |

Entrelinhas: `--leading-tight` 1.1 (títulos), `--leading-ui` 1.35 (painéis), `--leading-body` 1.5 (texto corrido). Linhas de texto corrido com no máximo 60 caracteres.

Caixa alta com espaçamento existe só no rótulo de seção. Nada de caixa alta em botão, título ou etiqueta.

### Wordmark

"setupscape" em minúsculas, Archivo peso 900, largura 125%, inclinado (`skewX` de `--wordmark-skew`, -9deg, não itálico sintético), tamanho `--wordmark-size` (19 px) no cabeçalho e `--wordmark-size-mobile` (16 px) no do celular. Logo abaixo, um filete de `--led-height` (2 px) por 40% da largura, à esquerda, na cor `--accent` com o brilho `--glow-led` (feito do `--accent-glow`): é a fita de LED sob a mesa. Sem ícone ao lado.

Enquanto a cena carrega, o palco mostra o wordmark em `--wordmark-size-stage` (28 px) no meio do espaço livre, sobre a vinheta, com o filete pulsando entre `--pulse-opacity` (apagado, sem brilho) e aceso, em `--dur-pulse` para cada lado. Um status "Carregando a cena" (uma vez) diz o mesmo ao leitor de tela. A cena monta quando a interface está medida no modo de tela certo (o primeiro quadro já sai no enquadramento final, também no celular) e fica escondida até o primeiro quadro sem nenhum modelo baixando nem peça esperando o catálogo; então acende por cima do carregamento em `--dur-base`. A espera tem limite: 12 s depois de o palco abrir, a cena monta (se a medida não chegou) e aparece com o que tiver.

## Espaço

| Token | Valor |
| --- | --- |
| `--space-2xs` | 2 px |
| `--space-xs` | 4 px |
| `--space-s` | 8 px |
| `--space-m` | 12 px |
| `--space-l` | 16 px |
| `--space-xl` | 24 px |
| `--space-2xl` | 32 px |
| `--space-3xl` | 48 px |

Ritmo, para nada ficar com o mesmo espaço em tudo: dentro de uma linha, `s`; entre linhas de uma lista, `2xs` (as linhas já têm altura própria); entre o rótulo e o conteúdo da seção, `s`; entre seções, `xl`; margem do painel, `l` nas laterais e `xl` no topo.

## Raios, linhas e sombras

- `--radius-pill` (999 px): pílulas e controles segmentados.
- `--radius-control` (8 px): botões, campos, itens de lista.
- `--radius-segment` (6 px): opção dentro de um trilho segmentado de raio `--radius-control` (as abas do seletor, as pílulas de formato e de mesa).
- `--radius-pop` (12 px): popover e menu.
- `--radius-dialog` (18 px): diálogo e gaveta (só nos cantos de cima).
- Painéis presos à borda não têm raio nem borda.
- Sombras quase não existem. Só o que flutua acima de tudo tem sombra: `--shadow-pop` (popover, menu, diálogo). O botão principal tem brilho, não sombra: o brilho (`--glow-primary-shape` com o acento) mora no `Button.module.css`: em repouso, maior no hover e menor no pressionado.
- Divisória (`--color-line`) só entre a lista de peças e o detalhe da peça, e entre seções do diálogo. Nunca em volta.

## Movimento

| Token | Valor | Uso |
| --- | --- | --- |
| `--dur-fast` | 140 ms | hover, foco, pressionado |
| `--dur-base` | 220 ms | abrir seletor, trocar conteúdo do painel |
| `--dur-panel` | 320 ms | painéis entrando e saindo, gaveta, recentralizar a cena |
| `--dur-accent` | 450 ms | troca da cor de destaque |
| `--dur-pulse` | 1100 ms | meia volta do pulso do filete enquanto a cena carrega |
| `--ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | cor e opacidade |
| `--ease-out` | `cubic-bezier(0.16, 1, 0.3, 1)` | o que chega (painel abrindo) |
| `--ease-in` | `cubic-bezier(0.4, 0, 1, 1)` | o que sai (painel fechando) |
| `--shift` | 8 px | deslocamento de quem entra |

Com `prefers-reduced-motion: reduce` e na qualidade Baixa, todas as durações vão a 0 (o `--dur-pulse` também) e `--shift` a 0: troca direta, sem animação, e o filete do carregamento fica parado, aceso. Na Baixa, quem zera é a casca (editor e /s), no `<html>`, pelo mesmo caminho que tira o vidro (`disableMotion`, ao lado do `disableGlass`), logo depois da hidratação. O movimento responde a uma ação; o único movimento sem ação é o pulso do wordmark enquanto a cena carrega.

- Painéis e gaveta entram com `--ease-out` e saem com `--ease-in`, em `--dur-panel`, com a câmera recentrando no mesmo passo. O seletor de peça entra subindo `--shift` em `--dur-base`; ao fechar, a coluna apaga em `--dur-base` (no computador).
- Hover só com ponteiro de verdade (`@media (hover: hover)`): no toque, ele ficaria preso. O pressionado vale nos dois e é a resposta do toque.

## Camadas

`--z-stage` 0, `--z-markers` 10, `--z-panels` 20, `--z-header` 30, `--z-popover` 40, `--z-drawer` 50, `--z-dialog` 60, `--z-toast` 70.

## Tamanhos

| Token | Valor |
| --- | --- |
| `--header-height` | 52 px (44 px no celular) |
| `--panel-left-width` | 300 px (340 px a partir de 1600 px) |
| `--panel-right-width` | 268 px (300 px a partir de 1600 px) |
| `--picker-width` | 340 px |
| `--control-height` | 36 px |
| `--control-height-s` | 28 px (pílulas) |
| `--row-height` | 52 px (linha de peça com duas linhas) |
| `--hit-min` | 44 px (área de toque mínima no celular) |
| `--drawer-peek` | 88 px (gaveta recolhida: alça e abas) |
| `--drawer-open` | 55dvh (gaveta aberta) |
| `--handle-width`, `--handle-height` | 36 px × 4 px (alça da gaveta) |
| `--dialog-width` | 400 px (largura máxima do diálogo) |
| `--popover-width` | 320 px (largura do popover e do menu presos a um botão; no celular, a janela menos `--space-s` de cada lado) |
| `--wordmark-size` | 19 px (`--wordmark-size-mobile`, 16 px, no celular) |
| `--wordmark-size-stage` | 28 px (wordmark do carregamento) |
| `--led-height` | 2 px (filete de LED) |
| `--panel-top` | `--header-height` menos `--space-s`: onde painéis e faixas do palco começam, sob o fim transparente da faixa do cabeçalho |
| `--disabled-opacity` | 0.45 |
| `--dot-size` | 8 px (ponto de estado na cor da zona) |
| `--dot-ring` | 1,5 px (anel do ponto vazio) |
| `--dot-warning` | 12 px (triângulo âmbar de aviso, no lugar do ponto e nos avisos do detalhe) |

## Pontos de quebra

Variáveis CSS não funcionam em media queries, então os valores ficam aqui e em `src/lib/ui/breakpoints.ts`, com a sintaxe de faixa:

- **Gaveta** (`width < 900px`): celular e tablet em pé. Painéis viram gaveta inferior.
- **Mesa** (`width >= 900px`): os dois painéis nas laterais, sobre o palco.
- **Largo** (`width >= 1600px`): painéis um pouco mais largos.

## Anatomia

### Editor (900 px ou mais)

```
┌───────────────────────────────────────────────────────────────────────┐
│ ≡  setupscape         (Frente|3/4) (Dia|Noite)  ◐  Entrar  [Salvar e compartilhar] │ cabeçalho fino
│    ‾‾‾‾ (LED na cor da zona)                                         │
├────────────────┬────────────────────────────────────────┬─────────────┤
│ PEÇAS          │                                        │ CENA        │
│ ● PC           │                                        │ VISTA       │
│   Lian Li O11  │                                        │ (Frente|3/4)│
│ ● Monitor  2×  │          palco: a cena 3D,             │ LUZ         │
│   LG 27GP850   │     centrada no espaço livre           │ (Dia|Noite) │
│ ○ Teclado e…   │                                        │ QUALIDADE   │
│ ○ Cadeira      │                                        │ MESA        │
│ ○ Extras       │                                        │ QUARTO      │
│ ────────────── │                                        │             │
│ detalhe da peça│                                        │             │
│ cor, formato,  │                                        │             │
│ trocar, remover│                                        │             │
└────────────────┴────────────────────────────────────────┴─────────────┘
                 Dados de peças: buildcores-open-db, ODC-By 1.0   (rodapé, uma linha)
```

- O palco ocupa a janela inteira (o canvas não muda de tamanho ao abrir ou esconder painéis). Com os painéis abertos, a câmera ganha um deslocamento de visão para o setup ficar centrado no espaço livre entre eles; ao esconder, volta ao centro em `--dur-panel`.
- **Cabeçalho**: 52 px, sem fundo próprio; uma faixa de gradiente (`--color-stage-fade` para transparente) garante a leitura sobre o palco. À esquerda, o botão de menu (mostra e esconde os dois painéis; atalho `\`, também no tooltip) e o wordmark. À direita: controles mínimos de vista e luz (só quando os painéis estão escondidos), tema, Entrar ou a conta, e o botão principal "Salvar e compartilhar", que abre um popover com o título opcional e a confirmação.
- **Painel esquerdo, PEÇAS**: lista dos grupos (PC, Monitor, Teclado e mouse, Cadeira, Extras). Cada linha: ponto de estado na cor da zona (vazio = anel; escolhido = cheio; aviso = triângulo âmbar), rótulo, e embaixo o nome curto da peça em largura condensada; medidas e contagens em mono, alinhadas à direita. A linha escolhida ganha a tinta do acento. Abaixo da lista, depois da única divisória, o detalhe da peça: cor, formato do teclado, orientação do monitor, trocar, remover e avisos.
- **Seletor de peça**: coluna de vidro forte que abre ao lado do painel esquerdo (não é modal), com busca no topo, grupos de variantes, e navegação por setas. Esc fecha e devolve o foco à linha.
- **Painel direito, CENA**: seções VISTA, LUZ, QUALIDADE, MESA e QUARTO, cada uma com rótulo e o controle logo abaixo. Ao mexer em MESA ou QUARTO, a zona vira `ambiente`.
- **Rodapé**: uma linha em `--text-meta`, centrada na base do palco, sobre uma faixa de `--color-stage-fade`, com a atribuição da buildcores-open-db. Sempre visível.

### Celular (abaixo de 900 px)

```
┌──────────────────────────┐
│ ≡ setupscape    ◐  Salvar │ 44 px
│                          │
│        palco (cena)      │ ~45% da altura com a gaveta aberta
│                          │
├────────── ▬▬ ────────────┤ alça
│  Peças  │  Cena          │ abas da gaveta
│ ● PC        Lian Li O11  │
│ ○ Monitor                │
│ …                        │
└──────────────────────────┘
```

- A gaveta tem dois estados: recolhida (só a alça e as abas, `--drawer-peek`) e aberta (`--drawer-open`, 55% da altura). A alça é um botão com nome acessível ("Abrir painel" / "Recolher painel"); arrastar é um extra, nunca o único jeito. A cena fica sempre visível acima e se recentraliza no espaço livre.
- Áreas de toque de no mínimo `--hit-min`.

### Página do setup (`/s/[slug]`)

Palco inteiro. Título grande no canto superior esquerdo, em `--text-display` e largura expandida ("Setup compartilhado" quando não há título); painel esquerdo "Peças do setup" recolhível (nome curto, medida em mono, nome completo no `title` e no detalhe); à direita, ações compactas: "Montar o meu" (principal), "Copiar link" e o menu "Baixar card" (story e feed). O aviso de expiração é uma linha discreta no topo do palco, sem cartão. Título e aviso ficam sobre uma faixa de `--color-stage-fade`.

### Login

Diálogo sobre a cena escurecida (`--color-scrim`), em `--color-raised`, raio `--radius-dialog`, largura até `--dialog-width` (400 px), alinhado à esquerda. Título curto, uma frase, campo e botão principal. A rota `/entrar` mostra o mesmo diálogo sobre o fundo da janela com a vinheta, nunca um cartão centrado de borda fina.

## Componentes

Todos com foco visível: anel de 2 px em `--accent`, afastado 2 px (`--focus-ring`). Desabilitado: opacidade `--disabled-opacity` (0,45), sem brilho, `cursor: not-allowed`, e o motivo dito em texto perto quando houver.

O texto secundário (`--color-text-muted`) só vai sobre superfície lisa (vidro, superfície elevada, fundo), hover e a tinta da seleção. No pressionado e no botão secundário (tinta forte), todo texto é `--color-text`.

| Componente | Repouso | Hover | Pressionado | Escolhido / ativo |
| --- | --- | --- | --- | --- |
| **Botão principal** | fundo `--accent`, texto `--color-on-accent`, peso 650, brilho do acento | brilho um pouco maior | desce 1 px, brilho menor | — |
| **Botão secundário** | fundo `--accent-tint-strong`, texto `--color-text` | `--color-hover` por cima | `--color-press` por cima | — |
| **Botão fantasma** | transparente, texto `--color-text-muted` | `--color-hover`, texto `--color-text` | `--color-press`, texto `--color-text` | — |
| **Pílula (segmentada)** | trilho `--color-hover`, opções em `--text-ui`, altura `--control-height-s` | `--color-press` na opção | — | opção em `--color-raised` com texto `--accent`, peso 650 |
| **Item de lista** | transparente, altura `--row-height`, raio `--radius-control` | `--color-hover` | `--color-press` | `--accent-tint` e ponto cheio na cor da zona |
| **Rótulo de seção** | `--text-label`, `--color-text-muted`, largura `--stretch-wide` | — | — | — |
| **Campo** | fundo `--color-hover`, contorno de 1 px `--color-line-strong`, altura `--control-height` | contorno `--color-text-muted` | — | foco: contorno `--accent` e `--focus-ring` |
| **Popover e menu** | `--color-raised`, `--radius-pop`, `--shadow-pop`, entra com `--shift` em `--dur-base` | — | — | — |
| **Gaveta** | `--color-glass-strong`, raio `--radius-dialog` em cima, alça de `--handle-width` × `--handle-height` (36 × 4 px) em `--color-line-strong` | — | — | aberta: sobe em `--dur-panel` com `--ease-out` |
| **Diálogo** | `--color-raised`, `--radius-dialog`, `--shadow-pop`, sobre `--color-scrim` | — | — | — |

## Texto

- Frases curtas, em "você", verbos no imperativo nos botões: "Salvar e compartilhar", "Copiar link", "Montar o meu", "Entrar", "Trocar peça", "Remover".
- A mesma ação tem o mesmo nome do começo ao fim: o botão "Copiar link" vira "Link copiado".
- Erro diz o que houve e o que fazer, sem pedir desculpa.
- Vazio convida a agir: "Nenhuma peça ainda. Escolha um grupo para começar."
- Nada de seta no fim do botão, nada de texto unido por ponto do meio, nada de travessão em rótulo. A única exceção é a linha de características de uma peça (`27" · Full HD · 165 Hz · IPS`, rodada 3c): ali o ponto do meio separa medidas, é só visual (`aria-hidden`) e o leitor de tela lê os itens separados.

## O que não fazer

- Cartão centralizado de borda fina em fundo vazio.
- Botão lavanda, ou um acento só para o site todo.
- A mesma borda, sombra, raio e espaço em todos os elementos.
- Caixa em volta de cada grupo de controles.
- Rótulo e ícone repetindo a mesma informação.
- Cor, tamanho ou duração escritos à mão num módulo.

## Do token antigo para o novo

Os tokens da rodada 2 continuam no `globals.css` como apelidos dos novos só onde uma tela ainda não refeita usa (marcadores, 404; a vista e a luz ficam no cabeçalho da /s e a qualidade no painel que se esconde). A T67 apagou os que ninguém usava mais: `--font-size-*`, `--color-hover-tint`, `--color-swatch-outline`, `--control-height-compact`, `--motion-shift`, `--motion-ease-out` e `--color-accent-hover` (os usos foram trocados pelos tokens novos).

| Antigo | Novo |
| --- | --- |
| `--color-surface` | `--color-raised` |
| `--color-border` | `--color-line` |
| `--color-border-strong` | `--color-line-strong` (o `--color-swatch-outline` saiu) |
| `--color-accent` | `--accent` |
| `--color-accent-hover` | saiu: o botão principal ganha brilho no hover (brilho maior, no `Button.module.css`) |
| `--color-hover-tint` | saiu: `--color-hover` |
| `--color-overlay` | `--color-glass` |
| `--color-overlay-border` | `--color-line` |
| `--color-bg-glow` | sem equivalente: brilho do fundo das telas atuais, por tema (luz índigo de LED nos dois) |
| `--shadow-overlay` | sem equivalente: valor por tema, com a tinta índigo no claro (o novo só tem `--shadow-pop`) |
| `--font-size-*` | saíram: `-xs` virou `--text-meta`, `-small` virou `--text-ui` e `-title` (404) virou `--text-lead` |
| `--space-1` a `--space-5` | `--space-xs`, `--space-s`, `--space-l`, `--space-xl`; `--space-5` mantém 2.5rem (o `--space-3xl` é 3rem); o `--space-1` saiu, ninguém usava |
| `--gutter` | `--space-l` |
| `--radius`, `--radius-small` | `--radius-pop`, `--radius-control` |
| `--control-height` | mesmo nome, agora 36 px (era 40 px) |
| `--control-height-compact` | saiu: `--control-height-s` (as pílulas de vista e luz do /s ficaram com 28 px) |
| `--button-padding`, `--button-padding-compact` | `--space-s` e `--space-xl`; `--space-xs` e 0.875rem |
| `--motion-*` | `--motion-ease` aponta para `--ease-standard`; `--motion-fast` e `--motion-base` mantêm 120 ms e 180 ms (e vão a zero com menos movimento e na Baixa); `--motion-shift` e `--motion-ease-out` saíram |

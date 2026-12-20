# Direção visual da interface

Este documento manda em toda tela do site. As telas usam só os tokens daqui, que vivem em `src/app/globals.css`. Nenhuma cor, tamanho, raio, sombra ou duração solta nos módulos: se faltar um token, ele entra aqui e no `globals.css` antes.

## A ideia

O Setupscape é o lugar onde a pessoa monta a mesa dos sonhos e mostra para os outros. A interface é o **modo de montagem** desse quarto: a cena é o palco e ocupa a janela; os controles ficam nas bordas, compactos, como o painel de um software de periféricos.

O que torna a interface nossa, e não de um template:

1. **Luz por zona.** Cada grupo de peças tem uma cor, como um perfil de RGB. Quando a pessoa mexe no PC, a interface acende em azul; no monitor, em ciano; e assim por diante. A cor aparece no anel do item escolhido, na tinta do grupo aberto na doca, no anel de foco, no filete do cartão do grupo e no filete de LED sob o wordmark; na lista de peças do /s, cada grupo tem um ponto na cor dele. O botão principal fica de fora: é sempre o ciano da marca. Sem grupo escolhido, a interface fica em branco e tinta (neutra).
2. **Largura da letra como hierarquia.** Uma família só (Archivo, variável em peso e largura). Expandida e pesada para a marca; larga para os rótulos de seção e os títulos; normal para ler; um pouco condensada para os nomes de peça, que são longos ("Gabinete torre média preto com frente de vidro") e moram em colunas estreitas. Números e medidas em monoespaçada (Martian Mono).
3. **Pouca moldura.** O que fica sobre o palco é vidro: o cartão do grupo, a doca e a barra da câmera flutuam, com raio e sombra; o painel de peças do /s é uma coluna presa à borda, sem borda nem sombra. Dentro deles, a separação vem do vidro, do peso e do espaço, não de caixas.

A ousadia fica num lugar só: a luz por zona. Todo o resto é quieto.

## Paleta

Os neutros puxam para o azul-ardósia da parede padrão do quarto (`#41485d`, a "Ardósia" de `NEW_SCENE_WALL_COLOR`), para a interface parecer parte do mesmo cômodo. Os dois temas têm a mesma personalidade: o escuro é o quarto à noite (vidro fumê, cores de LED claras); o claro é o quarto de dia (vidro leitoso, cores de LED profundas). O tema claro não é o escuro invertido: os acentos mudam de tom, o brilho do botão é menor e a vinheta do palco continua.

O que faz os dois serem o mesmo cômodo:

- **O vidro tem o tom do fundo.** No escuro, o cartão, a doca, a barra da câmera, o cabeçalho do editor e o painel do /s são a mesma fumaça índigo. No claro também: o vidro é um leitoso lavanda (`rgb(238 238 246)`), perto do fundo e da faixa do palco, e não uma folha branca por cima da cena.
- **Profundidade pela luz, não por borda.** Em cada tema, quanto mais alto, mais claro: fundo, vidro e, por cima de tudo, a superfície elevada (popover, menu, diálogo), a única quase branca no claro. Sombra só no que flutua (veja "Raios, linhas e sombras").
- **Nada de preto puro no claro.** Hover, pressionado, linhas, sombra, véu e vinheta usam a tinta índigo (`rgb(28 30 64)` e `rgb(22 24 48)`), como o escuro usa o branco translúcido.

### Neutros

| Token | Escuro | Claro | Uso |
| --- | --- | --- | --- |
| `--color-bg` | `#14151f` | `#e2e2ec` | base da janela, atrás do palco e das telas sem cena |
| `--color-raised` | `#1e1f2d` | `#fbfbfe` | popover, diálogo, menu |
| `--color-glass-tint` | `rgb(21 22 34 / 0.9)` | `rgb(238 238 246 / 0.9)` | painéis sobre o palco (interno: os módulos usam `--color-glass`) |
| `--color-glass-strong-tint` | `rgb(21 22 34 / 0.96)` | `rgb(238 238 246 / 0.95)` | cartão do grupo, gaveta do /s no celular (interno: os módulos usam `--color-glass-strong`) |
| `--color-text` | `#f2f1f8` | `#161727` | texto (4,5:1 em toda camada: lisa, hover, pressionado e as tintas) |
| `--color-text-muted` | `#bdbcd0` | `#45465e` | texto secundário (4,5:1 só na superfície lisa, no hover e na tinta da seleção) |
| `--color-line` | `rgb(255 255 255 / 0.08)` | `rgb(28 30 64 / 0.1)` | divisória decorativa, rara |
| `--color-line-strong` | `#8e8da6` | `#666783` | contorno de campo e de controle que depende dele (3:1 na superfície lisa e no hover) |
| `--color-hover` | `rgb(255 255 255 / 0.06)` | `rgb(28 30 64 / 0.06)` | fundo no hover de item e botão fantasma |
| `--color-press` | `rgb(255 255 255 / 0.09)` | `rgb(28 30 64 / 0.1)` | fundo pressionado |
| `--color-scrim` | `rgb(8 8 14 / 0.62)` | `rgb(22 24 48 / 0.42)` | atrás do diálogo (cena escurecida) |
| `--color-vignette` | `rgb(8 8 14 / 0.6)` | `rgb(22 24 48 / 0.32)` | bordas do palco (pela `--stage-vignette`) |
| `--color-stage-fade` | `rgb(20 21 31 / 0.88)` | `rgb(226 226 236 / 0.88)` | faixa sob o texto direto sobre o palco (cabeçalho e título do /s, aviso da cópia no editor) |
| `--color-error` | `#ff9a8f` | `#ad241c` | erro (texto, 4,5:1) |
| `--color-warning` | `#e0a64a` | `#8a5a00` | faixa e ícone de aviso (sem uso nos módulos) |
| `--color-warning-bg` | `#2a2418` | `#f7efdc` | fundo de aviso (sem uso nos módulos) |

- Os módulos usam o vidro por `--color-glass` e `--color-glass-strong`. Os `-tint` são internos: sem `backdrop-filter`, com transparência reduzida ou na qualidade Baixa, o vidro vira a superfície lisa (`--color-raised`) trocando só esses dois.
- O texto secundário só vai sobre superfície lisa (vidro, superfície elevada, fundo), hover e a tinta da seleção. Sobre o pressionado e sobre o botão secundário (tinta forte), só `--color-text`.
- **Fundo do palco**: a `--stage-vignette` (gradiente radial, transparente até 40% e `--color-vignette` nos cantos) escurece as bordas, como um holofote na mesa. No palco com a interface por cima (editor e /s), a vinheta cobre a janela inteira, sob o vidro também, para nunca deixar divisa; o holofote fica no espaço livre (centro e elipse em frações dele, `--stage-vignette-center-*` e `--stage-vignette-radius-*`) e, fora da elipse, a cor cheia vai até a borda da janela. Fica por cima do canvas e por baixo dos marcadores e dos controles da cena e acompanha os painéis no passo deles. A mesma vinheta fica atrás do carregamento. Só CSS: fica fora da captura do card. No alto contraste do sistema, some.
- Texto direto sobre o palco (cabeçalho e título do /s, aviso da cópia no editor) só sobre vidro ou sobre uma faixa de `--color-stage-fade`, por exemplo um gradiente dele para o transparente, com o texto na parte opaca. Ela passa 4,5:1 sobre o branco, o preto, a parede padrão e o chão do quarto.

### Miniaturas e amostras

As miniaturas dos cartões de escolha (gabinete, mesa, monitor, teclado, cadeira) são desenhos em SVG com as cores do tema, nunca cores soltas: no claro, peças cinza-lavanda com traço índigo; no escuro, peças fumê com traço claro.

| Token | Uso |
| --- | --- |
| `--color-art-face` | face da peça |
| `--color-art-side` | lado, na sombra |
| `--color-art-top` | tampo, na luz |
| `--color-art-line` | traço |
| `--color-art-screen` | tela apagada |
| `--color-art-glass` | vidro (lateral do gabinete) |
| `--color-art-wood`, `--color-art-wood-line` | madeira (mesa, frente do gabinete) e o veio |
| `--color-swatch-edge` | contorno fino da amostra de cor, para a branca não sumir no claro nem a preta no escuro |
| `--color-check-on-light`, `--color-check-on-dark` | a marca da amostra escolhida: escura sobre cor clara, branca sobre cor escura |

### Luz por zona (acento)

| Zona (`data-accent`) | Grupo | Escuro | Claro |
| --- | --- | --- | --- |
| `neutro` | nada escolhido | `#f1f0f7` | `#191a26` |
| `pc` | PC e peças internas | `#8c9dff` | `#2f42c8` |
| `monitor` | monitores | `#4fd3e6` | `#085e6c` |
| `perifericos` | teclado, mouse, tapete | `#ff85dc` | `#9a1f7b` |
| `cadeira` | cadeira | `#ffb648` | `#854c00` |
| `extras` | decoração (luminária, planta, pôster) | `#6fdc9c` | `#166640` |
| `ambiente` | mesa e quarto | `#c4a6ff` | `#5e3cc2` |

- Cada zona tem a cor em `--color-zone-<zona>` (por exemplo `--color-zone-pc`), nos dois temas.
- Texto sobre o acento (`--color-on-accent`): `#14151f` no escuro (de 7,2:1 a 16:1), `#ffffff` no claro (de 6,9:1 a 17,2:1).
- Cada acento passa 4,5:1 como texto em todas as superfícies do seu tema (vidro e vidro forte sobre branco, sobre preto e sobre o fundo, fundo e superfície elevada) e 3:1 como indicador sobre as próprias tintas. O teste `src/lib/theme/theme-tokens.test.ts` confere todos os pares.
- O acento do momento é `--accent`, registrado com `@property` (sintaxe `<color>`) para poder transicionar. O elemento que define a zona põe `data-accent="<zona>"`; dali para dentro, `--accent` vale a cor da zona. Derivados: `--accent-tint` (fundo do item escolhido, `--tint-amount` do acento: 14% no escuro, 12% no claro), `--accent-tint-strong` (botão secundário, `--tint-amount-strong`: 20% no escuro, 18% no claro) e `--accent-glow` (55%, brilho dos filetes de LED, pelo `--glow-led`).
- Toda variável que usa o acento ou um derivado é declarada no bloco `:root, [data-accent]` do `globals.css`: declarada em outra regra, ela seria resolvida uma vez e ficaria com o neutro dentro das zonas.
- Na lista de peças do /s, cada grupo leva um ponto cheio na cor da própria zona, a mesma do grupo no editor: a pessoa aprende o mapa de cores olhando a lista.
- Erro nunca usa acento: vermelho é só erro, por isso nenhuma zona é vermelha.

#### Quem acende e quando apaga

- A casca do editor (o elemento que envolve cabeçalho, menus, cartão do grupo, folha e doca) põe a zona ativa em `data-accent`: a do grupo aberto (`zoneOfEditorGroup`, em `src/lib/editor/groups.ts`). A mesa e o quarto acendem o `ambiente`; a decoração, os `extras`; o resto, a zona de mesmo nome. A lista de zonas mora em `src/store/accent-zone.ts`, e é a mesma que o teste dos tokens confere.
- O grupo abre pela doca, pelo "Próximo" do cartão, por um marcador, por uma peça da cena, pelo "Por dentro" da barra da câmera (o PC) e pelo "Montar do zero" (a Mesa). Sem grupo aberto (o ✕, de novo o grupo na doca, Esc, arrastar a folha para baixo), `neutro`. A zona nunca muda sozinha, por tempo; o cabeçalho (setups prontos, ajustes, tema, salvar) não muda a zona.
- A troca anima o `--accent` na casca em `--dur-accent` com `--ease-standard`, e tudo o que usa o acento (filetes, tintas, anéis, foco) vai junto. Com menos movimento, `--dur-accent` é zero; na qualidade Baixa, a casca ganha `data-movimento="direto"` e os tokens de movimento vão a zero no `<html>` (veja "Movimento"): a troca também é direta.
- Cada botão da doca mora na zona do próprio grupo (`data-accent` no botão): a tinta do aberto, o filete sob ele e o anel de foco são da cor dele, seja qual for a zona da casca.

## Tipografia

Fontes locais em `src/app/fonts/` (woff2, subconjunto latino, licença OFL 1.1 ao lado), carregadas com `next/font/local`. Nada de CDN.

- **Archivo** (variável: peso 100 a 900, largura 62% a 125%). `--font-sans`.
- **Martian Mono** (variável: peso 100 a 800, largura 75% a 112,5%). `--font-mono`. Só para números e medidas: polegadas, centímetros, GB, contagens ("2/4"), atalhos de teclado. Nunca para rótulos de texto.

Larguras (`font-stretch`):

| Token | Valor | Uso |
| --- | --- | --- |
| `--stretch-expanded` | `125%` | wordmark, título do setup não encontrado |
| `--stretch-wide` | `112%` | rótulos de seção em caixa alta, títulos do /s, do cartão do grupo e da galeria |
| `--stretch-normal` | `100%` | texto corrido, botões |
| `--stretch-condensed` | `88%` | nome de peça na lista do /s e nos cartões de escolha, nomes da doca no celular |

Escala (razão de ~1,25, base de interface de 14 px):

| Token | Tamanho | Peso | Uso |
| --- | --- | --- | --- |
| `--text-label` | 11 px (`0.6875rem`) | 650, caixa alta, espaçamento `--label-tracking` (0.14em) | rótulo de seção do /s: PEÇAS DO SETUP (título do painel e alça da gaveta), VISTA e LUZ (na gaveta); sem caixa alta, os nomes da doca no celular |
| `--text-meta` | 12 px (`0.75rem`) | 400 | texto de apoio (a categoria sobre o nome na lista, dicas, marcadores, barra da câmera), contagens e medidas em mono |
| `--text-ui` | 14 px (`0.875rem`) | 450 a 550 | linhas do painel, botões, campos |
| `--text-body` | 16 px (`1rem`) | 400 | texto de diálogo e de página sem cena |
| `--text-lead` | 20 px (`1.25rem`) | 700 | título do cartão do grupo e da galeria, título do /s abaixo de 900 px |
| `--text-title` | 32 px (`2rem`) | 800 | título do /s a partir de 900 px |
| `--text-display` | `clamp(2.5rem, 4vw, 3.5rem)` | 850, largura expandida | sem uso nos módulos |

Entrelinhas: `--leading-tight` 1.1 (títulos), `--leading-ui` 1.35 (painéis), `--leading-body` 1.5 (texto corrido). Linhas de texto corrido com no máximo 60 caracteres.

Caixa alta com espaçamento existe só no rótulo de seção. Nada de caixa alta em botão, título ou etiqueta.

### Wordmark

"setupscape" em minúsculas, Archivo peso 900, largura 125%, inclinado (`skewX` de `--wordmark-skew`, -9deg, não itálico sintético), tamanho `--wordmark-size` (19 px) no cabeçalho e `--wordmark-size-mobile` (16 px) abaixo de 900 px. Logo abaixo, um filete de `--led-height` (2 px) por 40% da largura, à esquerda, na cor `--accent` com o brilho `--glow-led` (feito do `--accent-glow`): é a fita de LED sob a mesa. Sem ícone ao lado.

Enquanto a cena carrega, o palco mostra o wordmark em `--wordmark-size-stage` (28 px) no meio do espaço livre, sobre a vinheta, com o filete pulsando entre `--pulse-opacity` (apagado, sem brilho) e aceso, em `--dur-pulse` para cada lado. Um status "Carregando a cena" (uma vez) diz o mesmo ao leitor de tela. A cena monta quando a interface está medida no modo de tela certo (o primeiro quadro já sai no enquadramento final, também no celular) e fica escondida até o primeiro quadro sem nenhum modelo baixando; então acende por cima do carregamento em `--dur-base`. A espera tem limite: 12 s depois de o palco abrir, a cena monta (se a medida não chegou) e aparece com o que tiver.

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

Ritmo, para nada ficar com o mesmo espaço em tudo: dentro de uma linha, `s`; entre linhas de uma lista, `2xs` (as linhas já têm altura própria); entre o rótulo e o conteúdo da seção, `s`; entre os grupos da lista e entre as peças do cartão, `l`; entre seções, `xl`; margem do painel e do cartão, `l` nas laterais.

## Raios, linhas e sombras

- `--radius-pill` (999 px): pílulas e controles segmentados.
- `--radius-control` (8 px): botões, campos, itens de lista.
- `--radius-segment` (6 px): opção dentro de um trilho segmentado de raio `--radius-control` (as abas Por fora e Por dentro do PC, as pílulas de formato e de mesa).
- `--radius-pop` (12 px): popover, menu, barra da câmera, botões da doca, aviso de desfazer, miniaturas da galeria e o aviso do grupo sem peça.
- `--radius-dialog` (18 px): diálogo, cartão do grupo, doca, e a folha e a gaveta (só nos cantos de cima).
- Painéis presos à borda não têm raio nem sombra; a doca do celular tem só o filete de cima.
- Sombras quase não existem. Só o que flutua tem sombra: `--shadow-pop` (popover, menu, diálogo, cartão do grupo, folha, dica da lista de peças, aviso de desfazer) e `--shadow-float`, mais curta, para o que flutua rente ao palco (a doca no computador, a barra da câmera, a dica da câmera, o botão "Editar"). A aba e a opção marcadas do cartão e da barra da câmera levam a sombra curta `--shadow-overlay` (veja "Apelidos"). O botão principal tem brilho, não sombra: o brilho (`--glow-primary-shape` com o ciano) mora no `Button.module.css`: em repouso, maior no hover e menor no pressionado.
- Divisória (`--color-line`) só entre partes de um mesmo bloco: as peças do cartão, o "Mais opções" e o "Próximo"; a lista e a vista e luz na gaveta do /s; o recuo do "Por dentro" na lista; os separadores do cabeçalho e da barra da câmera. Nunca em volta.

## Movimento

| Token | Valor | Uso |
| --- | --- | --- |
| `--dur-fast` | 140 ms | hover, foco, pressionado |
| `--dur-base` | 220 ms | menus, popovers e galeria entrando, cartão acendendo, troca do conteúdo do cartão, cena acendendo |
| `--dur-panel` | 320 ms | cartão, painel e gaveta entrando e saindo, recentralizar a cena |
| `--dur-accent` | 450 ms | troca da cor de destaque |
| `--dur-pulse` | 1100 ms | meia volta do pulso do filete enquanto a cena carrega |
| `--ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | cor e opacidade |
| `--ease-out` | `cubic-bezier(0.16, 1, 0.3, 1)` | o que chega (painel abrindo) |
| `--ease-in` | `cubic-bezier(0.4, 0, 1, 1)` | o que sai (painel fechando) |
| `--shift` | 8 px | deslocamento de quem entra |

Com `prefers-reduced-motion: reduce` e na qualidade Baixa, todas as durações vão a 0 (o `--dur-pulse` também) e `--shift` a 0: troca direta, sem animação, e o filete do carregamento fica parado, aceso. Na Baixa, quem zera é a casca (editor e /s), no `<html>`, pelo mesmo caminho que tira o vidro (`disableMotion`, ao lado do `disableGlass`), logo depois da hidratação. O movimento responde a uma ação; sem ação, só o pulso do wordmark enquanto a cena carrega e a dica da câmera aparecendo.

- Cartão, painel e gaveta entram com `--ease-out` e saem com `--ease-in`, em `--dur-panel`, com a câmera recentrando no mesmo passo; o cartão desliza `--space-m` de lado e acende ou apaga em `--dur-base`. Menus e popovers entram deslizando `--shift` em `--dur-base`.
- Hover só com ponteiro de verdade (`@media (hover: hover)`): no toque, ele ficaria preso. O pressionado vale nos dois e é a resposta do toque.

## Camadas

`--z-stage` 0, `--z-markers` 10, `--z-panels` 20, `--z-header` 30, `--z-popover` 40, `--z-drawer` 50, `--z-dialog` 60, `--z-toast` 70.

## Tamanhos

| Token | Valor |
| --- | --- |
| `--header-height` | 52 px (44 px abaixo de 900 px) |
| `--panel-left-width` | 300 px (340 px a partir de 1600 px; painel de peças do /s) |
| `--panel-right-width` | 268 px (300 px a partir de 1600 px; sem uso nos módulos) |
| `--card-width` | 340 px (cartão do grupo, no editor a partir de 720 px) |
| `--sheet-height` | 50dvh (folha do grupo, no celular) |
| `--dock-height` | 66 px (doca na base, no celular) |
| `--gallery-width` | 1120 px (largura máxima da galeria de setups prontos) |
| `--swatch-size` | 36 px (amostra de cor; 44 px abaixo de 720 px) |
| `--swatch-dot`, `--swatch-dot-chosen` | 30 px e 24 px; 34 px e 28 px abaixo de 720 px (o ponto de cor; menor na escolhida, com o anel de dentro) |
| `--switch-width`, `--switch-height`, `--switch-thumb` | 38 × 22 px, bolinha de 14 px (interruptor) |
| `--art-height`, `--art-height-large` | 46 px e 62 px (miniatura dos cartões de escolha; a grande na cadeira) |
| `--tick-size` | 16 px (marca da escolha no canto do cartão) |
| `--icon-size`, `--icon-size-s` | 20 px e 16 px (ícones de traço) |
| `--control-height` | 36 px |
| `--control-height-s` | 28 px (pílulas) |
| `--row-height` | 52 px (linha de peça com duas linhas) |
| `--hit-min` | 44 px (área de toque mínima no celular) |
| `--drawer-peek` | 88 px (gaveta recolhida do /s: alça com "Peças do setup" e "Copiar lista"; também a faixa de vista e luz sem peças) |
| `--drawer-open` | 55dvh (gaveta aberta) |
| `--handle-width`, `--handle-height` | 36 px × 4 px (alça da gaveta) |
| `--popover-width` | 320 px (largura do popover e do menu presos a um botão; no celular, a janela menos `--space-s` de cada lado) |
| `--wordmark-size` | 19 px (`--wordmark-size-mobile`, 16 px, abaixo de 900 px) |
| `--wordmark-size-stage` | 28 px (wordmark do carregamento) |
| `--led-height` | 2 px (filete de LED) |
| `--panel-top` | `--header-height` menos `--space-s`: onde painéis e faixas do palco começam, sob o fim transparente da faixa do cabeçalho |
| `--disabled-opacity` | 0.45 |
| `--dot-size` | 8 px (ponto do grupo na lista do /s, pontos de cor da galeria) |
| `--dot-ring` | 1,5 px (sem uso nos módulos) |
| `--dot-warning` | 12 px (sem uso nos módulos) |

## Pontos de quebra

Variáveis CSS não funcionam em media queries, então os valores ficam aqui e em `src/lib/ui/breakpoints.ts`, com a sintaxe de faixa:

- **Folha** (`width < 720px`): editor no celular. A doca vai para a base e o grupo abre numa folha inferior; alvos de toque maiores.
- **Cartão** (`width >= 720px`): editor com o cartão flutuante e a doca no palco.
- **Gaveta** (`width < 900px`): página do setup no celular e no tablet em pé. O painel vira gaveta inferior.
- **Mesa** (`width >= 900px`): página do setup com o painel na lateral, sobre o palco.
- **Largo** (`width >= 1600px`): painéis um pouco mais largos.

## Anatomia

### Editor (720 px ou mais)

```
┌───────────────────────────────────────────────────────────────────────────┐
│ setupscape   ⊞ Setups prontos  👁 Visualizar │ ⚙  ◐  [Salvar e compartilhar] │ cabeçalho de vidro
├───────────────────────────────────────────────────────────────────────────┤
│ ┌──────────────┐                                                          │
│ │ PC         ✕ │                                                          │
│ │ ‾‾           │                                                          │
│ │(Por fora|Por dentro)            palco: a cena 3D, centrada              │
│ │ Gabinete  Remover│              no espaço à direita do cartão           │
│ │ [8 cartões]  │                                                          │
│ │ cor ● ● ● +  │                                                          │
│ │ Mais opções ›│                                                          │
│ │ Próximo: Monitor ›                                                      │
│ └──────────────┘                                                          │
│        ( Mesa  PC  Monitor  Periféricos  Cadeira  Quarto  Decoração )     │ doca
│                     ( Frente  3/4  Por dentro │ ☀ Dia  ☾ Noite )          │ barra da câmera
└───────────────────────────────────────────────────────────────────────────┘
```

- O palco ocupa a janela inteira (o canvas nunca muda de tamanho). Com o cartão aberto, a câmera ganha um deslocamento de visão para o setup ficar centrado no espaço à direita dele, acima da doca; ao fechar, volta ao centro em `--dur-panel`.
- **Cabeçalho**: 52 px (44 px abaixo de 900 px), de vidro. O wordmark; "Setups prontos" (abre a galeria); "Visualizar" (o modo de visualização, atalho `\`); "Ajustes" (⚙, um menu com a qualidade da cena, Auto por padrão); tema; e o botão principal "Salvar e compartilhar", que abre um popover com o título opcional e a confirmação.
- **Cartão do grupo**: vidro forte, `--card-width`, no canto de cima à esquerda, fecha no ✕. Cabeçalho fixo (nome com o filete do acento, as abas do PC) e o corpo rolando por dentro: uma peça por bloco, com "Remover" no cabeçalho dela; cartões com miniatura (até 4 opções, pílulas; acima disso, cartões); amostras de cor com o nome da escolhida e "+"; detalhes finos em "Mais opções", fechado. No fim, "Próximo: <grupo>" (no último, nada).
- **Doca**: os grupos na ordem de montagem (Mesa, PC, Monitor, Periféricos, Cadeira, Quarto, Decoração), numa pílula de vidro no centro da base. Um clique abre o cartão do grupo; outro clique, ou o ✕, fecha.
- **Barra da câmera**: logo abaixo da doca. Frente, 3/4 e Por dentro (o interior do PC, só com PC); Dia e Noite, gravados no setup. `V` e `L` alternam.
- **Marcadores da cena**: todos com a cena vazia; senão, o do grupo aberto e o que está sob o ponteiro ou com foco. Clicar numa peça ou num marcador abre o cartão do grupo dela.
- **Modo de visualização**: some tudo (cabeçalho, cartão, doca, barra, marcadores) e fica só a cena, que ainda gira, e o botão "Editar" no canto. Entra por "Visualizar" ou `\`; sai por Esc, `\` ou "Editar". Não é guardado.
- **Galeria de setups prontos**: diálogo largo (`--gallery-width`) com "Montar do zero" e a miniatura de cada setup pronto. Abre sozinha na primeira visita (editor vazio, nada salvo) e pelo cabeçalho. Trocar a cena avisa embaixo, com "Desfazer".

### Celular (abaixo de 720 px)

```
┌──────────────────────────┐
│ setupscape ⊞ 👁 ⚙ ◐ [Salvar] │ 44 px
│                          │
│        palco (cena)      │ metade de cima, com a folha aberta
│ (Frente 3/4 Dentro │ ☀ ☾) │ barra da câmera, sobre a folha
├────────── ▬▬ ────────────┤ alça
│ PC                    ✕  │ cabeçalho fixo da folha
│ (Por fora | Por dentro)  │
│ …                        │
├──────────────────────────┤
│ Mesa  PC  Monitor  Perif…│ doca (7 colunas; abaixo de 22rem, só os ícones)
└──────────────────────────┘
```

- A folha não é modal: a cena fica à mostra e responde acima dela. Abre até a metade (`--sheet-height`), logo acima da doca; arrastar para baixo, o ✕ ou de novo o grupo na doca a fecham. O 3D nunca desliga.
- No cabeçalho, só os ícones, e "Salvar" curto.
- Áreas de toque de no mínimo `--hit-min`.

### Página do setup (`/s/[slug]`)

Palco inteiro: o link abre com a cena na tela toda. No cabeçalho, sobre a faixa de `--color-stage-fade`: o wordmark, o botão "Peças do setup", a vista, a luz e o tema (sem salvar nem ajustes). Título no canto superior esquerdo, em `--text-title` e `--stretch-wide` ("Setup compartilhado" quando não há título; o longo desce para `--text-lead`); à direita, ações compactas: "Montar o meu" (principal), "Copiar link" e o menu "Baixar card" (story e feed). O título fica sobre uma faixa de `--color-stage-fade`. Abaixo de 900 px, o título desce um passo (`--text-lead`; o longo, `--text-body`), as ações vão para baixo dele, e a vista e a luz saem do cabeçalho para a gaveta (sem peças, para uma faixa de vidro no pé do palco).

- **Peças do setup**: painel esquerdo, fechado a cada visita. Abre pelo botão fantasma "Peças do setup" com a contagem em mono (`--text-meta`, apagada), logo depois do wordmark no cabeçalho, ou pelo `\`; aberto, o botão fica aceso. No celular, o botão sai do cabeçalho e o mesmo rótulo com a contagem vai na alça da gaveta, recolhida, com o "Copiar lista" na mesma linha. Sem peças, não há botão, painel nem gaveta.
- **Lista**: grupos na ordem do que se vê (Mesa, Monitor, Periféricos, Cadeira, PC, Decoração), cada um na zona de cor do grupo do editor. Linha com o nome em largura condensada, a medida em mono e a dica (nome, detalhes e cor) no hover e no foco. A mesa entra com o tipo, a medida e a cor da estrutura; o tampo é sempre de madeira. No PC, gabinete e placa de vídeo à mostra; as peças de dentro em "Por dentro (N)", um botão fantasma com seta que começa fechado e abre no próprio painel, com as linhas recuadas por um filete.

## Componentes

Todos com foco visível: anel de 2 px em `--accent`, afastado 2 px (`--focus-ring`). Desabilitado: opacidade `--disabled-opacity` (0,45), sem brilho, `cursor: not-allowed`, e o motivo dito em texto perto quando houver.

O texto secundário (`--color-text-muted`) só vai sobre superfície lisa (vidro, superfície elevada, fundo), hover e a tinta da seleção. No pressionado e no botão secundário (tinta forte), todo texto é `--color-text`.

| Componente | Repouso | Hover | Pressionado | Escolhido / ativo |
| --- | --- | --- | --- | --- |
| **Botão principal** | fundo `--color-zone-monitor` (o ciano da marca, em qualquer zona), texto `--color-on-accent`, peso 650, brilho do ciano | brilho um pouco maior | desce 1 px, brilho menor | — |
| **Botão secundário** | fundo `--accent-tint-strong`, texto `--color-text` | `--color-hover` por cima | `--color-press` por cima | — |
| **Botão fantasma** | transparente, texto `--color-text-muted` | `--color-hover`, texto `--color-text` | `--color-press`, texto `--color-text` | — |
| **Pílula (segmentada)** | trilho `--color-hover`, opções em `--text-ui`, altura `--control-height-s` | `--color-press` na opção (no cartão, só o texto acende) | — | opção em `--color-raised`; vista e luz do /s: texto `--accent`, peso 650; cartão: texto `--color-text`, peso 600, anel de dentro no acento; aba do PC e barra da câmera: `--shadow-overlay` |
| **Linha da lista de peças** | transparente, altura mínima `--row-height`, raio `--radius-control` | `--color-hover` e a dica da peça | — | — |
| **Rótulo de seção** | `--text-label`, `--color-text-muted`, largura `--stretch-wide` | — | — | — |
| **Campo** (título ao salvar) | fundo `--color-raised`, contorno de 1 px `--color-line-strong`, altura `--control-height` | — | — | foco: o contorno de 2 px em `--accent` de todo `:focus-visible`; inválido: contorno `--color-error` |
| **Popover e menu** | `--color-raised`, `--radius-pop`, `--shadow-pop`, entra com `--shift` em `--dur-base` | — | — | — |
| **Gaveta e folha** | `--color-glass-strong` (a folha do editor, `--color-surface`), raio `--radius-dialog` em cima, alça de `--handle-width` × `--handle-height` (36 × 4 px) em `--color-line-strong` | — | — | aberta: sobe em `--dur-panel` com `--ease-out` |
| **Amostra de cor** | ponto de `--swatch-dot` com o contorno `--color-swatch-edge`, alvo de `--swatch-size` | — | — | escolhida: ponto menor (`--swatch-dot-chosen`) com o anel de dentro no acento e a marca; o foco é o contorno de fora |
| **Cartão de escolha** | miniatura de `--art-height` sobre `--color-hover` | `--color-press` | — | anel de dentro no acento e a marca (`--tick-size`) no canto |
| **Interruptor** | trilho `--switch-width` × `--switch-height` em `--color-hover`, com anel de dentro de 2 px em `--color-line-strong` | — | — | ligado: trilho no acento, bolinha do lado direito |
| **Diálogo** | `--color-raised`, `--radius-dialog`, `--shadow-pop`, sobre `--color-scrim` | — | — | — |

## Texto

- Frases curtas, em "você", verbos no imperativo nos botões: "Salvar e compartilhar", "Copiar link", "Montar o meu", "Montar do zero", "Remover".
- A mesma ação tem o mesmo nome do começo ao fim: o botão "Copiar link" vira "Link copiado".
- Erro diz o que houve e o que fazer, sem pedir desculpa.
- Vazio convida a agir: com o editor vazio, a galeria abre com "Comece por um setup pronto" e "Montar do zero".
- Nada de seta escrita no texto do botão (o ícone de seta só no "Próximo" e no menu "Baixar card"), nada de texto unido por ponto do meio, nada de travessão em rótulo. A única exceção são os detalhes de uma peça na dica da lista (`2 na frente · 2 no topo · 1 atrás`): ali o ponto do meio separa os itens, é só visual (`aria-hidden`) e o leitor de tela lê os itens separados.

## O que não fazer

- Cartão centralizado de borda fina em fundo vazio.
- Botão lavanda, ou um acento só para o site todo.
- A mesma borda, sombra, raio e espaço em todos os elementos.
- Caixa em volta de cada grupo de controles.
- Rótulo e ícone repetindo a mesma informação.
- Cor, tamanho ou duração escritos à mão num módulo.

## Apelidos

Alguns módulos usam nomes fora desta direção. No `globals.css`, eles são apelidos dos tokens acima ou, sem token igual, têm valor próprio. Tela nova usa só os tokens da direção. Ao mexer num desses módulos, troque o apelido pelo token e apague o apelido que ficar sem uso.

| Apelido | Valor | Quem usa |
| --- | --- | --- |
| `--color-surface` | `--color-raised` | marcadores da cena, campo do título ao salvar, doca e folha do editor no celular |
| `--color-border` | `--color-line` | 404 |
| `--color-border-strong` | `--color-line-strong` | campo do título ao salvar |
| `--color-overlay` | `--color-glass` | marcadores da cena |
| `--color-overlay-border` | `--color-line` | marcadores da cena |
| `--color-accent` | `--accent` | nenhum módulo |
| `--color-bg-glow` | por tema: luz índigo de LED, quase transparente | brilho do fundo da página (`body::before`) |
| `--shadow-overlay` | por tema: sombra curta, na tinta índigo no claro | marcadores da cena, aba ativa do cartão do grupo, opção marcada da barra da câmera |
| `--space-2` | `--space-s` | campo do título ao salvar |
| `--space-3`, `--space-4`, `--space-5` | `--space-l`, `--space-xl` e 2.5rem | 404 |
| `--gutter` | `--space-l` | 404 |
| `--radius` | `--radius-pop` | 404 |
| `--radius-small` | `--radius-control` | campo do título ao salvar |
| `--button-padding`, `--button-padding-compact` | normal: `--space-s` `--space-xl`; compacto: `--space-xs` 0.875rem | botão normal e compacto (`Button.module.css`) |
| `--motion-fast`, `--motion-base` | 120 ms e 180 ms; zero com menos movimento e na Baixa | marcadores da cena |
| `--motion-ease` | `--ease-standard` | marcadores da cena |

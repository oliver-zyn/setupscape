# Modelos 3D

Os modelos 3D do Setupscape são gerados por scripts Python no Blender, em `tools/blender/`. O site lê só os GLBs e o `public/models/manifest.json`, e nunca depende do Blender. Este documento é o acordo entre os dois lados: estilo, orçamento de triângulos, contrato com o site (nós, materiais, encaixes e escala) e as medidas de cada família. Os parâmetros dos scripts, as variantes e o uso dentro de um Blender aberto estão em `tools/blender/README.md`.

Todos os modelos importam o mesmo kit, `tools/blender/style_kit.py` (paleta, materiais e funções auxiliares), para ficarem da mesma família. Cada modelo tem:

- um script em `tools/blender/`;
- o GLB em `public/models/`;
- uma linha no `manifest.json`, com `id`, `file`, `triangles`, os `params` aceitos (cor, escala por eixo, partes visíveis) e os `sockets`;
- uma prévia em `tools/blender/previews/`.

## Direção visual

Minimalista e estilizado: formas simples, cores sólidas, sem texturas e sem detalhes finos. A inspiração geral é o estilo dos jogos de montar setup, sem copiar modelos, cores ou assets de nenhum jogo. Sem logos nem marcas reais.

## Regras gerais

- Unidade: metros. Escala real aproximada (mesa 1,20 m a 1,60 m, monitor 27" com ~0,61 m de largura).
- Origem: no centro da base do objeto, apoiada no chão ou na superfície onde fica (z = 0 no Blender).
- Exportar em glTF 2.0 (GLB) com eixo Y para cima (padrão do exportador) e aplicar transformações (escala 1, rotação 0) antes.
- Nomes: `snake_case` em minúsculas. Arquivo `monitor_27_flat.glb`, malhas e materiais com prefixo do modelo.
- Pontos de encaixe: objetos vazios (empties) nomeados `socket_<nome>` (por exemplo `socket_keyboard`) quando o modelo tiver encaixes.
- Partes que o site pode esconder (painel de vidro, cooler extra): objetos separados com prefixo `part_` (por exemplo `part_glass_panel`).
- Cor aplicável pelo site: material com nome `paint_main` no corpo principal, para o site trocar a cor sem mexer no resto.
- Materiais: Principled BSDF simples, sem texturas. Rugosidade alta (0,6 a 0,9), metal 0 a 0,2.
- Normais consistentes, sem faces duplicadas, sem geometria oculta ou interna desnecessária.

## Paleta

| Uso | Nome no kit | Cor |
| --- | --- | --- |
| Corpo claro (cor padrão do `paint_main` das peças) | `body_light` | #f1f1f1 |
| Corpo escuro (opção das peças; estrutura da mesa, moldura do pôster) | `body_dark` | #1e1f24 |
| Cinza neutro | `neutral_gray` | #8a8d93 |
| Madeira da mesa | `wood` | #c9a47c |
| Tela desligada | `screen_off` | #0b0c0f |
| Detalhe (acento) | `accent` | #3d5afe |
| Vidro (alfa 0,3) | `glass_tint` | #46546b |
| Parede do quarto (no GLB; o site pinta com a cor da cena) | `wall` | #2b2d42 |
| Chão do quarto | `floor` | #d6d1c7 |
| Vidro opaco da janela | `window_glass` | #d3e3ee |
| Folhagem da planta | `leaf_green` | #4f9a66 |
| Terra do vaso | `soil` | #3b2f29 |
| Papel do pôster | `paper` | #ece7dc |
| Acento quente (arte do pôster) | `coral` | #e8735c |

**Cor padrão.** O `paint_main` de monitor, teclado, mouse, headset, gabinete, GPUs, cadeira e luminária sai em corpo claro (#f1f1f1). O corpo escuro (#1e1f24) e as outras cores são opção: o site aplica a cor escolhida na peça. Mesa (estrutura escura), quarto (parede), planta (vaso claro) e pôster (moldura escura) mantêm as cores deles. As partes fixas são escuras ou de acento e contrastam com o corpo claro: teclas em cinza neutro, tela, rodas, ventoinhas, miolo da cadeira, almofadas, interior e telas de ventilação do gabinete.

## Orçamento de triângulos

Limite por modelo:

| Modelo | Limite |
| --- | --- |
| Teclado (todos os formatos) | 2.000 |
| Mouse, headset, luminária | 1.500 |
| Monitor, GPU | 2.500 |
| Monitores curvos e ultrawide | por modelo, de 1.500 a 2.500: tabela em "Monitores" |
| Braço de monitor | simples 1.500, duplo 2.500: tabela em "Braço de monitor" |
| Gabinete `pc_case_mid`, cadeira gamer | 4.000 |
| Gabinetes por tipo | por modelo, de 3.000 a 5.000: tabela em "Gabinetes por tipo" |
| Cadeira ergonômica | 5.500 |
| Mesa simples e com dois gaveteiros (`desk_120`, `desk_140`, `desk_160`, `desk_160_drawers`) | 3.000 |
| Mesa com gaveteiro e em L (`desk_120_drawers`, `desk_l`) | 4.500 |
| Desk mat e mousepad (`deskmat`) | 300 |
| Quarto (paredes, chão, janela) | 3.000 |
| Planta | 1.500 |
| Pôster | 500 |
| Fita de LED (`led_strip`) | 300 |
| Barra de luz do monitor (`monitor_light_bar`) | 500 |
| Prateleira flutuante (`wall_shelf`) | 800 |
| Painel hexagonal de LED (`hex_panel`) | 600 |
| Acessórios: relógio retrô 1.200, luminária pequena 1.000, caixa de som 1.200 (cada uma do par), microfone com braço 1.800, webcam 600, suporte de headset 700, controle 1.500, figura 1.200, planta pendente 2.000, planta de prateleira 1.200 | tabela em "Acessórios" |
| Quarto vestido e apoio de pulso: tapete 400, banquinho 900, painel ripado 600, apanhador de sonhos 800, projetor de estrelas 600, apoio de pulso 300 | tabela em "Quarto vestido e apoio de pulso" |
| Peças internas: placa-mãe 3.000, cooler 2.500 (torre dupla 3.500, baixo 1.500, bomba 1.500), radiador com as ventoinhas 3.000 (120: 1.500, 240: 2.200), memória 400, fonte 1.200, ventoinha 800, cabo 1.500 (PCIe, PCIe em L e PCIe vertical 1.200), riser 800 | tabela em "Interior do PC" |

Os limites ficam em `TRIANGLE_BUDGET` (por categoria) e `MODEL_BUDGET` (por modelo) do kit, que recusa o GLB acima deles. A cena inteira fica abaixo de ~100 mil triângulos. Cada GLB tem no máximo 150 KB (o kit recusa acima disso), com compressão Draco.

## Contrato com o site

### Manifesto

O site lê os modelos só pelo `public/models/manifest.json`. Só os scripts do Blender escrevem nesse arquivo; o site nunca o altera. Formato:

```json
{
  "version": 1,
  "models": [
    {
      "id": "monitor_27_flat",
      "file": "monitor_27_flat.glb",
      "category": "monitor",
      "triangles": 1180,
      "size_kb": 38,
      "dimensions_m": { "x": 0.61, "y": 0.46, "z": 0.2 },
      "params": { "color": true, "scale_axes": ["x"], "parts": ["part_stand"] },
      "sockets": []
    }
  ]
}
```

- `id`: igual ao nome do arquivo sem extensão, `snake_case`.
- `category`: uma das categorias de `MODEL_CATEGORIES` (`src/lib/models/contract.ts`), as mesmas de `CATEGORIES` do kit. As de base são `desk`, `room`, `pc_case`, `monitor`, `keyboard`, `mouse`, `chair`, `gpu`, `headset`, `lamp`, `plant`, `poster` e `deskmat`; cada família nova traz as dela (veja a seção da família). Com uma categoria desconhecida, o site recusa o manifesto inteiro.
- `dimensions_m`: caixa envolvente já no sistema do site (Y para cima), em metros.
- `params.color`: `true` se o modelo tem material `paint_main`. `params.scale_axes`: eixos que o site pode esticar sem deformar feio. `params.parts`: nomes exatos dos objetos `part_*`.
- `sockets`: nomes dos empties `socket_*` presentes no GLB.

Modelos-base do contrato: `desk_120`, `room_basic`, `pc_case_mid`, `monitor_27_flat`, `keyboard_full`, `mouse_basic`, `chair_gaming`, `gpu_2fan`, `gpu_3fan`, `headset_basic`, `lamp_desk`, `plant_small`, `poster_frame`. Eles e os modelos-base das outras famílias ficam em `PLANNED_IDS` do kit: cada um é o modelo-base de um script, e nenhum outro script gera variante com esses ids. Peça sem GLB vira, no site, uma caixa genérica na cor da categoria.

### Sistema de coordenadas

Sistema de coordenadas do site (three.js, depois da exportação glTF): Y para cima, frente do objeto virada para +Z (no Blender, frente virada para -Y), origem no centro da base. A origem é o ponto de apoio do objeto, que nem sempre é o centro da caixa envolvente (na `chair_gaming` é o eixo do pistão, e o encosto deixa a caixa 7 cm para trás): o site posiciona pela origem e nunca recentraliza pela caixa.

### Materiais emissivos

Telas, RGB e LEDs brilham no site (mais à noite) e alimentam o bloom. Para isso, cada parte que acende usa um material próprio com prefixo `emissive_`, separado do `paint_main`. Assim a cor do corpo nunca muda o brilho, e o brilho nunca muda a cor do corpo.

| Material | Onde | Cor de emissão padrão |
| --- | --- | --- |
| `emissive_screen` | tela do monitor (a face da tela inteira) | #b8c4ff (azul claro suave) |
| `emissive_rgb` | faixas RGB e anéis das ventoinhas do gabinete; acento da GPU, se houver | #3d5afe (acento da paleta) |
| `emissive_led` | lâmpada ou LED da luminária | #fff1d6 (branco quente) |
| `emissive_strip` | lente da fita de LED | #fff1d6 (branco quente) |
| `emissive_bar` | face de luz da barra do monitor | #fff1d6 (branco quente) |
| `emissive_hex` | face da frente de cada hexágono do painel de LED | #3d5afe (acento da paleta) |
| `emissive_accent` | brilho decorativo dos acessórios: cúpula da `lamp_small`, olhos da `figure` e cúpula do `star_projector`. Cor base clara (#ece7dc, a cúpula parece vidro fosco de dia); **não move luz nenhuma** no site nem na prévia | #e8735c (acento quente; o site mantém essa cor e só ajusta a intensidade) |

- No Blender: Principled BSDF com cor base escura (#0b0c0f na tela) e `Emission Color` na cor padrão acima, com `Emission Strength` 1,0. O exportador grava o `emissiveFactor`. Não use força acima de 1: o site controla a intensidade (`emissiveIntensity`) por dia/noite e pelo nível de qualidade.
- O site acha esses materiais pelo nome (prefixo `emissive_`) e pode trocar a cor de emissão (por exemplo a cor do RGB) e a intensidade. Cada sufixo é um tipo de brilho (`GlowKind` em `src/lib/scene/lighting.ts`): `screen`, `rgb`, `led`, `strip`, `bar`, `hex` e `accent`. O nome não pode mudar na exportação nem ser compartilhado com outra parte.
- Os GLBs são determinísticos: regerar com os mesmos parâmetros dá os mesmos bytes.

### Medidas nominais e escala

As medidas nominais dos modelos-base são a base da escala das peças: o site calcula a escala como razão sobre elas, então o modelo precisa sair nesse tamanho. `gpu_2fan` e `gpu_3fan` têm 300 mm de comprimento em X; o `monitor_27_flat`, tela de 27" 16:9 (~0,60 m de largura da tela); o `keyboard_full`, tamanho completo (~0,44 m em X).

Cada modelo-base foi medido no GLB (caixa envolvente no sistema do site, em metros) e comparado com a peça real:

| Modelo | Medida real de referência | Medida do modelo |
| --- | --- | --- |
| `desk_120` | tampo a 0,73-0,75 m (contrato: 0,75) | tampo a 0,75 m, 1,20 × 0,60 m |
| `chair_gaming` | assento a ~0,45 m, altura 1,20-1,35 m | assento a 0,45 m, 0,665 × 1,217 × 0,701 m |
| `monitor_27_flat` | 27" 16:9 com ~0,61 m de largura | 0,615 m de largura (tela de 0,598 × 0,336 m), 0,466 m de altura com o pé |
| `pc_case_mid` | torre média com ~0,45 m de altura | 0,21 × 0,45 × 0,45 m |
| `keyboard_full` | teclado completo com ~0,44 m | 0,44 × 0,027 × 0,13 m |
| `mouse_basic` | 0,12-0,13 m de comprimento | 0,125 m de comprimento, 0,065 de largura, 0,04 de altura |
| `gpu_2fan`, `gpu_3fan` | 300 mm (contrato), 2 e 2,5 slots, ~0,12 m de altura | 0,30 × 0,041 / 0,051 × 0,121 m |
| `headset_basic` | over-ear com ~0,18-0,20 m de largura e altura, conchas de ~9 cm | 0,191 × 0,20 × 0,159 m com o microfone, conchas de 9 cm |
| `lamp_desk` | luminária articulada de mesa com 0,40-0,50 m, base de 0,12-0,16 m | 0,45 m de altura, base de 0,14 m |
| `plant_small` | planta pequena em vaso, 0,25-0,40 m no chão | 0,241 m (0,34 m na escala 1,4 da planta média), vaso de 0,134 m |
| `poster_frame` | A3 (0,297 × 0,42 m) | 0,30 × 0,42 × 0,02 m (`scale_axes` `["x", "y"]`, mesma escala nos dois, 0,75 a 1,5) |
| `room_basic` | pé-direito de 2,6-2,8 m | paredes de 2,8 m, chão de 4,0 × 4,0 m |

A cadeira gamer tem o assento a 0,45 m, como uma cadeira real com o pistão baixo. No conjunto montado (gabinete sobre a mesa e no chão em (0,40, 0, -0,05), com o espelho do site), nada atravessa nada: as peças só se apoiam.

## Mesas

Seis mesas, todas do mesmo gerador, `tools/blender/desk_120.py` (tabela `SHAPES`); os scripts das outras só fixam o id. A categoria é `desk`. Todas têm o tampo a 0,75 m do chão e a borda de trás do tampo em z = -0,30 no site (2 cm da parede de fundo, que fica em z = -0,32). A origem de cada GLB é o centro da base do tampo principal (no `desk_l`, o trecho encostado na parede). O site coloca essa origem na posição abaixo e soma a ela os encaixes.

### Tampos e origem

| Mesa | Tampo (X × Z) | Origem no site | Observação |
| --- | --- | --- | --- |
| `desk_120` | 1,20 × 0,60 m | (0, 0, 0) | a mesa padrão |
| `desk_120_drawers` | 1,20 × 0,60 m | (0, 0, 0) | gaveteiro sob o lado esquerdo: x de -0,555 a -0,155, z de -0,27 a 0,23 (relativo à origem), do chão até o tampo |
| `desk_140` | 1,40 × 0,70 m | (0, 0, 0,05) | |
| `desk_160` | 1,60 × 0,70 m | (0, 0, 0,05) | |
| `desk_160_drawers` | 1,60 × 0,70 m | (0, 0, 0,05) | dois gaveteiros de 0,38 × 0,58 m, um sob cada ponta, sem pernas nem travessas: x de ±0,39 a ±0,77, z de -0,31 a 0,27 (relativo à origem), do chão até o tampo |
| `desk_l` | 1,60 × 0,60 m, mais um braço à esquerda | (0, 0, 0) | braço de x -0,80 a -0,30 e z -0,30 a 0,70 (relativo à origem); o posto de trabalho fica 0,10 m à direita para a cadeira não bater no braço |

### Encaixes

Empties `socket_*` no GLB, relativos à origem da mesa, em metros (x, y, z). Os encaixes não têm giro: o site gira a cadeira 180° para olhar a mesa.

| Socket | Uso | `desk_120` e `desk_120_drawers` | `desk_140` | `desk_160` e `desk_160_drawers` | `desk_l` |
| --- | --- | --- | --- | --- | --- |
| `socket_monitor` | monitor | (0, 0,75, -0,12) | (0, 0,75, -0,15) | (0, 0,75, -0,15) | (0,10, 0,75, -0,12) |
| `socket_keyboard` | teclado | (-0,08, 0,75, 0,15) | (-0,08, 0,75, 0,18) | (-0,08, 0,75, 0,18) | (0,02, 0,75, 0,15) |
| `socket_mouse` | mouse e mousepad | (0,28, 0,75, 0,15) | (0,28, 0,75, 0,18) | (0,28, 0,75, 0,18) | (0,38, 0,75, 0,15) |
| `socket_deskmat` | desk mat | (0,10, 0,75, 0,10) | (0,10, 0,75, 0,15) | (0,10, 0,75, 0,15) | (0,20, 0,75, 0,10) |
| `socket_pc` | gabinete sobre a mesa | (0,45, 0,75, -0,05) | (0,55, 0,75, -0,08) | (0,65, 0,75, -0,08) | (0,65, 0,75, -0,05) |
| `socket_extra` | extra da mesa (luminária, planta, headset) | (-0,48, 0,75, -0,12) | (-0,55, 0,75, -0,15) | (-0,65, 0,75, -0,15) | (-0,55, 0,75, 0,35), no braço |
| `socket_chair` | cadeira, no chão, girada 180° para olhar a mesa | (0, 0, 0,55) | (0, 0, 0,60) | (0, 0, 0,60) | (0,10, 0, 0,55) |

### Posições calculadas pelo site

Posições que não são empties, definidas em `src/lib/scene/anchors.ts`. Relativas à origem da mesa:

| Posição | `desk_120` e `desk_120_drawers` | `desk_140` | `desk_160` | `desk_160_drawers` | `desk_l` |
| --- | --- | --- | --- | --- | --- |
| Gabinete no chão | (0,40, 0, -0,05) | (0,48, 0, -0,08) | (0,58, 0, -0,08) | (0,885, 0, -0,08), ao lado da mesa | (0,58, 0, -0,05) |
| Face interna das pernas da direita (x) | 0,525 | 0,625 | 0,725 | 0,39 (do gaveteiro) | 0,725 |
| Extra da mesa na frente, quando não cabe ao lado dos monitores | (-0,48, 0,75, 0,12) | (-0,55, 0,75, 0,18) | (-0,65, 0,75, 0,18) | (-0,65, 0,75, 0,18) | igual ao `socket_extra` |

No sistema do site (absoluto):

| Posição | `desk_120` e `desk_120_drawers` | `desk_140` | `desk_160` | `desk_160_drawers` | `desk_l` |
| --- | --- | --- | --- | --- | --- |
| Extra no chão (planta) | (0,85, 0, -0,10) | (0,95, 0, -0,10) | (1,05, 0, -0,10) | (1,05, 0, -0,10); com o gabinete no chão, logo à direita dele | (1,05, 0, -0,10) |
| Extra na parede (pôster) | (-0,50, 1,30, -0,32) | igual | igual | igual | igual |

Como o site usa essas posições, na `desk_120`:

- **Extra no chão.** Em (0,85, 0, -0,10), à direita da mesa: à esquerda, a cadeira esconde a planta na vista 3/4.
- **Extra na parede.** Em (-0,50, 1,30, -0,32). O site afasta o item da parede metade da profundidade do modelo, porque a origem fica no centro da base.
- **Extra da mesa.** Usa o `socket_extra` quando cabe à esquerda dos monitores; senão vai para a frente à esquerda da mesa, (-0,48, 0,75, +0,12).
- **Gabinete.** Fica no `socket_pc` quando os monitores desenhados terminam pelo menos 1 cm à esquerda dele, a caixa do modelo cabe inteira no tampo principal e fica a pelo menos 1 cm do lugar fixo do mouse (`socket_mouse`). Senão (32" ou maior, dois monitores, ou um gabinete largo ou fundo demais para o espaço), desce para o chão embaixo do lado direito da mesa, em (0,40, 0, -0,05), entre os pés e abaixo da travessa, com a mesma GPU e o mesmo espelho. No chão, o x é o menor entre o do contrato e a face interna da perna da direita (`rightLegInnerX` do layout: 0,525 na `desk_120`) menos meia largura do modelo menos 1 cm, e a traseira nunca passa da borda de trás do tampo.

### Espaços livres

- Embaixo do lado direito de cada mesa, o espaço do gabinete no chão fica livre: de x = (gabinete no chão - 0,125) até a face interna das pernas, de z na borda de trás até (gabinete no chão + 0,25), do chão até 0,47 m. Nenhuma travessa ou gaveta ali.
- O vão das pernas da cadeira (x de -0,35 a 0,35 em volta do `socket_chair`, z a partir de 0) fica livre até 0,65 m de altura. Acima disso pode passar a travessa da frente, que fica entre 0,66 e 0,72 m. Na `desk_120_drawers`, o vão começa em z 0,23, à frente do gaveteiro.
- Na `desk_160_drawers` não sobra lugar embaixo: o gabinete no chão fica ao lado da mesa, com a face de dentro 1 cm à direita do gaveteiro da direita (x = 0,78) em qualquer largura, e a profundidade pela regra das outras. O espaço dele fica livre: de x 0,78 a 1,06 (o mais largo, 0,28 m), da borda de trás até (gabinete no chão + 0,25), do chão até 0,47 m. O vão da cadeira passa entre os gaveteiros, com 4 cm de folga de cada lado.
- Pernas e travessas seguem o estilo da `desk_120`: pernas quadradas chanfradas, tampo em madeira da paleta, estrutura em `paint_main`.

## Monitores

Uma família só, gerada pelo `tools/blender/monitor_27_flat.py` (parâmetros `--curve`, raio em mm com 0 = plano, `--base-width`, `--base-depth` e `--neck-width`). As variantes ficam na tabela `FAMILY` do script e registradas em `tools/blender/variants.json`; o `--id` de uma delas completa sozinho os parâmetros dela e recusa outros valores (ex.: `monitor_27_flat.py -- --id monitor_superwide_curved`). O `monitor_27_flat` é o modelo-base: com os parâmetros padrão, o script o regera com os mesmos bytes. Prévia do conjunto: `tools/blender/monitor_set.py` gera `tools/blender/previews/monitor_set.png`.

| Id | Proporção | Diagonal nominal | Curvatura | Flecha da curva | Tela (L × A, no arco) | Painel com moldura (L × A = `panel_h`) | Base (L × P) | Pescoço | Triângulos (orçamento) | GLB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `monitor_27_flat` | 16:9 | 27" | plano | 0 | 0,598 × 0,336 m | 0,615 × 0,3607 m | 0,26 × 0,19 m | 0,065 m | 140 (2.500, o da categoria) | 3,9 KB |
| `monitor_27_curved` | 16:9 | 27" | 1500R | 0,031 m | 0,598 × 0,336 m | 0,615 × 0,3607 m | 0,26 × 0,19 m | 0,065 m | 526 (1.500) | 5,5 KB |
| `monitor_ultrawide_flat` | 21:9 (3440 × 1440, 43:18) | 34" | plano | 0 | 0,797 × 0,334 m | 0,814 × 0,3580 m | 0,30 × 0,20 m | 0,065 m | 140 (2.000) | 3,9 KB |
| `monitor_ultrawide_curved` | 21:9 (3440 × 1440, 43:18) | 34" | 1800R | 0,045 m | 0,797 × 0,334 m | 0,814 × 0,3580 m | 0,30 × 0,20 m | 0,065 m | 562 (2.000) | 5,5 KB |
| `monitor_superwide_curved` | 32:9 (5120 × 1440) | 49" | 1000R | 0,177 m | 1,198 × 0,337 m | 1,215 × 0,3615 m | 0,38 × 0,24 m | 0,08 m | 1.284 (2.500) | 6,8 KB |

`dimensions_m` no manifesto (x, y, z no site): `monitor_27_curved` 0,617 × 0,466 × 0,19; `monitor_ultrawide_flat` 0,814 × 0,463 × 0,20; `monitor_ultrawide_curved` 0,813 × 0,463 × 0,20; `monitor_superwide_curved` 1,159 × 0,466 × 0,313. Num painel curvo o x é a corda (a largura vista de frente), um pouco menor que a largura no arco.

- **Mesmo desenho do `monitor_27_flat`.** Moldura (BEZEL 8,5 mm, CHIN 16 mm), carcaça traseira, pescoço e base iguais; `paint_main` no painel, na carcaça e no pé; a tela inteira em `emissive_screen`. Objetos `<id>_body` (moldura, tela e carcaça) e `part_stand` (pescoço e base). Origem no centro da base, z = 0; frente para -Y no Blender (+Z no site); borda de baixo do painel no `lift` de 0,105 m em todos. `scale_axes` `["x", "y"]`, conferido de 0,8 a 1,2.
- **Curva.** O painel curva em volta de um eixo vertical com o centro do arco R metros à frente da tela, e as bordas vêm para a frente (+Z no site). A largura da tela é medida no arco, como a diagonal de um monitor curvo real. Moldura, tela e carcaça são cortadas em gomos verticais de no máximo 2° e dobradas juntas; as faces curvas saem suaves, com aresta viva nos chanfros. A flecha é quanto o canto da frente da moldura fica à frente do centro do painel; a escala da peça não a muda (a profundidade não estica). O centro do painel fica onde está no plano: frente da tela a 0,017 m à frente da origem.
- **Pé.** Pescoço e base continuam retos, atrás do centro do painel, entrando ~4 mm na carcaça; o topo do pescoço fica 4 cm acima do centro do painel e não aparece pela frente da tela. A base é mais larga e funda nos ultrawide e no superwide; a largura dela, na tabela, é a que o site usa para manter o pé dentro do tampo e para pôr dois monitores lado a lado (vezes a escala x).
- **Tela sem UV.** A UV da tela é gerada pelo site, por projeção plana na caixa XY da malha da tela (`src/lib/scene/screen-glow.ts`). Na tela curva a projeção é pela corda, então o desenho da noite fica um pouco mais estreito perto das bordas (até ~17% no `monitor_superwide_curved`).

### Braço de monitor

Dois modelos genéricos (sem marca, sem copiar produto real), de um script só, `tools/blender/monitor_arm.py`: `--kind single` (padrão) gera o `monitor_arm_single` e `--kind double` (ou `--id monitor_arm_double`) gera o `monitor_arm_double`, dois braços iguais no mesmo poste. O duplo fica na tabela `FAMILY` do script e registrado em `tools/blender/variants.json`. Categoria própria no manifesto: `monitor_arm` (está em `MODEL_CATEGORIES`; sem ela, o site recusa o manifesto inteiro). Parâmetros: `--lower-length` (L1), `--upper-length` (L2), `--pole-height` e `--color`.

| Id | Braços | Triângulos (orçamento) | GLB | `dimensions_m` (x × y × z no site) | Encaixes |
| --- | --- | --- | --- | --- | --- |
| `monitor_arm_single` | 1 | 778 (1.500) | 9,6 KB | 0,11 × 0,568 × 0,603 | `socket_vesa_1` |
| `monitor_arm_double` | 2 | 1.180 (2.500) | 15,3 KB | 0,11 × 0,568 × 0,603 | `socket_vesa_1`, `socket_vesa_2` |

A caixa é a da pose de repouso (braços esticados para a frente), do manípulo do grampo (y = -0,068) ao topo do poste (y = 0,50) e da placa de trás do grampo (z = -0,043) à face da placa VESA (z = 0,56). `params.parts` vazio, `scale_axes` vazio (o site não escala o braço), `params.color` verdadeiro.

**Não é um modelo rígido: o site posa as juntas.** Os nós ficam em hierarquia e cada um tem a origem no pivô dele; no GLB, cada nó só tem translação (sem rotação nem escala). Posições abaixo no sistema do site (Y para cima, frente +Z), relativas ao pai:

| Nó | Pai | Translação | O que tem | O que o site faz |
| --- | --- | --- | --- | --- |
| `monitor_arm_<kind>_body` | (raiz) | (0, 0, 0) | grampo em C, parafuso, poste | nada (fixo) |
| `arm_<i>_lower` | body | (0, colar, 0) | colar em volta do poste, segmento de baixo (38 × 30 mm) e a coluna do cotovelo | gira em Y (eixo do poste) e desliza em Y (altura do colar) |
| `arm_<i>_upper` | lower | (0, 0,036, 0,25) | segmento de cima (36 × 30 mm), do cotovelo ao punho | gira em Y (guinada) e em X local (arfagem, ±35°) |
| `arm_<i>_head` | upper | (0, 0, 0,25) | punho, pescoço, suporte e placa VESA | gira em Y e desfaz a arfagem (placa sempre vertical) |
| `socket_vesa_<i>` | head | (0, 0, 0,06) | empty no centro da face da frente da placa | a traseira do monitor encosta aqui |

- **Origem e mesa.** Origem no eixo do poste, na superfície de cima do tampo (y = 0 é o topo do tampo, a 0,75 m). A borda de trás do tampo fica `edge_offset` = 0,035 m atrás do eixo do poste: no site, a origem do braço vai em (x, 0,75, borda de trás + 0,035), ou seja, z = -0,265 em todas as mesas (borda de trás em z = -0,30).
- **Grampo em C (serve nas seis mesas: tampo de 0,03 m, travessa de trás a 0,03 m da borda ou, na `desk_160_drawers`, gaveteiros a 0,04 m dela, parede 0,02 m atrás da borda).** Largura 0,07 m (x ±0,035). Placa de cima de 10 mm sobre o tampo, de 0,042 m à frente do eixo do poste até a borda. Atrás da borda: placa de 8 mm (até z = -0,043; sobra 1,2 cm até a parede), de 10 mm acima do tampo até 48 mm abaixo da face de cima. Embaixo do tampo: mordente de 12 mm, 6 mm abaixo do lado de baixo do tampo, só nos primeiros 0,024 m a partir da borda (de z = -0,035 a -0,011 no sistema do braço; a travessa de trás começa a 0,03 m da borda, 6 mm de folga). Parafuso a 0,013 m à frente da borda, com sapata de 18 mm encostada no lado de baixo do tampo e manípulo de 22 mm de diâmetro, embaixo do mordente, até 0,068 m abaixo da face de cima. Tudo do grampo embaixo do tampo fica entre a borda e 0,024 m à frente dela.
- **Poste.** 35 mm de diâmetro, do pé (flange de 52 mm de diâmetro, de y 0,010 a 0,024) ao topo, com tampa de 38 mm de diâmetro: topo a 0,50 m acima do tampo.
- **Colar.** 56 mm de diâmetro, 0,05 m de altura; a origem do `arm_<i>_lower` é o centro do colar (o eixo do segmento de baixo). Faixa do centro do colar: y de 0,051 a 0,463 (do pé à tampa, com 2 mm de folga). No duplo, os colares não se sobrepõem: o centro do colar 2 fica pelo menos 0,052 acima do colar 1 (colar 1 de 0,051 a 0,411, colar 2 de 0,103 a 0,463). Essa distância basta com os braços para lados diferentes (conferido no `monitor_arm_double_monitors.png`, colares em 0,20 e 0,252); se os dois braços puderem ficar um sobre o outro em planta, mantenha pelo menos 0,12 (as placas têm 0,11). Pose de repouso do GLB: colar em 0,25 no simples; 0,19 e 0,31 no duplo.
- **Medidas.** L1 = 0,25 (eixo do poste ao eixo do cotovelo), L2 = 0,25 (cotovelo ao punho), alcance da cabeça 0,06 (pivô do punho à face da placa, com o centro da placa na altura do pivô). O pivô do upper fica 0,036 acima do eixo do lower, para o segmento de cima passar por cima do de baixo ao dobrar (6 mm de folga com a arfagem em 0). Placa VESA 0,11 × 0,11 × 0,008 (padrão 100 × 100), suporte de 0,07 × 0,075 atrás dela.
- **Alcance.** Na horizontal, do eixo do poste à face da placa: de 0,12 (dobrado, monitor logo à frente do poste: `monitor_arm_single_folded.png`) a L1 + L2 cos(arfagem) + 0,06 = 0,56 com o braço nivelado e 0,51 com ±35°. Altura do centro da placa: colar + 0,036 + 0,25 sen(arfagem). Dois ultrawides de 0,814 m lado a lado com o poste no meio (centros em x = ±0,412) cabem com a placa 0,25 à frente do poste e os cotovelos ao lado do poste, atrás dos monitores (`monitor_arm_double_monitors.png`); com a placa mais perto (0,15), o cotovelo cai na traseira do monitor ou na parede.
- **Parede.** O eixo do cotovelo pode ir no máximo 0,031 m atrás do eixo do poste (a coluna do cotovelo tem 24 mm de raio e a parede fica 0,055 m atrás do eixo).
- **Pose (a conta que o script usa nas prévias, `pose_arm`).** Para a face da placa em V (relativo à origem do braço) virada para a guinada ψ (0 = +Z): punho W = V - 0,06 (sen ψ, 0, cos ψ); arfagem p = asen((W.y - colar - 0,036) / L2), até ±35°; no plano XZ, dois segmentos L1 e L2 cos p até W (lei dos cossenos, cotovelo para trás quando cabe). No three.js: `lower.position.y = colar`, `lower.rotation.y` = guinada do lower; `upper.rotation.order = "YXZ"`, `upper.rotation.y` = guinada do upper menos a do lower, `upper.rotation.x = -p` (x negativo levanta a ponta); `head.rotation.order = "XYZ"`, `head.rotation.x = +p`, `head.rotation.y` = ψ menos a guinada do upper. Assim a placa fica vertical, virada para ψ.
- **Monitor no braço.** Esconda o `part_stand` do monitor e ponha o ponto VESA dele (tabela abaixo, com y vezes a escala y da peça; a profundidade não escala) no `socket_vesa`: origem do monitor = posição do socket - giro(ψ) aplicado ao ponto VESA. Nas prévias, nada do braço cruza o monitor (só a placa encosta na traseira).
- **Materiais.** `paint_main` no grampo, no poste, nos segmentos, no pescoço e no suporte da cabeça; flange, tampa do poste, colar, cotovelo, punho, parafuso e placa VESA em `<id>_metal` (cinza neutro). Sem emissivo.
- **Prévias** (em `tools/blender/previews/`): `monitor_arm_single.png` e `monitor_arm_double.png` (repouso); `monitor_arm_single_folded.png` (dobrado, placa 0,12 à frente do poste); `monitor_arm_double_open.png` (duplo aberto); `monitor_arm_single_monitor.png` (segurando o `monitor_27_flat` sem o pé, pela frente e por trás); `monitor_arm_double_monitors.png` (dois `monitor_ultrawide_flat`). Todas sobre um pedaço de tampo de 0,03 m.

Ponto VESA dos monitores, medido nos GLBs pelo `monitor_arm.py` (sistema do site: origem no centro da base, y para cima, +Z para a frente, escala 1, paisagem). O ponto é o centro da traseira da carcaça atrás do centro do painel; a frente da tela no centro do painel fica 0,017 à frente da origem em todos (0,047 à frente do ponto VESA).

| Monitor | Ponto VESA (x, y, z) | Altura do centro do painel | Altura do painel (`panel_h`) |
| --- | --- | --- | --- |
| `monitor_27_flat` | (0, 0,2854, -0,030) | 0,2854 | 0,3607 |
| `monitor_27_curved` | (0, 0,2854, -0,030) | 0,2854 | 0,3607 |
| `monitor_ultrawide_flat` | (0, 0,2840, -0,030) | 0,2840 | 0,3580 |
| `monitor_ultrawide_curved` | (0, 0,2840, -0,030) | 0,2840 | 0,3580 |
| `monitor_superwide_curved` | (0, 0,2857, -0,030) | 0,2857 | 0,3615 |

Nos curvos o raio mede -0,0298 (o gomo do centro é uma corda, 0,2 mm para dentro do arco): use -0,030 em todos.

## Gabinetes

### Torre média clássica (`pc_case_mid`) e GPU

O `pc_case_mid` tem a lateral -X aberta, com `part_glass_panel` (vidro translúcido, `alphaMode` BLEND) e `part_side_panel` (lateral sólida) no mesmo lugar; o site mostra um ou outro. A GPU tem origem na ponta do suporte traseiro (face das ventoinhas, meio da altura) e entra no `socket_gpu` girada -90° em Y, sem herdar a escala do gabinete. Como o vidro fica em -X (virado para o monitor) e a câmera 3/4 vem da direita, o site espelha o grupo gabinete + GPU com `scale.x = -1`; o modelo é simétrico o bastante para isso. O vidro não projeta sombra no site.

### Gabinetes por tipo

Uma família só, gerada pelo `tools/blender/pc_case_mid.py` (parâmetro `--kind`: `classic`, o padrão, ou um dos tipos `mesh`, `glass`, `panoramic`, `compact`, `mini` e `full` da tabela `KINDS`; mais `--width`, `--height` e `--depth`). As variantes ficam na tabela `FAMILY` do script e registradas em `tools/blender/variants.json`; o `--id` de uma delas completa sozinho os parâmetros dela e recusa outros valores (ex.: `pc_case_mid.py -- --id case_panoramic`). O `pc_case_mid` é o modelo-base (com os parâmetros padrão, o script o regera com os mesmos bytes) e o modelo das torres médias sem tipo de frente. Conferência e prévias do conjunto: `tools/blender/case_set.py` gera `case_set.png` e `case_set_noite.png`.

| Id | Tipo | Medidas (x × y × z no site) | Placa-mãe | Triângulos (orçamento) | GLB | Partes | `socket_gpu` (x, y, z no site) | GPU máxima |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `pc_case_mid` | `classic` | 0,21 × 0,45 × 0,45 | (interior liso) | 560 (4.000) | 9,8 KB | `part_glass_panel`, `part_side_panel` | (0,017, 0,2385, -0,2095) | ~0,40 m |
| `case_mid_mesh` | `mesh`: frente de malha | 0,21 × 0,46 × 0,45 | ATX | 1.290 (3.500) | 15,0 KB | `part_front_wood`, `part_glass_panel`, `part_side_panel` | (0,017, 0,2414, -0,211) | 0,39 m |
| `case_mid_glass` | `glass`: frente de vidro | 0,22 × 0,47 × 0,45 | ATX | 1.622 (3.500) | 20,9 KB | `part_fan_1` a `part_fan_3`, `part_glass_panel`, `part_side_panel` | (0,022, 0,2514, -0,211) | 0,37 m |
| `case_panoramic` | `panoramic`: aquário de dupla câmara | 0,28 × 0,45 × 0,43 | ATX | 2.306 (4.500) | 23,3 KB | `part_fan_1` a `part_fan_3`, `part_glass_panel`, `part_side_panel` | (-0,017, 0,1694, -0,20) | 0,40 m |
| `case_compact` | `compact`: mini-ITX / SFF | 0,18 × 0,30 × 0,36 | mini-ITX | 620 (3.000) | 11,3 KB | `part_glass_panel`, `part_side_panel` | (0,002, 0,1064, -0,1645) | 0,31 m |
| `case_mini` | `mini`: micro-ATX | 0,20 × 0,40 × 0,40 | micro-ATX | 880 (3.000) | 12,0 KB | `part_glass_panel`, `part_side_panel` | (0,012, 0,1814, -0,1845) | 0,35 m |
| `case_full` | `full`: torre completa | 0,24 × 0,58 × 0,50 | E-ATX | 2.088 (5.000) | 22,3 KB | `part_fan_1` a `part_fan_3`, `part_glass_panel`, `part_side_panel` | (0,032, 0,3114, -0,236) | 0,42 m (a GPU-base aceita até 0,40) |

As medidas da tabela são as do `dimensions_m` do manifesto. O `case_full` tem 0,50 m de profundidade, e não os ~0,54 de uma torre completa real: com 0,52 m ou mais, no chão sob a `desk_120`, a `desk_120_drawers` e a `desk_l` (centro em z = -0,05), a traseira atravessaria o rodapé da parede de fundo (12 mm, até z = -0,308).

- **Contrato de sempre.** Origem no centro da base (z = 0), frente para -Y no Blender (+Z no site), caixa envolvente exata (os detalhes saltados ficam dentro dela), `scale_axes` `["x", "y", "z"]` como no `pc_case_mid`. `paint_main` na estrutura: corpo, painéis, moldura do módulo da frente, base, teto e câmara da fonte do panorâmico e cobertura da fonte. Fixos: interior `<id>_interior` (corpo escuro), telas de ventilação, pés, placa-mãe, pás e miolo das ventoinhas `<id>_vent` (tela desligada), cooler, memória, radiador e tampa da bomba `<id>_metal` (cinza neutro), malha `<id>_mesh` (corpo escuro), ripas `<id>_wood` (madeira da paleta) e botão `<id>_light` (acento, sem emissão). Espelhado com `scale.x = -1`, como o site faz, continua certo (conferido no `case_set.png`).
- **Vidro único.** Todo vidro do modelo usa o mesmo `<id>_glass` (`sk.glass`, `alphaMode` BLEND): a lateral (`part_glass_panel`) e, no `case_mid_glass` e no `case_panoramic`, a frente, que é fixa e fica no `<id>_body`. No site, tirar `castShadow` de toda malha com material transparente, não só do `part_glass_panel`, senão o vidro da frente escurece o interior.
- **Lateral -X.** O par `part_glass_panel` (vidro) e `part_side_panel` (tampa `paint_main` 1 mm por dentro do vidro) no mesmo lugar, como no `pc_case_mid`; o site mostra um ou outro. No `case_panoramic` os dois vão da face da frente até a parede de trás, entre a base e o teto: a ponta da frente do vidro lateral encosta no vidro da frente, e o canto fica sem coluna.
- **Interior só onde o vidro mostra.** Fica no nó `<id>_lod_interior`, que o site troca pelas peças de verdade quando as mostra (veja "Interior do PC"). Placa-mãe escura na parede +X (no panorâmico, na divisória escura da câmara da fonte, que fica fechada e sem nada dentro), cooler (torre com ventoinha de frente, baixo com a ventoinha de 92 mm virada para o vidro no compacto, bomba com anel aceso no panorâmico), dois pentes de memória com o topo (virado para o vidro) aceso, cobertura da fonte em `paint_main` (8 cm; 7,5 no `case_mini`; 10 no `case_full`; nenhuma no compacto e no panorâmico) e ventoinha de exaustão de 120 mm na parede de trás (fixa; o compacto não tem). O panorâmico tem ainda o radiador de 360 mm no teto, por dentro, com 3 ventoinhas fixas viradas para baixo, e uma faixa de luz vertical na frente da câmara da fonte; a tela do topo fica sobre o radiador.
- **Ventoinhas.** Anel em `emissive_rgb` (o mesmo material das faixas: nenhum `emissive_*` a mais), pás e miolo escuros. Nos tipos, o anel sai 20 mm da superfície (no `pc_case_mid`, 6 mm), para a parede de fora dele também brilhar vista de lado. Cada ventoinha que o site pode esconder é um objeto `part_fan_N`, e o site mostra as N primeiras pelo número de ventoinhas da peça: no `case_mid_glass`, 3 de 120 mm atrás do vidro da frente, viradas para a frente, de cima para baixo; no `case_full`, 3 de 140 mm logo atrás da malha, viradas para a frente, de cima para baixo, aparecendo pelos furos; no `case_panoramic`, 3 de 120 mm no piso, viradas para cima, da frente para trás. As demais (exaustão, cooler, radiador) são fixas, no `<id>_lod_interior`.
- **Malha e madeira.** A frente de malha é um módulo com moldura `paint_main` e barras cruzadas (passo de 9 mm, furos de ~5,5 mm, furos de verdade até o fundo escuro do módulo), sem textura. `part_front_wood` (só no `case_mid_mesh`): 7 ripas verticais de madeira no rebaixo de 8 mm da moldura, sobre a malha, sem mudar a caixa envolvente; o site mostra na "frente de madeira" e esconde nos outros.
- **`socket_gpu`.** Mesma convenção do `pc_case_mid`: a ponta do suporte traseiro da GPU-base, encostada por dentro na parede de trás, com a borda PCIe a 22 mm da parede da placa-mãe; a GPU corre ao longo de Z, girada -90° em Y pelo site, com as ventoinhas para baixo. Nos tipos a altura sai de cima para baixo: a zona do processador (cooler, memória e ventoinha de trás, 0,12 m; 0,095 m no compacto) fica sob o teto (no `case_full`, sob uma folga de 5 cm; no panorâmico, sob o radiador e as ventoinhas dele), e a GPU mais grossa aceita (3,5 slots) cabe logo abaixo dela, com pelo menos 2 cm até a cobertura da fonte ou as ventoinhas do piso. Conferido pelo `case_set.py`: a `gpu_2fan`, a `gpu_3fan`, uma de 3,5 slots e a mais comprida que cabe (até 0,40 m) não cruzam nada do gabinete.
- **GPU máxima.** Da parede de trás à da frente do corpo, por dentro (no `case_mid_glass` e no `case_full`, as ventoinhas da frente ficam no módulo da frente, fora do caminho). No `case_compact` a GPU-base de 300 mm cabe com 1 cm de folga; acima de 0,31 m (escala x 1,03) ela atravessaria a frente, e por isso o site limita o comprimento da GPU ao máximo do modelo (tabela `src/lib/models/case-models.ts`, que acompanha a escala z do gabinete; o `pc_case_mid` aceita 0,40 m).
- **Embaixo das mesas.** Todos têm até 0,58 m de altura (abaixo de 0,64, sob as travessas) e até 0,28 m de largura. Conferido pelo `case_set.py` nas seis mesas (na `desk_160_drawers`, ao lado da mesa, com a face de dentro 1 cm à direita do gaveteiro), com o gabinete espelhado no chão, a `gpu_3fan` dentro, o quarto e as duas cadeiras: nada se cruza. Posição: a do contrato ("Gabinete no chão"), corrigida pela largura: x = face interna da perna da direita - largura/2 - 0,01 quando isso fica à esquerda do contrato. O `case_panoramic` fica em 0,375 na `desk_120` e na `desk_120_drawers`, 0,475 na `desk_140` e 0,575 na `desk_160` e na `desk_l`; o `case_full` em 0,395 na `desk_120` e na `desk_120_drawers` (nas outras, no lugar do contrato). Na mesa, o panorâmico desce para o chão na `desk_120` (cobriria o mouse) e ao lado de um 34" na `desk_140` e na `desk_l`. Folga até a perna, na `desk_120`: de 0,5 cm (`case_full`) a 3,5 cm (`case_compact`); traseira a pelo menos 2 cm da parede de fundo.

## Periféricos

### Teclados

| Id | Categoria | Medida nominal (X = largura) | Observação |
| --- | --- | --- | --- |
| `keyboard_60` | `keyboard` | ~0,29 m em X | 60%, sem setas nem F |
| `keyboard_65` | `keyboard` | ~0,31 m em X | 65%, com setas |
| `keyboard_75` | `keyboard` | ~0,32 m em X | 75%, linha de F compacta |
| `keyboard_tkl` | `keyboard` | ~0,36 m em X | sem teclado numérico |
| `keyboard_full` | `keyboard` | ~0,44 m em X | o modelo-base |

Todos os formatos usam o mesmo corpo com `paint_main`, as teclas no mesmo material do `keyboard_full` e a origem no centro da base. O site escolhe o GLB pelo formato da peça (`src/lib/models/keyboard-layouts.ts`); o 96% é o `keyboard_full` estreitado.

### Desk mat e mousepad

| Id | Categoria | Medida nominal (X = largura, Z = profundidade) | Observação |
| --- | --- | --- | --- |
| `deskmat` | `deskmat` | 0,90 × 0,40 m, 3 mm de espessura | paramétrico: ver abaixo |

Um GLB só, com origem no centro da base, `paint_main`, cantos arredondados simples (raio de ~1,5 cm) e `scale_axes` `["x", "z"]`. Os tamanhos saem da escala da peça (`deskmatScale` em `src/lib/pieces/resolve.ts`):

| Tamanho | Escala X | Escala Z |
| --- | --- | --- |
| Mousepad pequeno (0,25 × 0,21 m) | 0,278 | 0,525 |
| 80 × 30 cm | 0,889 | 0,75 |
| 90 × 40 cm | 1 | 1 |
| 120 × 60 cm | 1,333 | 1,5 |

O site eleva em 3 mm tudo o que fica sobre o tapete (teclado, mouse e o que mais encostar nele), para nada atravessar nem flutuar.

O apoio de pulso (`wrist_rest`) sai do `room_decor.py`, com o quarto vestido: veja "Quarto vestido e apoio de pulso".

## Cadeiras

Duas cadeiras, `chair_gaming` e `chair_ergonomic`, ambas com a origem no eixo do pistão. O site põe a origem no `socket_chair` e gira a cadeira 180° para olhar a mesa.

| Id | Categoria | Medida nominal | Observação |
| --- | --- | --- | --- |
| `chair_gaming` | `chair` | assento a 0,45 m, 0,665 × 1,217 × 0,701 m | o encosto deixa a caixa 7 cm para trás da origem |
| `chair_ergonomic` | `chair` | até 0,66 m de largura, assento a ~0,46 m | encosto de malha com apoio de cabeça, braços, base de cinco pontas |

## Luzes

Três modelos genéricos de luz (sem marca, sem copiar produto real):

- a fita de LED e a barra de luz do monitor, de `tools/blender/light_fixtures.py`: `--kind led_strip` (padrão) gera o `led_strip` e `--kind monitor_light_bar` gera o `monitor_light_bar`;
- o painel hexagonal de LED, de `tools/blender/wall_decor.py` (o mesmo script da prateleira flutuante): `--kind hex_panel` gera o `hex_panel`.

Cada tipo é um modelo-base com categoria própria no manifesto: `led_strip`, `monitor_light_bar` e `hex_panel` (as três estão em `MODEL_CATEGORIES` de `src/lib/models/contract.ts`; sem elas, o site recusa o manifesto inteiro). Nenhuma variante publicada: um `--id` com outra medida gera uma e a registra em `tools/blender/variants.json`. Regerar com os mesmos parâmetros dá os mesmos bytes.

| Id | Categoria | Triângulos (orçamento) | GLB | `dimensions_m` (x × y × z no site) | `scale_axes` | Objeto e materiais |
| --- | --- | --- | --- | --- | --- | --- |
| `led_strip` | `led_strip` | 48 (300) | 3,1 KB | 1,00 × 0,006 × 0,012 | `["x"]` | `led_strip_body`: perfil `paint_main`, tampas `led_strip_cap` (cinza neutro), lente `emissive_strip` |
| `monitor_light_bar` | `monitor_light_bar` | 304 (500) | 4,7 KB | 0,45 × 0,073 × 0,043 | `["x"]` | `monitor_light_bar_body`: barra e grampo `paint_main`, tampas e articulação `monitor_light_bar_trim` (cinza neutro), face de luz `emissive_bar` |
| `hex_panel` | `hex_panel` | 454 (600) | 4,6 KB | 0,508 × 0,328 × 0,012 | `[]` | `hex_panel_body`: laterais, chanfro, aro e presilhas `paint_main`, face da frente de cada hexágono `emissive_hex` |

Sem `part_*` e sem `socket_*`; `params.color` verdadeiro. O `paint_main` sai em corpo claro (#f1f1f1), como nas outras peças.

### Fita de LED (`led_strip`)

- **Forma.** Perfil de alumínio em U de 12 mm de largura por 6 mm de altura, 1,00 m ao longo de X, com uma tampa de 3 mm em cada ponta (dentro do 1,00 m). A lente, levemente abaulada, vai de uma parede à outra (9,6 mm) e fica 0,5 mm recolhida na boca do canal.
- **Origem e direção da luz.** Origem no centro da face de fixação, a face plana de trás que cola na superfície. No GLB essa face fica em cima (y = 0 no site) e o corpo pendura embaixo dela (y de -0,006 a 0); a lente aponta para baixo (-Y no site). A largura corre em Z (de -0,006 a +0,006).
- **Como o site posiciona.** O modelo foi pensado para o site só girar e esticar:

  | Lugar | Origem do modelo (sistema do site) | Giro | Luz |
  | --- | --- | --- | --- |
  | Sob o tampo | na face de baixo do tampo (y = 0,72 nas mesas do contrato: tampo de 0,03 m a 0,75), perto da borda de trás ou da frente | nenhum | para o chão (-Y) |
  | Atrás do monitor | colada na traseira da carcaça (z do ponto VESA: -0,030 relativo à origem do monitor; a profundidade não escala), acima do topo do pescoço (0,04 m acima do centro do painel) | `rotation.x = +π/2` | para a parede (-Z); a face de fixação vira para +Z, contra a carcaça |
  | Borda da prateleira | na face de baixo da prateleira, junto da borda da frente | nenhum | para baixo (-Y) |

- **Comprimento.** O comprimento-base é 1,00 m e o site estica só em X: `scale.x` = comprimento em metros (de 0,2 a 2,0). A seção (12 × 6 mm) não muda; só as tampas engordam junto (3 mm × escala: 1,5 mm numa fita de 0,5 m, 4,8 mm numa de 1,6 m), o que quase não aparece. Atrás do `monitor_27_flat` cabe até ~0,46 m (a parte plana da carcaça; 0,78 da largura do painel menos o chanfro de 1 cm de cada lado).
- **Emissivo próprio.** A lente usa `emissive_strip` (cor base escura #0b0c0f, emissão #fff1d6, força 1), separado do `emissive_led` da luminária: a fita tem cor própria e não entra no centro da luz de brilho da luminária. A cor final e a intensidade vêm do site, que trata esse nome como o tipo de brilho `strip` (`GlowKind` em `src/lib/scene/lighting.ts`).
- **Prévias** (em `tools/blender/previews/`): `led_strip.png` (inteira e a ponta de perto, virada com a lente para cima) e `led_strip_context.png` (sob um tampo genérico de 1,20 × 0,60 m, 5 cm à frente da borda de trás, esticada a 1,05, de dia e de noite; atrás do `monitor_27_flat`, 0,08 m acima do centro do painel, esticada a 0,42 e girada +90° em X, com a parede 0,17 m atrás, de noite).

### Barra de luz do monitor (`monitor_light_bar`)

- **Forma.** Barra de 0,45 m ao longo de X e Ø 25 mm, com tampas de 6 mm nas pontas e, na frente-embaixo, uma face plana de luz (`emissive_bar`) de 0,438 × 0,014 m. No meio, embaixo, um grampo de 0,05 m de largura (x de -0,025 a +0,025): sela de 6 mm sobre a borda do monitor, lábio curto na frente da moldura e contrapeso que desce atrás do painel, ligado à barra por uma articulação.
- **Origem.** No ponto de apoio: o centro da borda de cima do monitor, no meio da espessura, na face de cima. A face de baixo da sela fica em y = 0 e encosta no topo do painel. Posições no sistema do site, relativas à origem:

  | Peça | Onde |
  | --- | --- |
  | Eixo da barra | y = 0,021, z = +0,0105 (acima e um pouco à frente: 0,5 mm à frente da face de dentro do lábio); topo da barra em y = 0,0335 |
  | Face de luz | centro (0, 0,0125, 0,0164); normal (0, -0,819, 0,574): para baixo, inclinada 35° da vertical para a frente (+Z) |
  | Sela | y de 0 a 0,006; z de +0,013 a -0,020 |
  | Lábio | 3 mm de espessura, face de dentro em z = +0,010, desce até y = -0,006 (só sobre a moldura de 8,5 mm, sem cobrir a tela) |
  | Contrapeso | 10 mm de espessura, face de dentro em z = -0,010 e de fora em -0,020, desce até y = -0,040 |

- **Espessura aceita e folga.** A abertura do grampo (da face de dentro do lábio à do contrapeso) é 0,020 m. Todos os monitores do manifesto têm 18 mm na borda de cima (só o painel; a carcaça começa mais abaixo e a profundidade não escala), então sobra 1 mm de cada lado. O grampo publicado abraça essa borda em vez de abrir para 30 mm: com 30 mm, o lábio ou o contrapeso ficariam soltos, a 6 ou 12 mm do painel. Monitor mais grosso, até 30 mm: gere uma variante com `--grip` (a abertura, de 0,012 a 0,032 m), por exemplo `-- --kind monitor_light_bar --id monitor_light_bar_thick --grip 0.032` (30 mm com 1 mm de folga); a barra acompanha o lábio.
- **Ponto de apoio dos monitores**, medido nos GLBs pelo `light_fixtures.py` (sistema do site: origem do monitor no centro da base, escala 1, paisagem):

  | Monitor | Ponto de apoio (x, y, z) | Borda de cima | Carcaça começa abaixo do topo |
  | --- | --- | --- | --- |
  | `monitor_27_flat` | (0, 0,4657, 0,007) | 0,018 | 0,0613 |
  | `monitor_27_curved` | (0, 0,4657, 0,007) | 0,018 | 0,0613 |
  | `monitor_ultrawide_flat` | (0, 0,4630, 0,007) | 0,018 | 0,0608 |
  | `monitor_ultrawide_curved` | (0, 0,4630, 0,0073) | 0,018 | 0,0609 |
  | `monitor_superwide_curved` | (0, 0,4665, 0,0071) | 0,018 | 0,0615 |

  O y é `lift` + `panel_h` e acompanha a escala y da peça (y × escala y); x e z não mudam. Nos curvos o z mede até 0,0073 (o gomo do centro é uma corda): use 0,007 em todos (a folga do lábio fica em 0,7 mm). Com o monitor em braço vale o mesmo ponto no sistema do monitor. Em retrato (só os planos 16:9), o ponto é o centro da borda que fica em cima, a lateral do painel, na mesma profundidade (z = 0,007); a carcaça começa 0,068 m para dentro dessa borda no `monitor_27_flat` (0,11 da largura do painel).
- **Conferido.** O contrapeso desce 0,040 m e a carcaça começa a pelo menos 0,0608 m do topo (0,052 com a escala y mínima de 0,85): sobra pelo menos 1,2 cm. O `light_fixtures.py` põe a barra 0,3 mm acima do apoio em cada um dos cinco monitores, com escala x 1 e 1,5, e testa triângulo contra triângulo (BVH): nada da barra nem do grampo entra no painel. Nos curvos a barra fica acima do topo, então as bordas do painel que vêm para a frente passam por baixo dela.
- **Escala.** `scale_axes` `["x"]`: o site pode alongar a barra para monitores largos (1,3 dá 0,585 m num ultrawide); o grampo e as tampas engordam junto (0,05 m × escala), conferido até 1,5. Não escale y nem z: a abertura e o diâmetro precisam ficar fixos.
- **Luz no tampo.** A face de luz fica ~1,25 cm acima do topo do monitor e o eixo dela (35°) chega ao tampo a ~0,70 × a altura da face sobre o tampo, à frente dela: no `monitor_27_flat` com pé (topo a 0,466 m), ~0,34 m à frente da tela. Ali fica o centro do decalque ou da luz retangular.
- **Emissivo próprio.** `emissive_bar`: cor base escura (#0b0c0f) e emissão #fff1d6, força 1; o site controla cor e intensidade. O site trata esse nome como o tipo de brilho `bar` (`GlowKind` em `src/lib/scene/lighting.ts`), com teto de luminância e a spot sem sombra que ilumina o tampo.
- **Prévias** (em `tools/blender/previews/`): `monitor_light_bar.png` (3/4 e o grampo de perto) e `monitor_light_bar_context.png` (sobre o `monitor_27_flat` com um tampo genérico: pela frente, por trás, com o contrapeso, e de noite, com a luz no tampo).

### Painel hexagonal de LED (`hex_panel`)

A face de trás fica no plano da parede (z = 0 no site) e o painel cresce para +Z do site, sem giro: o site põe a origem na parede e pronto.

- **Forma.** Sete hexágonos de 0,12 m de ponta a ponta (0,104 m de face a face) e 0,012 m de espessura, com as pontas para os lados (face reta em cima e embaixo) e vão de 8 mm entre os vizinhos, num arranjo de colmeia que sobe da esquerda para a direita (genérico). Cada hexágono: borda de trás recuada 3 mm (faz sombra na parede, o painel parece solto), lateral reta, chanfro de 2 mm na frente e aro de 5 mm em `paint_main` em volta da face de luz (`emissive_hex`, um hexágono de 0,104 m de ponta a ponta, 0,090 de face a face). Uma presilha de 3,2 × 2 cm, 4 mm de espessura, atrás de cada par vizinho (nove), aparece no vão. A face de trás não existe na malha.
- **Origem.** No centro da caixa do conjunto, na face de trás (a parede): no site, o painel vai de x -0,254 a +0,254, de y -0,164 a +0,164 e de z 0 (parede) a 0,012 (frente). Largura total 0,508 m, altura total 0,328 m. O site põe a origem na parede, no centro desejado do painel, sem giro.
- **Centros dos hexágonos** (site, x e y relativos à origem): (-0,194, -0,056), (-0,097, -0,112), (-0,097, 0), (0, 0,056), (0,097, 0), (0,097, 0,112), (0,194, 0,056). A face de luz fica em z = 0,012, com a normal para +Z.
- **Escala.** `scale_axes` `[]`: esticar um eixo deixa os hexágonos ovais. Outro tamanho de hexágono: variante com `--radius` (centro à ponta, 0,04 a 0,10), `--depth` e `--gap`.
- **Sob a prateleira.** No `wall_decor_context.png` o topo do painel fica 0,08 m abaixo da face de baixo da prateleira (a fita pendura só 6 mm) e o centro 0,12 m à esquerda do centro dela. Deixe pelo menos 3 cm entre o topo do painel e a face de baixo da prateleira.
- **Emissivo próprio.** `emissive_hex`: cor base escura (#0b0c0f) e emissão #3d5afe (acento), força 1; o site controla cor (a do painel ou a da luz do quarto) e intensidade. O site trata esse nome como o tipo de brilho `hex` (`GlowKind` em `src/lib/scene/lighting.ts`). Brilho por bloom e decalque aditivo na parede atrás (o painel tem 0,51 × 0,33 m); nenhuma luz dinâmica é obrigatória.
- **Prévias** (em `tools/blender/previews/`): `hex_panel.png` (de dia e de noite, com bloom) e `wall_decor_context.png` (a prateleira na parede a 1,40 m, acima de uma mesa genérica de 0,75 m, com o painel sob ela e a fita de 0,58 m na borda, de dia e de noite; gravada pelo `wall_decor.py` quando os dois GLBs e o `led_strip.glb` existem).

## Prateleira e acessórios

### Prateleira flutuante (`wall_shelf`)

Modelo genérico de parede (sem marca, sem copiar produto real), de `tools/blender/wall_decor.py`: `--kind wall_shelf` (padrão) gera o `wall_shelf`. É um modelo-base com categoria própria no manifesto, `wall_shelf` (em `MODEL_CATEGORIES` de `src/lib/models/contract.ts`; sem ela, o site recusa o manifesto inteiro). Nenhuma variante publicada: um `--id` com outra medida gera uma e a registra em `tools/blender/variants.json`. Regerar com os mesmos parâmetros dá os mesmos bytes. A face de trás fica no plano da parede (z = 0 no site) e a prateleira cresce para +Z do site, sem giro: o site põe a origem na parede e pronto.

| Id | Categoria | Triângulos (orçamento) | GLB | `dimensions_m` (x × y × z no site) | `scale_axes` | Objeto e materiais |
| --- | --- | --- | --- | --- | --- | --- |
| `wall_shelf` | `wall_shelf` | 66 (800) | 2,4 KB | 0,80 × 0,025 × 0,20 | `["x"]` | `wall_shelf_body`: a tábua inteira em `paint_main` |

Sem `part_*`; `params.color` verdadeiro. O `paint_main` sai em corpo claro (#f1f1f1), como nas outras peças.

- **Forma.** Tábua de 0,80 m (X) × 0,20 m de fundo × 0,025 m de espessura, quinas da frente chanfradas em planta (6 mm) e chanfro leve de 2 mm em todas as arestas. Sem mão-francesa nem suporte aparente (fixação embutida, como numa prateleira flutuante). A face de trás, encostada na parede, não existe na malha.
- **Origem.** No centro da borda de trás, na face de baixo: no site, a tábua vai de x -0,40 a +0,40, de y 0 a 0,025 e de z 0 (parede) a 0,20 (frente). O site põe a origem na parede, na altura da face de baixo da prateleira, sem giro.
- **Escala.** `scale_axes` `["x"]`: o site pode encurtar ou alongar a prateleira para a mesa (0,6 m = escala 0,75; 1,2 m = 1,5). Os encaixes acompanham (x × escala) e os chanfros das pontas engordam um pouco, o que quase não aparece. Não escale y nem z.
- **Encaixes** (empties `socket_*`, sem rotação; posições no sistema do site, relativas à origem, na escala 1):

  | Encaixe | Posição (x, y, z) | Largura útil | Uso |
  | --- | --- | --- | --- |
  | `socket_item_1` | (-0,30, 0,025, 0,10) | 0,20 m em x (de -0,40 a -0,20; a quina da frente perde 6 mm), até 0,18 m em z | objeto sobre a prateleira, apoiado na face de cima |
  | `socket_item_2` | (-0,10, 0,025, 0,10) | 0,20 m em x (de -0,20 a 0), até 0,18 m em z | idem |
  | `socket_item_3` | (0,10, 0,025, 0,10) | 0,20 m em x (de 0 a 0,20), até 0,18 m em z | idem |
  | `socket_item_4` | (0,30, 0,025, 0,10) | 0,20 m em x (de 0,20 a 0,40), até 0,18 m em z | idem |
  | `socket_hang_left` | (-0,35, 0, 0,20) | 0,10 m em x (de -0,40 a -0,30) | planta pendente, presa na quina da frente embaixo e caindo para baixo |
  | `socket_hang_right` | (0,35, 0, 0,20) | 0,10 m em x (de 0,30 a 0,40) | idem, do lado direito |
  | `socket_strip` | (0, 0, 0,185) | fita de até 0,76 m (largura - 0,04); com plantas pendentes, até 0,58 m | fita de LED sob a borda da frente |

  Os itens ocupam um quarto da largura cada (0,20 m × escala x), centrados no encaixe; até 0,18 m de fundo deixa 1 cm até a parede e até a frente. Um objeto mais largo que 0,20 m ocupa dois encaixes (o site usa o encaixe do meio dos dois ou recusa com aviso). Os encaixes de baixo (`socket_hang_*` e `socket_strip`) ficam na face de baixo (y = 0).
- **Fita sob a prateleira.** A `led_strip` entra no `socket_strip` **sem giro** (como sob o tampo): a origem dela é o centro da face de fixação, então ela cola na face de baixo, pendura 6 mm (y de -0,006 a 0) e a lente aponta para o chão. Com 12 mm de largura, vai de z 0,179 a 0,191, a 9 mm da borda da frente (fora do chanfro de 2 mm). `scale.x` da fita = comprimento em metros: até 0,76 sem plantas pendentes; com planta pendente em algum `socket_hang_*`, até 0,58 (pontas em x ±0,29, 1 cm antes da faixa do gancho). Na prateleira escalada, até (0,80 × escala) - 0,04.
- **Altura na parede (sugestão).** O site decide; a prateleira não pode cruzar o pôster (borda de baixo a 1,30 m na parede de fundo) nem os monitores. Com 0,025 m de espessura e itens de até ~0,25 m, a face de baixo entre 1,45 e 1,60 m deixa a prateleira acima de um 27" com pé (topo a 1,216 m).
- **Prévias** (em `tools/blender/previews/`): `wall_shelf.png` (de cima, com cubinhos coral nos encaixes, e virada, com os encaixes de baixo e a `led_strip` de 0,76 m no `socket_strip`) e `wall_decor_context.png` (com o painel hexagonal: veja "Painel hexagonal de LED").

### Acessórios

Dez acessórios genéricos (sem marca, sem copiar produto nem personagem real), de um script só, `tools/blender/accessories.py`, um modelo-base por `--kind`. Nenhuma variante publicada: um `--id` com outra medida gera uma e a registra em `tools/blender/variants.json`. Regerar com os mesmos parâmetros dá os mesmos bytes (conferido). Categorias próprias no manifesto, uma por tipo: `clock`, `speaker`, `mic_arm`, `webcam`, `headset_stand`, `gamepad` e `figure` (todas em `MODEL_CATEGORIES` de `src/lib/models/contract.ts`); a luminária pequena reaproveita `lamp` e as duas plantas reaproveitam `plant`, com limite próprio em `MODEL_BUDGET` (`lamp_small` 1.000, `plant_hanging` 2.000, `plant_shelf` 1.200). Todos com `paint_main` (`params.color` verdadeiro), sem `part_*` e com `scale_axes` `[]` (só escala uniforme: esticar um eixo deixa cones, cúpulas e vasos ovais e desfaz os encaixes). Cada GLB é um objeto só, `<id>_body`.

| Id | Categoria | Triângulos (orçamento) | GLB | `dimensions_m` (x × y × z no site) | Origem | Onde vai | Encaixes e emissivos |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `clock_retro` | `clock` | 924 (1.200) | 8,4 KB | 0,128 × 0,139 × 0,054 | centro da base, entre os pés | mesa ou prateleira (`socket_item_*`) | nenhum |
| `lamp_small` | `lamp` | 704 (1.000) | 5,1 KB | 0,14 × 0,18 × 0,14 | centro da base | mesa (extra da mesa) ou prateleira | cúpula `emissive_accent`, sem luz |
| `speaker` | `speaker` | 514 (1.200) | 6,3 KB | 0,10 × 0,165 × 0,128 | centro da base | mesa, um par ao lado do monitor | nenhum |
| `mic_arm` | `mic_arm` | 1.010 (1.800) | 8,0 KB | 0,072 × 0,423 × 0,554 | borda de trás do tampo, na face de cima, no meio do grampo | borda de trás do tampo | nenhum |
| `webcam` | `webcam` | 524 (600) | 6,0 KB | 0,085 × 0,079 × 0,043 | ponto de apoio da `monitor_light_bar` (centro da borda de cima do monitor, meio da espessura, face de cima) | topo do monitor | nenhum |
| `headset_stand` | `headset_stand` | 584 (700) | 4,8 KB | 0,12 × 0,271 × 0,12 | centro da base | mesa | `socket_headset` em (0, 0,0885, 0) |
| `gamepad` | `gamepad` | 1.156 (1.500) | 10,7 KB | 0,156 × 0,038 × 0,114 | centro da caixa em planta, na mesa | mesa | nenhum |
| `figure` | `figure` | 792 (1.200) | 8,7 KB | 0,089 × 0,15 × 0,072 | centro da base redonda | mesa ou prateleira | olhos `emissive_accent`, sem luz |
| `plant_hanging` | `plant` | 1.449 (2.000) | 14,1 KB | 0,163 × 0,472 × 0,189 | centro da base do vaso (y = 0 é a face de cima da prateleira) | prateleira, num `socket_item_*` | nenhum |
| `plant_shelf` | `plant` | 602 (1.200) | 6,5 KB | 0,084 × 0,13 × 0,078 | centro da base do vaso | prateleira ou mesa | nenhum |

Caixas no sistema do site (x, y, z), relativas à origem: `clock_retro` x ±0,064, y 0 a 0,139, z ±0,027; `lamp_small` ±0,07, 0 a 0,18, ±0,07; `speaker` ±0,05, 0 a 0,165, z -0,06 a +0,068 (o woofer e o tweeter saem 8 mm da frente); `mic_arm` x ±0,036, y -0,062 a 0,361, z -0,008 a 0,546; `webcam` x ±0,0425, y -0,040 a 0,039, z -0,020 a 0,023; `headset_stand` ±0,06, 0 a 0,2715, ±0,06; `gamepad` x ±0,078, y 0 a 0,0385, z -0,0625 a 0,0517; `figure` ±0,0445, 0 a 0,15, ±0,036; `plant_hanging` x -0,067 a 0,096, y -0,36 a 0,112, z -0,054 a 0,135; `plant_shelf` x -0,039 a 0,046, y 0 a 0,13, z ±0,039.

#### Materiais

`paint_main` no corpo que o site pinta: caixa do relógio (cor padrão coral), base e haste da luminária (madeira), caixa de som (madeira), braço e grampo do microfone (escuro), corpo e grampo da webcam (escuro), base, haste e apoio do suporte (escuro), corpo do controle (escuro), corpo do robô (claro), vasos (claro na pendente, coral na de prateleira). As cores padrão só aparecem quando o site não aplica outra cor. O resto em materiais `<id>_*` de cores da paleta: mostrador `clock_retro_face` (papel), ponteiros e marcas `clock_retro_hands`, sinos, pés e martelo `clock_retro_metal`; frente `speaker_baffle`, aros `speaker_trim`, cones `speaker_cone`; articulações, molas, grampo de baixo e grade do microfone `mic_arm_metal`, corpo do microfone `mic_arm_mic`; aro da lente e dobradiça `webcam_trim`, vidro `webcam_lens`, reflexo e luz de aviso `webcam_glint` (acento, sem emissão); faixa macia do apoio e anel do pé `headset_stand_pad`; cruz, gatilhos e botões do meio `gamepad_button`, quatro botões e botão central `gamepad_accent`, direcionais `gamepad_stick`; base de exposição `figure_stand`, articulações, visor e orelhas `figure_trim`, luz do peito e antena `figure_detail`; terra `<id>_soil`, folhas e ramos `<id>_leaf` (verde da paleta; variante com `--leaf-color`), flor do cacto `plant_shelf_flower`.

#### Notas por modelo

- **`clock_retro`.** Despertador de dois sinos: corpo redondo de 0,10 m de diâmetro e 0,04 m de espessura, de frente (+Z), mostrador claro com 12 marcas e ponteiros em 10h10, sinos a 40° do topo, martelo no meio e dois pés abertos com bolinhas. `--diameter` escala tudo (0,07 a 0,14).
- **`lamp_small`.** Luminária cogumelo de 0,18 m: base de Ø 0,10, haste e cúpula de Ø 0,14. A cúpula inteira (de cima e de baixo) é `emissive_accent`: brilha e entra no bloom, mas não acende luz (o site trata `emissive_accent` como um tipo de brilho próprio, `accent`, sem luz: mantém a cor do GLB e só ajusta a intensidade, discreta de dia e mais forte à noite). Não confundir com o `emissive_led` da `lamp_desk`, que move uma luz.
- **`speaker`.** Caixa de 0,10 × 0,165 × 0,12 m com chanfro, frente escura, woofer de Ø 0,08 (aro, borda e cone) a 38% da altura e tweeter de cúpula a 80%. É simétrica em X: o par é o mesmo modelo, o da direita com `scale.x = -1` (ou sem espelho). Ao lado de um 27" (meia largura 0,3075), centros em x = ±0,38 do centro do monitor deixam ~2 cm de folga.
- **`mic_arm`.** Pose fixa, no plano x = 0, vindo para a frente (+Z). Grampo em C de 0,05 m (x ±0,025): placa de 10 mm sobre o tampo, de 0,05 m à frente da borda até 8 mm atrás dela (sobra 1,2 cm até a parede); embaixo, mordente e parafuso só nos primeiros 0,024 m a partir da borda (a travessa de trás das mesas começa a 0,03), manípulo até 0,062 m abaixo da face de cima; tampo de 0,03 m. O site põe a origem em (x, 0,75, borda de trás), ou seja, z = -0,30 nas mesas do contrato, e pode girar em Y para apontar o microfone. Posições (site, relativas à origem): pivô do pé (0, 0,075, 0,03), cotovelo (0, 0,347, 0,157), ponta do braço (0, 0,319, 0,476), centro do microfone (0, 0,259, 0,476), frente da grade (0, 0,271, 0,546). **Alcance:** o microfone fica 0,48 m à frente da borda de trás (a grade chega a 0,55) e o centro dele 0,26 m acima do tampo (1,01 m do chão), levantado 10° para quem senta. Numa mesa de 0,60 m o microfone fica 0,18 m antes da borda da frente; ponha o grampo ao lado do monitor (por exemplo x = -0,53 com giro de +15° em Y, como no `accessories_context.png`), nunca atrás dele: o braço sobe de 0,075 a 0,36 m acima do tampo e cruzaria o painel.
- **`webcam`.** Corpo em cápsula de 0,085 × Ø 0,029 m sobre uma dobradiça, lente de Ø 0,015 na frente (+Z), centro da lente em y = 0,0245 (site), vidro em z = 0,023. O grampo é o mesmo da `monitor_light_bar` (`light_fixtures.clamp_profile`, abertura de 0,020 m, contrapeso de 0,040 m), com 0,04 m de largura: a origem vai no ponto de apoio dos monitores da tabela da barra (por exemplo (0, 0,4657, 0,007) no `monitor_27_flat`; y × escala y) e vale a mesma conferência de folga (lábio na moldura, contrapeso acima da carcaça). `--grip` até 0,032 para monitores mais grossos. **Não divide o topo com a barra de luz:** os dois usam o mesmo ponto; com a barra, ponha a webcam fora dela (centro em |x| ≥ 0,225 + 0,0425 + 0,005 = 0,27; a webcam vai até |x| = 0,3125, então só cabe em monitores com meia largura de pelo menos 0,32: ultrawide e superwide) ou não mostre um dos dois.
- **`headset_stand`.** Base de Ø 0,12, haste de Ø 0,018 e apoio curvo de 0,044 m de largura (Y) e 12 mm de espessura no raio de dentro da almofada do arco do `headset_basic` (0,0693 m, tirado de `headset_basic.py`), de 50° a 130°, com faixa macia de 0,028 m em cima. Topo do apoio em y = 0,2715. **`socket_headset`** em (0, 0,0885, 0): o site põe a origem do `headset_basic` ali, sem giro (o headset herda o giro do suporte); a almofada do arco (0,183 acima da origem do headset em qualquer largura: a escala x do site não muda a altura) encosta no apoio, as conchas ficam 0,0885 acima do tampo, dos dois lados da haste (4 cm de folga), e o microfone do headset aponta para +Z. Conferido no `headset_stand.png`.
- **`gamepad`.** Controle genérico de layout simétrico deitado na mesa, pegadas para +Z (para quem senta) e gatilhos de ombro para trás: corpo de 0,156 × 0,114 m e 26 mm de espessura com chanfro, cruz, quatro botões, dois direcionais, dois botões do meio e um central. `--scale` de 0,8 a 1,25. O site pode girar em Y (no contexto, -12°).
- **`figure`.** Robozinho de vinil de 0,15 m sobre uma base de exposição de Ø 0,072: cabeça grande com visor escuro e olhos `emissive_accent`, antena, orelhas, tronco com luz no peito (acento, sem emissão), braços e pés. Personagem inventado. `--height` escala tudo (0,08 a 0,25).
- **`plant_hanging`.** Vaso de Ø 0,108 e 0,085 m de altura, roseta de sete folhas e cinco ramos que saem da terra, passam sobre a borda do vaso, atravessam a prateleira por cima, viram a borda da frente e caem. **Feita para um `socket_item_*` da `wall_shelf`** (a borda da frente fica 0,10 m à frente da origem e a parede 0,10 m atrás). **Quanto cai e para que lado:** o ramo mais longo desce 0,36 m abaixo da base (da face de cima da prateleira; `--drop` de 0,15 a 0,50), os outros 0,28, 0,23, 0,18 e 0,11. Abaixo do tampo da prateleira, tudo fica à frente da borda (z de 0,110 a 0,135, pelo menos 1 cm à frente dela) e cai para a frente e um pouco para a direita: x de -0,067 a +0,096 (para cair para a esquerda, espelhe com `scale.x = -1`). O `build` recusa ramo ou folha abaixo de 6 mm do tampo atrás da borda, a menos de 1 cm da parede ou atravessando a borda do vaso. Com a prateleira de 0,025 m, a parte que pendura vai de 0,025 a 0,36 m abaixo do topo dela; num `socket_item_4` (x = 0,30) com a prateleira a 1,52 m, as pontas param em 1,185 m e a x ≥ 0,335, ao lado de um 27" (borda em x = 0,3075, topo a 1,216): conferido no `accessories_context.png`. Em cima de um ultrawide (meia largura 0,407) as pontas cruzariam o painel: suba a face de baixo da prateleira para pelo menos o topo do monitor + 0,335 (0,36 - 0,025) ou desloque a prateleira para o lado.
- **`plant_shelf`.** Cacto de gomos (nove gomos, 0,072 m acima da terra) com um filhote de sete gomos ao lado e uma flor clara no topo, num vaso de Ø 0,078 e 0,06 m de altura (coral, tipo terracota): 0,13 m no total, bem menor que a `plant_small` (0,241). `--height` escala tudo.

#### Prévias

Em `tools/blender/previews/`: `clock_retro.png`, `lamp_small.png`, `speaker.png`, `gamepad.png`, `figure.png` e `plant_shelf.png` (3/4); `headset_stand.png` (sozinho, com o `headset_basic` no `socket_headset` e de lado), `webcam.png` (sozinha e sobre o `monitor_27_flat`, pela frente e por trás), `mic_arm.png` (sozinho e num pedaço de tampo de 0,03 m, pela frente e por trás) e `plant_hanging.png` (sozinha e no `socket_item_4` de uma `wall_shelf` na parede). `accessories_sheet.png`: todos na mesma escala sobre um tampo, da esquerda para a direita microfone, relógio, luminária, caixa de som, `monitor_27_flat` com a webcam e `keyboard_full` na frente, a outra caixa (espelhada), suporte com headset, controle, figura, cacto e planta pendente na borda da frente. `accessories_context.png`: `desk_120` com monitor, webcam, teclado, par de caixas, microfone, luminária, suporte com headset e controle, e a `wall_shelf` a 1,52 m com cacto, figura, relógio e planta pendente, de dia e de noite (bloom). Gerar: `accessories.py -- --sheets`, depois de publicar os dez.

## Quarto

### Quarto básico (`room_basic`)

No sistema do site, com a origem da mesa em (0, 0, 0): canto com duas paredes de 2,8 m de altura. Parede de fundo no plano z = -0,32 (face para +Z), de x = -1,2 a 2,8. Parede da esquerda no plano x = -1,2 (face para +X), de z = -0,32 a 3,68. Chão de 4,0 x 4,0 m, de x -1,2 a 2,8 e de z -0,32 a 3,68. Frente e direita abertas (é de onde a câmera olha). A origem do GLB do quarto é a mesma da mesa, para o site colocar os dois em (0, 0, 0). Parede com `paint_main` (o site aplica `quarto.cor_parede`); chão em material próprio. O pôster fica na parede de fundo com a borda de baixo a 1,30 m.

### Quadros

Os quadros reaproveitam o `poster_frame`, sem modelo próprio. O `poster_frame.py` aceita outras medidas só como variante (`--width`, `--height`, `--depth`, com `--id` próprio, por exemplo `poster_a2` de 0,42 × 0,59). No manifesto, o `poster_frame` declara `scale_axes` `["x", "y"]` (gravado pelo `poster_frame.py`), então o site pode escalá-lo pela escala da peça, com a mesma escala em x e y (0,75 a 1,5): a moldura de 2 cm vira 1,5 a 3 cm, sem deformar a arte.

### Quarto vestido e apoio de pulso

Seis modelos genéricos (sem marca, sem copiar produto real), de um script só, `tools/blender/room_decor.py`, um modelo-base por `--kind`. Cada tipo tem categoria própria no manifesto: `rug`, `stool`, `slat_panel`, `dreamcatcher`, `star_projector` e `wrist_rest` (todas em `MODEL_CATEGORIES` de `src/lib/models/contract.ts` e em `CATEGORIES` do kit, com o orçamento em `TRIANGLE_BUDGET`). Nenhuma variante publicada: um `--id` com outra medida gera uma e a registra em `tools/blender/variants.json`. Regerar com os mesmos parâmetros dá os mesmos bytes (conferido nos seis). Cada GLB é um objeto só, `<id>_body`, com `paint_main` (`params.color` verdadeiro), sem `part_*` e sem `socket_*`. Frente -Y no Blender (+Z no site).

| Id | Categoria | Triângulos (orçamento) | GLB | `dimensions_m` (x × y × z no site) | `scale_axes` | Origem | Onde vai | Emissivos |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `rug_fluffy` | `rug` | 378 (400) | 2,9 KB | 1,622 × 0,015 × 1,122 | `["x", "z"]` | centro, no chão (y = 0) | chão, sob a mesa e a cadeira | nenhum |
| `stool` | `stool` | 730 (900) | 5,0 KB | 0,386 × 0,42 × 0,386 | `[]` | centro da base, no chão | chão, sob a mesa | nenhum |
| `slat_panel` | `slat_panel` | 310 (600) | 2,8 KB | 1,20 × 1,00 × 0,03 | `["x", "y"]` | centro da face de trás, no plano da parede | parede | nenhum |
| `dreamcatcher` | `dreamcatcher` | 748 (800) | 9,5 KB | 0,25 × 0,552 × 0,013 | `[]` | o prego, no alto, no plano da parede | parede | nenhum |
| `star_projector` | `star_projector` | 492 (600) | 5,0 KB | 0,11 × 0,113 × 0,111 | `[]` | centro da base | mesa (extra) ou prateleira (`socket_item_*`) | cúpula `emissive_accent`, sem luz |
| `wrist_rest` | `wrist_rest` | 250 (300) | 2,2 KB | 0,44 × 0,02 × 0,08 | `["x"]` | centro da base | tampo ou desk mat, na frente do teclado | nenhum |

Caixas no sistema do site (x, y, z), relativas à origem: `rug_fluffy` x ±0,811, y 0 a 0,015, z ±0,561 (a borda irregular passa até 1,1 cm do contorno nominal de 1,60 × 1,10); `stool` ±0,193, 0 a 0,42, ±0,193; `slat_panel` x ±0,60, y ±0,50, z 0 (parede) a 0,03; `dreamcatcher` x ±0,125, y -0,549 a +0,0035 (cabeça do prego), z 0 (parede) a 0,013; `star_projector` x ±0,055, y 0 a 0,113, z -0,055 a +0,0565 (o botão sai 1,5 mm na frente); `wrist_rest` x ±0,22, y 0 a 0,02, z ±0,04.

#### Materiais

`paint_main` no que o site pinta, com a cor padrão do GLB: pelo do tapete (`body_light`, rugosidade 0,9), almofada e botão do banquinho (`neutral_gray`, 0,9), ripas do painel (`wood`), aro do apanhador (`wood`), base do projetor (`body_dark`) e apoio de pulso (`body_dark`, 0,9, como o `deskmat`). O resto em materiais `<id>_*` de cores da paleta: tampo e pés do banquinho `stool_wood`; fundo de feltro do painel `slat_panel_felt` (escuro, 0,9); fios da trama, laço e cordões das penas `dreamcatcher_string` (papel), penas `dreamcatcher_feather` (claro), contas `dreamcatcher_bead` (acento) e cabeça do prego `dreamcatcher_metal`; botão do projetor `star_projector_button`. A cúpula do projetor é `emissive_accent` (base clara, emissão #e8735c): brilha e entra no bloom, mas não move luz. O site trata esse nome como o tipo de brilho `accent` (`GlowKind` em `src/lib/scene/lighting.ts`), como na `lamp_small`: mantém a cor do GLB (coral) e só ajusta a intensidade, discreta de dia e mais forte à noite.

#### Notas por modelo

- **`rug_fluffy`.** Tapete felpudo de 1,60 × 1,10 m e 15 mm de pelo, cantos arredondados (raio de 0,14 m). Contorno de 76 pontos com onda e tufos de até 1 cm (semente fixa: sempre a mesma borda); a borda sobe em três fileiras (pé 3 mm para fora, tufo a 72% da altura e ombro 15 mm para dentro) até um tampo plano de um polígono só. Sem face de baixo: fica sempre no chão; a borda de baixo coincide com o chão (y = 0) só numa aresta, sem briga de profundidade. **No site:** a origem vai no chão, no centro desejado; no contexto, (0, 0, 0,50) põe o tapete de x -0,81 a 0,81 e de z -0,06 a 1,06, sob a cadeira (`socket_chair` em z = 0,55) e a metade da frente da mesa. O que fica em cima (rodas da cadeira, pés da mesa, banquinho, gabinete no chão) **não sobe**: afunda os 15 mm no pelo, como num tapete felpudo de verdade (as faces do tapete dentro dessas peças ficam escondidas por elas). Escala x e z como no desk mat (1,20 × 0,80 = 0,75 × 0,727; 2,0 × 1,4 = 1,25 × 1,27); de 0,6 a 1,6 os cantos viram quartos de elipse sem parecer tortos; a altura não escala. `--width`, `--depth` e `--height` geram variantes.
- **`stool`.** Pufe redondo: almofada estofada de Ø 0,38 (0,386 na barriga da lateral) de 0,12 a 0,42 m, com rolo de 2 cm embaixo, rolo de 5 cm em cima, tampo levemente abaulado e botão numa covinha no meio, sobre um tampo de madeira de Ø 0,30 e 2 cm e quatro pés afunilados (Ø 28 a 20 mm), abertos para fora, com a sola rente ao chão. **Cabe sob qualquer mesa:** a travessa mais baixa das mesas fica a 0,66 m (0,24 m de folga) e as pernas da `desk_120` têm a face de dentro em x = ±0,525 e z = ±0,225. No contexto, centro em (0,26, 0, -0,03) (à direita, com o gabinete fora do chão); com o gabinete no chão à direita (x = 0,40) ou com a `desk_120_drawers` (gaveteiro à esquerda, x de -0,555 a -0,155), use o outro lado. O banquinho em z = -0,03 vai até z = 0,163 e não encosta na cadeira no `socket_chair` (conferido no `room_decor_sheet.png`). `--diameter` (0,30 a 0,50) e `--height` (0,32 a 0,50).
- **`slat_panel`.** Fundo de feltro escuro de 8 mm e 30 ripas de 27 mm de largura e 22 mm de espessura, passo de 40 mm (meio vão de feltro nas pontas), de cima a baixo; frente das ripas em z = 0,03. **Escala:** y à vontade (só alonga as ripas); x de 0,75 a 1,5 (ripas de 20 a 40 mm, ainda parece painel ripado). Para larguras fora disso, `--width` (0,40 a 2,30 m) refaz a conta das ripas com o mesmo passo. **No site:** a origem vai no plano da parede, no centro desejado, sem giro na parede de fundo (+90° em Y na parede da esquerda). No contexto, atrás da mesa em (0, 1,30, -0,32): de x -0,60 a 0,60 e de y 0,80 a 1,80. **A frente do painel (z = -0,29) fica 1 cm à frente da borda de trás do tampo (z = -0,30):** atrás da mesa, a borda de baixo precisa ficar acima do tampo e dos grampos que passam 8 mm atrás da borda (y ≥ 0,78; no contexto, 0,80). O poste do `monitor_arm` (traseira em z = -0,2825) passa a 7,5 mm da frente das ripas. Prateleira, painel hexagonal e pôster na frente do painel somam 0,03 ao z da parede; senão, ponha o painel à direita da mesa (x ≥ 0,80).
- **`dreamcatcher`.** Aro de Ø 0,25 (tubo de 6 mm encostado na parede), trama de fios planos de 2,5 mm em quatro voltas amarradas no meio dos fios da volta anterior, sobre oito pontos do aro (buraco no meio), laço até o prego e uma conta no alto do aro; cinco cordões com conta e pena (0,165 m a do meio, 0,14 e 0,11 as dos lados), a do meio chegando a 0,549 m abaixo do prego. Fios e penas ficam no plano do meio do aro e só têm a face da frente (a de trás encosta na parede). **No site:** a origem é o prego, no plano da parede, na altura dele; tudo pende abaixo (y negativo). No contexto, na parede de fundo à direita da mesa em (0,95, 1,80, -0,32), até 1,25 m. Na parede da esquerda, +90° em Y, longe da janela (z de 0,15 a 0,85, y de 0,92 a 1,85). `--diameter` (0,15 a 0,40) escala tudo.
- **`star_projector`.** Base de Ø 0,11 e 0,055 m com borda de baixo chanfrada e botão na frente, cúpula abaulada de Ø 0,09 e 0,058 m em `emissive_accent`: 0,113 m no total. **As estrelas na parede e no teto são do site** (pontos gerados em shader, só na qualidade Alta), não do modelo. Origem no centro da base; vai na mesa (`socket_extra` ou na frente à esquerda) ou num `socket_item_*` da `wall_shelf` (0,11 m cabe nos 0,20 × 0,18 m). `--scale` de 0,7 a 1,6.
- **`wrist_rest`.** Almofada de 0,44 × 0,08 m e **0,020 m de altura**, cantos de 25 mm de raio: lateral reta até 8,4 mm, ombro arredondado e tampo plano 16 mm para dentro (lê como abaulado). Sem face de baixo. **No site:** na frente do teclado, no mesmo x dele; centro em z = z do teclado + fundo do teclado / 2 + 0,003 + 0,04 (com o `keyboard_full` em z = 0,15: z = 0,258, borda da frente em 0,298, 2 mm antes da borda da frente da mesa de 0,60); y = tampo + 0,003 sobre o desk mat (a regra de +3 mm), ou o tampo sem ele. Escala x = largura do teclado / 0,44 (0,66 no 60% de 0,29 m a 1 no completo); os cantos viram elipses de 16 a 25 mm, sem parecer tortos. `--width`, `--depth` e `--height` geram variantes.

#### Prévias

Em `tools/blender/previews/`: `rug_fluffy.png` e `stool.png` (3/4); `slat_panel.png` (sozinho e numa parede escura), `dreamcatcher.png` (sozinho e numa parede escura), `star_projector.png` (de dia e de noite, com bloom) e `wrist_rest.png` (sozinho e na frente do `keyboard_full` sobre o `deskmat`). `room_decor_sheet.png`: os seis no `room_basic` com `desk_120`, `chair_gaming`, `monitor_27_flat`, `deskmat`, `keyboard_full` e `mouse_basic` (tapete sob a cadeira e a mesa, banquinho sob a mesa, painel ripado atrás da mesa, apanhador na parede de fundo, projetor no `socket_extra`, apoio de pulso na frente do teclado), de dia e de noite, mais o tampo de perto e o vão sob a mesa. Gerar: `room_decor.py -- --sheets`, depois de publicar os seis.

## Interior do PC

Peças internas para ver o PC por dentro: pelo vidro, nas qualidades Alta e Média, e no modo "Por dentro". As opções do interior e as regras de combinação do site ficam em `src/lib/pieces/interior.ts`. Cada família sai de um script paramétrico em `tools/blender/`, com as variantes no `FAMILY` do script e registradas em `tools/blender/variants.json`. Sem marca, logotipo ou cópia de produto real: volumes genéricos com medidas reais (placas ATX 305 × 244 mm, mATX 244 × 244 e ITX 170 × 170; pente de 133 mm; fonte ATX 150 × 86 × 140 e SFX 125 × 63,5 × 100; ventoinhas de 120 e 140 × 25 mm; radiador com ventoinhas × 120 mm + 35 mm dos tanques).

### Modelos

Triângulos do GLB (entre parênteses, o limite do modelo); medidas `dimensions_m` (x × y × z do site, em metros).

| Id | Script | Categoria | Triângulos | GLB | Medidas | Encaixes e partes |
| --- | --- | --- | --- | --- | --- | --- |
| `mb_atx` | `motherboard.py` | `motherboard` | 800 (3.000) | 7,4 KB | 0,036 × 0,305 × 0,244 | `socket_cpu`, `socket_ram_1` a `_4`, `socket_pcie_x16`, `socket_24pin` |
| `mb_matx` | `motherboard.py` | `motherboard` | 790 (3.000) | 7,4 KB | 0,036 × 0,244 × 0,244 | os mesmos da ATX |
| `mb_itx` | `motherboard.py` | `motherboard` | 520 (3.000) | 6,1 KB | 0,036 × 0,17 × 0,17 | `socket_ram_1` e `_2`; os outros iguais |
| `cooler_tower` | `cpu_cooler.py` | `cpu_cooler` | 1.504 (2.500) | 12,4 KB | 0,156 × 0,128 × 0,077 | nenhum |
| `cooler_tower_dual` | `cpu_cooler.py` | `cpu_cooler` | 2.024 (3.500) | 14,4 KB | 0,156 × 0,128 × 0,119 | nenhum |
| `cooler_low` | `cpu_cooler.py` | `cpu_cooler` | 1.108 (1.500) | 11,0 KB | 0,05 × 0,092 × 0,092 | nenhum |
| `aio_pump` | `cpu_cooler.py` | `cpu_cooler` | 754 (1.500) | 8,8 KB | 0,036 × 0,076 × 0,06 | `socket_hose_a`, `socket_hose_b`; `part_pump_ring`, `part_pump_screen` |
| `aio_rad_120` | `aio_radiator.py` | `radiator` | 1.096 (1.500) | 11,0 KB | 0,126 × 0,054 × 0,155 | `socket_hose_a`, `socket_hose_b` |
| `aio_rad_240` | `aio_radiator.py` | `radiator` | 1.638 (2.200) | 13,4 KB | 0,126 × 0,054 × 0,275 | `socket_hose_a`, `socket_hose_b` |
| `aio_rad_360` | `aio_radiator.py` | `radiator` | 2.180 (3.000) | 15,6 KB | 0,126 × 0,054 × 0,395 | `socket_hose_a`, `socket_hose_b` |
| `ram_stick` | `ram_stick.py` | `ram` | 148 (400) | 3,0 KB | 0,035 × 0,133 × 0,007 | nenhum |
| `ram_stick_rgb` | `ram_stick.py` | `ram` | 182 (400) | 4,1 KB | 0,043 × 0,133 × 0,007 | nenhum |
| `gpu_2fan` | `gpu_2fan.py` | `gpu` | 1.574 (2.500) | 13,3 KB | 0,30 × 0,041 × 0,121 | `socket_pcie`, `socket_power` |
| `gpu_3fan` | `gpu_3fan.py` | `gpu` | 2.036 (2.500) | 15,1 KB | 0,30 × 0,051 × 0,121 | `socket_pcie`, `socket_power` |
| `gpu_1fan` | `gpu_2fan.py` | `gpu` | 934 (2.500) | 10,9 KB | 0,20 × 0,041 × 0,121 | `socket_pcie`, `socket_power` |
| `gpu_blower` | `gpu_2fan.py` | `gpu` | 770 (2.500) | 10,2 KB | 0,267 × 0,041 × 0,121 | `socket_pcie`, `socket_power` |
| `gpu_riser` | `gpu_riser.py` | `gpu_riser` | 110 (800) | 3,5 KB | 0,052 × 0,022 × 0,14 | nenhum |
| `psu_atx` | `psu.py` | `psu` | 606 (1.200) | 5,7 KB | 0,15 × 0,088 × 0,143 | nenhum |
| `psu_sfx` | `psu.py` | `psu` | 586 (1.200) | 5,6 KB | 0,125 × 0,065 × 0,103 | nenhum |
| `fan_120`, `fan_140` | `case_fan.py` | `case_fan` | 542 (800) | 5,8 KB | 0,12 (0,14) × 0,025 × 0,12 (0,14) | nenhum |
| `fan_120_rgb`, `fan_140_rgb` | `case_fan.py` | `case_fan` | 798 (800) | 7,6 KB | 0,12 (0,14) × 0,025 × 0,12 (0,14) | nenhum |
| `cable_24pin` | `cable_ext.py` | `cable` | 1.238 (1.500) | 6,2 KB | 0,077 × 0,068 × 0,053 | nenhum |
| `cable_pcie` | `cable_ext.py` | `cable` | 840 (1.200) | 8,6 KB | 0,055 × 0,161 × 0,058 | nós `cable_pcie_drop` e `cable_pcie_foot` |
| `cable_pcie_angled` | `cable_ext.py` | `cable` | 336 (1.200) | 5,7 KB | 0,021 × 0,161 × 0,058 | nós `cable_pcie_angled_drop` e `_foot` |
| `cable_pcie_vertical` | `cable_ext.py` | `cable` | 1.092 (1.200) | 9,5 KB | 0,048 × 0,192 × 0,058 | nós `cable_pcie_vertical_drop` e `_foot` |

As GPUs `gpu_2fan` e `gpu_3fan` servem de longe e de perto: mantêm o contrato da GPU (origem, caixa envolvente, cores, `scale_axes` `["x"]`, giro no `socket_gpu`) e têm pás curvas, aletas e placa à mostra, conector de energia e os dois encaixes. Na `gpu_blower`, de carcaça fechada, a face do conector salta 0,5 mm da borda. As mangueiras do water cooler não são GLB: o site desenha (receita abaixo).

### Contrato comum

- **Montadas como instaladas** num gabinete em pé, no sistema do site (Y para cima, vidro em -X, frente do gabinete em +Z). A origem de cada peça é o ponto que vai no encaixe; quase todas entram sem giro (giros na tabela abaixo). Placa-mãe: verso no plano de montagem (x = 0), componentes para -X, origem no canto de cima e de trás. Cooler e bomba: origem no topo do processador (`socket_cpu`), crescem para -X. Memória: origem no centro da borda de baixo, no `socket_ram_N`. Fonte: origem no centro da borda de baixo da face de trás, ventoinha no piso (para a ventoinha para cima, `rotation.z = Math.PI` e subir a fonte pela altura dela, `dimensions_m.y`). Ventoinha e radiador: origem no centro da face de montagem, corpo para -Y (como no teto). Riser: origem no `socket_gpu_vertical`. Cabos: origem no plugue.
- **Cores.** Todas têm `paint_main` (o site recolore): padrão `body_dark`, menos GPUs e cabos (`body_light`). Na ventoinha, `paint_main` pega quadro, pás e miolo (ventoinha preta ou branca); no cabo, os fios trançados. Os outros materiais levam o prefixo do id (`<id>_metal`, `<id>_dark`, `<id>_fins`, `<id>_blades`, `<id>_core`, `<id>_tubes`, `<id>_hub`, `<id>_ribbon`) e o site não mexe neles.
- **Luz só em `emissive_rgb`** (nenhum `emissive_*` a mais): faixa da tampa da torre, anel da ventoinha do cooler baixo, anel e tela da bomba, barra do `ram_stick_rgb`, anel das `fan_*_rgb` e faixa das GPUs. Na bomba, `part_pump_ring` (anel) e `part_pump_screen` (tela, dentro do anel) são partes: o site mostra uma ou outra.
- **Escala.** As peças não herdam a escala do gabinete; os encaixes do gabinete já acompanham a escala e o espelhamento dele (`scale.x = -1`, como a GPU), e a peça vai na posição do mundo do encaixe, dentro do grupo espelhado. Só a GPU estica inteira (x, pela escala da peça; o `socket_pcie` fica em x = 0, então não sai do lugar); nos cabos PCIe, só o nó da fita reta estica (abaixo), e o `scale_axes` deles é `[]`.
- **Encaixes só de posição.** Os `socket_*` dos gabinetes e das peças são empties sem giro; os giros são os da tabela.

### Encaixes dos gabinetes

O interior simplificado de cada gabinete (placa, cooler, memórias, radiador e ventoinhas fixas; no `pc_case_mid`, só a ventoinha de trás) fica no nó `<id>_lod_interior`, separado do `<id>_body`: o site o esconde quando monta as peças. As `part_fan_N` continuam onde estão: no piso do `case_panoramic` ficam no mesmo lugar dos `socket_fan_bottom_N`; na frente do `case_mid_glass` e do `case_full`, os `socket_fan_front_N` ficam no mesmo módulo, com a do meio no mesmo lugar e as outras 6 mm (8 mm no full) mais afastadas, no passo das ventoinhas de verdade. Encaixes do interior (posição no sistema do site, relativa à origem do gabinete):

- `socket_mb_atx`, `socket_mb_matx`, `socket_mb_itx`: um por tamanho que cabe, todos no mesmo ponto (canto de cima e de trás da placa, no plano da bandeja).
- `socket_psu`: origem da fonte (o panorâmico não tem: a fonte fica na câmara fechada).
- `socket_fan_front_N`, `socket_fan_top_N`, `socket_fan_rear`, `socket_fan_bottom_N` (panorâmico): centro da face de montagem de cada ventoinha. Ventoinhas vizinhas ficam a 6 mm uma da outra (passo de 126 mm; 146 mm com as de 140), menos as do teto do panorâmico, a 120 mm, lado a lado como as do radiador. Na frente, no módulo das `part_fan_N` ou por dentro da parede da frente. No `case_full` o módulo é 3 mm mais raso que a ventoinha: o fundo dela entra na parede de trás do módulo, maciça, sem aparecer.
- `socket_rad_top`, `socket_rad_front`: centro da face de montagem do maior radiador do lugar; os menores entram centrados no mesmo ponto.
- `socket_gpu_vertical`: onde vai o `socket_pcie` da GPU na vertical (e a origem do `gpu_riser`).
- `socket_floor`: a altura do piso onde termina o cabo da GPU no slot (topo da cobertura da fonte; no clássico, o piso de dentro; no panorâmico, a base, ao lado das ventoinhas do piso).
- `socket_floor_vertical` (onde há GPU vertical): a altura onde termina o cabo da GPU na vertical, atrás dela (igual ao `socket_floor`, menos no panorâmico: sobre as ventoinhas do piso, onde o riser fica).
- `socket_gpu`: onde a GPU fica com o interior simplificado (sem placa detalhada).

Fora das medidas publicadas (uma variante do `pc_case_mid.py` mais baixa ou mais rasa), as ventoinhas da frente e do teto e os radiadores ficam só até onde cabem; sem lugar nem para a ITX, o gabinete sai sem os encaixes do interior.

| Gabinete | Placas | Fonte | Ventoinhas (`socket_fan_*`) | Radiador (maior) | GPU vertical | Cooler | Cabo da GPU no slot |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `pc_case_mid` | ATX, mATX, ITX | `psu_atx` (sem cobertura: à mostra, atrás e embaixo) | frente 1 a 3, traseira | frente, 360 | sim | torre, torre dupla, AIO na frente | `cable_pcie` |
| `case_mid_mesh` | ATX, mATX, ITX | `psu_atx` | frente 1 e 2, topo 1 e 2, traseira | frente, 240 | sim | torre, torre dupla, AIO na frente | `cable_pcie` |
| `case_mid_glass` | ATX, mATX, ITX | `psu_atx` | frente 1 a 3, topo 1 e 2, traseira | frente, 240 | sim | torre, torre dupla, AIO na frente | `cable_pcie` |
| `case_panoramic` | ATX, mATX, ITX | nenhuma à vista | piso 1 a 3, topo 1 a 3, traseira | teto, 360 | sim | torre, torre dupla, AIO no teto | `cable_pcie` |
| `case_compact` | ITX | `psu_sfx` (no alto da frente) | nenhum | nenhum | sim | só `cooler_low` | `cable_pcie_angled` |
| `case_mini` | mATX, ITX | `psu_atx` | frente 1 e 2, topo 1 e 2, traseira | frente, 240 | não | torre, torre dupla, AIO na frente | `cable_pcie_angled` |
| `case_full` | ATX, mATX, ITX | `psu_atx` | frente 1 a 3 (140 mm), topo 1 a 3, traseira | teto e frente, 360 | sim | torre, torre dupla, AIO no teto ou na frente | `cable_pcie` |

`src/lib/models/interior-models.ts` (`CASE_INTERIOR`) tem esta tabela para o site. O teste confere com os encaixes e as medidas dos GLBs (a torre até o vidro, o passo das ventoinhas da frente), e o `interior_set.py` confere que as regras dele são as mesmas da tabela.

### Regras de montagem

- Uma placa-mãe, no `socket_mb_<tamanho>`; cooler ou bomba no `socket_cpu` da placa; memória em `socket_ram_1` a `_N` (4 na ATX e na mATX, 2 na ITX); `cable_24pin` no `socket_24pin`.
- GPU no slot (o `socket_pcie` dela no `socket_pcie_x16` da placa, 0,5 mm acima do topo do slot: 2,4 mm mais perto da placa que no `socket_gpu` de longe) ou na vertical (o `gpu_riser` e o `socket_pcie` da GPU no `socket_gpu_vertical`). Sem placa detalhada, a GPU continua no `socket_gpu`.
- Um radiador por vez (um AIO tem uma bomba): no teto ou na frente, do tamanho que o usuário escolher até o maior do lugar. As ventoinhas daquele lugar saem (`socket_fan_top_N` com o radiador no teto, `socket_fan_front_N` na frente); no `case_mini`, o radiador da frente tira também a `socket_fan_top_2` (o tanque fica logo abaixo dela).
- Ventoinhas de 120 mm em todos os encaixes, menos a frente do `case_full` (140 mm); com ou sem anel RGB.
- A torre e a torre dupla cabem até o vidro em todos menos o compacto (só o `cooler_low`); o `case_mini` não tem GPU vertical (ela bateria no cooler torre e na ventoinha de trás).
- `tools/blender/interior_set.py` monta cada gabinete em todas essas configurações (placa maior, 4 memórias RGB, `gpu_3fan`, fonte, todas as ventoinhas livres, cabos e, nos AIOs, cada radiador até o maior com as mangueiras) e confere triângulo contra triângulo que nada se cruza, fora os pares que se encostam de propósito (o cabo PCIe confere com o gabinete, o vidro inclusive, erguido 6 mm, sem a ponta que entra no piso).

### Giros

Euler do three.js (`rotation.set(x, y, z, ordem)`); as peças fora da tabela entram sem giro.

| Peça | Encaixe | Giro |
| --- | --- | --- |
| Ventoinha no teto | `socket_fan_top_N` | (0, 0, 0) |
| Ventoinha na frente | `socket_fan_front_N` | (π/2, 0, 0): o corpo vai para trás |
| Ventoinha atrás | `socket_fan_rear` | (−π/2, 0, 0): o corpo vai para a frente |
| Ventoinha no piso | `socket_fan_bottom_N` | (π, 0, 0): o corpo sobe |
| Radiador no teto | `socket_rad_top` | (0, 0, 0) |
| Radiador na frente | `socket_rad_front` | (π/2, π, 0): de pé, corpo para dentro, tanque das saídas em cima |
| GPU no slot | `socket_pcie_x16` da placa | (0, −π/2, 0), como no `socket_gpu` |
| GPU na vertical | `socket_gpu_vertical` | (0, −π/2, −π/2, `"ZYX"`): ventoinhas para o vidro, conectores para cima |

A GPU vai para que o `socket_pcie` dela, já girado, caia no encaixe: posição = encaixe − giro × `socket_pcie`.

### Cabos

- `cable_24pin`: origem no `socket_24pin` da placa, sem giro e sem escala.
- `cable_pcie` e `cable_pcie_angled` (GPU no slot; o de plugue em L nos gabinetes estreitos, coluna da tabela acima) e `cable_pcie_vertical` (GPU na vertical): origem no `socket_power` da GPU instalada (posição do mundo, já com giro e escala da GPU), sem giro e sem escala. O `cable_pcie` vai até 55 mm do plugue em x (para o vidro), o `cable_pcie_angled` até 21 mm.
- Descida: plugues e curva ficam no `<id>_body`; a fita reta e o pente, no nó `<id>_drop` (origem no topo da fita reta); o passa-cabo, no nó `<id>_foot` (origem no piso). Os dois são filhos do `<id>_body`, só com translação. Com `top` e `floor` as alturas deles no GLB (`PCIE_CABLE_DROP`: −0,015 e −0,15 no `cable_pcie`; 0 e −0,15 no `cable_pcie_angled`; 0,028 e −0,14 no `cable_pcie_vertical`) e `f` = y do piso − y do `socket_power` (o piso é o `socket_floor`, ou o `socket_floor_vertical` no cabo vertical), o site faz `foot.position.y = f` e `drop.scale.y = (top − f) / (top − floor)` (`pcieCablePose`). Plugues, curva e passa-cabo não deformam.
- Os dois plugues servem as GPUs de dois conectores (`gpu_2fan`, `gpu_3fan`); nas de um (`gpu_1fan`, `gpu_blower`), o site desloca o cabo 11,5 mm (meio passo de plugue) em +Z do gabinete, para a ponta da GPU (no slot e na vertical): um plugue no conector e o outro de fora (`GPU_POWER_PLUGS`, `SINGLE_PLUG_SHIFT`).

### Mangueiras do water cooler (o site desenha)

As saídas da bomba apontam para +Y (sem giro); as do radiador, para −Y antes do giro dele. Para cada par, uma `CatmullRomCurve3` centrípeta (aberta) pelos pontos A, A + 0,012 a, M, B + 0,03 b e B, com A e B as saídas (`socket_hose_a`/`_b` no mundo), a e b as direções delas já giradas e M o meio dos dois pontos do meio afastado da placa 0,03 m na direção do vidro (−X do gabinete; +X depois do espelhamento). Pares pela posição, não pelo nome: a saída da bomba mais perto do radiador vai na saída do radiador mais perto da placa, e a outra mangueira ganha 0,016 m a mais de afastamento e passa por fora. Tubo: `TubeGeometry(curva, 48, 0.006, 10, false)` (raio de 6 mm) em material escuro fosco (`body_dark`, rugosidade 0,7), ~960 triângulos cada. `hoseControlPoints` em `src/lib/models/interior-models.ts` faz essa conta; o `interior_set.py` usa a mesma e confere que as mangueiras passam por cima das memórias sem tocar em nada.

### De longe e de perto

- **Interior simplificado.** Fora do modo "Por dentro", na qualidade Baixa ou com a lateral sólida, o gabinete fica com o `<id>_lod_interior` e as `part_fan_N`, e a GPU no `socket_gpu`; nenhum GLB do interior é baixado. Por fora, os gabinetes são os mesmos com o interior simplificado e com as peças.
- **Peças de verdade.** Nas qualidades Alta e Média (`interiorDetail` em `src/lib/scene/quality.ts`), com a lateral de vidro, e no modo "Por dentro" em qualquer qualidade (aí a lateral sai), o site baixa sob demanda só os GLBs escolhidos (3 a 16 KB cada), esconde o `<id>_lod_interior` e as `part_fan_N` e monta as peças pelos encaixes. Enquanto os GLBs baixam, ficam o interior simplificado e a GPU de longe. Quando o interior deixa de aparecer, volta o simplificado.
- **Medido no `interior_set.py`** (gabinete mais interior completo, todas as ventoinhas, 4 memórias RGB e `gpu_3fan`): de 6,5 mil triângulos (compacto a ar) a ~15 mil (`case_full` com AIO de 360 e as mangueiras), e de 37 a 68 chamadas de desenho (uma por material de cada malha). O interior soma no máximo ~13 mil triângulos ao gabinete: a cena continua abaixo de ~100 mil. Se as chamadas de desenho pesarem, as ventoinhas e as memórias repetidas são as candidatas a `InstancedMesh`.

### Prévias do interior

Em `tools/blender/previews/`: uma por modelo (`<id>.png`), mais `interior_contato.png` (folha de contato das peças internas e das GPUs), `interior_gabinetes.png` (os 7 gabinetes montados a ar, vistos de trás, sem a lateral), `interior_ar.png` (`pc_case_mid` com placa ATX, cooler torre, 4 memórias RGB, `gpu_3fan`, fonte, ventoinhas e cabos, de frente e de trás) e `interior_aio.png` (`case_panoramic` com AIO de 360 no teto e a `gpu_3fan` na vertical, de frente e de baixo). Gerar e conferir: `interior_set.py` (com `-- --check-only`, só a conferência), depois de publicar os modelos.

## Prévias

Cada script grava a prévia do modelo em `tools/blender/previews/<id>.png` (800 × 600, EEVEE, câmera em 3/4). Confira a prévia a cada mudança: proporção, cor, partes soltas ou invertidas.

Os scripts de conjunto montam vários modelos como no site, para conferir escala, cruzamentos e o que as câmeras do site mostram, sem exportar nem mexer no manifesto: `pilot_set.py` (o quarto montado pelas câmeras do site), `desk_set.py`, `chair_set.py`, `deskmat_set.py`, `keyboard_set.py`, `monitor_set.py`, `case_set.py` e `interior_set.py`. Parâmetros e saídas de cada um em `tools/blender/README.md`. As prévias de cada família estão listadas na seção dela.

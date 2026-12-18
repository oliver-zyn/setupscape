# Modelos 3D (Blender)

Scripts Python que geram os modelos GLB do site. Cada modelo é um script
paramétrico `tools/blender/<id>.py` que usa o kit `tools/blender/style_kit.py`
(paleta, materiais, geometria, encaixes, exportação, manifesto e prévia).
Regras de estilo e contrato com o site em `docs/MODELOS_3D.md`.

Cada execução gera:

- `public/models/<id>.glb`: glTF 2.0 binário, Y para cima, compressão Draco, sem texturas
  (o vidro é o único material translúcido: `alphaMode` `BLEND`).
- uma entrada em `public/models/manifest.json` (substitui a de mesmo `id`).
- `tools/blender/previews/<id>.png`: prévia 800x600 em EEVEE, câmera em 3/4.

Falha segura: o GLB é exportado primeiro para `public/models/<id>.tmp.glb` e conferido
(orçamento de triângulos da categoria ou o próprio do modelo em `MODEL_BUDGET`, no máximo 150 KB, sem texturas, sem materiais de
duas faces, emissão só nos materiais `emissive_*` do contrato e na cor padrão deles, `id`
não usado por modelo de outra categoria no manifesto). Só se tudo passar
ele substitui `<id>.glb` e a entrada do manifesto é gravada. Se algo falhar, o script para
com o motivo, o `<id>.glb`, o manifesto e a prévia anteriores ficam intactos e o
temporário é apagado. Categoria sem orçamento em `docs/MODELOS_3D.md` é recusada.

`--help` ou argumento inválido nunca chamam `sys.exit`: no Blender aberto, `--help` só
imprime a ajuda e argumento inválido vira um `ValueError` com a mensagem.

Variante nunca sobrescreve o modelo-base: se algum parâmetro sair do padrão (inclusive
`--color`), o script exige `--id` com um nome diferente do id do modelo-base e para com
`ValueError` antes de montar qualquer coisa. Ex.: `keyboard_full.py -- --layout tkl` é
recusado; `keyboard_full.py -- --id keyboard_full_black --color body_dark` gera
`keyboard_full_black.glb`.

O `--id` também nunca é de outro script: ids planejados (`PLANNED_IDS` do kit), ids com script
próprio (`tools/blender/<id>.py`) e variantes geradas por outro script são recusados
(ex.: `gpu_2fan.py -- --id gpu_3fan --fans 1`). Cada variante publicada fica registrada
em `tools/blender/variants.json` (`{"variants": {"desk_130": "desk_120"}}`), o que deixa
o mesmo script regenerá-la; um id que está no manifesto sem registro é recusado.

Medidas fora da faixa e cores inválidas param o script antes de a cena de trabalho
ser limpa: a cor é conferida na leitura dos argumentos e as medidas pela função
`check` do script, que `sk.run` chama antes de limpar a cena.

Requisito: Blender 5.x (testado no 5.3) com o exportador glTF que vem com ele.

## Pela linha de comando (recomendado para regenerar)

Na raiz do repositório:

```sh
blender --background --factory-startup --python tools/blender/desk_120.py
```

Parâmetros vêm depois de `--`. Exemplo de variante (gera `desk_130.glb` e a entrada `desk_130`;
sem `--id` o script recusa, porque `--width` saiu do padrão):

```sh
blender --background --factory-startup --python tools/blender/desk_120.py -- --id desk_130 --width 1.3
```

`--help` depois de `--` lista os parâmetros de cada script. No Windows o executável
costuma ficar em `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`.

## Dentro de um Blender aberto (console Python ou MCP)

```python
import runpy
runpy.run_path(r"C:/caminho/do/repo/tools/blender/desk_120.py", run_name="__main__")
```

Para uma variante, carregue o script sem `__main__` e chame `main` com os argumentos:

```python
import runpy
ns = runpy.run_path(r"C:/caminho/do/repo/tools/blender/desk_120.py")
ns["main"](["--id", "desk_130", "--width", "1.3"])
```

A raiz do repositório é deduzida do caminho do próprio script, então basta o caminho
absoluto. O kit monta tudo numa cena própria, `setupscape_build`, que ele cria, deixa
ativa na janela e esvazia a cada execução. Objetos de outras cenas não são tocados e
o arquivo `.blend` nunca é salvo.

## Modelos

Todos aceitam `--id`, `--color` (cor padrão de `paint_main`, nome da paleta ou hex) e
`--no-preview`; a tabela lista os parâmetros próprios. A cor padrão das peças (monitor,
teclado, mouse, headset, gabinete, GPUs, cadeira e luminária) é `body_light` (#f1f1f1);
a estrutura da mesa, a moldura do pôster e o tapete saem em `body_dark`, a parede do
quarto em `wall` e o vaso da planta em `body_light`. As peças internas do PC
saem em `body_dark`, menos os cabos (`body_light`).

| Script | Parâmetros principais | Observações |
| --- | --- | --- |
| `desk_120.py` | `--width` (1,20), `--depth` (0,60), `--height` (0,75), `--top-color`; `--frame-color` é apelido de `--color` | Tampo `<id>_wood`, pernas quadradas chanfradas e travessas `paint_main`. Encaixes `socket_*` da tabela do contrato do formato; em outras medidas, x e z acompanham largura e profundidade, y a altura do tampo e o `socket_chair` fica 0,25 m à frente do tampo. Nenhuma perna entra no vão das pernas da cadeira (x a 0,35 m do `socket_chair`): a largura mínima sai dessa folga (0,85 m nas mesas retangulares). É o gerador comum das mesas (`SHAPES`). |
| `desk_140.py`, `desk_160.py` | os mesmos (1,40 x 0,70 e 1,60 x 0,70) | Só chamam `desk_entry` do `desk_120.py`, com os encaixes do contrato das mesas. |
| `desk_120_drawers.py` | os mesmos (1,20 x 0,60) | Gaveteiro de 0,40 x 0,50 m sob o lado esquerdo (x -0,555 a -0,155, z -0,27 a 0,23 no site, do chão ao tampo), que apoia o tampo no lugar das pernas da esquerda: caixa `paint_main`, três frentes na madeira do tampo (`<id>_wood`) e puxadores `<id>_handle`, tudo dentro da caixa do contrato. A travessa de trás entra no gaveteiro; a da frente termina na lateral direita do gaveteiro, 2 cm à frente dele. Mínimo 0,9 x 0,57 m. |
| `desk_160_drawers.py` | os mesmos (1,60 x 0,70) | Tampo e encaixes da `desk_160` sobre dois gaveteiros altos, um sob cada ponta, sem pernas nem travessas: 0,38 x 0,58 m, a 3 cm da borda do lado e a 4 cm da de trás (x de ±0,39 a ±0,77, z -0,31 a 0,27 relativos à origem, no site, do chão ao tampo). Cada um é uma caixa `paint_main` com a frente aberta numa moldura de 1,5 cm, rodapé recuado e cinco frentes `paint_main` de alturas parecidas, com o puxador cavado (curva de 12 x 2,2 cm na borda de cima). A cadeira passa entre eles com 4 cm de folga de cada lado do vão (`chair_gaps` mede os gaveteiros); mínimo de 1,52 m de largura e 0,64 m de profundidade. |
| `desk_l.py` | os mesmos (1,60 x 0,60) | Tampo único em L: o principal mais um braço de 0,50 x 1,00 m na borda esquerda, da borda de trás para a frente (x -0,80 a -0,30, z -0,30 a 0,70 no site). Cinco pernas (sem perna no canto de dentro) e uma travessa em cada lado do L. Posto de trabalho 0,10 m à direita (encaixes do contrato); o `socket_extra` fica sempre no meio do braço. No máximo 0,8 m de profundidade; a largura mínima sai da folga entre a perna da ponta do braço e o vão da cadeira (1,46 m). |
| `monitor_27_flat.py` | `--diagonal` (27 pol.), `--aspect` (16:9), `--lift` (0,105), `--curve` (raio em mm, 0 = plano), `--base-width` (0,26), `--base-depth` (0,19), `--neck-width` (0,065) | Família de monitores. Moldura, carcaça e pé `paint_main`, tela (a face inteira) `emissive_screen`. Painel (moldura, tela e carcaça) é `<id>_body`; pé (pescoço + base) é `part_stand`. Com `--curve`, moldura, tela e carcaça são cortadas em gomos verticais de no máximo 2° e dobradas em volta de um eixo vertical R metros à frente da tela (bordas para a frente, largura da tela medida no arco); faces curvas suaves, arestas vivas nos chanfros; pescoço e base continuam retos. Variantes publicadas na tabela `FAMILY` do script (`monitor_27_curved`, `monitor_ultrawide_flat`, `monitor_ultrawide_curved`, `monitor_superwide_curved`, medidas em `docs/MODELOS_3D.md`, "Monitores"): o `--id` de uma delas completa sozinho os parâmetros dela e recusa outros valores, e cada uma tem orçamento próprio (`BUDGET`). `scale_axes` `["x", "y"]`: conferido de 0,85 a 1,3 em y e 0,89 a 1,33 em x no plano e de 0,8 a 1,2 nos curvos (a flecha da curva não estica). |
| `monitor_arm.py` | `--kind` (`single` ou `double`), `--lower-length` (0,25), `--upper-length` (0,25), `--pole-height` (0,50) | Braço articulado de monitor, categoria `monitor_arm`. `--kind single` gera o `monitor_arm_single`; `--kind double` (ou `--id monitor_arm_double`, na tabela `FAMILY`) gera o `monitor_arm_double`, dois braços no mesmo poste. Não é rígido: nós em hierarquia, cada um com a origem no pivô e só translação no GLB: `<id>_body` (grampo em C na borda de trás do tampo e poste de 35 mm até 0,50 m), `arm_<i>_lower` (colar e segmento L1), `arm_<i>_upper` (segmento L2), `arm_<i>_head` (punho e placa VESA 100 x 100) e o empty `socket_vesa_<i>` na face da placa. Origem no eixo do poste, no topo do tampo, 0,035 m à frente da borda de trás; o grampo ocupa 8 mm atrás da borda e, embaixo do tampo, só os 0,024 m a partir da borda (serve nas cinco mesas). Estrutura `paint_main`, juntas, parafuso e placa `<id>_metal`. `scale_axes` `[]`. Depois de publicar com prévia, grava também prévias posadas pela mesma conta de pose que o site usa (`pose_arm`: dobrado, duplo aberto, segurando monitores do manifesto importados sem o pé, com conferência BVH de cruzamentos) e imprime o ponto VESA dos monitores. Contrato, faixas e tabela VESA em `docs/MODELOS_3D.md`, "Braço de monitor". |
| `light_fixtures.py` | `--kind` (`led_strip` ou `monitor_light_bar`); fita: `--length` (1,00), `--width` (0,012), `--height` (0,006); barra: `--length` (0,45), `--diameter` (0,025), `--grip` (0,020) | Luzes, cada tipo um modelo-base com categoria própria (`led_strip` e `monitor_light_bar`); sem `--kind`, o `--id` de um modelo-base ou de uma variante registrada escolhe o tipo. `led_strip`: perfil de alumínio em U `paint_main` de 12 x 6 mm, 1,00 m em X, tampas de 3 mm `<id>_cap` e lente abaulada `emissive_strip`. Origem no centro da face de fixação (em cima), corpo pendurado embaixo e lente para baixo (-Y do site): sob o tampo e na prateleira o site não gira; atrás do monitor gira +90° em X (luz para a parede). `scale_axes` `["x"]` (escala = comprimento em m). `monitor_light_bar`: barra de 0,45 m e Ø 25 mm com face plana de luz `emissive_bar` na frente-embaixo (35° da vertical para a frente), tampas e articulação `<id>_trim`, grampo em C `paint_main` (sela, lábio curto na frente, contrapeso de 4 cm atrás) com abertura de 20 mm (borda de 18 mm dos monitores + 1 mm de cada lado; `--grip` até 0,032 para monitores de até 30 mm). Origem no centro da borda de cima do monitor, na face de cima. `scale_axes` `["x"]`. Depois de publicar com prévia, troca a prévia por um mosaico (inteiro e de perto) e grava `<id>_context.png` (fita sob um tampo genérico de dia e de noite e atrás do `monitor_27_flat`; barra sobre o `monitor_27_flat` pela frente, por trás e de noite). A barra é conferida nos cinco monitores do manifesto (BVH, escala x 1 e 1,5) e o script imprime o ponto de apoio de cada um. Contrato e tabelas em `docs/MODELOS_3D.md`, "Luzes". |
| `wall_decor.py` | `--kind` (`wall_shelf` ou `hex_panel`); prateleira: `--width` (0,80), `--depth` (0,20), `--thickness` (0,025); painel: `--radius` (0,06), `--depth` (0,012), `--gap` (0,008) | Decoração de parede, cada tipo um modelo-base com categoria própria (`wall_shelf` e `hex_panel`); sem `--kind`, o `--id` de um modelo-base ou de uma variante registrada escolhe o tipo. `wall_shelf`: tábua flutuante `paint_main` de 0,80 x 0,20 x 0,025 m, quinas da frente chanfradas e chanfro leve nas arestas, sem suporte aparente; origem no centro da borda de trás, na face de baixo (parede em z = 0 do site, frente para +Z). Encaixes `socket_item_1` a `socket_item_4` em cima, `socket_hang_left`/`socket_hang_right` na quina da frente embaixo (planta pendente) e `socket_strip` sob a borda da frente (a `led_strip` entra sem giro). `scale_axes` `["x"]`. `hex_panel`: sete hexágonos de 0,12 m de ponta a ponta e 0,012 m de espessura em colmeia, borda de trás recuada, chanfro, aro e presilhas `paint_main`, face da frente `emissive_hex`; origem no centro da caixa do conjunto (0,508 x 0,328 m), na face de trás. `scale_axes` `[]`. Depois de publicar com prévia, troca a prévia por um mosaico (prateleira de cima com os encaixes marcados e virada com a fita; painel de dia e de noite) e grava `wall_decor_context.png` (prateleira na parede acima de uma mesa, painel sob ela e fita na borda, de dia e de noite) quando os dois GLBs e o `led_strip.glb` existem. Contrato e tabela dos encaixes em `docs/MODELOS_3D.md`, "Prateleira flutuante" e "Painel hexagonal de LED". |
| `accessories.py` | `--kind` (`clock_retro`, `lamp_small`, `speaker`, `mic_arm`, `webcam`, `headset_stand`, `gamepad`, `figure`, `plant_hanging`, `plant_shelf`); relógio: `--diameter` (0,10); luminária: `--height` (0,18), `--shade-diameter` (0,14); caixa de som: `--width` (0,10), `--height` (0,165), `--depth` (0,12); microfone: `--lower-length` (0,30), `--upper-length` (0,32); webcam: `--width` (0,085), `--grip` (0,020); suporte: `--height` (0,27); controle: `--scale` (1); figura: `--height` (0,15); plantas: `--drop` (0,36) ou `--height` (0,13) e `--leaf-color`. `--sheets` sozinho só grava as prévias de conjunto | Acessórios, cada tipo um modelo-base; sem `--kind`, o `--id` de um modelo-base ou de uma variante registrada escolhe o tipo. Categorias `clock`, `lamp` (`lamp_small`), `speaker`, `mic_arm`, `webcam`, `headset_stand`, `gamepad`, `figure` e `plant` (as duas plantas). Origem no centro da base, frente -Y, exceto a `webcam` (ponto de apoio da `monitor_light_bar`, com o mesmo grampo: `light_fixtures.clamp_profile`) e o `mic_arm` (borda de trás do tampo, face de cima). O `headset_stand` tem `socket_headset` onde vai a origem do `headset_basic`, sem giro (medidas tiradas de `headset_basic.py`). `emissive_accent` (cúpula da `lamp_small`, olhos da `figure`) brilha sem luz no site e sem luz de brilho na prévia noturna. A `plant_hanging` confere em `build` que nenhum ramo passa por dentro da prateleira, da parede ou da borda do vaso. Com prévia, `headset_stand`, `webcam`, `mic_arm` e `plant_hanging` trocam a prévia por um mosaico em contexto. Depois de publicar os dez, rode `-- --sheets` para `accessories_sheet.png` (todos em escala ao lado de um 27" com a webcam e de um teclado) e `accessories_context.png` (numa `desk_120` com a `wall_shelf`, de dia e de noite). Rode os tipos um de cada vez (em sequência): todos gravam o mesmo `manifest.json`. Contrato e tabelas em `docs/MODELOS_3D.md`, "Acessórios". |
| `room_decor.py` | `--kind` (`rug_fluffy`, `stool`, `slat_panel`, `dreamcatcher`, `star_projector`, `wrist_rest`); tapete: `--width` (1,60), `--depth` (1,10), `--height` (0,015); banquinho: `--diameter` (0,38), `--height` (0,42); painel ripado: `--width` (1,20), `--height` (1,00); apanhador: `--diameter` (0,25); projetor: `--scale` (1); apoio de pulso: `--width` (0,44), `--depth` (0,08), `--height` (0,02). `--sheets` sozinho só grava a folha de contato | Quarto vestido e apoio de pulso, cada tipo um modelo-base com categoria própria (`rug`, `stool`, `slat_panel`, `dreamcatcher`, `star_projector`, `wrist_rest`); sem `--kind`, o `--id` de um modelo-base ou de uma variante registrada escolhe o tipo. Origem no centro da base, frente -Y, exceto o `slat_panel` (centro da face de trás, no plano da parede) e o `dreamcatcher` (o prego, no alto, no plano da parede). Tapete e apoio de pulso sem face de baixo, com a borda feita por `grid` e o tampo por `MeshBuilder.polygon`; a borda do tapete é irregular com semente fixa (determinística). Cúpula do `star_projector` em `emissive_accent` (sem luz). `scale_axes`: tapete `["x", "z"]`, painel `["x", "y"]`, apoio de pulso `["x"]`, os outros `[]`. Com prévia, `slat_panel` e `dreamcatcher` (numa parede escura), `star_projector` (de dia e de noite) e `wrist_rest` (na frente do `keyboard_full` sobre o `deskmat`) trocam a prévia por um mosaico. Depois de publicar os seis, rode `-- --sheets` para `room_decor_sheet.png` (os seis no `room_basic` com mesa, cadeira, monitor, desk mat, teclado e mouse, de dia e de noite, mais o tampo de perto e o vão sob a mesa). Rode os tipos um de cada vez (em sequência): todos gravam o mesmo `manifest.json`. Contrato e tabela em `docs/MODELOS_3D.md`, "Quarto vestido e apoio de pulso". |
| `keyboard_full.py` | `--layout` (full, tkl, 75, 65, 60), `--width` (0,44 no full), `--key-color` | ANSI 104 teclas, uma caixa por tecla. Corpo em cunha `paint_main`, teclas `<id>_keys` (cinza neutro). `scale_axes` `["x"]`. É o gerador comum dos formatos: todos com a mesma tecla (u = 18,2 mm), altura 0,027, origem e frente. |
| `keyboard_tkl.py`, `keyboard_75.py`, `keyboard_65.py`, `keyboard_60.py` | os mesmos, com `--layout` no formato do script | Só chamam `layout_entry` do `keyboard_full.py`. TKL: sem numérico, com navegação e setas, 0,358 x 0,130. 75%: fileira F compacta, setas e coluna à direita, 0,317 x 0,126. 65%: sem fileira F, setas e coluna à direita, 0,313 x 0,103. 60%: só o bloco principal, 0,295 x 0,103. |
| `pc_case_mid.py` | `--width` (0,21), `--height` (0,45), `--depth` (0,45), `--kind` (`classic`; ou `mesh`, `glass`, `panoramic`, `compact`, `mini`, `full`) | Família de gabinetes. `classic` (o `pc_case_mid`): corpo oco com a lateral -X aberta e interior escuro liso (`<id>_interior`). Sobre a abertura, `part_glass_panel` (vidro translúcido `<id>_glass`) e `part_side_panel` (tampa sólida `paint_main`): o site mostra uma ou outra. `socket_gpu` no interior. Faixa vertical da frente e anel da ventoinha de exaustão (120 mm, no alto da parede de trás por dentro, virada para o vidro, 4 mm acima da GPU mais grossa aceita) em `emissive_rgb`; botão `<id>_light` sem emissão. Os tipos (`KINDS`) mantêm o contrato e somam um interior simplificado onde o vidro mostra (placa-mãe, cooler, memória com o topo aceso, cobertura da fonte, ventoinha de trás) e a frente do tipo: malha de barras cruzadas num módulo com moldura (`part_front_wood`: ripas de madeira sobre ela), vidro com 3 ventoinhas atrás, aquário de dupla câmara (vidro na frente e na lateral sem coluna no canto, ventoinhas no piso e radiador no teto) ou o painel do clássico. Ventoinhas que o site esconde são `part_fan_1` a `part_fan_3`; um só `<id>_glass` para todo vidro (a frente de vidro fica no `<id>_body`). Interior detalhado: o simplificado fica no nó `<id>_lod_interior` (no clássico, só a ventoinha de trás), que o site esconde quando monta as peças, e os encaixes delas (`socket_mb_<tamanho>`, `socket_psu`, `socket_fan_*`, `socket_rad_*`, `socket_gpu_vertical`, `socket_floor`, `socket_floor_vertical`) seguem a tabela `DETAIL` (`docs/MODELOS_3D.md`, "Interior do PC"); por fora nada muda. Em medidas fora das publicadas, ventoinhas e radiadores do interior ficam só até onde cabem. Variantes publicadas na tabela `FAMILY` (`case_mid_mesh`, `case_mid_glass`, `case_panoramic`, `case_compact`, `case_mini`, `case_full`, medidas, encaixes e GPU máxima em `docs/MODELOS_3D.md`, "Gabinetes por tipo"): o `--id` de uma delas completa sozinho os parâmetros dela e recusa outros valores, e cada uma tem orçamento próprio (`BUDGET`; panorâmico e torre completa acima do da categoria, em `MODEL_BUDGET` do kit). Prévia pela frente-esquerda, sem a tampa. `scale_axes` `["x", "y", "z"]`. |
| `gpu_2fan.py` | `--fans` (2), `--slots` (2,0), `--length` (0,30), `--height` (0,12), `--style` (`axial` ou `blower`) | Placa de vídeo: shroud e aros `paint_main`, backplate e suporte `<id>_metal`, fundo das ventoinhas, miolo das aletas e conectores `<id>_dark`, aletas e placa de circuito `<id>_fins`, pás curvas `<id>_blades`, faixa de luz fina na borda da frente `emissive_rgb`. 300 mm em X. Encaixes `socket_pcie` (borda PCIe, em x = 0) e `socket_power` (face do conector de energia). Variantes de `FAMILY`: `gpu_1fan` (200 mm, um conector) e `gpu_blower` (turbina na ponta, 267 mm). Prévia virada (ventoinhas para cima). `scale_axes` `["x"]`. |
| `gpu_3fan.py` | os mesmos, com `--fans` (3) e `--slots` (2,5) | Mesmo desenho de `gpu_2fan.py`, só muda o padrão. |
| `motherboard.py` | `--size` (`atx`; ou `matx`, `itx`) | Placa-mãe, categoria `motherboard`: placa `paint_main`, dissipadores, tampa do painel traseiro e soquete `<id>_metal`, slots e conectores `<id>_dark`. Montada como instalada: verso em x = 0, componentes para -X, origem no canto de cima e de trás. Encaixes `socket_cpu`, `socket_ram_N` (4; 2 na ITX), `socket_pcie_x16` e `socket_24pin`. Variantes `mb_matx` e `mb_itx`. |
| `cpu_cooler.py` | `--kind` (`tower`; ou `dual`, `low`, `pump`) | Coolers (categoria `cpu_cooler`): torre de uma ventoinha (`cooler_tower`), torre dupla, cooler baixo de 92 mm e a bomba do AIO (`aio_pump`, com `part_pump_ring`, `part_pump_screen`, `socket_hose_a` e `socket_hose_b`). Tampa, carcaça e quadro das ventoinhas `paint_main`; aletas `<id>_fins`, heat pipes e base `<id>_metal`; luz `emissive_rgb`. Origem no `socket_cpu`, cresce para -X. |
| `aio_radiator.py` | `--fans` (2; de 1 a 3) | Radiador do AIO (categoria `radiator`): `aio_rad_240`, variantes `aio_rad_120` e `aio_rad_360`. Núcleo `<id>_core` com os tubos `<id>_tubes`, laterais e tanques `paint_main`, ventoinhas de 25 mm por baixo, saídas `socket_hose_a` e `socket_hose_b` no tanque da frente. Montado como no teto (face de montagem em y = 0); na frente, o giro de `docs/MODELOS_3D.md` ("Interior do PC"). |
| `ram_stick.py` | `--light` (`none`; ou `rgb`) | Pente de memória (categoria `ram`) de 133 mm: dissipador `paint_main`, placa e frisos `<id>_dark`; `ram_stick_rgb` com a barra `emissive_rgb` no topo. Origem no topo do slot, sai para -X. |
| `psu.py` | `--size` (`atx`; ou `sfx`) | Fonte (categoria `psu`): carcaça `paint_main`, grade da ventoinha, painel de trás e conectores `<id>_dark` e `<id>_metal`, etiqueta lisa. Origem no centro da borda de baixo da face de trás; ventoinha no piso. Variante `psu_sfx`. |
| `case_fan.py` | `--size` (0,12 ou 0,14), `--ring` (`none`; ou `rgb`) | Ventoinha de gabinete (categoria `case_fan`) de 25 mm: quadro, pás e miolo `paint_main`, etiqueta `<id>_hub`, anel `emissive_rgb` com `--ring rgb`. Montada como no teto (face de montagem em y = 0); giros por lugar em `docs/MODELOS_3D.md` ("Interior do PC"). Variantes `fan_120_rgb`, `fan_140` e `fan_140_rgb`. `fan_geometry()` é o desenho que o cooler e o radiador reaproveitam. |
| `cable_ext.py` | `--kind` (`24pin`; ou `pcie`, `pcie_angled`, `pcie_vertical`) | Cabos extensores trançados (categoria `cable`): fios `paint_main` (`body_light`), plugues, pente e passa-cabo `<id>_dark`. `cable_24pin` no `socket_24pin` da placa; `cable_pcie`, `cable_pcie_angled` (plugues em L, para os gabinetes estreitos) e `cable_pcie_vertical` no `socket_power` da GPU (no slot ou na vertical). Nos PCIe, a fita reta fica no nó `<id>_drop` e o passa-cabo no `<id>_foot`, filhos do `<id>_body`: o site move o pé até o piso do gabinete e estica só a fita reta (`docs/MODELOS_3D.md`, "Interior do PC"). |
| `gpu_riser.py` | nenhum | Suporte da GPU na vertical (categoria `gpu_riser`): trilho e pés `paint_main`, slot `<id>_dark`, fita `<id>_ribbon` que entra na cobertura da fonte. Origem no `socket_gpu_vertical` do gabinete. |
| `chair_gaming.py` | `--seat-height` (0,45), `--height` (1,22), `--recline` (12°), `--insert-color` | Estofado `paint_main` com miolo `<id>_insert` (duas cores), base `<id>_base`, rodas e braços `<id>_dark`. Origem no eixo do pistão. `scale_axes` `["x"]`. |
| `chair_ergonomic.py` | `--seat-height` (0,46), `--recline` (10°), `--headrest`/`--no-headrest`, `--mesh-color`, `--cushion-color` | Cadeira de escritório genérica: base de cinco pontas com rodízios duplos, pistão (capa telescópica `<id>_dark`, haste `<id>_metal`), assento estofado `<id>_cushion` sobre concha, braços em T, encosto de malha curvo com apoio lombar e apoio de cabeça de malha. Estrutura (base, concha, braços, armação tubular, coluna e barra lombar atrás da malha) em `paint_main`; malha em `<id>_mesh` (escura, rugosidade 0,9), malha de duas faces presa dentro da armação; apoios, rodízios e mecanismo em `<id>_dark`. 0,655 x 1,24 x 0,656 m (largura nos braços, limite de 0,66). Origem no eixo do pistão, como a `chair_gaming`. Braços com o topo a 0,645 m e a frente 0,16 m à frente do pistão: com o `socket_chair` 0,25 m à frente da borda, só o assento e os rodízios da frente passam sob o tampo, dentro do vão das pernas da cadeira (conferido pelo `desk_set.py`). `scale_axes` `["x"]`. |
| `mouse_basic.py` | `--length` (0,125), `--width` (0,065), `--height` (0,04) | Casco liso `paint_main` com corcova para trás; sulcos dos botões, rebaixo da roda, botões laterais (lado -X) e saia da base em `<id>_dark`; roda `<id>_wheel` (acento). Botões para -Z do site (para o monitor), palma para +Z. `scale_axes` `["x", "y", "z"]`. |
| `headset_basic.py` | `--width` (0,19), `--height` (0,20) | Em pé sobre as conchas, arco para cima. Conchas e arco `paint_main`, almofadas `<id>_cushion`, hastes `<id>_metal`, anel de luz `<id>_light`. Microfone (concha +X, para +Z do site) é `part_mic`. `scale_axes` `["x"]`. |
| `lamp_desk.py` | `--height` (0,45) | Articulada: base, braços e cúpula `paint_main`, articulações `<id>_joint`, dentro da cúpula `<id>_inner`, lâmpada `emissive_led`, botão `<id>_light` (sem emissão). Cúpula para +X do site girada 30° para +Z e 55° para baixo, pendendo sobre a frente da base; alcance em +X limitado a 0,11 m (`MAX_REACH`, conferido em `build`; hoje 0,102). `scale_axes` `[]`. |
| `room_basic.py` | `--width` (4,0), `--depth` (4,0), `--height` (2,8), `--floor-color`, `--trim-color` | Canto de `docs/MODELOS_3D.md` ("Quarto básico"): faces internas nos planos z = -0,32 (fundo) e x = -1,2 (esquerda), chão com a face de cima em y = 0; caixas crescendo para fora. Objetos `<id>_walls` (paredes `paint_main`, padrão `wall`) e `<id>_floor_baseboard` (chão `<id>_floor` e rodapé `<id>_trim`). Janela de 0,7 x 0,93 m na parede da esquerda (moldura e peitoril `<id>_trim`, travessas, vidro opaco `<id>_glass`) é `part_window`; cabe inteira na vista 3/4 do site. Origem igual à da mesa. `scale_axes` `[]`. Prévia com o sol pela frente-direita (`preview_sun_from`). |
| `poster_frame.py` | `--width` (0,30), `--height` (0,42), `--depth` (0,02), `--paper-color` | A3 em retrato. Moldura oca `paint_main` com miolo `<id>_paper`; arte abstrata de 5 formas planas (`<id>_art_<cor>`, retângulos, círculo, triângulo e meio disco), 1 mm à frente do papel. Origem no centro da borda de baixo, no meio da profundidade (o site afasta metade da profundidade da parede). `scale_axes` `[]`. |
| `plant_small.py` | `--height` (0,25 de projeto; sai com 0,241 m), `--leaves` (8, de 3 a 12), `--leaf-color` | Vaso levemente cônico `paint_main` (padrão `body_light`), terra `<id>_soil`, folhas largas facetadas `<id>_leaf` em roseta (ângulo áureo). Alcance das folhas até 0,15 m do eixo (`MAX_REACH`, conferido em `build`): com a escala 1,4 (a opção média da planta) não encostam na parede de fundo. Nenhuma folha atravessa a borda do vaso (`rim_violation`, conferido em `build` para qualquer `--leaves`). `scale_axes` `["x", "y", "z"]`. |
| `deskmat.py` | `--width` (0,90), `--depth` (0,40), `--thickness` (0,003), `--radius` (0,015) | Tapete de mesa e mousepad: uma placa `paint_main` fosca (`body_dark`) com cantos arredondados vistos de cima (8 segmentos por canto), sem a face de baixo. Origem no centro da face de baixo. Um GLB para todos os tamanhos: o site estica em x e z (`scale_axes` `["x", "z"]`) de 0,278 x 0,525 (mousepad 0,25 x 0,21) a 1,333 x 1,5 (120 x 60); os cantos viram quartos de elipse entre 4 x 8 mm e 20 x 22 mm. Sem encaixes. |
| `desk_set.py` | `--check-only`, `--chair` | Confere as seis mesas montadas como no site (quarto, monitor, teclado, mouse e luminária nos encaixes, cadeira no `socket_chair` girada 180°, gabinete espelhado no chão na posição do contrato (na `desk_160_drawers`, ao lado da mesa, à direita do gaveteiro da direita) e no `socket_pc`), com cada cadeira (`chair_gaming` e `chair_ergonomic`, ou só a de `--chair`): cada peça sobe 1 mm sobre o apoio e cada par passa por um teste triângulo contra triângulo (BVH); também procura a mesa dentro das caixas livres do contrato (gabinete no chão e pernas da cadeira) e confere que tudo o que a cadeira põe sob o tampo principal fica dentro do vão das pernas da cadeira (até 0,65 m). Depois grava `desk_set.png` (as seis mesas em duas fileiras) e `desk_l_set.png` (a `desk_l` montada com a `chair_gaming` ou a de `--chair`, pelas câmeras 3/4 e frontal do site, lado a lado). Não exporta nem mexe no manifesto. |
| `chair_set.py` | `--chair` (`chair_ergonomic`) | Só prévias. `chair_set.png`, 1600 x 600: `chair_gaming` e `chair_ergonomic` lado a lado, em 3/4 pela frente e giradas 180° vistas da direção da câmera 3/4 do site (as costas, que é o que o site mostra). `chair_desk_set.png`, 1800 x 675: a `desk_120` montada pelo `assemble` do `desk_set.py` com a cadeira de `--chair`, pela câmera 3/4 do site e pela direita na altura dos braços (folga entre braços, assento e borda). Não exporta nem mexe no manifesto. |
| `deskmat_set.py` | nenhum | Só prévia, 1600 x 1200: a `desk_120` com teclado, mouse e o tapete nos quatro tamanhos (mousepad, 80 x 30, 90 x 40, 120 x 60, da esquerda para a direita e de cima para baixo), da posição da câmera 3/4 do site com o ângulo fechado no tampo. O mousepad fica no `socket_mouse`, os tapetes no `socket_deskmat`, com o centro puxado para dentro do tampo (o 120 x 60 vai para o centro), e teclado e mouse sobre o tapete sobem 3 mm. Não exporta nem mexe no manifesto. |
| `monitor_set.py` | nenhum | Só prévia, 2000 x 560: o `monitor_27_flat` e as variantes de `FAMILY` lado a lado, da esquerda para a direita, com as origens na mesma linha, de dia, pela frente um pouco pela direita e de cima, para conferir que são da mesma família. Não exporta nem mexe no manifesto. |
| `case_set.py` | `--check-only`, `--no-check` | Conferência e prévias da família de gabinetes. (1) Em cada gabinete publicado, a `gpu_2fan`, a `gpu_3fan`, uma de 3,5 slots e a mais comprida que cabe (até 0,40 m) no `socket_gpu`, girada -90 graus, sem cruzar nada do gabinete (BVH). (2) Cada gabinete espelhado, com a `gpu_3fan`, no chão sob as seis mesas (ao lado da `desk_160_drawers`, com a face de dentro 1 cm à direita do gaveteiro) (posição do contrato; mais largo que 0,25 m vai para a face interna da perna - largura / 2 - 0,01), com o quarto e as duas cadeiras: cruzamentos e altura até 0,64 m; imprime a folga até a perna e até a parede. (3) `case_set.png` e `case_set_noite.png`, 2400 x 640: o `pc_case_mid` e as variantes (o `case_mid_mesh` com e sem `part_front_wood`) lado a lado, cada um com a `gpu_3fan`, espelhados como no site, sem a tampa sólida, da direção da câmera 3/4 do site, de dia e com a luz da noite (bloom). Os encaixes das GPUs viram `<nome>_socket_*` (cabe mais de uma na cena) e o `<id>_lod_interior` fica fora do enquadramento. Não exporta nem mexe no manifesto. |
| `interior_set.py` | `--check-only`, `--no-check`, `--out <pasta>` | Conferência e prévias do interior detalhado. (1) Monta cada gabinete com as peças internas nos encaixes, com os giros de `docs/MODELOS_3D.md`: a ar (torre, ou o cooler baixo no compacto), torre dupla, AIO no teto e na frente (cada radiador até o maior do lugar, com as mangueiras pela receita do site) e GPU vertical; confere triângulo contra triângulo (BVH) que nada se cruza, fora os pares que se encostam de propósito, e imprime triângulos e chamadas de desenho de cada montagem; confere também que as regras dele (cooler, radiadores, ventoinhas da frente, cabo) são as do `CASE_INTERIOR` de `src/lib/models/interior-models.ts`. (2) `interior_contato.png` (folha de contato dos modelos novos e revisados) e `interior_gabinetes.png` (os 7 gabinetes a ar, vistos de trás). (3) `interior_ar.png` (`pc_case_mid` a ar) e `interior_aio.png` (`case_panoramic` com AIO de 360 e GPU vertical), 1600 x 1200 por vista, duas vistas lado a lado. `--out` copia as imagens para outra pasta. Rode depois de publicar os modelos; não exporta nem mexe no manifesto. |
| `keyboard_set.py` | nenhum | Só prévia, 1000 x 1100: os cinco teclados centrados em x, do 60 (atrás) ao full (na frente), quase de cima, para comparar os formatos. Não exporta nem mexe no manifesto. |
| `pilot_set.py` | `--view X Y Z`, `--camera`, `--night`, `--color`, `--name` | Só prévia, 1200 x 900: quarto `room_basic` na origem da mesa; mesa com monitor, teclado, mouse, gabinete (com vidro e a `gpu_3fan` dentro, o grupo espelhado em x como no site, para o vidro ficar virado para a câmera 3/4), luminária e cadeira (girada 180°) nos encaixes; planta no encaixe do chão (0,85, 0, -0,10) com escala 1,4 e pôster no encaixe da parede (-0,50, 1,30, -0,32). O headset fica de fora (o `socket_extra` é um só). Sem `--view`, sai por uma das câmeras fixas do site, escolhida em `--camera`: `tres_quartos` (padrão; posição (2,1, 1,8, 2,75), alvo (-0,08, 0,74, 0,12), fov 40) ou `frontal` (posição (-0,06, 2,15, 3,3), alvo (-0,06, 0,95, -0,05), fov 42); com `--view`, enquadra tudo nessa direção. As peças já saem claras; `-- --color body_light --name pilot_set_light` deixa claros também a estrutura da mesa e a moldura do pôster, e `-- --color body_dark --name pilot_set_dark` gera a versão escura (a parede fica sempre na cor dela). `--night` (ex.: `-- --night --name pilot_set_noite`) deixa a luz baixa e azulada, põe uma luz pontual sem sombra perto de cada material `emissive_*` e liga bloom no compositor, para ver o brilho. `--name` nunca pode ser id de modelo. Não exporta nem mexe no manifesto. |

## Como escrever um modelo novo

1. Copie a estrutura de `desk_120.py`: o cabeçalho que acha e recarrega o kit,
   `MODEL = sk.ModelSpec(id, categoria, scale_axes=..., preview_view=...)`,
   `check(medidas)` que recusa medida fora da faixa sem tocar no Blender,
   `build(scene, model_id=..., ...)` que chama `check` e cria os objetos,
   `make_parser()` com `sk.base_parser(MODEL, descrição, color=...)` mais os parâmetros
   próprios (cores extras com `type=sk.color_arg`), e `main(argv)` que só chama
   `sk.run(MODEL, make_parser(), check, build, argv)`. O nome (dest) de cada parâmetro
   é o argumento de `build` que ele preenche; `check` recebe só os que declara.
2. Monte as malhas com `sk.MeshBuilder()` em coordenadas do Blender (Z para cima,
   frente para -Y, origem no centro da base): `box` com chanfro leve, `cylinder` de
   poucos lados, `prism` para um contorno 2D extrudado, `ring` (anel), `disc` (disco de
   um polígono), `open_box` (caixa oca com uma face aberta numa moldura e cavidade com
   outro material), `lathe` (perfil (r, z) girado em volta de Z: bases redondas,
   cúpulas, conchas; com `closed=True` e `angle` < 360, seção fechada varrida num arco
   com tampa nas pontas, como o arco do headset; `sk.sphere_profile(raio)` dá o perfil
   de uma esfera), `grid` (superfície livre de fileiras de pontos, como o casco do
   mouse; com `smooth=False`, faces planas, como os hexágonos do painel) e `polygon`
   (face plana de um polígono só por pontos 3D, como o tampo do tapete). Faces escondidas saem com `drop=` (box, cylinder, ring). Peças
   giradas ou inclinadas vão dentro de `with builder.transformed(matriz):` (ex.: pés
   da cadeira, encosto reclinado, conchas do headset).
3. Materiais: `sk.paint_main(cor)` no corpo que o site recolore,
   `sk.material("<id>_<uso>", "nome_da_paleta")` no resto, `sk.glass("<id>_glass")`
   para vidro e `sk.emissive("emissive_screen" | "emissive_rgb" | "emissive_led" | "emissive_strip" | "emissive_bar" | "emissive_hex" | "emissive_accent")` nas
   partes que acendem (nome exato, compartilhado entre modelos, nunca no corpo). O kit só reaproveita dados criados por ele (materiais, a cena de
   trabalho e o mundo da prévia); um homônimo que já existia no arquivo faz o modelo
   parar com erro, sem ser alterado. Os nomes da prévia (mundo, câmera, sol, chão e o
   material do chão) são conferidos antes de limpar a cena e de gravar GLB, manifesto
   ou `variants.json` (`sk.check_preview_names`), então essa recusa não deixa nada
   gravado pela metade.
4. Partes escondíveis: objetos separados com nome `part_*`. Para a prévia mostrar o
   modelo como o site mostraria, liste as partes escondidas em `preview_hide`.
   `preview_sun_from` muda de onde vem o sol da prévia (o quarto usa a frente-direita);
   o chão da prévia fica rente ao ponto mais baixo do modelo, então um chão próprio com
   a face de cima em z = 0 não briga com ele.
5. Encaixes: `sk.socket("socket_<nome>", (x, y, z), scene)` com a posição no sistema do
   site (Y para cima, frente para +Z). O kit converte para o Blender: (x, y, z) vira (x, -z, y).
   Modelo com juntas que o site posa (só o `monitor_arm.py`): cada nó é um objeto com a
   origem no pivô, `obj.parent` no nó de cima e `location` relativa a ele, sem rotação nem
   escala; o kit exporta a hierarquia com só a translação (veja `apply_transforms`).
6. `sk.run` exporta, confere e registra pelo `sk.publish` (que também aceita `view`,
   `rotation` e `hide` só para a prévia).

## Para o site

- Os GLBs usam `KHR_draco_mesh_compression` (extensão obrigatória): o carregador precisa
  de um `DRACOLoader`. O `useGLTF` do drei liga o Draco por padrão buscando o decodificador
  num CDN; para não depender dele, copie os arquivos do decodificador de
  `three/examples/jsm/libs/draco/` para `public/draco/` e aponte o carregador para lá.
- Os encaixes não têm rotação. `socket_chair` marca só a posição; quem posiciona a cadeira
  a gira 180° para olhar a mesa.
- Vidro: `pc_case_mid_glass` sai com `alphaMode` `BLEND` e `baseColorFactor` com alfa 0,3; o
  `GLTFLoader` liga `transparent` e desliga `depthWrite`. Com sombras ligadas, vale tirar
  `castShadow` do `part_glass_panel`, senão o mapa de sombra do three.js o trata como opaco
  e escurece o interior. No `case_mid_glass` e no `case_panoramic` a frente de vidro é fixa e
  fica no `<id>_body` (com o mesmo `<id>_glass`): tire `castShadow` de toda malha com material
  transparente, não só do `part_glass_panel`.
- Gabinetes por tipo: `part_fan_1` a `part_fan_3` são as ventoinhas que o site esconde (mostre
  as N primeiras pelo número de ventoinhas da peça; a ordem de cada tipo está em `docs/MODELOS_3D.md`,
  "Gabinetes por tipo").
  `part_front_wood` (só no `case_mid_mesh`) aparece na frente de madeira e fica escondida nos
  outros. O `socket_gpu` segue a mesma convenção do `pc_case_mid`; a GPU máxima de cada tipo
  está em `docs/MODELOS_3D.md`.
- Gabinete: mostre `part_glass_panel` ou `part_side_panel`, nunca os dois (se os dois
  aparecerem, o vidro fica 1 mm à frente da tampa, sem briga de profundidade). O vidro
  fica na lateral -X do gabinete, e a câmera 3/4 do site (em x positivo) enxergaria a lateral
  +X, sólida. Por isso o site espelha o gabinete e a GPU juntos (`scale.x = -1` no grupo; o
  three.js corrige a ordem das faces com escala negativa).
- GPU no gabinete: a origem de `gpu_2fan` e `gpu_3fan` é a ponta do suporte traseiro, na
  face de baixo, no meio da altura da placa. Ponha essa origem na posição do
  `socket_gpu` (já transformada pelo gabinete) e gire a GPU **-90° em Y**
  (`rotation.y = -Math.PI / 2`): o comprimento (X da GPU, 300 mm) passa a correr ao
  longo de +Z do gabinete, da traseira para a frente, e a borda da frente da GPU (com a
  faixa de luz) fica virada para -X, para o vidro. Ventoinhas para baixo, como numa GPU
  instalada. A escala da peça (`x = comprimento_mm / 300`) vai na GPU, que não deve
  herdar a escala do gabinete; o suporte continua encostado na parede de trás e cabe
  placa de até ~0,40 m. Escalas longe de 1 deixam as ventoinhas ovais.
- Escala do gabinete com a ventoinha de trás: o anel acompanha a escala y do gabinete e a
  GPU não, então com escala y abaixo de ~0,68 (com a `gpu_3fan`, 2,5 slots) ou de ~0,54
  (com a `gpu_2fan`, 2 slots) o anel desce até a GPU e os dois se cruzam. Na escala 1 sobra
  4 mm sobre a GPU mais grossa aceita (3,5 slots, `GPU_MAX_SLOTS` do kit).
- Mouse, headset e luminária entram nos encaixes sem rotação. `mouse_basic` no
  `socket_mouse` já sai com os botões para o monitor (-Z do site) e a palma para quem
  senta. `headset_basic` e `lamp_desk` vão no `socket_extra` (um ou outro). A
  luminária já sai mirando a mesa a partir do `socket_extra`: cúpula com o eixo em
  (0,50, -0,82, 0,29) no sistema do site, e nada dela passa de x = +0,102 a partir do
  eixo da base (no `socket_extra`, x = -0,378). A borda esquerda do monitor fica em
  x = -0,307 x escala x do monitor, então a luminária cabe ao lado de monitores com
  escala x até 1,23 (até 32" 16:9, escala 1,185, com ~1,4 cm de folga). Acima disso
  (ultrawide de 34", escala 1,33, borda em x = -0,41) o site leva o extra para a
  frente da mesa.
- Braço de monitor (`monitor_arm_single`, `monitor_arm_double`): o site posa os nós `arm_<i>_lower` (giro e altura em Y), `arm_<i>_upper` (ordem `YXZ`: guinada e arfagem de ±35°, x negativo levanta) e `arm_<i>_head` (ordem `XYZ`: x desfaz a arfagem, y vira a placa), e encosta o ponto VESA do monitor (sem o `part_stand`) no `socket_vesa_<i>`. Faixa do colar, alcance, limite da parede e a tabela do ponto VESA em `docs/MODELOS_3D.md`, seção "Braço de monitor". A categoria `monitor_arm` está em `MODEL_CATEGORIES`, sem a qual o manifesto não passaria no site.
- Prateleira (`wall_shelf`) e painel hexagonal (`hex_panel`): face de trás na parede (z = 0) e frente para +Z, sem giro; encaixes da prateleira, largura útil de cada um, a fita no `socket_strip` (sem giro) e as medidas do painel em `docs/MODELOS_3D.md`, seções "Prateleira flutuante" e "Painel hexagonal de LED". As duas categorias estão em `MODEL_CATEGORIES`. O site acende o `emissive_hex` (face de cada hexágono) com um tipo de brilho próprio (`hex` em `src/lib/scene/lighting.ts`).
- Fita de LED (`led_strip`) e barra de luz (`monitor_light_bar`): origem, giro por lugar, ponto de apoio dos monitores e a face de luz da barra em `docs/MODELOS_3D.md`, seção "Luzes". As duas categorias estão em `MODEL_CATEGORIES`. O site acende o `emissive_strip` (lente da fita) e o `emissive_bar` (face de luz da barra) com tipos de brilho próprios (`strip` e `bar` em `src/lib/scene/lighting.ts`).
- Headset sem microfone: esconda `part_mic`.
- Interior do PC: placa, coolers, bomba, radiadores, memórias, fontes, ventoinhas,
  cabos e riser saem montados como instalados, com a origem no encaixe; giros, encaixes de
  cada gabinete, regras de montagem, fórmula de escala dos cabos PCIe e a receita das
  mangueiras (que o site desenha) em `docs/MODELOS_3D.md`, seção "Interior do PC", e em
  `src/lib/models/interior-models.ts`. Na qualidade Baixa, ou com a lateral sólida, o gabinete fica
  com o `<id>_lod_interior`; com o interior detalhado (qualidades Alta e Média com o vidro, ou o
  modo "Por dentro") o site esconde esse nó e as `part_fan_N` e monta as peças.
- Partes que acendem: materiais `emissive_screen` (tela do monitor), `emissive_rgb` (faixa
  e ventoinha do gabinete, faixa das GPUs), `emissive_led` (lâmpada da luminária),
  `emissive_strip` (lente da fita de LED), `emissive_bar` (face de luz da barra do monitor) e
  `emissive_hex` (face de cada hexágono do painel), com cor base escura e `emissiveFactor` na
  cor padrão de `docs/MODELOS_3D.md` (#b8c4ff na tela, #3d5afe no RGB e no painel, #fff1d6 na
  lâmpada, na fita e na barra). O site acha cada um pelo nome e controla cor e
  `emissiveIntensity`. O `emissive_accent` (cúpula da `lamp_small`, olhos da `figure`, cúpula do
  `star_projector`) sai em #e8735c, e o site mantém essa cor e só ajusta a intensidade. Nenhum
  outro material tem emissão.

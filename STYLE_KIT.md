# Kit de estilo dos modelos 3D (ponto de partida)

O `blender-modeler` deve refinar este kit na primeira tarefa e registrá-lo em `tools/blender/style_kit.py` (paleta, materiais e funções auxiliares). Todos os modelos importam o mesmo módulo, para ficarem da mesma família.

## Direção

Minimalista e estilizado, formas simples, cores sólidas, sem texturas e sem detalhes finos. Inspiração geral no estilo de jogos de montar setup, sem copiar modelos, cores ou assets de nenhum jogo. Sem logos nem marcas reais.

## Regras

- Unidade: metros. Escala real aproximada (mesa 1,20 m a 1,60 m, monitor 27" com ~0,61 m de largura).
- Origem: no centro da base do objeto, apoiada no chão ou na superfície onde fica (z = 0 no Blender).
- Exportar em glTF 2.0 (GLB) com eixo Y para cima (padrão do exportador) e aplicar transformações (escala 1, rotação 0) antes.
- Nomes: `snake_case` em minúsculas. Arquivo `monitor_27_flat.glb`, malhas e materiais com prefixo do modelo.
- Pontos de encaixe: objetos vazios (empties) nomeados `socket_<nome>` (por exemplo `socket_keyboard`) quando o modelo tiver encaixes.
- Partes que o site pode esconder (painel de vidro, cooler extra): objetos separados com prefixo `part_` (por exemplo `part_glass_panel`).
- Cor aplicável pelo site: material com nome `paint_main` no corpo principal, para o site trocar a cor sem mexer no resto.
- Materiais: Principled BSDF simples, sem texturas. Rugosidade alta (0,6 a 0,9), metal 0 a 0,2.
- Normais consistentes, sem faces duplicadas, sem geometria oculta ou interna desnecessária.

## Paleta inicial (ajustar se ficar feio)

| Uso | Cor |
| --- | --- |
| Corpo claro (cor padrão do `paint_main` das peças) | #f1f1f1 |
| Corpo escuro (opção das peças; estrutura da mesa, moldura do pôster) | #1e1f24 |
| Cinza neutro | #8a8d93 |
| Madeira da mesa | #c9a47c |
| Tela desligada | #0b0c0f |
| Detalhe (acento) | #3d5afe |
| Vidro (alfa 0,3) | #46546b |
| Parede do quarto (padrão) | #2b2d42 |
| Chão do quarto | #d6d1c7 |
| Vidro opaco da janela | #d3e3ee |
| Folhagem da planta | #4f9a66 |
| Terra do vaso | #3b2f29 |
| Papel do pôster | #ece7dc |
| Acento quente (arte do pôster) | #e8735c |

## Orçamento de triângulos (por modelo)

| Modelo | Limite |
| --- | --- |
| Teclado (todos os formatos) | 2.000 |
| Mouse, headset, luminária | 1.500 |
| Monitor, GPU | 2.500 |
| Gabinete, cadeira gamer | 4.000 |
| Cadeira ergonômica | 5.500 |
| Mesa simples (`desk_120`, `desk_140`, `desk_160`) | 3.000 |
| Mesa com gaveteiro e em L (`desk_120_drawers`, `desk_l`) | 4.500 |
| Desk mat e mousepad (`deskmat`) | 300 |
| Quarto (paredes, chão, janela) | 3.000 |
| Planta | 1.500 |
| Pôster | 500 |

Cena inteira abaixo de ~100 mil triângulos. Tamanho do GLB: idealmente abaixo de 150 KB cada, com compressão meshopt ou Draco quando disponível.

## Contrato com o site (definido pelo orquestrador)

O site lê os modelos só pelo `public/models/manifest.json`. Só o `blender-modeler` escreve nesse arquivo; o site nunca o altera. Formato:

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
- `category`: uma de `desk`, `room`, `pc_case`, `monitor`, `keyboard`, `mouse`, `chair`, `gpu`, `headset`, `lamp`, `plant`, `poster`, `deskmat`.
- `dimensions_m`: caixa envolvente já no sistema do site (Y para cima), em metros.
- `params.color`: `true` se o modelo tem material `paint_main`. `params.scale_axes`: eixos que o site pode esticar sem deformar feio. `params.parts`: nomes exatos dos objetos `part_*`.
- `sockets`: nomes dos empties `socket_*` presentes no GLB.

Ids de modelos planejados (o catálogo já aponta para eles; enquanto o GLB não existir, o site usa a caixa genérica): `desk_120`, `room_basic`, `pc_case_mid`, `monitor_27_flat`, `keyboard_full`, `mouse_basic`, `chair_gaming`, `gpu_2fan`, `gpu_3fan`, `headset_basic`, `lamp_desk`, `plant_small`, `poster_frame`.

Medidas nominais dos modelos-base (o catálogo calcula `params_3d.escala` como razão sobre elas, então o modelo precisa sair nesse tamanho): `gpu_2fan` e `gpu_3fan` com 300 mm de comprimento em X; `monitor_27_flat` com tela de 27" 16:9 (~0,60 m de largura da tela); `keyboard_full` de tamanho completo (~0,44 m em X).

Sistema de coordenadas do site (three.js, depois da exportação glTF): Y para cima, frente do objeto virada para +Z (no Blender, frente virada para -Y), origem no centro da base. A origem é o ponto de apoio do objeto, que nem sempre é o centro da caixa envolvente (na `chair_gaming` é o eixo do pistão, e o encosto deixa a caixa 7 cm para trás): o site posiciona pela origem e nunca recentraliza pela caixa.

Mesa `desk_120`: 1,20 m de largura (X), 0,60 m de profundidade (Z), tampo a 0,75 m de altura. Encaixes, no sistema do site, relativos à origem da mesa (os empties `socket_*` da mesa devem ficar nestas posições):

| Socket | Posição (x, y, z) em metros | Uso |
| --- | --- | --- |
| `socket_monitor` | (0, 0.75, -0.12) | monitor |
| `socket_keyboard` | (-0.08, 0.75, 0.15) | teclado |
| `socket_mouse` | (0.28, 0.75, 0.15) | mouse |
| `socket_pc` | (0.45, 0.75, -0.05) | gabinete sobre a mesa |
| `socket_extra` | (-0.48, 0.75, -0.12) | luminária, planta, headset |
| `socket_chair` | (0, 0, 0.55) | cadeira no chão, girada 180° para olhar a mesa |

Gabinete e GPU: o `pc_case_mid` tem a lateral -X aberta, com `part_glass_panel` (vidro translúcido, `alphaMode` BLEND) e `part_side_panel` (lateral sólida) no mesmo lugar; o site mostra um ou outro. A GPU tem origem na ponta do suporte traseiro (face das ventoinhas, meio da altura) e entra no `socket_gpu` girada -90° em Y, sem herdar a escala do gabinete. Como o vidro fica em -X (virado para o monitor) e a câmera 3/4 vem da direita, o site espelha o grupo gabinete + GPU com `scale.x = -1`; o modelo é simétrico o bastante para isso. O vidro não projeta sombra no site.

Quarto `room_basic` (no sistema do site, com a origem da mesa em (0, 0, 0)): canto com duas paredes de 2,8 m de altura. Parede de fundo no plano z = -0,32 (face para +Z), de x = -1,2 a 2,8. Parede da esquerda no plano x = -1,2 (face para +X), de z = -0,32 a 3,68. Chão de 4,0 x 4,0 m, de x -1,2 a 2,8 e de z -0,32 a 3,68. Frente e direita abertas (é de onde a câmera olha). A origem do GLB do quarto é a mesma da mesa, para o site colocar os dois em (0, 0, 0). Parede com `paint_main` (o site aplica `quarto.cor_parede`); chão em material próprio. O pôster fica na parede de fundo com a borda de baixo a 1,30 m.

Encaixes dos extras fora da mesa (no sistema do site, definidos em `src/lib/scene/anchors.ts`): chão em (0,85, 0, -0,10), à direita da mesa (à esquerda a cadeira esconde a planta na vista 3/4); parede em (-0,50, 1,30, -0,32), e o site afasta o item da parede metade da profundidade do modelo, porque a origem fica no centro da base. O extra da mesa usa o `socket_extra` quando cabe à esquerda dos monitores; senão vai para a frente à esquerda da mesa, (-0,48, 0,75, +0,12). O gabinete fica no `socket_pc` quando os monitores desenhados terminam pelo menos 1 cm à esquerda dele; senão (32" ou maior, ou dois monitores) desce para o chão embaixo do lado direito da mesa, em (0,40, 0, -0,05), entre os pés (face interna em x = 0,525) e abaixo da travessa, com a mesma GPU e o mesmo espelho.

## Piloto (primeira entrega)

1. `style_kit.py` com paleta, materiais e helpers.
2. `desk_120` (mesa), `monitor_27_flat`, `keyboard_full`, `pc_case_mid`, `chair_gaming`.
3. Para cada um: script em `tools/blender/`, GLB em `public/models/`, linha no `manifest.json` com `id`, `file`, `triangles`, `params` aceitos (cor, escala por eixo, partes visíveis) e `sockets`.
4. Renderizar uma imagem de prévia de cada modelo e salvar em `tools/blender/previews/`.
5. Depois do piloto, seguir pela ordem: GPU (2 e 3 coolers), mouse, headset, luminária, quarto básico, planta, poster.

## Rodada 2: materiais emissivos

Telas, RGB e LEDs brilham no site (mais à noite) e alimentam o bloom. Para isso, cada parte que acende usa um material próprio com prefixo `emissive_`, separado do `paint_main`. Assim a cor do corpo nunca muda o brilho, e o brilho nunca muda a cor do corpo.

| Material | Onde | Cor de emissão padrão |
| --- | --- | --- |
| `emissive_screen` | tela do monitor (a face da tela inteira) | #b8c4ff (azul claro suave) |
| `emissive_rgb` | faixas RGB e anéis das ventoinhas do gabinete; acento da GPU, se houver | #3d5afe (acento da paleta) |
| `emissive_led` | lâmpada ou LED da luminária | #fff1d6 (branco quente) |

- No Blender: Principled BSDF com cor base escura (#0b0c0f na tela) e `Emission Color` na cor padrão acima, com `Emission Strength` 1,0. O exportador grava o `emissiveFactor`. Não use força acima de 1: o site controla a intensidade (`emissiveIntensity`) por dia/noite e pelo nível de qualidade.
- O site acha esses materiais pelo nome (prefixo `emissive_`) e pode trocar a cor de emissão (por exemplo a cor do RGB) e a intensidade. O nome não pode mudar na exportação nem ser compartilhado com outra parte.
- Os GLBs continuam determinísticos: regerar com os mesmos parâmetros dá os mesmos bytes.

## Rodada 2: modelos novos

| Id | Categoria | Medida nominal (X = largura, Z = profundidade) | Observação |
| --- | --- | --- | --- |
| `keyboard_60` | `keyboard` | ~0,29 m em X | 60%, sem setas nem F |
| `keyboard_65` | `keyboard` | ~0,31 m em X | 65%, com setas |
| `keyboard_75` | `keyboard` | ~0,32 m em X | 75%, linha de F compacta |
| `keyboard_tkl` | `keyboard` | ~0,36 m em X | sem teclado numérico |
| `keyboard_full` | `keyboard` | ~0,44 m em X | o da rodada 1 |
| `deskmat` | `deskmat` | 0,90 × 0,40 m, 3 mm de espessura | paramétrico: ver abaixo |
| `desk_140`, `desk_160`, `desk_120_drawers`, `desk_l` | `desk` | ver o contrato das mesas | |
| `chair_ergonomic` | `chair` | até 0,66 m de largura, assento a ~0,46 m | encosto de malha com apoio de cabeça, braços, base de cinco pontas |

- **Teclados.** Todos os formatos usam o mesmo corpo com `paint_main`, as teclas no mesmo material do `keyboard_full` e a origem no centro da base. O site escolhe o GLB pelo formato (`layout` do catálogo).
- **Desk mat.** Um GLB só, com origem no centro da base, `paint_main`, cantos arredondados simples (raio de ~1,5 cm) e `scale_axes` `["x", "z"]`. Os tamanhos saem do `params_3d.escala`:

  | Tamanho | Escala X | Escala Z |
  | --- | --- | --- |
  | Mousepad pequeno (0,25 × 0,21 m) | 0,278 | 0,525 |
  | 80 × 30 cm | 0,889 | 0,75 |
  | 90 × 40 cm | 1 | 1 |
  | 120 × 60 cm | 1,333 | 1,5 |

  O site eleva em 3 mm tudo o que fica sobre o tapete (teclado, mouse e o que mais encostar nele), para nada atravessar nem flutuar.
- **Cadeira ergonômica.** A origem fica no eixo do pistão, como na `chair_gaming`. O site também gira a cadeira 180° para olhar a mesa.

## Rodada 2: contrato das mesas

Todas as mesas têm o tampo a 0,75 m do chão e a borda de trás do tampo em z = -0,30 no site (2 cm da parede de fundo, que fica em z = -0,32). A origem de cada GLB é o centro da base do tampo principal (no `desk_l`, o trecho encostado na parede). O site coloca essa origem na posição abaixo e soma a ela os encaixes da segunda tabela.

| Mesa | Tampo (X × Z) | Origem no site | Observação |
| --- | --- | --- | --- |
| `desk_120` | 1,20 × 0,60 m | (0, 0, 0) | a da rodada 1 |
| `desk_120_drawers` | 1,20 × 0,60 m | (0, 0, 0) | gaveteiro sob o lado esquerdo: x de -0,555 a -0,155, z de -0,27 a 0,23 (relativo à origem), do chão até o tampo |
| `desk_140` | 1,40 × 0,70 m | (0, 0, 0,05) | |
| `desk_160` | 1,60 × 0,70 m | (0, 0, 0,05) | |
| `desk_l` | 1,60 × 0,60 m, mais um braço à esquerda | (0, 0, 0) | braço de x -0,80 a -0,30 e z -0,30 a 0,70 (relativo à origem); o posto de trabalho fica 0,10 m à direita para a cadeira não bater no braço |

Encaixes (empties `socket_*` no GLB), relativos à origem da mesa, em metros (x, y, z):

| Socket | `desk_120` e `desk_120_drawers` | `desk_140` | `desk_160` | `desk_l` |
| --- | --- | --- | --- | --- |
| `socket_monitor` | (0, 0,75, -0,12) | (0, 0,75, -0,15) | (0, 0,75, -0,15) | (0,10, 0,75, -0,12) |
| `socket_keyboard` | (-0,08, 0,75, 0,15) | (-0,08, 0,75, 0,18) | (-0,08, 0,75, 0,18) | (0,02, 0,75, 0,15) |
| `socket_mouse` | (0,28, 0,75, 0,15) | (0,28, 0,75, 0,18) | (0,28, 0,75, 0,18) | (0,38, 0,75, 0,15) |
| `socket_deskmat` | (0,10, 0,75, 0,10) | (0,10, 0,75, 0,15) | (0,10, 0,75, 0,15) | (0,20, 0,75, 0,10) |
| `socket_pc` | (0,45, 0,75, -0,05) | (0,55, 0,75, -0,08) | (0,65, 0,75, -0,08) | (0,65, 0,75, -0,05) |
| `socket_extra` | (-0,48, 0,75, -0,12) | (-0,55, 0,75, -0,15) | (-0,65, 0,75, -0,15) | (-0,55, 0,75, 0,35), no braço |
| `socket_chair` | (0, 0, 0,55) | (0, 0, 0,60) | (0, 0, 0,60) | (0,10, 0, 0,55) |

Posições que o site calcula (não são empties), também relativas à origem da mesa:

| Posição | `desk_120` e `desk_120_drawers` | `desk_140` | `desk_160` | `desk_l` |
| --- | --- | --- | --- | --- |
| Gabinete no chão | (0,40, 0, -0,05) | (0,48, 0, -0,08) | (0,58, 0, -0,08) | (0,58, 0, -0,05) |
| Face interna das pernas da direita (x) | 0,525 | 0,625 | 0,725 | 0,725 |
| Extra da mesa na frente, quando não cabe ao lado dos monitores | (-0,48, 0,75, 0,12) | (-0,55, 0,75, 0,18) | (-0,65, 0,75, 0,18) | igual ao `socket_extra` |

E no sistema do site (absoluto):

| Posição | `desk_120` e `desk_120_drawers` | `desk_140` | `desk_160` | `desk_l` |
| --- | --- | --- | --- | --- |
| Extra no chão (planta) | (0,85, 0, -0,10) | (0,95, 0, -0,10) | (1,05, 0, -0,10) | (1,05, 0, -0,10) |
| Extra na parede (pôster) | (-0,50, 1,30, -0,32) | igual | igual | igual |

Regras para o modelador:

- Embaixo do lado direito de cada mesa, o espaço do gabinete no chão fica livre: de x = (gabinete no chão - 0,125) até a face interna das pernas, de z na borda de trás até (gabinete no chão + 0,25), do chão até 0,47 m. Nenhuma travessa ou gaveta ali.
- O vão das pernas da cadeira (x de -0,35 a 0,35 em volta do `socket_chair`, z a partir de 0) fica livre até 0,65 m de altura. Acima disso pode passar a travessa da frente, que fica entre 0,66 e 0,72 m. Na `desk_120_drawers`, o vão começa em z 0,23, à frente do gaveteiro.
- Pernas e travessas seguem o estilo da `desk_120` (pernas quadradas chanfradas, tampo em madeira da paleta, estrutura em `paint_main`). O `desk_120` ganha o `socket_deskmat` quando for regerado.

## Rodada 2: escala conferida

Cada modelo do manifesto foi medido no GLB (caixa envolvente no sistema do site, em metros) e comparado com a peça real. Só a cadeira estava fora: o assento baixou de 0,48 m para 0,45 m, e a cadeira inteira desceu junto, como quando se baixa o pistão (altura de 1,247 m para 1,217 m; o encosto, a largura e a profundidade não mudaram). Medidas nominais do contrato e encaixes da `desk_120` ficaram iguais; a `desk_120` ganhou o `socket_deskmat`. No conjunto montado (gabinete sobre a mesa e no chão em (0,40, 0, -0,05), com o espelho do site), nada atravessa nada: as peças só se apoiam.

| Modelo | Medida real de referência | Medida do modelo depois |
| --- | --- | --- |
| `desk_120` | tampo a 0,73-0,75 m (contrato: 0,75) | tampo a 0,75 m, 1,20 × 0,60 m (sem mudança) |
| `chair_gaming` | assento a ~0,45 m, altura 1,20-1,35 m | assento a 0,45 m (era 0,48), 0,665 × 1,217 × 0,701 m (altura era 1,247) |
| `monitor_27_flat` | 27" 16:9 com ~0,61 m de largura | 0,615 m de largura (tela de 0,598 × 0,336 m), 0,466 m de altura com o pé (sem mudança) |
| `pc_case_mid` | torre média com ~0,45 m de altura | 0,21 × 0,45 × 0,45 m (sem mudança) |
| `keyboard_full` | teclado completo com ~0,44 m | 0,44 × 0,027 × 0,13 m (sem mudança) |
| `mouse_basic` | 0,12-0,13 m de comprimento | 0,125 m de comprimento, 0,065 de largura, 0,04 de altura (sem mudança) |
| `gpu_2fan`, `gpu_3fan` | 300 mm (contrato), 2 e 2,5 slots, ~0,12 m de altura | 0,30 × 0,041 / 0,051 × 0,121 m (sem mudança) |
| `headset_basic` | over-ear com ~0,18-0,20 m de largura e altura, conchas de ~9 cm | 0,191 × 0,20 × 0,159 m com o microfone, conchas de 9 cm (sem mudança) |
| `lamp_desk` | luminária articulada de mesa com 0,40-0,50 m, base de 0,12-0,16 m | 0,45 m de altura, base de 0,14 m (sem mudança) |
| `plant_small` | planta pequena em vaso, 0,25-0,40 m no chão | 0,241 m (0,34 m com a escala 1,4 do catálogo), vaso de 0,134 m (sem mudança) |
| `poster_frame` | A3 (0,297 × 0,42 m) | 0,30 × 0,42 × 0,02 m (sem mudança) |
| `room_basic` | pé-direito de 2,6-2,8 m | paredes de 2,8 m, chão de 4,0 × 4,0 m (sem mudança) |

Cor padrão: o `paint_main` de monitor, teclado, mouse, headset, gabinete, GPUs, cadeira e luminária sai em corpo claro (#f1f1f1). O corpo escuro (#1e1f24) e as outras cores continuam como opção: o site aplica `params_3d.cor` e o seletor de cor. Mesa (estrutura escura), quarto (parede), planta (vaso claro) e pôster (moldura escura) mantêm as cores deles. As partes fixas continuam escuras ou de acento e contrastam com o corpo claro: teclas em cinza neutro, tela, rodas, ventoinhas, miolo da cadeira, almofadas, interior e telas de ventilação do gabinete.

## Rodada 3c: monitores curvos e ultrawide

Uma família só, gerada pelo `tools/blender/monitor_27_flat.py` (parâmetros `--curve`, raio em mm com 0 = plano, `--base-width`, `--base-depth` e `--neck-width`). As variantes ficam na tabela `FAMILY` do script e registradas em `tools/blender/variants.json`; o `--id` de uma delas completa sozinho os parâmetros dela e recusa outros valores (ex.: `monitor_27_flat.py -- --id monitor_superwide_curved`). O `monitor_27_flat` com os parâmetros padrão sai com os mesmos bytes de antes. Prévia do conjunto: `tools/blender/monitor_set.py` gera `tools/blender/previews/monitor_set.png`.

| Id | Proporção | Diagonal nominal | Curvatura | Flecha da curva | Tela (L × A, no arco) | Painel com moldura (L × A = `panel_h`) | Base (L × P) | Pescoço | Triângulos (orçamento) | GLB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `monitor_27_flat` | 16:9 | 27" | plano | 0 | 0,598 × 0,336 m | 0,615 × 0,3607 m | 0,26 × 0,19 m | 0,065 m | 140 (2.500, o da categoria) | 3,9 KB |
| `monitor_27_curved` | 16:9 | 27" | 1500R | 0,031 m | 0,598 × 0,336 m | 0,615 × 0,3607 m | 0,26 × 0,19 m | 0,065 m | 526 (1.500) | 5,5 KB |
| `monitor_ultrawide_flat` | 21:9 (3440 × 1440, 43:18) | 34" | plano | 0 | 0,797 × 0,334 m | 0,814 × 0,3580 m | 0,30 × 0,20 m | 0,065 m | 140 (2.000) | 3,9 KB |
| `monitor_ultrawide_curved` | 21:9 (3440 × 1440, 43:18) | 34" | 1800R | 0,045 m | 0,797 × 0,334 m | 0,814 × 0,3580 m | 0,30 × 0,20 m | 0,065 m | 562 (2.000) | 5,5 KB |
| `monitor_superwide_curved` | 32:9 (5120 × 1440) | 49" | 1000R | 0,177 m | 1,198 × 0,337 m | 1,215 × 0,3615 m | 0,38 × 0,24 m | 0,08 m | 1.284 (2.500) | 6,8 KB |

`dimensions_m` no manifesto (x, y, z no site): `monitor_27_curved` 0,617 × 0,466 × 0,19; `monitor_ultrawide_flat` 0,814 × 0,463 × 0,20; `monitor_ultrawide_curved` 0,813 × 0,463 × 0,20; `monitor_superwide_curved` 1,159 × 0,466 × 0,313. Num painel curvo o x é a corda (a largura vista de frente), um pouco menor que a largura no arco.

- **Mesmo desenho do `monitor_27_flat`.** Moldura (BEZEL 8,5 mm, CHIN 16 mm), carcaça traseira, pescoço e base iguais; `paint_main` no painel, na carcaça e no pé; a tela inteira em `emissive_screen`. Objetos `<id>_body` (moldura, tela e carcaça) e `part_stand` (pescoço e base). Origem no centro da base, z = 0; frente para -Y no Blender (+Z no site); borda de baixo do painel no `lift` de 0,105 m em todos. `scale_axes` `["x", "y"]`, conferido de 0,8 a 1,2.
- **Curva.** O painel curva em volta de um eixo vertical com o centro do arco R metros à frente da tela, e as bordas vêm para a frente (+Z no site). A largura da tela é medida no arco, como a diagonal de um monitor curvo real. Moldura, tela e carcaça são cortadas em gomos verticais de no máximo 2° e dobradas juntas; as faces curvas saem suaves, com aresta viva nos chanfros. A flecha é quanto o canto da frente da moldura fica à frente do centro do painel; a escala do catálogo não a muda (a profundidade não estica). O centro do painel fica onde está no plano: frente da tela a 0,017 m à frente da origem.
- **Pé.** Pescoço e base continuam retos, atrás do centro do painel, entrando ~4 mm na carcaça; o topo do pescoço fica 4 cm acima do centro do painel e não aparece pela frente da tela. A base é mais larga e funda nos ultrawide e no superwide; a largura dela, na tabela, é a que o site usa para manter o pé dentro do tampo e para pôr dois monitores lado a lado (vezes a escala x).
- **Tela sem UV.** A UV da tela continua sendo gerada pelo site, por projeção plana na caixa XY da malha da tela (`src/lib/scene/screen-glow.ts`). Na tela curva a projeção é pela corda, então o desenho da noite fica um pouco mais estreito perto das bordas (até ~17% no `monitor_superwide_curved`).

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
| Corpo claro | #f1f1f1 |
| Corpo escuro | #1e1f24 |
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
| Teclado, mouse, headset, luminária | 1.500 |
| Monitor, GPU | 2.500 |
| Gabinete, cadeira | 4.000 |
| Mesa | 3.000 |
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
- `category`: uma de `desk`, `room`, `pc_case`, `monitor`, `keyboard`, `mouse`, `chair`, `gpu`, `headset`, `lamp`, `plant`, `poster`.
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

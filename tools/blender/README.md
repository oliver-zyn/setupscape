# Modelos 3D (Blender)

Scripts Python que geram os modelos GLB do site. Cada modelo é um script
paramétrico `tools/blender/<id>.py` que usa o kit `tools/blender/style_kit.py`
(paleta, materiais, geometria, encaixes, exportação, manifesto e prévia).
Regras de estilo em `STYLE_KIT.md`, na raiz.

Cada execução gera:

- `public/models/<id>.glb`: glTF 2.0 binário, Y para cima, compressão Draco, sem texturas.
- uma entrada em `public/models/manifest.json` (substitui a de mesmo `id`).
- `tools/blender/previews/<id>.png`: prévia 800x600 em EEVEE, câmera em 3/4.

Falha segura: o GLB é exportado primeiro para `public/models/<id>.tmp.glb` e conferido
(orçamento de triângulos da categoria, no máximo 150 KB, sem texturas, sem materiais de
duas faces, `id` não usado por modelo de outra categoria no manifesto). Só se tudo passar
ele substitui `<id>.glb` e a entrada do manifesto é gravada. Se algo falhar, o script para
com o motivo, o `<id>.glb`, o manifesto e a prévia anteriores ficam intactos e o
temporário é apagado. Categoria sem orçamento no STYLE_KIT é recusada.

`--help` ou argumento inválido nunca chamam `sys.exit`: no Blender aberto, `--help` só
imprime a ajuda e argumento inválido vira um `ValueError` com a mensagem.

Requisito: Blender 5.x (testado no 5.3) com o exportador glTF que vem com ele.

## Pela linha de comando (recomendado para regenerar)

Na raiz do repositório:

```sh
blender --background --factory-startup --python tools/blender/desk_120.py
```

Parâmetros vêm depois de `--`. Exemplo de variante (gera `desk_140.glb` e a entrada `desk_140`):

```sh
blender --background --factory-startup --python tools/blender/desk_120.py -- --id desk_140 --width 1.4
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
ns["main"](["--id", "desk_140", "--width", "1.4"])
```

A raiz do repositório é deduzida do caminho do próprio script, então basta o caminho
absoluto. O kit monta tudo numa cena própria, `setupscape_build`, que ele cria, deixa
ativa na janela e esvazia a cada execução. Objetos de outras cenas não são tocados e
o arquivo `.blend` nunca é salvo.

## Modelos

| Script | Parâmetros principais | Observações |
| --- | --- | --- |
| `desk_120.py` | `--width` (1,20), `--depth` (0,60), `--height` (0,75), `--top-color`, `--frame-color`, `--no-preview` | Tampo `desk_120_wood`, estrutura `paint_main`. Encaixes `socket_*` da tabela do STYLE_KIT; em outras medidas eles acompanham largura, profundidade e altura. |
| `monitor_27_flat.py` | `--diagonal` (27 pol.), `--aspect` (16:9), `--lift` (0,105), `--color`, `--no-preview` | Moldura, carcaça e pé `paint_main`, tela `<id>_screen`. Pé (pescoço + base) é `part_stand`. `scale_axes` `["x"]` (24" a 34" ultrawide). |
| `keyboard_full.py` | `--layout` (full, tkl, 60), `--width` (0,44 no full), `--color`, `--key-color`, `--no-preview` | ANSI 104 teclas, uma caixa por tecla. Corpo em cunha `paint_main`, teclas `<id>_keys` (cinza neutro). `scale_axes` `["x"]`. |
| `pc_case_mid.py` | `--width` (0,21), `--height` (0,45), `--depth` (0,45), `--color`, `--no-preview` | Corpo e frente `paint_main`. Vidro lateral (-X) é `part_glass_panel`, opaco fumê; escondido, sobra a lateral sólida. `socket_gpu` no interior. Prévia pela frente-esquerda, para mostrar o vidro. `scale_axes` `["x", "y", "z"]`. |
| `chair_gaming.py` | `--seat-height` (0,48), `--height` (1,25), `--recline` (12°), `--color`, `--insert-color`, `--no-preview` | Estofado `paint_main` com miolo `<id>_insert` (duas cores), base `<id>_base`, rodas e braços `<id>_dark`. Origem no eixo do pistão. `scale_axes` `["x"]`. |
| `pilot_set.py` | `--view X Y Z` | Só prévia (`previews/pilot_set.png`): mesa com monitor, teclado, gabinete e cadeira (girada 180°) nos encaixes. Não exporta nem mexe no manifesto. |

## Como escrever um modelo novo

1. Copie a estrutura de `desk_120.py`: `build(scene, ...)` cria os objetos e devolve a
   lista; `main(argv)` lê os parâmetros e chama `sk.publish(...)`.
2. Monte as malhas com `sk.MeshBuilder()` (`box` com chanfro leve, `cylinder` de poucos
   lados, `prism` para um contorno 2D extrudado) em coordenadas do Blender: Z para cima,
   frente para -Y, origem no centro da base. Peças giradas ou inclinadas vão dentro de
   `with builder.transformed(matriz):` (ex.: pés da cadeira, encosto reclinado).
3. Materiais: `sk.paint_main(cor)` no corpo que o site recolore e
   `sk.material("<id>_<uso>", "nome_da_paleta")` no resto.
4. Partes escondíveis: objetos separados com nome `part_*`.
5. Encaixes: `sk.socket("socket_<nome>", (x, y, z), scene)` com a posição no sistema do
   site (Y para cima, frente para +Z). O kit converte para o Blender: (x, y, z) vira (x, -z, y).
6. `sk.publish(id, categoria, objetos, cena, scale_axes)` exporta, confere e registra.

## Para o site

- Os GLBs usam `KHR_draco_mesh_compression` (extensão obrigatória): o carregador precisa
  de um `DRACOLoader`. O `useGLTF` do drei liga o Draco por padrão buscando o decodificador
  num CDN; para não depender dele, copie os arquivos do decodificador de
  `three/examples/jsm/libs/draco/` para `public/draco/` e aponte o carregador para lá.
- Os encaixes não têm rotação. `socket_chair` marca só a posição; quem posiciona a cadeira
  a gira 180° para olhar a mesa.

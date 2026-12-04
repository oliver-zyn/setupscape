"""deskmat_set: prévia do tapete nos quatro tamanhos sobre a desk_120 (não exporta nem mexe no manifesto).

Para cada tamanho do STYLE_KIT (mousepad 0,278 x 0,525; 80 x 30 em 0,889 x 0,75; 90 x 40
em 1 x 1; 120 x 60 em 1,333 x 1,5), monta a desk_120 com o keyboard_full e o mouse_basic
nos encaixes e o deskmat esticado em x e z como o site faz (escala no objeto), e
renderiza do ponto de vista da câmera 3/4 do site (a posição de CAMERAS["tres_quartos"]
do pilot_set.py), com o ângulo fechado sobre o tampo para os cantos aparecerem. Junta as
quatro imagens em tools/blender/previews/deskmat_set.png, da esquerda para a direita e
de cima para baixo: mousepad, 80 x 30, 90 x 40, 120 x 60.

Onde o tapete fica, como o site deveria fazer:
- o mousepad vai no socket_mouse, embaixo do mouse; os tapetes, no socket_deskmat;
- o centro é puxado para dentro do tampo o bastante para o tapete não passar da borda
  (o 120 x 60 no socket_deskmat (0,10, 0,10) da desk_120 sairia 0,10 m pela direita e
  pela frente; fica no centro do tampo);
- teclado e mouse que encostam no tapete sobem a espessura dele (3 mm).

Executar: veja tools/blender/README.md.
    blender --background --factory-startup --python tools/blender/deskmat_set.py
"""

from __future__ import annotations

import importlib
import os
import runpy
import sys
from collections.abc import Sequence

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

SET_ID = "deskmat_set"
TILE_ID = "deskmat_set_tile"  # prévia de cada tamanho, apagada depois de entrar no mosaico
MAT_ID = "deskmat"
DESK_ID = "desk_120"
# Tamanho -> (escala x, escala z do site, encaixe da mesa onde o tapete fica).
SIZES = (
    ("mousepad", 0.278, 0.525, "socket_mouse"),
    ("80x30", 0.889, 0.75, "socket_deskmat"),
    ("90x40", 1.0, 1.0, "socket_deskmat"),
    ("120x60", 1.333, 1.5, "socket_deskmat"),
)
ON_DESK = (("keyboard_full", "socket_keyboard"), ("mouse_basic", "socket_mouse"))
TILE = (800, 600)
COLUMNS = 2
# Zoom da câmera 3/4 do site: a mesma posição, mirando o tampo, com fov vertical menor.
ZOOM_TARGET = (0.0, 0.62, 0.0)
ZOOM_FOV = 17.0

PILOT = runpy.run_path(os.path.join(HERE, "pilot_set.py"))


def clamp_inside(center: Vector, half: Vector, low: Vector, high: Vector) -> Vector:
    """Centro (x, y do Blender) mais próximo de center que deixa o retângulo dentro de low..high."""
    return Vector(
        tuple(min(max(center[i], low[i] + half[i]), high[i] - half[i]) for i in range(2)) + (center.z,)
    )


def overlaps(objects: Sequence[bpy.types.Object], low: Vector, high: Vector) -> bool:
    """Se a projeção de cima dos objetos cruza o retângulo low..high (x, y do Blender)."""
    obj_low, obj_high = sk.world_bounds(objects)
    return all(obj_low[i] < high[i] and obj_high[i] > low[i] for i in range(2))


def render_size(scale_x: float, scale_z: float, socket_name: str) -> np.ndarray:
    """Monta a mesa com o tapete num tamanho, renderiza e devolve os pixels (RGBA, de baixo para cima)."""
    scene = sk.build_scene()
    desk = PILOT["build_model"](DESK_ID, scene, None)
    sockets = {obj.name: obj.location.copy() for obj in desk if obj.name.startswith("socket_")}
    top_low, top_high = sk.world_bounds(obj for obj in desk if obj.type == "MESH")
    objects = list(desk)

    mat = PILOT["build_model"](MAT_ID, scene, None)
    mat_low, mat_high = sk.world_bounds(mat)
    thickness = mat_high.z - mat_low.z
    half = Vector(((mat_high.x - mat_low.x) * scale_x / 2.0, (mat_high.y - mat_low.y) * scale_z / 2.0, 0.0))
    center = clamp_inside(sockets[socket_name], half, top_low, top_high)
    stretch = Matrix.Translation(center) @ Matrix.Diagonal((scale_x, scale_z, 1.0, 1.0))
    for obj in mat:
        obj.matrix_basis = stretch @ obj.matrix_basis
    objects.extend(mat)
    footprint = (center - half, center + half)

    for model_id, item_socket in ON_DESK:
        parts = PILOT["build_model"](model_id, scene, None)
        PILOT["place"](parts, sockets[item_socket])
        scene.view_layers[0].update()
        if overlaps(parts, *footprint):
            PILOT["place"](parts, Vector((0.0, 0.0, thickness)))
        objects.extend(parts)
    scene.view_layers[0].update()
    eye = PILOT["CAMERAS"]["tres_quartos"][0]
    path = sk.render_preview(
        TILE_ID, objects, scene, TILE, camera_at=(eye, ZOOM_TARGET, ZOOM_FOV), sun_from=PILOT["SUN_FROM"]
    )
    image = bpy.data.images.load(path, check_existing=False)
    try:
        width, height = image.size
        pixels = np.array(image.pixels[:], dtype=np.float32).reshape(height, width, 4)
    finally:
        bpy.data.images.remove(image)
        os.remove(path)
    return pixels


def save_mosaic(tiles: Sequence[np.ndarray], path: str) -> None:
    """Junta as imagens numa grade de COLUMNS colunas (a primeira no canto de cima à esquerda)."""
    height, width = tiles[0].shape[:2]
    rows = -(-len(tiles) // COLUMNS)
    mosaic = np.ones((height * rows, width * COLUMNS, 4), dtype=np.float32)
    for index, tile in enumerate(tiles):
        row, column = divmod(index, COLUMNS)
        bottom = (rows - 1 - row) * height  # pixels do Blender começam embaixo
        mosaic[bottom : bottom + height, column * width : (column + 1) * width] = tile
    image = bpy.data.images.new(SET_ID, width * COLUMNS, height * rows)
    try:
        image.pixels[:] = mosaic.ravel()
        image.filepath_raw = path
        image.file_format = "PNG"
        image.save()
    finally:
        bpy.data.images.remove(image)


def main(argv: Sequence[str] | None = None) -> str | None:
    """Renderiza os quatro tamanhos e grava o mosaico. Devolve o caminho do PNG (None com --help)."""
    parser = sk.ArgumentParser(prog="deskmat_set.py", description="Prévia do tapete nos quatro tamanhos")
    if sk.parse_args(parser, argv) is None:
        return None
    sk.check_preview_names()  # antes de limpar a cena de trabalho
    tiles = [render_size(scale_x, scale_z, socket_name) for _name, scale_x, scale_z, socket_name in SIZES]
    path = os.path.join(sk.PREVIEWS_DIR, f"{SET_ID}.png")
    save_mosaic(tiles, path)
    print(path)
    return path


if __name__ == "__main__":
    main()

"""chair_set: prévias das cadeiras (não exporta nem mexe no manifesto).

1. tools/blender/previews/chair_set.png: as cadeiras de CHAIRS (desk_set.py) lado a lado,
   na ordem da lista, centradas a 1,1 m uma da outra, em duas imagens: em 3/4 pela frente
   (como a prévia de cada modelo) e giradas 180 graus como no socket_chair, vistas da
   direção da câmera 3/4 do site (é o lado que o site mostra: as costas).
2. tools/blender/previews/chair_desk_set.png: a desk_120 montada como o site (quarto,
   monitor, teclado, mouse, luminária, gabinete com a GPU no socket_pc e a cadeira de
   --chair, padrão a última de CHAIRS, no socket_chair), pelo assemble do desk_set.py, em duas
   imagens: a câmera 3/4 do site e uma vista pela direita, na altura dos braços, para ver
   a folga entre os braços, o assento e a borda da mesa.

Executar: veja tools/blender/README.md.
    blender --background --factory-startup --python tools/blender/chair_set.py
    blender --background --factory-startup --python tools/blender/chair_set.py -- --chair chair_gaming
"""

from __future__ import annotations

import importlib
import os
import runpy
import sys
from collections.abc import Sequence

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

SET_ID = "chair_set"
DESK_SET_ID = "chair_desk_set"
TILE_ID = "chair_set_tile"  # prévia de cada vista, apagada depois de entrar no mosaico
DESK_SET = runpy.run_path(os.path.join(HERE, "desk_set.py"))
PILOT = DESK_SET["PILOT"]
CHAIRS = DESK_SET["CHAIRS"]  # da esquerda para a direita
DESK_CHAIR = CHAIRS[-1]  # padrão do --chair: as prévias do desk_set.py já usam a primeira
SPACING = 1.1  # entre os eixos das cadeiras, em metros
CHAIR_TILE = (800, 600)
DESK_ID = "desk_120"
DESK_TILE = (900, 675)
# Vista pela direita (sistema do site): olho à direita da mesa, na altura dos braços.
SIDE_CAMERA = ((2.0, 0.75, 0.42), (0.0, 0.52, 0.38), 34.0)


def site_camera_direction() -> tuple[float, float, float]:
    """Direção (Blender) da cadeira no socket_chair da desk_120 até a câmera 3/4 do site."""
    eye, _target, _fov = PILOT["CAMERAS"]["tres_quartos"]
    chair_at = DESK_SET["SHAPES"][DESK_ID].sockets["socket_chair"]
    return tuple(sk.site_to_blender([e - c for e, c in zip(eye, chair_at, strict=True)]))


def chairs_tile(turn: float, view: Sequence[float]) -> np.ndarray:
    """As cadeiras lado a lado, cada uma girada turn graus em volta do próprio eixo."""
    scene = sk.build_scene()
    objects: list[bpy.types.Object] = []
    for index, chair_id in enumerate(CHAIRS):
        parts = PILOT["build_model"](chair_id, scene, None)
        x = (index - (len(CHAIRS) - 1) / 2.0) * SPACING
        PILOT["place"](parts, (x, 0.0, 0.0), turn)
        objects.extend(parts)
    scene.view_layers[0].update()
    return sk.take_pixels(sk.render_preview(TILE_ID, objects, scene, CHAIR_TILE, view=view))


def render_chairs() -> str:
    """chair_set.png: pela frente em 3/4 e pelas costas, como o site mostra."""
    tiles = [chairs_tile(0.0, sk.PREVIEW_VIEW), chairs_tile(180.0, site_camera_direction())]
    return sk.save_mosaic(tiles, SET_ID, len(tiles))


def render_desk(chair_id: str) -> str:
    """chair_desk_set.png: a desk_120 montada, pela câmera 3/4 do site e pela direita."""
    tiles = []
    for camera in (PILOT["CAMERAS"]["tres_quartos"], SIDE_CAMERA):
        scene = sk.build_scene()
        groups = DESK_SET["assemble"](DESK_ID, scene, pc_on_floor=False, with_gpu=True, chair_id=chair_id)
        objects = [obj for objs in groups.values() for obj in objs]
        path = sk.render_preview(
            TILE_ID,
            objects,
            scene,
            DESK_TILE,
            hide=PILOT["HIDDEN_PARTS"],
            sun_from=PILOT["SUN_FROM"],
            camera_at=camera,
        )
        tiles.append(sk.take_pixels(path))
    return sk.save_mosaic(tiles, DESK_SET_ID, len(tiles))


def main(argv: Sequence[str] | None = None) -> list[str] | None:
    """Renderiza as duas prévias. Devolve os caminhos dos PNGs (None com --help)."""
    parser = sk.ArgumentParser(prog="chair_set.py", description="Prévias das cadeiras")
    parser.add_argument(
        "--chair",
        choices=CHAIRS,
        default=DESK_CHAIR,
        help=f"cadeira montada na desk_120 (chair_desk_set.png; padrão: {DESK_CHAIR})",
    )
    args = sk.parse_args(parser, argv)
    if args is None:
        return None
    sk.check_preview_names()  # antes de limpar a cena de trabalho
    paths = [render_chairs(), render_desk(args.chair)]
    for path in paths:
        print(path)
    return paths


if __name__ == "__main__":
    main()

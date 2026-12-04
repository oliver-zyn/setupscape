"""pilot_set: prévia do conjunto do piloto montado (não exporta nem mexe no manifesto).

Monta a mesa desk_120 e põe monitor, teclado, gabinete e cadeira nos encaixes
socket_* da mesa, com a cadeira girada 180 graus para encarar a mesa, como o site
fará. Serve para conferir se os modelos parecem da mesma família.

Cada modelo mantém o próprio paint_main (com a cor e o acabamento padrão dele):
o material compartilhado é copiado por modelo só nesta cena de prévia.

Saída: tools/blender/previews/pilot_set.png

Executar: veja tools/blender/README.md.
    blender --background --factory-startup --python tools/blender/pilot_set.py
"""

from __future__ import annotations

import importlib
import math
import os
import runpy
import sys
from argparse import Namespace
from collections.abc import Sequence

import bpy
from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

SET_ID = "pilot_set"
DESK_ID = "desk_120"
# (modelo, encaixe da mesa, giro em graus em torno do eixo vertical)
PLACEMENTS = (
    ("monitor_27_flat", "socket_monitor", 0.0),
    ("keyboard_full", "socket_keyboard", 0.0),
    ("pc_case_mid", "socket_pc", 0.0),
    ("chair_gaming", "socket_chair", 180.0),
)
# 3/4 pela frente-esquerda e um pouco mais alto que as prévias individuais, para a
# cadeira não esconder o tampo e o vidro do gabinete aparecer.
DEFAULT_VIEW = (-0.8, -1.4, 1.15)


def build_model(model_id: str, scene: bpy.types.Scene) -> list[bpy.types.Object]:
    """Roda o build() padrão de tools/blender/<id>.py e isola o paint_main dele."""
    namespace = runpy.run_path(os.path.join(HERE, f"{model_id}.py"))
    objects = namespace["build"](scene)
    own_paint = None
    for obj in objects:
        if obj.type != "MESH":
            continue
        for index, mat in enumerate(obj.data.materials):
            if mat is not None and mat.name == sk.PAINT_MAIN:
                if own_paint is None:
                    own_paint = mat.copy()
                    own_paint.name = f"{model_id}_paint_preview"
                obj.data.materials[index] = own_paint
    return objects


def place(objects: Sequence[bpy.types.Object], socket: bpy.types.Object, turn_degrees: float) -> None:
    """Leva os objetos (montados na origem) até o encaixe, girando em torno do eixo vertical."""
    matrix = Matrix.Translation(socket.location) @ Matrix.Rotation(math.radians(turn_degrees), 4, "Z")
    for obj in objects:
        # matrix_basis (sem pai, é a posição no mundo): matrix_world de objeto recém-criado
        # só é atualizada na próxima avaliação da cena.
        obj.matrix_basis = matrix @ obj.matrix_basis


def parse_args(argv: Sequence[str]) -> Namespace:
    parser = sk.ArgumentParser(prog="pilot_set.py", description="Prévia do conjunto do piloto montado")
    parser.add_argument(
        "--view",
        type=float,
        nargs=3,
        default=DEFAULT_VIEW,
        metavar=("X", "Y", "Z"),
        help="direção do centro do conjunto até a câmera, no Blender (Z para cima, frente -Y)",
    )
    return parser.parse_args(list(argv))


def main(argv: Sequence[str] | None = None) -> str | None:
    """Monta o conjunto e renderiza a prévia. Devolve o caminho do PNG (None com --help)."""
    try:
        args = parse_args(sk.script_args() if argv is None else argv)
    except sk.HelpShown:
        return None
    scene = sk.build_scene()
    desk = build_model(DESK_ID, scene)
    sockets = {obj.name: obj for obj in desk if obj.name.startswith("socket_")}
    objects = list(desk)
    for model_id, socket_name, turn in PLACEMENTS:
        if socket_name not in sockets:
            raise RuntimeError(f"a mesa não tem o encaixe {socket_name}")
        parts = build_model(model_id, scene)
        place(parts, sockets[socket_name], turn)
        objects.extend(parts)
    scene.view_layers[0].update()
    path = sk.render_preview(SET_ID, objects, scene, view=tuple(args.view))
    print(path)
    return path


if __name__ == "__main__":
    main()

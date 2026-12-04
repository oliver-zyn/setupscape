"""keyboard_set: prévia dos cinco formatos de teclado lado a lado (não exporta nem mexe no manifesto).

Monta keyboard_60, keyboard_65, keyboard_75, keyboard_tkl e keyboard_full pelos build()
dos scripts deles, um atrás do outro (o 60 atrás, o full na frente), centrados em x, e
renderiza tools/blender/previews/keyboard_set.png quase de cima. Serve para comparar
larguras, profundidades e disposições das teclas.

Executar: veja tools/blender/README.md.
    blender --background --factory-startup --python tools/blender/keyboard_set.py
"""

from __future__ import annotations

import importlib
import os
import runpy
import sys
from collections.abc import Sequence

import bpy
from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

SET_ID = "keyboard_set"
KEYBOARDS = ("keyboard_60", "keyboard_65", "keyboard_75", "keyboard_tkl", "keyboard_full")  # de trás para a frente
GAP = 0.04  # entre teclados vizinhos, em metros
VIEW = (0.0, -0.3, 1.0)  # quase de cima, um pouco pela frente (Blender)
RESOLUTION = (1000, 1100)


def main(argv: Sequence[str] | None = None) -> str | None:
    """Monta os cinco teclados e renderiza a prévia. Devolve o caminho do PNG (None com --help)."""
    parser = sk.ArgumentParser(prog="keyboard_set.py", description="Prévia dos formatos de teclado lado a lado")
    if sk.parse_args(parser, argv) is None:
        return None
    sk.check_preview_names()  # antes de limpar a cena de trabalho
    scene = sk.build_scene()
    objects: list[bpy.types.Object] = []
    front = 0.0  # borda da frente do próximo teclado (y do Blender, crescendo para trás)
    for model_id in reversed(KEYBOARDS):
        parts = runpy.run_path(os.path.join(HERE, f"{model_id}.py"))["build"](scene)
        scene.view_layers[0].update()
        low, high = sk.world_bounds(parts)
        shift = Matrix.Translation((-(low.x + high.x) / 2.0, front - low.y, 0.0))
        for obj in parts:
            obj.matrix_basis = shift @ obj.matrix_basis
        front += high.y - low.y + GAP
        objects.extend(parts)
    scene.view_layers[0].update()
    path = sk.render_preview(SET_ID, objects, scene, RESOLUTION, view=VIEW)
    print(path)
    return path


if __name__ == "__main__":
    main()

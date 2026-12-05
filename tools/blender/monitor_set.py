"""monitor_set: prévia da família de monitores lado a lado (não exporta nem mexe no manifesto).

Monta o monitor_27_flat e as variantes de FAMILY do tools/blender/monitor_27_flat.py
(monitor_27_curved, monitor_ultrawide_flat, monitor_ultrawide_curved e
monitor_superwide_curved) pelo build() dele, com os parâmetros publicados, da esquerda
para a direita com as origens na mesma linha, e renderiza
tools/blender/previews/monitor_set.png de dia, pela frente, um pouco pela direita e de cima.
Serve para conferir que são da mesma família (moldura, carcaça, pé e cor iguais) e
comparar larguras e curvas.

Executar: veja tools/blender/README.md.
    blender --background --factory-startup --python tools/blender/monitor_set.py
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

MONITOR = runpy.run_path(os.path.join(HERE, "monitor_27_flat.py"))

SET_ID = "monitor_set"
MONITORS = (MONITOR["MODEL_ID"], *MONITOR["FAMILY"])  # da esquerda para a direita
GAP = 0.12  # entre monitores vizinhos, em metros
VIEW = (0.18, -1.0, 0.3)  # pela frente, um pouco pela direita e de cima (Blender)
RESOLUTION = (2000, 560)


def main(argv: Sequence[str] | None = None) -> str | None:
    """Monta os cinco monitores e renderiza a prévia. Devolve o caminho do PNG (None com --help)."""
    parser = sk.ArgumentParser(prog="monitor_set.py", description="Prévia da família de monitores lado a lado")
    if sk.parse_args(parser, argv) is None:
        return None
    sk.check_preview_names()  # antes de limpar a cena de trabalho
    scene = sk.build_scene()
    objects: list[bpy.types.Object] = []
    left = 0.0  # borda esquerda do próximo monitor
    for model_id in MONITORS:
        parts = MONITOR["build"](scene, model_id=model_id, **MONITOR["FAMILY"].get(model_id, {}))
        for obj in parts:
            if obj.name == "part_stand":  # o nome é único no arquivo: cada pé ganha o id
                obj.name = f"{model_id}_stand"
        scene.view_layers[0].update()
        low, high = sk.world_bounds(parts)
        shift = Matrix.Translation((left - low.x, 0.0, 0.0))
        for obj in parts:
            obj.matrix_basis = shift @ obj.matrix_basis
        left += high.x - low.x + GAP
        objects.extend(parts)
    scene.view_layers[0].update()
    path = sk.render_preview(SET_ID, objects, scene, RESOLUTION, view=VIEW)
    print(path)
    return path


if __name__ == "__main__":
    main()

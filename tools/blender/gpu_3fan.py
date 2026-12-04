"""gpu_3fan: placa de vídeo de 3 ventoinhas do Setupscape.

Mesmo desenho de tools/blender/gpu_2fan.py (shroud paint_main, backplate neutro,
orientação, origem, socket_gpu e prévia descritos lá); este script só muda os
padrões: 3 ventoinhas e 2,5 slots de espessura. Também 300 mm de comprimento em X
(medida nominal do STYLE_KIT; o catálogo usa escala x = comprimento_mm / 300).

No gabinete: origem no socket_gpu e giro de -90 graus em Y no site
(rotation.y = -Math.PI / 2), com as ventoinhas para baixo.

Executar: veja tools/blender/README.md. Exemplo de variante:
    blender --background --factory-startup --python tools/blender/gpu_3fan.py -- --id gpu_3fan_slim --slots 2
"""

from __future__ import annotations

import importlib
import os
import runpy
import sys
from collections.abc import Sequence

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

GPU = runpy.run_path(os.path.join(HERE, "gpu_2fan.py"))  # desenho compartilhado

MODEL_ID = "gpu_3fan"
MODEL = sk.ModelSpec(MODEL_ID, "gpu", scale_axes=("x",), preview_rotation=GPU["PREVIEW_ROTATION"])

DEFAULT_FANS = 3
DEFAULT_SLOTS = 2.5


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    fans: int = DEFAULT_FANS,
    slots: float = DEFAULT_SLOTS,
    **params: object,
) -> list[bpy.types.Object]:
    """O build de gpu_2fan.py com os padrões de 3 ventoinhas."""
    return GPU["build"](scene, model_id=model_id, fans=fans, slots=slots, **params)


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica a GPU. Devolve None quando só a ajuda (--help) foi pedida."""
    parser = GPU["make_parser"](MODEL, fans=DEFAULT_FANS, slots=DEFAULT_SLOTS)
    return sk.run(MODEL, parser, GPU["check"], build, argv)


if __name__ == "__main__":
    main()

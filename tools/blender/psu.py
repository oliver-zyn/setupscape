"""psu: fonte de alimentação do Setupscape (peça interna, tarefa 012).

Modelo-base psu_atx (150 x 86 x 140 mm, ventoinha de 120 mm); variante psu_sfx
(125 x 63,5 x 100 mm, ventoinha de 92 mm). Carcaça em paint_main (o site recolore; padrão
body_dark); grade da ventoinha, painel de trás e conectores modulares em <id>_dark e
<id>_metal. Sem marca: a etiqueta da lateral é uma placa lisa.

Montada como instalada no piso do gabinete (sistema do site): origem no centro da borda de
baixo da face de trás, que encosta na parede de trás; a fonte vai para a frente (+Z) e
sobe (+Y), com a ventoinha na face de baixo (y = 0), puxando ar pelo piso. A face de trás
(tomada e chave) fica em z = 0. Para a ventoinha virada para cima (gabinete sem entrada de
ar no piso), o site gira rotation.z = Math.PI e sobe a fonte pela altura dela
(dimensions_m.y): a face de trás continua na parede.

Executar: veja tools/blender/README.md. Exemplos:
    blender --background --factory-startup --python tools/blender/psu.py
    blender --background --factory-startup --python tools/blender/psu.py -- --id psu_sfx
"""

from __future__ import annotations

import importlib
import math
import os
import sys
from collections.abc import Sequence
from dataclasses import dataclass

import bpy
from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

MODEL_ID = "psu_atx"
# Prévia: de cabeça para baixo, com a ventoinha para cima e a face de trás para a câmera.
MODEL = sk.ModelSpec(MODEL_ID, "psu", preview_rotation=(180.0, 0.0, 0.0))

DEFAULT_SIZE = "atx"
DEFAULT_COLOR = "body_dark"

FAMILY = {"psu_sfx": {"size": "sfx"}}

# (largura, altura, profundidade, raio da ventoinha) em metros.
SIZES = {"atx": (0.15, 0.086, 0.14, 0.06), "sfx": (0.125, 0.0635, 0.1, 0.045)}
GRILLE = 0.0015  # a grade da ventoinha sai isto da face de baixo
PANEL = 0.001  # detalhes da face de trás saem isto
BEVEL = 0.002
GRILLE_RINGS = (0.33, 0.66, 1.0)  # raios dos anéis da grade, em fração do raio
RING_WIDTH = 0.002
SPOKES = 4


@dataclass(frozen=True)
class Materials:
    paint: bpy.types.Material
    dark: bpy.types.Material
    metal: bpy.types.Material


def materials(model_id: str, color: str) -> Materials:
    return Materials(
        paint=sk.paint_main(color, roughness=0.6, metallic=0.1),
        dark=sk.material(f"{model_id}_dark", "screen_off", roughness=0.8, metallic=0.0),
        metal=sk.material(f"{model_id}_metal", "neutral_gray", roughness=0.6, metallic=0.2),
    )


def fan_grille(psu: sk.MeshBuilder, size: str, mats: Materials) -> None:
    """Grade da ventoinha na face de baixo: fundo escuro, anéis e raios (no Blender, z = 0)."""
    _width, _height, depth, radius = SIZES[size]
    center = (0.0, -(PANEL + depth / 2.0), GRILLE)
    psu.disc(radius, (center[0], center[1], GRILLE - 0.0002), mats.dark, segments=24, facing="-z")
    for fraction in GRILLE_RINGS:
        outer = radius * fraction
        psu.ring(outer - RING_WIDTH, outer, GRILLE, (center[0], center[1], GRILLE / 2.0), mats.metal, segments=20, drop=("+z",))
    for k in range(SPOKES):
        with psu.transformed(Matrix.Translation((center[0], center[1], 0.0)) @ Matrix.Rotation(math.pi * k / SPOKES, 4, "Z")):
            psu.box((2.0 * radius, RING_WIDTH, GRILLE), (0.0, 0.0, GRILLE / 2.0), mats.metal, drop=("+z",))


def rear_panel(psu: sk.MeshBuilder, size: str, mats: Materials) -> None:
    """Face de trás (y = 0 no Blender): grade de saída de ar, tomada e chave."""
    width, height, _depth, _radius = SIZES[size]
    vent_w = width * 0.55
    y = -PANEL / 2.0  # de -PANEL (a face da carcaça) até y = 0
    psu.box((vent_w, PANEL, height - 0.016), (-width / 2.0 + 0.008 + vent_w / 2.0, y, GRILLE + height / 2.0), mats.dark, drop=("-y",))
    socket_x = width / 2.0 - 0.008 - 0.014
    psu.box((0.028, PANEL, 0.022), (socket_x, y, GRILLE + height * 0.4), mats.dark, drop=("-y",))
    psu.box((0.012, PANEL, 0.008), (socket_x, y, GRILLE + height * 0.75), mats.metal, drop=("-y",))


def front_panel(psu: sk.MeshBuilder, size: str, mats: Materials) -> None:
    """Face da frente (-Y no Blender): conectores modulares em duas fileiras."""
    width, height, depth, _radius = SIZES[size]
    y = -(PANEL + depth)
    psu.box((width - 0.016, PANEL, height - 0.02), (0.0, y - PANEL / 2.0 + 0.0002, GRILLE + height / 2.0), mats.metal, drop=("+y",))
    columns = 5 if size == "atx" else 4
    pitch = (width - 0.03) / columns
    for row, z in enumerate((0.35, 0.68)):
        for column in range(columns - row):
            x = -width / 2.0 + 0.015 + pitch * (column + 0.5 + row * 0.5)
            psu.box((pitch - 0.006, PANEL, 0.012), (x, y - PANEL * 1.5 + 0.0004, GRILLE + height * z), mats.dark, drop=("+y",))


def check(size: str) -> None:
    """Recusa tamanho desconhecido (roda antes de limpar a cena de trabalho)."""
    if size not in SIZES:
        raise ValueError(f"tamanho desconhecido: {size!r} (use {', '.join(SIZES)})")


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    size: str = DEFAULT_SIZE,
    color: str = DEFAULT_COLOR,
) -> list[bpy.types.Object]:
    """Monta a fonte na cena de trabalho e devolve os objetos do modelo.

    No Blender: largura em X, face de trás em y = 0 e a fonte para -Y, ventoinha em z = 0."""
    check(size)
    mats = materials(model_id, color)
    width, height, depth, _radius = SIZES[size]
    psu = sk.MeshBuilder()
    psu.box((width, depth, height), (0.0, -(PANEL + depth / 2.0), GRILLE + height / 2.0), mats.paint, bevel=BEVEL)
    # Etiqueta lisa na lateral que fica para o vidro (-X).
    psu.box((0.0006, depth * 0.6, height * 0.6), (-width / 2.0 - 0.0002, -(PANEL + depth / 2.0), GRILLE + height / 2.0), mats.metal, drop=("+x",))
    fan_grille(psu, size, mats)
    rear_panel(psu, size, mats)
    front_panel(psu, size, mats)
    return [psu.to_object(f"{model_id}_body", scene)]


def make_parser() -> sk.ArgumentParser:
    parser = sk.base_parser(
        MODEL,
        "Fonte de alimentação do Setupscape (peça interna). Variantes publicadas, que o --id "
        "completa sozinho: " + ", ".join(FAMILY),
        color=DEFAULT_COLOR,
    )
    parser.add_argument("--size", choices=tuple(SIZES), default=DEFAULT_SIZE, help="formato da fonte")
    return parser


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica a fonte. Devolve None quando só a ajuda (--help) foi pedida."""
    parser = make_parser()
    args = list(sk.script_args() if argv is None else argv)
    if not {"-h", "--help"} & set(args):
        args = sk.family_args(parser, args, FAMILY)
    return sk.run(MODEL, parser, check, build, args)


if __name__ == "__main__":
    main()

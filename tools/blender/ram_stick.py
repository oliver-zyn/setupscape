"""ram_stick: pente de memória do Setupscape (peça interna, tarefa 012).

Modelo-base ram_stick: pente de 133 mm com dissipador de cantos chanfrados (35 mm acima do
slot); variante ram_stick_rgb com a barra acesa (difusor) no topo (44 mm). Dissipador em
paint_main (o site recolore; padrão body_dark), placa de circuito e frisos em <id>_dark,
barra em emissive_rgb.

Montado como instalado (sistema do site): origem no centro da borda de baixo, que fica no
topo do slot (socket_ram_N da placa-mãe); o pente sai para -X (para o vidro), o
comprimento corre em Y (de pé no gabinete) e a espessura em Z. Entra sem giro.

Executar: veja tools/blender/README.md. Exemplos:
    blender --background --factory-startup --python tools/blender/ram_stick.py
    blender --background --factory-startup --python tools/blender/ram_stick.py -- --id ram_stick_rgb
"""

from __future__ import annotations

import importlib
import os
import sys
from collections.abc import Sequence
from dataclasses import dataclass

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

MODEL_ID = "ram_stick"
# Prévia: o pente deitado no comprimento, com o topo para cima e a face larga para a câmera.
MODEL = sk.ModelSpec(MODEL_ID, "ram", preview_rotation=(0.0, 90.0, 0.0))

LIGHTS = ("none", "rgb")
DEFAULT_LIGHT = "none"
DEFAULT_COLOR = "body_dark"

FAMILY = {"ram_stick_rgb": {"light": "rgb"}}

LENGTH = 0.1335
PCB = (0.0012, 0.031)  # espessura e altura da placa de circuito
SPREADER = (0.0065, 0.003)  # espessura do dissipador e onde ele começa (acima do slot)
HEIGHT = {"none": 0.035, "rgb": 0.033}  # topo do dissipador
CHAMFER = 0.005  # chanfro dos cantos de cima do dissipador
BAR = (0.0045, 0.011, 0.004)  # barra acesa: espessura, altura e recuo das pontas
GROOVES = (-0.04, 0.0, 0.04)  # frisos verticais nas faces do dissipador (posição no comprimento)


@dataclass(frozen=True)
class Materials:
    paint: bpy.types.Material
    dark: bpy.types.Material
    light: bpy.types.Material


def materials(model_id: str, color: str) -> Materials:
    return Materials(
        paint=sk.paint_main(color, roughness=0.6, metallic=0.1),
        dark=sk.material(f"{model_id}_dark", "screen_off", roughness=0.8, metallic=0.0),
        light=sk.emissive("emissive_rgb"),
    )


def check(light: str) -> None:
    """Recusa barra desconhecida (roda antes de limpar a cena de trabalho)."""
    if light not in LIGHTS:
        raise ValueError(f"barra desconhecida: {light!r} (use {', '.join(LIGHTS)})")


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    light: str = DEFAULT_LIGHT,
    color: str = DEFAULT_COLOR,
) -> list[bpy.types.Object]:
    """Monta o pente na cena de trabalho e devolve os objetos do modelo.

    No Blender: altura em -X, comprimento em Z e espessura em Y."""
    check(light)
    mats = materials(model_id, color)
    stick = sk.MeshBuilder()
    pcb_t, pcb_h = PCB
    stick.box((pcb_h, pcb_t, LENGTH), (-pcb_h / 2.0, 0.0, 0.0), mats.dark, drop=("+x",))
    thick, start = SPREADER
    top = HEIGHT[light]
    half = LENGTH / 2.0
    chamfer = CHAMFER if light == "none" else 0.0015
    # Perfil (x, z) do dissipador visto de lado, extrudado na espessura (Y).
    profile = [
        (-start, -half),
        (-start, half),
        (-(top - chamfer), half),
        (-top, half - chamfer),
        (-top, -half + chamfer),
        (-(top - chamfer), -half),
    ]
    stick.prism(profile, thick, (0.0, 0.0, 0.0), mats.paint, axis="y", bevel=0.0004)
    for z in GROOVES:
        for side in (-1.0, 1.0):
            stick.box(
                (top - start - 0.01, 0.0004, 0.0015),
                (-(start + top - 0.01) / 2.0 - 0.0025, side * (thick / 2.0 + 0.0001), z),
                mats.dark,
                drop=("-y",) if side > 0 else ("+y",),
            )
    if light == "rgb":
        bar_t, bar_h, inset = BAR
        stick.box((bar_h, bar_t, LENGTH - 2.0 * inset), (-(top + bar_h / 2.0 - 0.0005), 0.0, 0.0), mats.light, bevel=0.0008)
    else:
        stick.box((0.0004, 0.0012, LENGTH - 2.0 * CHAMFER - 0.004), (-(top + 0.0001), 0.0, 0.0), mats.dark, drop=("+x",))
    return [stick.to_object(f"{model_id}_body", scene)]


def make_parser() -> sk.ArgumentParser:
    parser = sk.base_parser(
        MODEL,
        "Pente de memória do Setupscape (peça interna). Variantes publicadas, que o --id completa "
        "sozinho: " + ", ".join(FAMILY),
        color=DEFAULT_COLOR,
    )
    parser.add_argument("--light", choices=LIGHTS, default=DEFAULT_LIGHT, help="barra acesa no topo")
    return parser


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica o pente. Devolve None quando só a ajuda (--help) foi pedida."""
    parser = make_parser()
    args = list(sk.script_args() if argv is None else argv)
    if not {"-h", "--help"} & set(args):
        args = sk.family_args(parser, args, FAMILY)
    return sk.run(MODEL, parser, check, build, args)


if __name__ == "__main__":
    main()

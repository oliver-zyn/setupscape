"""monitor_27_flat: monitor plano paramétrico do Setupscape.

Padrão: tela de 27" 16:9 (0,598 x 0,336 m de área de tela), moldura fina, carcaça
traseira, pescoço e base. Corpo, carcaça e pé usam paint_main, que o site recolore;
a tela usa <id>_screen (tela desligada da paleta). Frente para -Y no Blender.

Partes: o pé (pescoço + base) é o objeto part_stand, que o site esconde para
monitor em braço articulado. Origem no centro da base do pé, apoiada na mesa.

Escala no site: scale_axes ["x"]. Esticar só a largura serve para variações de
24" a 34" ultrawide: a moldura e o pé engordam um pouco, mas continuam limpos.

Executar: veja tools/blender/README.md. Exemplo de variante:
    blender --background --factory-startup --python tools/blender/monitor_27_flat.py -- --id monitor_34_wide --diagonal 34 --aspect 21:9
"""

from __future__ import annotations

import importlib
import math
import os
import re
import sys
from argparse import Namespace
from collections.abc import Sequence

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

MODEL_ID = "monitor_27_flat"
CATEGORY = "monitor"
SCALE_AXES = ("x",)

INCH = 0.0254

# Padrões do modelo-base (STYLE_KIT: tela de 27" 16:9, ~0,60 m de largura de tela).
DEFAULT_DIAGONAL = 27.0  # polegadas
DEFAULT_ASPECT = "16:9"
DEFAULT_COLOR = "body_dark"
DEFAULT_LIFT = 0.105  # altura da borda de baixo do painel sobre a mesa

# Desenho, em metros.
BEZEL = 0.0085  # moldura dos lados e de cima
CHIN = 0.016  # moldura de baixo
PANEL_DEPTH = 0.018
PANEL_FRONT_Y = -0.016  # face da frente do painel (a tela fica 1 mm à frente)
PANEL_BEVEL = 0.004
SCREEN_PROUD = 0.001
HOUSING_DEPTH = 0.028  # carcaça traseira, menor que o painel
HOUSING_SCALE = (0.78, 0.66)  # largura e altura relativas ao painel
HOUSING_BEVEL = 0.01
NECK_WIDTH = 0.065
NECK_DEPTH = 0.024
NECK_TUCK = 0.004  # quanto o pescoço entra na carcaça
NECK_BEVEL = 0.008
NECK_ABOVE_CENTER = 0.04  # topo do pescoço acima do centro do painel
BASE_SIZE = (0.26, 0.19, 0.012)
BASE_BEVEL = 0.035


def screen_size(diagonal_inches: float, aspect: str) -> tuple[float, float]:
    """Largura e altura da área de tela (metros) a partir da diagonal e da proporção."""
    match = re.fullmatch(r"\s*(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)\s*", aspect)
    if not match:
        raise ValueError(f"proporção inválida: {aspect!r} (use algo como 16:9)")
    ratio_w, ratio_h = float(match.group(1)), float(match.group(2))
    sk.finite_positive(aspect_width=ratio_w, aspect_height=ratio_h)
    diagonal = diagonal_inches * INCH
    hypot = math.hypot(ratio_w, ratio_h)
    return diagonal * ratio_w / hypot, diagonal * ratio_h / hypot


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    diagonal: float = DEFAULT_DIAGONAL,
    aspect: str = DEFAULT_ASPECT,
    body_color: str = DEFAULT_COLOR,
    lift: float = DEFAULT_LIFT,
) -> list[bpy.types.Object]:
    """Cria painel (com tela) e pé na cena de trabalho e devolve os objetos do modelo."""
    sk.finite_positive(diagonal=diagonal, lift=lift)
    if not 15.0 <= diagonal <= 57.0:
        raise ValueError("diagonal fora de 15 a 57 polegadas")
    if lift < 0.03 or lift > 0.25:
        raise ValueError("lift fora de 0,03 a 0,25 m")
    screen_w, screen_h = screen_size(diagonal, aspect)

    paint = sk.paint_main(body_color, roughness=0.6, metallic=0.1)
    screen_mat = sk.material(f"{model_id}_screen", "screen_off", roughness=0.6, metallic=0.0)

    panel_w = screen_w + 2.0 * BEZEL
    panel_h = screen_h + BEZEL + CHIN
    panel_center_z = lift + panel_h / 2.0
    panel_back_y = PANEL_FRONT_Y + PANEL_DEPTH

    # Painel: moldura, tela 1 mm à frente e carcaça traseira (face colada ao painel fora).
    body = sk.MeshBuilder()
    body.box(
        (panel_w, PANEL_DEPTH, panel_h),
        (0.0, PANEL_FRONT_Y + PANEL_DEPTH / 2.0, panel_center_z),
        paint,
        bevel=PANEL_BEVEL,
    )
    body.box(
        (screen_w, 2.0 * SCREEN_PROUD, screen_h),
        (0.0, PANEL_FRONT_Y, lift + CHIN + screen_h / 2.0),
        screen_mat,
        drop=("+y",),
    )
    housing_w = panel_w * HOUSING_SCALE[0]
    housing_h = panel_h * HOUSING_SCALE[1]
    body.box(
        (housing_w, HOUSING_DEPTH + HOUSING_BEVEL, housing_h),
        (0.0, panel_back_y + (HOUSING_DEPTH - HOUSING_BEVEL) / 2.0, panel_center_z),
        paint,
        bevel=HOUSING_BEVEL,
        drop=("-y",),
    )
    objects = [body.to_object(f"{model_id}_body", scene)]

    # Pé: pescoço atrás da carcaça e base chanfrada sobre a mesa.
    housing_back_y = panel_back_y + HOUSING_DEPTH
    neck_top = panel_center_z + NECK_ABOVE_CENTER
    base_w, base_d, base_t = BASE_SIZE
    stand = sk.MeshBuilder()
    stand.box(
        (NECK_WIDTH, NECK_DEPTH, neck_top - base_t),
        (0.0, housing_back_y - NECK_TUCK + NECK_DEPTH / 2.0, base_t + (neck_top - base_t) / 2.0),
        paint,
        bevel=NECK_BEVEL,
        bevel_edges="vertical",
        drop=("-z",),
    )
    stand.box(
        (base_w, base_d, base_t),
        (0.0, 0.0, base_t / 2.0),
        paint,
        bevel=BASE_BEVEL,
        bevel_edges="vertical",
        drop=("-z",),
    )
    objects.append(stand.to_object("part_stand", scene))
    return objects


def parse_args(argv: Sequence[str]) -> Namespace:
    """Lê os parâmetros sem chamar sys.exit (seguro dentro do Blender aberto)."""
    parser = sk.ArgumentParser(prog="monitor_27_flat.py", description="Monitor plano paramétrico do Setupscape")
    parser.add_argument("--id", dest="model_id", default=MODEL_ID, help="id e nome do arquivo (snake_case)")
    parser.add_argument("--diagonal", type=float, default=DEFAULT_DIAGONAL, help="diagonal da tela em polegadas")
    parser.add_argument("--aspect", default=DEFAULT_ASPECT, help="proporção da tela, por exemplo 16:9 ou 21:9")
    parser.add_argument("--color", default=DEFAULT_COLOR, help="cor padrão de paint_main (paleta ou hex)")
    parser.add_argument("--lift", type=float, default=DEFAULT_LIFT, help="altura do painel sobre a mesa (m)")
    parser.add_argument("--no-preview", action="store_true", help="não renderiza a prévia")
    args = parser.parse_args(list(argv))
    sk.require_snake_case(args.model_id)
    sk.finite_positive(diagonal=args.diagonal, lift=args.lift)
    return args


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica o monitor. Devolve None quando só a ajuda (--help) foi pedida."""
    try:
        args = parse_args(sk.script_args() if argv is None else argv)
    except sk.HelpShown:
        return None
    scene = sk.build_scene()
    objects = build(
        scene,
        model_id=args.model_id,
        diagonal=args.diagonal,
        aspect=args.aspect,
        body_color=args.color,
        lift=args.lift,
    )
    return sk.publish(args.model_id, CATEGORY, objects, scene, SCALE_AXES, preview=not args.no_preview)


if __name__ == "__main__":
    main()

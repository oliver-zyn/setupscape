"""room_basic: canto de quarto paramétrico do Setupscape (duas paredes e chão).

Geometria de docs/MODELOS_3D.md, no sistema do site, com a origem da mesa em (0, 0, 0):
parede de fundo com a face interna no plano z = -0,32 (virada para +Z), de x = -1,2
a 2,8; parede da esquerda com a face interna no plano x = -1,2 (virada para +X), de
z = -0,32 a 3,68; 2,8 m de altura; chão de 4,0 x 4,0 m com a face de cima em y = 0.
Frente e direita abertas (de onde a câmera olha). As paredes e o chão são caixas que
crescem para fora do quarto: as faces internas ficam exatamente nos planos.

Paredes em paint_main (o site aplica quarto.cor_parede; padrão "wall", #2b2d42), chão
em <id>_floor (claro e neutro), rodapé e moldura da janela em <id>_trim. A janela da
parede da esquerda (moldura, vidro opaco claro <id>_glass, travessas e peitoril) é o
objeto part_window, que o site pode esconder. Nada entra na área da mesa (x de -0,6 a
0,6, z de -0,3 a 0,3) nem nos encaixes de extras (chão em (0,85, 0, -0,10) e parede em
(-0,50, 1,30, -0,32)); a janela fica acima de 0,9 m e longe do encaixe do chão.

Variantes mudam largura (x, a partir da parede da esquerda), profundidade (z, a partir
da parede de fundo) e altura; os planos das paredes não mudam.

Executar: veja tools/blender/README.md. Exemplo de variante:
    blender --background --factory-startup --python tools/blender/room_basic.py -- --id room_tall --height 3.2
"""

from __future__ import annotations

import importlib
import os
import sys
from collections.abc import Iterable, Sequence

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

MODEL_ID = "room_basic"
# Prévia pela frente-direita (os lados abertos), com o sol vindo de lá: as paredes não
# sombreiam o próprio quarto.
MODEL = sk.ModelSpec(
    MODEL_ID,
    "room",
    preview_view=(1.0, -1.25, 0.9),
    preview_sun_from=(0.7, -0.9, 1.4),
)

# Planos das faces internas no sistema do site (docs/MODELOS_3D.md): fixos em todas as variantes.
BACK_Z = -0.32
LEFT_X = -1.2

DEFAULT_WIDTH = 4.0  # x, da parede da esquerda para a direita
DEFAULT_DEPTH = 4.0  # z, da parede de fundo para a frente
DEFAULT_HEIGHT = 2.8
DEFAULT_COLOR = "wall"
DEFAULT_FLOOR_COLOR = "floor"
DEFAULT_TRIM_COLOR = "body_light"

WALL_THICKNESS = 0.10
FLOOR_THICKNESS = 0.05
BASEBOARD_HEIGHT = 0.08
BASEBOARD_THICKNESS = 0.012

# Janela na parede da esquerda (site): centro em z, peitoril (base da moldura) e medidas.
# Cabe inteira na vista 3/4 do site (topo abaixo de ~1,9 m e lado da frente até z ~1,0).
WINDOW_CENTER_Z = 0.5
WINDOW_BOTTOM = 0.92
WINDOW_WIDTH = 0.7  # ao longo de z
WINDOW_HEIGHT = 0.93
FRAME_FACE = 0.06  # largura da moldura vista de frente
FRAME_DEPTH = 0.04  # quanto a moldura sai da parede
GLASS_INSET = 0.012  # vidro afastado da parede (fica dentro da moldura)
MULLION_FACE = 0.03
MULLION_DEPTH = 0.022
SILL_DEPTH = 0.08
SILL_HEIGHT = 0.03
SILL_OVERHANG = 0.04  # de cada lado da moldura


def check(width: float, depth: float, height: float) -> None:
    """Recusa medidas fora da faixa (roda antes de limpar a cena de trabalho)."""
    sk.finite_positive(width=width, depth=depth, height=height)
    if width < 2.6 or depth < 2.6 or height < 2.4:
        raise ValueError("quarto pequeno demais: mínimo 2,6 x 2,6 m com 2,4 m de altura (janela e mesa cabem)")
    if width > 8.0 or depth > 8.0 or height > 4.0:
        raise ValueError("quarto grande demais: máximo 8,0 x 8,0 m com 4,0 m de altura")


def site_box(
    builder: sk.MeshBuilder,
    low: Sequence[float],
    high: Sequence[float],
    mat: bpy.types.Material,
    drop: Iterable[str] = (),
) -> None:
    """Caixa dada pelos cantos (mínimo e máximo) no sistema do site (Y para cima, frente +Z).

    No Blender, (x, y, z) do site vira (x, -z, y). drop usa as direções do Blender.
    """
    size = (high[0] - low[0], high[2] - low[2], high[1] - low[1])
    center = ((low[0] + high[0]) / 2.0, -(low[2] + high[2]) / 2.0, (low[1] + high[1]) / 2.0)
    builder.box(size, center, mat, drop=tuple(drop))


def build_window(scene: bpy.types.Scene, model_id: str, trim: bpy.types.Material) -> bpy.types.Object:
    """Janela na parede da esquerda: moldura, quatro vidros (travessas em cruz) e peitoril.

    As faces encostadas na parede saem (drop "-x"); laterais da moldura entre as barras
    de cima e de baixo também perdem as pontas.
    """
    glass = sk.material(f"{model_id}_glass", "window_glass", roughness=0.6, metallic=0.0)
    window = sk.MeshBuilder()
    z0 = WINDOW_CENTER_Z - WINDOW_WIDTH / 2.0
    z1 = WINDOW_CENTER_Z + WINDOW_WIDTH / 2.0
    y0 = WINDOW_BOTTOM
    y1 = WINDOW_BOTTOM + WINDOW_HEIGHT
    x0 = LEFT_X
    xf = LEFT_X + FRAME_DEPTH
    # Moldura: barras de cima e de baixo inteiras, laterais entre elas.
    site_box(window, (x0, y1 - FRAME_FACE, z0), (xf, y1, z1), trim, drop=("-x",))
    site_box(window, (x0, y0, z0), (xf, y0 + FRAME_FACE, z1), trim, drop=("-x", "-z"))
    for za, zb in ((z0, z0 + FRAME_FACE), (z1 - FRAME_FACE, z1)):
        site_box(window, (x0, y0 + FRAME_FACE, za), (xf, y1 - FRAME_FACE, zb), trim, drop=("-x", "+z", "-z"))
    # Vidro: só a face da frente, um pouco afastada da parede, dentro da moldura.
    inner = (y0 + FRAME_FACE, y1 - FRAME_FACE, z0 + FRAME_FACE, z1 - FRAME_FACE)
    site_box(
        window,
        (x0, inner[0], inner[2]),
        (x0 + GLASS_INSET, inner[1], inner[3]),
        glass,
        drop=("-x", "+y", "-y", "+z", "-z"),
    )
    # Travessas em cruz: a vertical inteira, a horizontal em duas metades (sem faces coplanares).
    xm0 = x0 + GLASS_INSET
    xm1 = xm0 + MULLION_DEPTH
    mid_y = (inner[0] + inner[1]) / 2.0
    mid_z = (inner[2] + inner[3]) / 2.0
    half = MULLION_FACE / 2.0
    site_box(window, (xm0, inner[0], mid_z - half), (xm1, inner[1], mid_z + half), trim, drop=("-x", "+z", "-z"))
    for za, zb in ((inner[2], mid_z - half), (mid_z + half, inner[3])):
        site_box(window, (xm0, mid_y - half, za), (xm1, mid_y + half, zb), trim, drop=("-x", "+y", "-y"))
    # Peitoril sob a moldura, mais saliente e mais largo.
    site_box(
        window,
        (x0, y0 - SILL_HEIGHT, z0 - SILL_OVERHANG),
        (x0 + SILL_DEPTH, y0, z1 + SILL_OVERHANG),
        trim,
        drop=("-x",),
    )
    return window.to_object("part_window", scene)


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    width: float = DEFAULT_WIDTH,
    depth: float = DEFAULT_DEPTH,
    height: float = DEFAULT_HEIGHT,
    color: str = DEFAULT_COLOR,
    floor_color: str = DEFAULT_FLOOR_COLOR,
    trim_color: str = DEFAULT_TRIM_COLOR,
) -> list[bpy.types.Object]:
    """Cria paredes, chão, rodapé e janela na cena de trabalho e devolve os objetos do modelo."""
    check(width, depth, height)

    paint = sk.paint_main(color, roughness=0.9, metallic=0.0)
    floor_mat = sk.material(f"{model_id}_floor", floor_color, roughness=0.8, metallic=0.0)
    trim = sk.material(f"{model_id}_trim", trim_color, roughness=0.7, metallic=0.0)

    right_x = LEFT_X + width
    front_z = BACK_Z + depth
    t = WALL_THICKNESS

    # Paredes: descem até a base do chão para fechar a quina vista pelos lados abertos.
    # A de fundo cobre o canto de fora; a da esquerda perde a ponta encostada nela.
    walls = sk.MeshBuilder()
    site_box(walls, (LEFT_X - t, -FLOOR_THICKNESS, BACK_Z - t), (right_x, height, BACK_Z), paint, drop=("-z",))
    site_box(walls, (LEFT_X - t, -FLOOR_THICKNESS, BACK_Z), (LEFT_X, height, front_z), paint, drop=("-z", "+y"))
    objects = [walls.to_object(f"{model_id}_walls", scene)]

    # Chão e rodapés num objeto só (<id>_floor_baseboard, dois materiais). Chão com a face
    # de cima em y = 0; as laterais encostadas nas paredes e a de baixo saem.
    floor = sk.MeshBuilder()
    site_box(floor, (LEFT_X, -FLOOR_THICKNESS, BACK_Z), (right_x, 0.0, front_z), floor_mat, drop=("-z", "-x", "+y"))
    # Rodapé nas duas paredes, sem faces encostadas na parede, no chão ou um no outro.
    b = BASEBOARD_THICKNESS
    site_box(floor, (LEFT_X, 0.0, BACK_Z), (right_x, BASEBOARD_HEIGHT, BACK_Z + b), trim, drop=("-z", "+y", "-x"))
    site_box(
        floor, (LEFT_X, 0.0, BACK_Z + b), (LEFT_X + b, BASEBOARD_HEIGHT, front_z), trim, drop=("-z", "-x", "+y")
    )
    objects.append(floor.to_object(f"{model_id}_floor_baseboard", scene))

    objects.append(build_window(scene, model_id, trim))
    return objects


def make_parser() -> sk.ArgumentParser:
    """Parâmetros do quarto (os nomes são os argumentos de build)."""
    parser = sk.base_parser(MODEL, "Canto de quarto paramétrico do Setupscape", color=DEFAULT_COLOR)
    parser.add_argument(
        "--width", type=float, default=DEFAULT_WIDTH, help="largura em metros (x, da parede da esquerda)"
    )
    parser.add_argument(
        "--depth", type=float, default=DEFAULT_DEPTH, help="profundidade em metros (z, da parede de fundo)"
    )
    parser.add_argument("--height", type=float, default=DEFAULT_HEIGHT, help="altura das paredes em metros")
    parser.add_argument(
        "--floor-color", default=DEFAULT_FLOOR_COLOR, type=sk.color_arg, help="nome da paleta ou hex do chão"
    )
    parser.add_argument(
        "--trim-color", default=DEFAULT_TRIM_COLOR, type=sk.color_arg, help="paleta ou hex do rodapé e da janela"
    )
    return parser


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica o quarto. Devolve None quando só a ajuda (--help) foi pedida."""
    return sk.run(MODEL, make_parser(), check, build, argv)


if __name__ == "__main__":
    main()

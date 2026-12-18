"""monitor_27_flat: família de monitores (plano, curvo e ultrawide) do Setupscape.

Padrão: tela de 27" 16:9 (0,598 x 0,336 m de área de tela), moldura fina, carcaça
traseira, pescoço e base. Corpo, carcaça e pé usam paint_main, que o site recolore;
a tela (a face inteira) usa emissive_screen: base escura da tela desligada e emissão
#b8c4ff, que o site acende e apaga. Frente para -Y no Blender. A tela sai sem UV: o
site a projeta na caixa XY da malha da tela.

Partes: o painel (moldura + tela + carcaça) é o objeto <id>_body, que o site gira em
retrato; o pé (pescoço + base) é o objeto part_stand, que o site esconde para monitor
em braço articulado. Origem no centro da base do pé, apoiada na mesa.

Curvatura (--curve, raio em mm, 0 = plano): o painel curva em volta de um eixo vertical
com o centro do arco R metros à frente da tela (-Y), e as bordas vêm para a frente. A
largura da tela é medida no arco (como a diagonal de um monitor curvo real). Moldura,
tela e carcaça são cortadas em gomos verticais (no máximo SEGMENT_DEG graus cada) e
dobradas juntas; as faces do painel curvo saem suaves, com arestas vivas nos chanfros.
Pescoço e base continuam retos, atrás do centro do painel.

Variantes da família (FAMILY): o --id de uma delas completa sozinho os parâmetros dela
e recusa outros valores, então
    blender --background --factory-startup --python tools/blender/monitor_27_flat.py -- --id monitor_superwide_curved
regenera exatamente o monitor_superwide_curved. Cada uma tem orçamento próprio de
triângulos (BUDGET), abaixo do da categoria.

Escala no site: scale_axes ["x", "y"]. O catálogo estica largura e altura a partir da
medida nominal de cada modelo (24" 16:9 dá x = y = 0,89 no monitor_27_flat; 38" 21:9 dá
x e y ~1,12 no monitor_ultrawide_curved). Conferido de 0,85 a 1,3 no plano e de 0,8 a
1,2 nos curvos: moldura, pescoço e base engordam ou afinam um pouco, a flecha da curva
não muda (a profundidade não estica), e tudo continua limpo. A altura do painel sobre a
mesa acompanha a escala y.

Executar: veja tools/blender/README.md.
"""

from __future__ import annotations

import importlib
import math
import os
import re
import sys
from collections.abc import Iterator, Sequence
from contextlib import contextmanager

import bmesh
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

MODEL_ID = "monitor_27_flat"
MODEL = sk.ModelSpec(MODEL_ID, "monitor", scale_axes=("x", "y"))

INCH = 0.0254

# Padrões do modelo-base (docs/MODELOS_3D.md: tela de 27" 16:9, ~0,60 m de largura de tela).
DEFAULT_DIAGONAL = 27.0  # polegadas
DEFAULT_ASPECT = "16:9"
DEFAULT_COLOR = "body_light"
DEFAULT_LIFT = 0.105  # altura da borda de baixo do painel sobre a mesa
DEFAULT_CURVE = 0.0  # raio da curva em mm (1500 = 1500R); 0 = plano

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

# Curva: maior ângulo de um gomo e ângulo entre faces a partir do qual a aresta fica viva.
SEGMENT_DEG = 2.0
SMOOTH_ANGLE = 20.0
CURVE_RANGE = (500.0, 5000.0)  # raio em mm (500R a 5000R)
MAX_ARC_DEG = 100.0  # arco máximo do painel

# Variantes publicadas da família: id -> parâmetros fora do padrão (nomes de build).
FAMILY = {
    "monitor_27_curved": {"curve": 1500.0},
    "monitor_ultrawide_flat": {
        "diagonal": 34.0,
        "aspect": "43:18",
        "base_width": 0.30,
        "base_depth": 0.20,
    },
    "monitor_ultrawide_curved": {
        "diagonal": 34.0,
        "aspect": "43:18",
        "curve": 1800.0,
        "base_width": 0.30,
        "base_depth": 0.20,
    },
    "monitor_superwide_curved": {
        "diagonal": 49.0,
        "aspect": "32:9",
        "curve": 1000.0,
        "base_width": 0.38,
        "base_depth": 0.24,
        "neck_width": 0.08,
    },
}
# Orçamento de triângulos de cada variante (a categoria permite 2.500).
BUDGET = {
    "monitor_27_curved": 1500,
    "monitor_ultrawide_flat": 2000,
    "monitor_ultrawide_curved": 2000,
    "monitor_superwide_curved": 2500,
}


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


def check(
    diagonal: float,
    aspect: str,
    lift: float,
    curve: float,
    base_width: float,
    base_depth: float,
    neck_width: float,
) -> None:
    """Recusa medidas fora da faixa (roda antes de limpar a cena de trabalho)."""
    sk.finite_positive(diagonal=diagonal, lift=lift, base_width=base_width, base_depth=base_depth, neck_width=neck_width)
    if not 15.0 <= diagonal <= 57.0:
        raise ValueError("diagonal fora de 15 a 57 polegadas")
    if lift < 0.03 or lift > 0.25:
        raise ValueError("lift fora de 0,03 a 0,25 m")
    screen_w, _screen_h = screen_size(diagonal, aspect)
    if not math.isfinite(curve) or (curve != 0.0 and not CURVE_RANGE[0] <= curve <= CURVE_RANGE[1]):
        raise ValueError(f"curve fora de {CURVE_RANGE[0]:.0f} a {CURVE_RANGE[1]:.0f} mm (0 = plano)")
    if curve and math.degrees((screen_w + 2.0 * BEZEL) / (curve / 1000.0)) > MAX_ARC_DEG:
        raise ValueError(f"curva fechada demais para a largura: arco acima de {MAX_ARC_DEG:.0f} graus")
    if not 0.15 <= base_width <= 0.6:
        raise ValueError("base_width fora de 0,15 a 0,6 m")
    if not 0.12 <= base_depth <= 0.35:
        raise ValueError("base_depth fora de 0,12 a 0,35 m")
    if not 0.04 <= neck_width <= 0.12:
        raise ValueError("neck_width fora de 0,04 a 0,12 m")


def arc_cuts(width: float, radius: float) -> list[float]:
    """Posições x dos cortes que dividem [-width/2, width/2] em gomos iguais de no máximo
    SEGMENT_DEG graus no raio dado (só os cortes de dentro, sem as pontas)."""
    count = max(1, math.ceil(math.degrees(width / radius) / SEGMENT_DEG))
    return [-width / 2.0 + width * k / count for k in range(1, count)]


def bend_point(co: Vector, radius: float, front_y: float) -> Vector:
    """Leva o ponto do painel plano para o painel curvo: o plano y = front_y vira o arco de
    raio radius com o centro em y = front_y - radius (à frente), sem mudar o comprimento
    no arco; quem está atrás do plano fica no raio maior. x = 0 não se move."""
    r = radius + (co.y - front_y)
    angle = co.x / radius
    return Vector((r * math.sin(angle), front_y - radius + r * math.cos(angle), co.z))


@contextmanager
def curved(builder: sk.MeshBuilder, radius: float, front_y: float, cuts: Sequence[float]) -> Iterator[sk.MeshBuilder]:
    """Corta as peças criadas no bloco nos planos x = cuts e as dobra com bend_point.

    As faces dobradas ficam suaves; a aresta entre faces que viram mais que
    SMOOTH_ANGLE graus fica viva (chanfros e cantos continuam marcados).
    """
    bm = builder.bm
    first_vert = len(bm.verts)
    first_face = len(bm.faces)
    yield builder

    def block_faces() -> list[bmesh.types.BMFace]:
        bm.faces.ensure_lookup_table()
        return [bm.faces[i] for i in range(first_face, len(bm.faces))]

    for x in cuts:
        faces = block_faces()
        edges = list(dict.fromkeys(e for f in faces for e in f.edges))
        verts = list(dict.fromkeys(v for f in faces for v in f.verts))
        bmesh.ops.bisect_plane(
            bm,
            geom=verts + edges + faces,
            dist=1e-7,
            plane_co=(x, 0.0, 0.0),
            plane_no=(1.0, 0.0, 0.0),
        )
    bm.verts.ensure_lookup_table()
    for index in range(first_vert, len(bm.verts)):
        vert = bm.verts[index]
        vert.co = bend_point(vert.co, radius, front_y)
    faces = block_faces()
    for face in faces:
        face.normal_update()
        face.smooth = True
    limit = math.radians(SMOOTH_ANGLE)
    for edge in dict.fromkeys(e for f in faces for e in f.edges):
        if len(edge.link_faces) == 2 and edge.calc_face_angle(0.0) > limit:
            edge.smooth = False


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    diagonal: float = DEFAULT_DIAGONAL,
    aspect: str = DEFAULT_ASPECT,
    color: str = DEFAULT_COLOR,
    lift: float = DEFAULT_LIFT,
    curve: float = DEFAULT_CURVE,
    base_width: float = BASE_SIZE[0],
    base_depth: float = BASE_SIZE[1],
    neck_width: float = NECK_WIDTH,
) -> list[bpy.types.Object]:
    """Cria painel (com tela) e pé na cena de trabalho e devolve os objetos do modelo."""
    check(diagonal, aspect, lift, curve, base_width, base_depth, neck_width)
    screen_w, screen_h = screen_size(diagonal, aspect)

    paint = sk.paint_main(color, roughness=0.6, metallic=0.1)
    screen_mat = sk.emissive("emissive_screen")

    panel_w = screen_w + 2.0 * BEZEL
    panel_h = screen_h + BEZEL + CHIN
    panel_center_z = lift + panel_h / 2.0
    panel_back_y = PANEL_FRONT_Y + PANEL_DEPTH
    housing_w = panel_w * HOUSING_SCALE[0]
    housing_h = panel_h * HOUSING_SCALE[1]

    # Painel: moldura, tela 1 mm à frente e carcaça traseira (face colada ao painel fora).
    # Curvo: cada peça é cortada nos próprios gomos e dobrada em volta do mesmo eixo; a
    # moldura usa os cortes da tela mais as bordas da tela, para as duas dobrarem juntas.
    body = sk.MeshBuilder()
    if curve:
        radius = curve / 1000.0
        screen_y = PANEL_FRONT_Y - SCREEN_PROUD
        screen_cuts = arc_cuts(screen_w, radius)
        with curved(body, radius, screen_y, [-screen_w / 2.0, *screen_cuts, screen_w / 2.0]):
            panel_box(body, panel_w, panel_h, panel_center_z, paint)
        with curved(body, radius, screen_y, screen_cuts):
            screen_box(body, screen_w, screen_h, lift, screen_mat)
        with curved(body, radius, screen_y, arc_cuts(housing_w - 2.0 * HOUSING_BEVEL, radius)):
            housing_box(body, housing_w, housing_h, panel_back_y, panel_center_z, paint)
    else:
        panel_box(body, panel_w, panel_h, panel_center_z, paint)
        screen_box(body, screen_w, screen_h, lift, screen_mat)
        housing_box(body, housing_w, housing_h, panel_back_y, panel_center_z, paint)
    objects = [body.to_object(f"{model_id}_body", scene)]

    # Pé: pescoço atrás da carcaça e base chanfrada sobre a mesa.
    housing_back_y = panel_back_y + HOUSING_DEPTH
    neck_top = panel_center_z + NECK_ABOVE_CENTER
    base_t = BASE_SIZE[2]
    stand = sk.MeshBuilder()
    stand.box(
        (neck_width, NECK_DEPTH, neck_top - base_t),
        (0.0, housing_back_y - NECK_TUCK + NECK_DEPTH / 2.0, base_t + (neck_top - base_t) / 2.0),
        paint,
        bevel=NECK_BEVEL,
        bevel_edges="vertical",
        drop=("-z",),
    )
    stand.box(
        (base_width, base_depth, base_t),
        (0.0, 0.0, base_t / 2.0),
        paint,
        bevel=BASE_BEVEL,
        bevel_edges="vertical",
        drop=("-z",),
    )
    objects.append(stand.to_object("part_stand", scene))

    limit = BUDGET.get(model_id)
    triangles = sk.count_triangles(objects)
    if limit is not None and triangles > limit:
        raise RuntimeError(f"{model_id}: {triangles} triângulos, acima do orçamento de {limit}")
    return objects


def panel_box(body: sk.MeshBuilder, panel_w: float, panel_h: float, panel_center_z: float, paint: bpy.types.Material) -> None:
    """Moldura: a caixa do painel, chanfrada."""
    body.box(
        (panel_w, PANEL_DEPTH, panel_h),
        (0.0, PANEL_FRONT_Y + PANEL_DEPTH / 2.0, panel_center_z),
        paint,
        bevel=PANEL_BEVEL,
    )


def screen_box(body: sk.MeshBuilder, screen_w: float, screen_h: float, lift: float, screen_mat: bpy.types.Material) -> None:
    """Tela: lâmina de 2 mm com metade para fora da frente do painel (sem a face de trás)."""
    body.box(
        (screen_w, 2.0 * SCREEN_PROUD, screen_h),
        (0.0, PANEL_FRONT_Y, lift + CHIN + screen_h / 2.0),
        screen_mat,
        drop=("+y",),
    )


def housing_box(
    body: sk.MeshBuilder,
    housing_w: float,
    housing_h: float,
    panel_back_y: float,
    panel_center_z: float,
    paint: bpy.types.Material,
) -> None:
    """Carcaça traseira: caixa chanfrada sem a face da frente, que entra no painel."""
    body.box(
        (housing_w, HOUSING_DEPTH + HOUSING_BEVEL, housing_h),
        (0.0, panel_back_y + (HOUSING_DEPTH - HOUSING_BEVEL) / 2.0, panel_center_z),
        paint,
        bevel=HOUSING_BEVEL,
        drop=("-y",),
    )


def make_parser() -> sk.ArgumentParser:
    """Parâmetros do monitor (os nomes são os argumentos de build)."""
    parser = sk.base_parser(
        MODEL,
        "Família de monitores (plano, curvo e ultrawide) do Setupscape. Variantes publicadas, "
        "que o --id completa sozinho: " + ", ".join(FAMILY),
        color=DEFAULT_COLOR,
    )
    parser.add_argument("--diagonal", type=float, default=DEFAULT_DIAGONAL, help="diagonal da tela em polegadas")
    parser.add_argument("--aspect", default=DEFAULT_ASPECT, help="proporção da tela, por exemplo 16:9, 43:18 ou 32:9")
    parser.add_argument("--lift", type=float, default=DEFAULT_LIFT, help="altura do painel sobre a mesa (m)")
    parser.add_argument(
        "--curve",
        type=float,
        default=DEFAULT_CURVE,
        help="raio da curva em mm (1500 = 1500R); 0 = plano",
    )
    parser.add_argument("--base-width", type=float, default=BASE_SIZE[0], help="largura da base do pé (m)")
    parser.add_argument("--base-depth", type=float, default=BASE_SIZE[1], help="profundidade da base do pé (m)")
    parser.add_argument("--neck-width", type=float, default=NECK_WIDTH, help="largura do pescoço do pé (m)")
    return parser


def family_args(parser: sk.ArgumentParser, argv: list[str]) -> list[str]:
    """Com o --id de uma variante de FAMILY, põe os parâmetros dela na frente de argv (os
    de argv ainda valem, por virem depois) e recusa qualquer valor diferente do da
    variante, para o id publicado ter sempre a mesma forma e a mesma cor."""
    args = sk.parse_args(parser, argv)
    if args is None or args.model_id not in FAMILY:
        return argv
    preset = FAMILY[args.model_id]
    flags = [item for dest, value in preset.items() for item in ("--" + dest.replace("_", "-"), str(value))]
    full = flags + argv
    merged = sk.parse_args(parser, full)
    wrong = sorted(
        "--" + dest.replace("_", "-")
        for dest, value in vars(merged).items()
        if dest not in sk.RUN_OPTIONS and value != preset.get(dest, parser.get_default(dest))
    )
    if wrong:
        raise ValueError(
            f"{args.model_id} é uma variante da família com parâmetros fixos; "
            f"{', '.join(wrong)} fora deles. Use outro --id"
        )
    return full


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica o monitor. Devolve None quando só a ajuda (--help) foi pedida."""
    parser = make_parser()
    args = list(sk.script_args() if argv is None else argv)
    if not {"-h", "--help"} & set(args):
        args = family_args(parser, args)
    return sk.run(MODEL, parser, check, build, args)


if __name__ == "__main__":
    main()

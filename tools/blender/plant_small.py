"""plant_small: planta pequena em vaso, paramétrica, do Setupscape.

Padrão: 0,25 m de altura de projeto; a ponta da folha mais alta fica a 0,241 m do chão
(altura real do GLB, com qualquer número de folhas). Vaso levemente cônico de ~0,13 m de
diâmetro na boca e 0,116 m de altura.
Vaso em paint_main, que o site recolore (o catálogo usa #f1f1f1 e #8a8d93), terra escura
(<id>_soil) e folhagem estilizada (<id>_leaf, verde sólido): poucas folhas largas,
low-poly, que saem do meio da terra em roseta, sobem e se curvam para fora. Cada folha
tem seção em V (nervura central marcada) e sombreamento facetado.

Alcance horizontal das folhas limitado a MAX_REACH do eixo (conferido em build): o
catálogo escala a planta por 1,4 e o encaixe do chão fica a 0,22 m da parede de fundo
(0,22 / 1,4 = 0,157 m), então as folhas nunca encostam na parede. Nenhuma folha atravessa
a borda do vaso: build amostra vértices e arestas das folhas e recusa ponto sobre a faixa
de raio da borda que não fique pelo menos RIM_CLEARANCE acima do topo dela (vale para
qualquer --leaves aceito).

Origem no centro da base, no chão. Escala no site: scale_axes ["x", "y", "z"].

Executar: veja tools/blender/README.md. Exemplo de variante:
    blender --background --factory-startup --python tools/blender/plant_small.py -- --id plant_tall --height 0.4
"""

from __future__ import annotations

import importlib
import math
import os
import sys
from collections.abc import Sequence

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

MODEL_ID = "plant_small"
MODEL = sk.ModelSpec(MODEL_ID, "plant", scale_axes=("x", "y", "z"), preview_view=(0.9, -1.5, 0.95))

DEFAULT_HEIGHT = 0.25
DEFAULT_LEAVES = 8
DEFAULT_COLOR = "body_light"
DEFAULT_LEAF_COLOR = "leaf_green"

# Medidas da planta de 0,25 m; variantes de outra altura escalam tudo junto.
# Perfil do vaso (r, z) de baixo para cima pelo lado de fora, borda e parede de dentro
# até a terra (o lathe fecha a base no eixo).
POT_PROFILE = (
    (0.0, 0.0),
    (0.052, 0.0),
    (0.062, 0.098),
    (0.067, 0.1),
    (0.067, 0.116),
    (0.061, 0.116),
    (0.0595, 0.104),
)
SOIL_Z = 0.104
POT_SEGMENTS = 16
MAX_REACH = 0.15  # alcance horizontal máximo das folhas a partir do eixo
# Borda do vaso (do perfil): faixa de raio de dentro a fora e altura do topo.
RIM_INNER = POT_PROFILE[-1][0]
RIM_OUTER = max(r for r, _z in POT_PROFILE)
RIM_TOP = max(z for _r, z in POT_PROFILE)
RIM_CLEARANCE = 0.002  # folga mínima das folhas sobre a borda (e em volta da faixa)
EDGE_SAMPLES = 8  # pontos amostrados por aresta de folha na conferência da borda

# Folhas: comprimento, inclinação na base (graus acima da horizontal), quanto a ponta
# cai ao longo da folha (graus) e meia largura máxima. As primeiras são as de dentro,
# mais em pé; o giro em volta do eixo segue o ângulo áureo.
LEAF_SHAPES = (
    (0.16, 84.0, 40.0, 0.024),
    (0.155, 78.0, 48.0, 0.026),
    (0.15, 68.0, 55.0, 0.028),
    (0.145, 60.0, 58.0, 0.03),
    (0.14, 54.0, 60.0, 0.03),
    (0.135, 49.0, 62.0, 0.03),
    (0.13, 46.0, 64.0, 0.029),
    (0.125, 43.0, 62.0, 0.028),
    (0.12, 45.0, 60.0, 0.027),
    (0.12, 70.0, 50.0, 0.026),
    (0.115, 51.0, 60.0, 0.026),
    (0.11, 44.0, 60.0, 0.025),
)
GOLDEN_ANGLE = 137.508
LEAF_ROWS = 9  # estações ao longo da folha (as das pontas viram um ponto)
LEAF_BASE_RADIUS = 0.008  # do eixo até a base da folha
LEAF_BASE_Z = SOIL_Z - 0.004  # a base fica logo abaixo da terra
LEAF_THICKNESS = 0.0025  # meia espessura na nervura
LEAF_FOLD = 0.22  # quanto as bordas descem em relação à nervura (fração da meia largura)
LEAF_WIDTH_EXPONENT = 0.7  # perfil da largura: sin(pi t) ** expoente


def check(height: float, leaves: int) -> None:
    """Recusa medidas fora da faixa (roda antes de limpar a cena de trabalho)."""
    sk.finite_positive(height=height)
    if not 0.15 <= height <= 0.6:
        raise ValueError("altura da planta fora de 0,15 a 0,6 m")
    if not 3 <= leaves <= len(LEAF_SHAPES):
        raise ValueError(f"número de folhas fora de 3 a {len(LEAF_SHAPES)}")


def leaf_rows(length: float, pitch: float, droop: float, half_width: float) -> list[list[Vector]]:
    """Fileiras da folha no plano XZ, saindo da origem para +X, para MeshBuilder.grid.

    Cada fileira tem 4 pontos em volta da seção (borda -Y, baixo, borda +Y, cima), em
    ordem que deixa as normais para fora; as pontas são fileiras de um ponto só.
    """
    rows = []
    position = Vector((0.0, 0.0, 0.0))
    step = length / (LEAF_ROWS - 1)
    for k in range(LEAF_ROWS):
        t = k / (LEAF_ROWS - 1)
        angle = math.radians(pitch - droop * t)
        if k > 0:
            mid = math.radians(pitch - droop * (t - 0.5 / (LEAF_ROWS - 1)))
            position = position + Vector((math.cos(mid), 0.0, math.sin(mid))) * step
        if k in (0, LEAF_ROWS - 1):
            rows.append([position.copy()] * 4)
            continue
        normal = Vector((-math.sin(angle), 0.0, math.cos(angle)))
        side = Vector((0.0, 1.0, 0.0))
        w = half_width * math.sin(math.pi * t) ** LEAF_WIDTH_EXPONENT
        thick = LEAF_THICKNESS * (1.0 - 0.6 * t)
        rows.append(
            [
                position - side * w - normal * (LEAF_FOLD * w),
                position - normal * thick,
                position + side * w - normal * (LEAF_FOLD * w),
                position + normal * thick,
            ]
        )
    return rows


def rim_violation(builder: sk.MeshBuilder, first_face: int, k: float) -> tuple[float, float] | None:
    """Pior ponto de folha que atravessa a borda do vaso, ou None se nenhum.

    Amostra vértices e EDGE_SAMPLES pontos por aresta das faces de folha (a partir de
    first_face). Um ponto com raio dentro da faixa da borda (de RIM_INNER a RIM_OUTER,
    alargada por RIM_CLEARANCE dos dois lados) precisa ficar RIM_CLEARANCE acima do topo
    dela. Devolve (raio, altura abaixo do mínimo) do pior ponto, na escala k.
    """
    low = (RIM_INNER - RIM_CLEARANCE) * k
    high = (RIM_OUTER + RIM_CLEARANCE) * k
    floor = (RIM_TOP + RIM_CLEARANCE) * k
    builder.bm.faces.ensure_lookup_table()
    edges = {edge for i in range(first_face, len(builder.bm.faces)) for edge in builder.bm.faces[i].edges}
    worst = None
    for edge in edges:
        a, b = edge.verts[0].co, edge.verts[1].co
        for step in range(EDGE_SAMPLES + 1):
            point = a.lerp(b, step / EDGE_SAMPLES)
            radius = Vector((point.x, point.y)).length
            if low <= radius <= high and point.z < floor:
                depth = floor - point.z
                if worst is None or depth > worst[1]:
                    worst = (radius, depth)
    return worst


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    height: float = DEFAULT_HEIGHT,
    leaves: int = DEFAULT_LEAVES,
    color: str = DEFAULT_COLOR,
    leaf_color: str = DEFAULT_LEAF_COLOR,
) -> list[bpy.types.Object]:
    """Cria vaso, terra e folhas na cena de trabalho e devolve os objetos do modelo."""
    check(height, leaves)
    k = height / DEFAULT_HEIGHT

    paint = sk.paint_main(color, roughness=0.7, metallic=0.0)
    soil = sk.material(f"{model_id}_soil", "soil", roughness=0.9, metallic=0.0)
    leaf = sk.material(f"{model_id}_leaf", leaf_color, roughness=0.7, metallic=0.0)

    plant = sk.MeshBuilder()
    plant.lathe([(r * k, z * k) for r, z in POT_PROFILE], (0.0, 0.0, 0.0), paint, segments=POT_SEGMENTS)
    plant.disc(POT_PROFILE[-1][0] * k, (0.0, 0.0, SOIL_Z * k), soil, segments=POT_SEGMENTS, facing="+z")

    first_leaf_face = len(plant.bm.faces)
    for index, (length, pitch, droop, half_width) in enumerate(LEAF_SHAPES[:leaves]):
        yaw = math.radians(index * GOLDEN_ANGLE + 20.0)
        matrix = (
            Matrix.Diagonal((k, k, k, 1.0))
            @ Matrix.Translation((LEAF_BASE_RADIUS * math.cos(yaw), LEAF_BASE_RADIUS * math.sin(yaw), LEAF_BASE_Z))
            @ Matrix.Rotation(yaw, 4, "Z")
        )
        with plant.transformed(matrix):
            plant.grid(leaf_rows(length, pitch, droop, half_width), leaf, wrap_points=True)
    # Folhas facetadas: cada face plana marca a nervura e as bordas (estilo low-poly).
    plant.bm.faces.ensure_lookup_table()
    for face_index in range(first_leaf_face, len(plant.bm.faces)):
        plant.bm.faces[face_index].smooth = False

    reach = max(Vector((v.co.x, v.co.y)).length for v in plant.bm.verts)
    if reach > MAX_REACH * k + 1e-9:
        raise ValueError(f"folhas com alcance de {reach:.3f} m, acima de {MAX_REACH * k:.3f} m")
    crossing = rim_violation(plant, first_leaf_face, k)
    if crossing is not None:
        radius, depth = crossing
        raise ValueError(
            f"folha atravessa a borda do vaso: ponto a {radius:.4f} m do eixo, {depth * 1000:.1f} mm "
            f"abaixo do mínimo (topo da borda + {RIM_CLEARANCE * k * 1000:.1f} mm)"
        )
    return [plant.to_object(f"{model_id}_body", scene)]


def make_parser() -> sk.ArgumentParser:
    """Parâmetros da planta (os nomes são os argumentos de build)."""
    parser = sk.base_parser(MODEL, "Planta pequena em vaso, paramétrica, do Setupscape", color=DEFAULT_COLOR)
    parser.add_argument("--height", type=float, default=DEFAULT_HEIGHT, help="altura de projeto em metros: escala tudo (0,25 sai com 0,241 m)")
    parser.add_argument(
        "--leaves", type=int, default=DEFAULT_LEAVES, help=f"número de folhas (3 a {len(LEAF_SHAPES)})"
    )
    parser.add_argument(
        "--leaf-color", default=DEFAULT_LEAF_COLOR, type=sk.color_arg, help="nome da paleta ou hex das folhas"
    )
    return parser


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica a planta. Devolve None quando só a ajuda (--help) foi pedida."""
    return sk.run(MODEL, make_parser(), check, build, argv)


if __name__ == "__main__":
    main()

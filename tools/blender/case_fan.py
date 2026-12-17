"""case_fan: ventoinha de gabinete do Setupscape (peça interna, tarefa 012).

Modelo-base fan_120: ventoinha de 120 mm x 25 mm, quadro de cantos arredondados com o furo
redondo, nove pás inclinadas, miolo com a etiqueta escura e quatro braços do motor no lado
de trás. Quadro, pás, miolo e braços em paint_main (o site recolore: ventoinha preta ou
branca); etiqueta do miolo em <id>_hub. Com --ring rgb, um anel aceso (emissive_rgb, o
mesmo das ventoinhas dos gabinetes) forra a parede do furo e aparece pela frente e de lado.

Variantes publicadas (FAMILY): fan_120_rgb, fan_140 e fan_140_rgb.

Montada como instalada no teto do gabinete (sistema do site): a face de montagem (a de trás,
com os braços) fica em y = 0 e o corpo desce até y = -0,025; o eixo é Y. Origem no centro
da face de montagem. Nos outros lugares o site gira a ventoinha (STYLE_KIT, "Interior do
PC"): na frente rotation.x = +90 graus (o corpo vai para trás), na traseira -90 graus (vai
para a frente) e no piso 180 graus (sobe).

fan_geometry() é o desenho compartilhado: o cooler a ar (cpu_cooler.py) e o radiador
(aio_radiator.py) usam a mesma ventoinha.

Executar: veja tools/blender/README.md. Exemplos:
    blender --background --factory-startup --python tools/blender/case_fan.py
    blender --background --factory-startup --python tools/blender/case_fan.py -- --id fan_140_rgb
"""

from __future__ import annotations

import importlib
import math
import os
import sys
from collections.abc import Sequence
from dataclasses import dataclass

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

MODEL_ID = "fan_120"
# Prévia: de pé, com a frente (o lado sem braços) para a câmera.
MODEL = sk.ModelSpec(MODEL_ID, "case_fan", preview_rotation=(-90.0, 0.0, 0.0))

DEFAULT_SIZE = 0.12
DEFAULT_RING = "none"
RINGS = ("none", "rgb")
DEFAULT_COLOR = "body_dark"

# Desenho, em metros (para 120 mm; a 140 mm escala junto, menos as espessuras).
FAN_DEPTH = 0.025
FRAME_WALL = 0.0035  # do furo até a borda do quadro, no meio dos lados
FRAME_CORNER = 0.008  # raio dos cantos do quadro
SEGMENTS = 32  # furo e contorno do quadro (múltiplo de 8: um ponto em cada canto)
BLADES = 9
BLADE_THICKNESS = 0.0015
BLADE_PITCH = 22.0  # inclinação das pás, em graus
BLADE_ROOT, BLADE_TIP, BLADE_SWEEP = 22.0, 30.0, 24.0  # graus: largura na raiz e na ponta, giro da ponta
HUB = 0.36  # raio do miolo em relação ao furo
HUB_DEPTH = 0.017
STICKER = 0.72  # raio da etiqueta em relação ao miolo
STRUTS = 4
STRUT_WIDTH = 0.004
STRUT_THICKNESS = 0.003
RGB_RING = 0.0025  # espessura do anel aceso, dentro do furo
RGB_INSET = 0.002  # quanto o anel fica recuado das duas faces

# Variantes publicadas: id -> parâmetros fora do padrão (nomes de build).
FAMILY = {
    "fan_120_rgb": {"ring": "rgb"},
    "fan_140": {"size": 0.14},
    "fan_140_rgb": {"size": 0.14, "ring": "rgb"},
}


@dataclass(frozen=True)
class FanMaterials:
    frame: bpy.types.Material  # quadro, pás, miolo e braços
    hub: bpy.types.Material  # etiqueta do miolo
    ring: bpy.types.Material | None = None  # anel aceso (None: sem RGB)
    blades: bpy.types.Material | None = None  # pás (None: o do quadro)


def hole_radius(size: float) -> float:
    return size / 2.0 - FRAME_WALL


def square_point(angle: float, size: float) -> Vector:
    """Ponto do contorno do quadro (quadrado de cantos arredondados) na direção angle."""
    half = size / 2.0
    inner = half - FRAME_CORNER
    direction = Vector((math.cos(angle), math.sin(angle)))
    # Raio até o lado reto do quadrado, depois o canto arredondado onde ele começa.
    reach = half / max(abs(direction.x), abs(direction.y))
    point = direction * reach
    if abs(point.x) > inner and abs(point.y) > inner:
        corner = Vector((math.copysign(inner, point.x), math.copysign(inner, point.y)))
        # Interseção do raio com o círculo do canto: |t d - c| = r.
        b = direction.dot(corner)
        t = b + math.sqrt(max(b * b - corner.length_squared + FRAME_CORNER**2, 0.0))
        point = direction * t
    return point


def blade_outline(hub: float, tip: float, start: float) -> list[tuple[float, float]]:
    """Contorno (x, y) de uma pá curva da raiz à ponta, em seis pontos, ângulos em graus."""
    middle = (hub + tip) / 2.0
    corners = (
        (hub, start),
        (middle, start + BLADE_SWEEP * 0.45),
        (tip, start + BLADE_SWEEP),
        (tip, start + BLADE_SWEEP + BLADE_TIP),
        (middle, start + BLADE_SWEEP * 0.45 + (BLADE_ROOT + BLADE_TIP) / 2.0),
        (hub, start + BLADE_ROOT),
    )
    return [(r * math.cos(math.radians(a)), r * math.sin(math.radians(a))) for r, a in corners]


def fan_geometry(
    builder: sk.MeshBuilder,
    size: float,
    mats: FanMaterials,
    matrix: Matrix = Matrix.Identity(4),
    depth: float = FAN_DEPTH,
) -> None:
    """Ventoinha no builder: face de montagem em z = 0 local, corpo até z = -depth, eixo Z
    local (no Blender). matrix leva o local para o lugar final."""
    hole = hole_radius(size)
    hub = hole * HUB
    angles = [2.0 * math.pi * k / SEGMENTS for k in range(SEGMENTS)]
    with builder.transformed(matrix):
        # Quadro: anel entre o furo e o contorno quadrado, nas duas faces, mais as paredes.
        for z, flip in ((0.0, False), (-depth, True)):
            inner = [Vector((hole * math.cos(a), hole * math.sin(a), z)) for a in angles]
            outer = [square_point(a, size).to_3d() + Vector((0.0, 0.0, z)) for a in angles]
            rows = [outer, inner] if not flip else [inner, outer]
            builder.grid(rows, mats.frame, wrap_points=True, smooth=False)
        circle = [[Vector((hole * math.cos(a), hole * math.sin(a), z)) for a in angles] for z in (0.0, -depth)]
        builder.grid(circle, mats.frame, wrap_points=True, smooth=True)  # parede do furo, para dentro
        square = [[square_point(a, size).to_3d() + Vector((0.0, 0.0, z)) for a in angles] for z in (-depth, 0.0)]
        builder.grid(square, mats.frame, wrap_points=True, smooth=False)
        if mats.ring is not None:
            builder.ring(
                hole - RGB_RING,
                hole - 0.0002,
                depth - 2.0 * RGB_INSET,
                (0.0, 0.0, -depth / 2.0),
                mats.ring,
                segments=SEGMENTS,
            )
        # Miolo e etiqueta na frente (-z local), braços do motor atrás (z perto de 0).
        builder.cylinder(hub, HUB_DEPTH, (0.0, 0.0, -depth / 2.0), mats.frame, segments=16)
        builder.disc(hub * STICKER, (0.0, 0.0, -depth / 2.0 - HUB_DEPTH / 2.0 - 0.0002), mats.hub, segments=16, facing="-z")
        for k in range(STRUTS):
            angle = math.radians(45.0 + 90.0 * k)
            length = hole - hub + 0.002
            middle = (hub + hole) / 2.0
            with builder.transformed(Matrix.Rotation(angle, 4, "Z")):
                builder.box(
                    (length, STRUT_WIDTH, STRUT_THICKNESS),
                    (middle, 0.0, -STRUT_THICKNESS / 2.0 - 0.0005),
                    mats.frame,
                    drop=("-x", "+x"),
                )
        tip = hole - 0.003 - (RGB_RING if mats.ring is not None else 0.0)
        blade_mat = mats.blades or mats.frame
        for blade in range(BLADES):
            start = blade * 360.0 / BLADES
            outline = blade_outline(hub * 0.92, tip, start)
            middle_angle = math.radians(start + 25.0)
            axis = Vector((math.cos(middle_angle), math.sin(middle_angle), 0.0))
            pitch = Matrix.Translation((0.0, 0.0, -depth / 2.0)) @ Matrix.Rotation(math.radians(BLADE_PITCH), 4, axis)
            with builder.transformed(pitch):
                builder.prism(outline, BLADE_THICKNESS, (0.0, 0.0, 0.0), blade_mat, axis="z")


def materials(model_id: str, color: str, ring: str) -> FanMaterials:
    return FanMaterials(
        frame=sk.paint_main(color, roughness=0.7, metallic=0.0),
        hub=sk.material(f"{model_id}_hub", "screen_off", roughness=0.8),
        ring=sk.emissive("emissive_rgb") if ring == "rgb" else None,
    )


def check(size: float, ring: str = DEFAULT_RING) -> None:
    """Recusa medidas fora da faixa (roda antes de limpar a cena de trabalho)."""
    sk.finite_positive(size=size)
    if not 0.08 <= size <= 0.20:
        raise ValueError("ventoinha fora de 80 a 200 mm")
    if ring not in RINGS:
        raise ValueError(f"anel desconhecido: {ring!r} (use {', '.join(RINGS)})")


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    size: float = DEFAULT_SIZE,
    ring: str = DEFAULT_RING,
    color: str = DEFAULT_COLOR,
) -> list[bpy.types.Object]:
    """Monta a ventoinha na cena de trabalho e devolve os objetos do modelo."""
    check(size, ring)
    fan = sk.MeshBuilder()
    fan_geometry(fan, size, materials(model_id, color, ring))
    return [fan.to_object(f"{model_id}_body", scene)]


def make_parser() -> sk.ArgumentParser:
    parser = sk.base_parser(
        MODEL,
        "Ventoinha de gabinete do Setupscape (peça interna). Variantes publicadas, que o --id "
        "completa sozinho: " + ", ".join(FAMILY),
        color=DEFAULT_COLOR,
    )
    parser.add_argument("--size", type=float, default=DEFAULT_SIZE, help="lado do quadro em metros (0,12 ou 0,14)")
    parser.add_argument("--ring", choices=RINGS, default=DEFAULT_RING, help="anel aceso na parede do furo")
    return parser


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica a ventoinha. Devolve None quando só a ajuda (--help) foi pedida."""
    parser = make_parser()
    args = list(sk.script_args() if argv is None else argv)
    if not {"-h", "--help"} & set(args):
        args = sk.family_args(parser, args, FAMILY)
    return sk.run(MODEL, parser, check, build, args)


if __name__ == "__main__":
    main()

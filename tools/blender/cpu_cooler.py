"""cpu_cooler: coolers do processador do Setupscape (peça interna, tarefa 012).

Modelo-base cooler_tower: torre de uma ventoinha de 120 mm na frente, aletas em placas
finas, seis pontas de heat pipe à mostra entre a base e as aletas e tampa no topo com uma
faixa acesa. Variantes (FAMILY):
    cooler_tower_dual  torre dupla: dois blocos de aletas com a ventoinha no meio.
    cooler_low         cooler baixo tipo box: aletas radiais e ventoinha de 92 mm virada
                       para o vidro, com anel aceso.
    aio_pump           bomba do water cooler (AIO): bloco quadrado com anel aceso
                       (part_pump_ring) e tela acesa (part_pump_screen) no topo, e as duas
                       saídas das mangueiras (socket_hose_a e socket_hose_b).

Cores: tampa, carcaça da bomba e quadro das ventoinhas em paint_main (o site recolore;
padrão body_dark); aletas em <id>_fins, heat pipes e base em <id>_metal, peças escuras em
<id>_dark; luz em emissive_rgb (o site acende e recolore).

Montado como instalado (sistema do site): origem no centro do topo do processador
(socket_cpu da placa-mãe) e o cooler cresce para -X, para o vidro; a frente (ventoinha da
torre) fica em +Z, para a frente do gabinete. Entra sem giro.

Na bomba, as saídas apontam para cima (+Y no site), na borda de cima do bloco: a mangueira
sai de socket_hose_a/b nessa direção. A bomba entra sem giro com o radiador no teto ou na
frente: as mangueiras sobem e passam por cima das memórias pela receita do STYLE_KIT
("Interior do PC"), conferida no interior_set.py.

Executar: veja tools/blender/README.md. Exemplos:
    blender --background --factory-startup --python tools/blender/cpu_cooler.py
    blender --background --factory-startup --python tools/blender/cpu_cooler.py -- --id aio_pump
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

import case_fan  # noqa: E402
import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender
importlib.reload(case_fan)

MODEL_ID = "cooler_tower"
# Prévia: o cooler em pé (o topo, que no gabinete olha para o vidro, para cima).
MODEL = sk.ModelSpec(MODEL_ID, "cpu_cooler", preview_rotation=(0.0, 90.0, 0.0))

KINDS = ("tower", "dual", "low", "pump")
DEFAULT_KIND = "tower"
DEFAULT_COLOR = "body_dark"

FAMILY = {
    "cooler_tower_dual": {"kind": "dual"},
    "cooler_low": {"kind": "low"},
    "aio_pump": {"kind": "pump"},
}

# Torre (medidas em metros; "altura" sai do processador para o vidro).
TOWER_HEIGHT = 0.155  # do processador ao topo da tampa
CAP = 0.006  # espessura da tampa
FINS_FROM = 0.034  # do processador à primeira aleta
FIN_WIDTH = 0.124  # largura das aletas (para a ventoinha de 120 mm)
FIN_DEPTH = 0.05  # profundidade do bloco de aletas da torre simples
DUAL_DEPTH = 0.045  # profundidade de cada bloco da torre dupla
FIN_PITCH = 0.005
FIN_THICKNESS = 0.0008
CORE_INSET = 0.003  # recuo do miolo escuro em relação às bordas das aletas
FAN = 0.12
FAN_DEPTH = 0.025
BASE = (0.038, 0.004)  # placa de contato: lado e espessura
MOUNT = (0.034, 0.008)  # bloco de fixação sobre a placa: lado e espessura
BAR = (0.012, 0.084, 0.003)  # barra de fixação: largura, comprimento (vertical) e espessura
PIPE_RADIUS = 0.003
PIPE_SIDES = 10  # viradas de 36 graus: menos que SHARP_TURN, o tubo fica liso
PIPE_TOP = 0.042  # até onde a ponta do heat pipe aparece (entra no bloco de aletas)
LIGHT = (0.004, 0.001)  # faixa acesa da tampa: largura e quanto sai da tampa

# Cooler baixo.
LOW_FAN = 0.092
LOW_FAN_DEPTH = 0.02
LOW_FINS = (0.012, 0.042, 0.026, 20)  # raio do miolo, raio das aletas, altura, quantidade
LOW_BASE = 0.004

# Bomba do AIO.
PUMP = (0.06, 0.034, 0.008)  # lado, altura e raio dos cantos do bloco
PUMP_BASE = (0.045, 0.004)  # placa de contato
PUMP_RING = (0.019, 0.023, 0.001)  # anel aceso: raios e espessura
SCREEN_GAP = 0.0005  # a tela fica isto acima do anel
FITTING = (0.0055, 0.014, 0.006)  # saída: raio, comprimento e distância do topo
FITTING_SPREAD = 0.011  # das saídas ao centro (para os lados)


@dataclass(frozen=True)
class Materials:
    paint: bpy.types.Material
    metal: bpy.types.Material
    fins: bpy.types.Material
    dark: bpy.types.Material
    light: bpy.types.Material


def materials(model_id: str, color: str) -> Materials:
    return Materials(
        paint=sk.paint_main(color, roughness=0.6, metallic=0.1),
        metal=sk.material(f"{model_id}_metal", "body_light", roughness=0.6, metallic=0.2),
        fins=sk.material(f"{model_id}_fins", "neutral_gray", roughness=0.6, metallic=0.2),
        dark=sk.material(f"{model_id}_dark", "screen_off", roughness=0.8, metallic=0.0),
        light=sk.emissive("emissive_rgb"),
    )


def fan_mats(mats: Materials, ring: bool = False) -> case_fan.FanMaterials:
    return case_fan.FanMaterials(frame=mats.paint, hub=mats.dark, ring=mats.light if ring else None)


def mount(builder: sk.MeshBuilder, mats: Materials) -> None:
    """Placa de contato, bloco e barra de fixação (no Blender a altura é -X)."""
    side, thick = BASE
    builder.box((thick, side, side), (-thick / 2.0, 0.0, 0.0), mats.metal, drop=("+x",))
    block, block_h = MOUNT
    builder.box((block_h, block, block), (-thick - block_h / 2.0, 0.0, 0.0), mats.dark, drop=("+x",))
    bar_w, bar_l, bar_t = BAR
    builder.box((bar_t, bar_w, bar_l), (-(thick + block_h + bar_t / 2.0), 0.0, 0.0), mats.dark)


def heat_pipes(builder: sk.MeshBuilder, mats: Materials, legs: Sequence[tuple[float, float]]) -> None:
    """Pontas dos heat pipes: saem do bloco de fixação e abrem até a posição (y, z) de cada
    uma no bloco de aletas. legs: (y, z) no Blender."""
    profile = [
        (PIPE_RADIUS * math.cos(2.0 * math.pi * k / PIPE_SIDES), PIPE_RADIUS * math.sin(2.0 * math.pi * k / PIPE_SIDES))
        for k in range(PIPE_SIDES)
    ]
    start = BASE[1] + MOUNT[1] - 0.002
    zs = sorted({z for _y, z in legs})
    spread = (BASE[0] - 2.0 * PIPE_RADIUS) / max(len(zs) - 1, 1)
    for y, z in legs:
        z_base = -BASE[0] / 2.0 + PIPE_RADIUS + zs.index(z) * spread
        y_base = math.copysign(min(abs(y), 0.008), y) if y else 0.0
        path = []
        for step in range(6):
            t = step / 5.0
            ease = t * t * (3.0 - 2.0 * t)
            height = start + (PIPE_TOP - start) * t
            path.append((-height, y_base + (y - y_base) * ease, z_base + (z - z_base) * ease))
        builder.sweep(profile, path, mats.metal, up=(0.0, 1.0, 0.0), caps=(False, False))


def fin_block(builder: sk.MeshBuilder, mats: Materials, y0: float, y1: float, light: bool = True) -> None:
    """Bloco de aletas de y0 a y1 (Blender), do FINS_FROM até a tampa, com tampa e faixa acesa."""
    depth = y1 - y0
    middle_y = (y0 + y1) / 2.0
    top = TOWER_HEIGHT - CAP
    builder.box(
        (top - FINS_FROM, depth - 2.0 * CORE_INSET, FIN_WIDTH - 2.0 * CORE_INSET),
        (-(FINS_FROM + top) / 2.0, middle_y, 0.0),
        mats.dark,
    )
    count = int((top - FINS_FROM) / FIN_PITCH)
    for k in range(count):
        x = FINS_FROM + FIN_THICKNESS / 2.0 + k * (top - FINS_FROM - FIN_THICKNESS) / (count - 1)
        builder.box((FIN_THICKNESS, depth, FIN_WIDTH), (-x, middle_y, 0.0), mats.fins)
    builder.box((CAP, depth + 0.004, FIN_WIDTH + 0.004), (-(top + CAP / 2.0), middle_y, 0.0), mats.paint, bevel=0.002)
    if light:
        width, proud = LIGHT
        builder.box(
            (proud, width, FIN_WIDTH - 0.02),
            (-(TOWER_HEIGHT + proud / 2.0 - 0.0002), y0 + 0.008, 0.0),
            mats.light,
            drop=("+x",),
        )


def tower_fan(builder: sk.MeshBuilder, mats: Materials, face_y: float) -> None:
    """Ventoinha de 120 mm com a face de montagem em y = face_y (Blender), soprando para +Y."""
    center_x = -(FINS_FROM + TOWER_HEIGHT - CAP) / 2.0
    matrix = Matrix.Translation((center_x, face_y, 0.0)) @ Matrix.Rotation(math.radians(-90.0), 4, "X")
    case_fan.fan_geometry(builder, FAN, fan_mats(mats), matrix, depth=FAN_DEPTH)


def build_tower(builder: sk.MeshBuilder, mats: Materials) -> None:
    mount(builder, mats)
    heat_pipes(builder, mats, [((-1) ** k * 0.008, z) for k, z in enumerate((-0.05, -0.03, -0.01, 0.01, 0.03, 0.05))])
    fin_block(builder, mats, -FIN_DEPTH / 2.0, FIN_DEPTH / 2.0)
    tower_fan(builder, mats, -FIN_DEPTH / 2.0)


def build_dual(builder: sk.MeshBuilder, mats: Materials) -> None:
    mount(builder, mats)
    gap = FAN_DEPTH / 2.0
    middle = gap + DUAL_DEPTH / 2.0
    legs = [(side * middle, z) for side in (-1.0, 1.0) for z in (-0.045, -0.015, 0.015, 0.045)]
    heat_pipes(builder, mats, legs)
    fin_block(builder, mats, -gap - DUAL_DEPTH, -gap)
    fin_block(builder, mats, gap, gap + DUAL_DEPTH, light=False)
    tower_fan(builder, mats, gap)


def build_low(builder: sk.MeshBuilder, mats: Materials) -> None:
    """Base, aletas radiais em volta do miolo e a ventoinha de 92 mm por cima, soprando para
    a placa, com o anel aceso virado para o vidro."""
    side, _thick = BASE
    builder.box((LOW_BASE, side, side), (-LOW_BASE / 2.0, 0.0, 0.0), mats.metal, drop=("+x",))
    core, reach, height, count = LOW_FINS
    with builder.transformed(Matrix.Rotation(math.radians(-90.0), 4, "Y")):  # Z local -> -X
        builder.cylinder(core, height, (0.0, 0.0, LOW_BASE + height / 2.0), mats.metal, segments=16)
    for k in range(count):
        angle = 2.0 * math.pi * k / count
        turn = Matrix.Rotation(angle, 4, "X")
        with builder.transformed(turn):
            builder.box(
                (height, 0.0012, reach - core + 0.001),
                (-(LOW_BASE + height / 2.0), 0.0, core - 0.001 + (reach - core) / 2.0),
                mats.fins,
            )
    top = LOW_BASE + height
    matrix = Matrix.Translation((-top, 0.0, 0.0)) @ Matrix.Rotation(math.radians(90.0), 4, "Y")
    case_fan.fan_geometry(builder, LOW_FAN, fan_mats(mats, ring=True), matrix, depth=LOW_FAN_DEPTH)


def rounded_square(side: float, radius: float, steps: int = 3) -> list[tuple[float, float]]:
    """Contorno (u, v) anti-horário de um quadrado de cantos arredondados."""
    half = side / 2.0 - radius
    points = []
    for corner, (cu, cv) in enumerate(((half, half), (-half, half), (-half, -half), (half, -half))):
        for k in range(steps + 1):
            angle = math.radians(90.0 * corner + 90.0 * k / steps)
            points.append((cu + radius * math.cos(angle), cv + radius * math.sin(angle)))
    return points


def build_pump(
    builder: sk.MeshBuilder, mats: Materials, model_id: str, scene: bpy.types.Scene
) -> list[bpy.types.Object]:
    """Bloco da bomba com as saídas; anel e tela acesos em partes próprias."""
    plate, plate_t = PUMP_BASE
    builder.box((plate_t, plate, plate), (-plate_t / 2.0, 0.0, 0.0), mats.metal, drop=("+x",))
    side, height, radius = PUMP
    body = height - plate_t
    builder.prism(rounded_square(side, radius), body, (-(plate_t + body / 2.0), 0.0, 0.0), mats.paint, axis="x", bevel=0.0012)
    inner, outer, ring_t = PUMP_RING
    builder.disc(inner, (-(height + 0.0002), 0.0, 0.0), mats.dark, segments=24, facing="-x")
    fit_r, fit_len, fit_from_top = FITTING
    fit_x = -(height - fit_from_top)
    for y in (-FITTING_SPREAD, FITTING_SPREAD):
        builder.box((0.01, 0.014, 0.006), (fit_x, y, side / 2.0 + 0.002), mats.dark, bevel=0.001)
        builder.cylinder(fit_r, fit_len - 0.003, (fit_x, y, side / 2.0 + 0.005 + (fit_len - 0.003) / 2.0), mats.dark, segments=12)
        builder.ring(fit_r - 0.0005, fit_r + 0.001, 0.003, (fit_x, y, side / 2.0 + 0.007), mats.metal, segments=12)
    objects = [builder.to_object(f"{model_id}_body", scene)]
    ring = sk.MeshBuilder()
    with ring.transformed(Matrix.Rotation(math.radians(-90.0), 4, "Y")):  # Z local -> -X
        ring.ring(inner, outer, ring_t, (0.0, 0.0, height + ring_t / 2.0), mats.light, segments=24, drop=("-z",))
    objects.append(ring.to_object("part_pump_ring", scene))
    screen = sk.MeshBuilder()
    screen.disc(inner, (-(height + ring_t + SCREEN_GAP), 0.0, 0.0), mats.light, segments=24, facing="-x")
    objects.append(screen.to_object("part_pump_screen", scene))
    for name, y in (("socket_hose_a", -FITTING_SPREAD), ("socket_hose_b", FITTING_SPREAD)):
        tip = Vector((fit_x, y, side / 2.0 + 0.002 + fit_len))
        objects.append(sk.socket(name, (round(tip.x, 4), round(tip.z, 4), round(-tip.y, 4)), scene))
    return objects


def check(kind: str) -> None:
    """Recusa tipo desconhecido (roda antes de limpar a cena de trabalho)."""
    if kind not in KINDS:
        raise ValueError(f"tipo desconhecido: {kind!r} (use {', '.join(KINDS)})")


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    kind: str = DEFAULT_KIND,
    color: str = DEFAULT_COLOR,
) -> list[bpy.types.Object]:
    """Monta o cooler na cena de trabalho e devolve os objetos do modelo."""
    check(kind)
    mats = materials(model_id, color)
    builder = sk.MeshBuilder()
    if kind == "pump":
        return build_pump(builder, mats, model_id, scene)
    {"tower": build_tower, "dual": build_dual, "low": build_low}[kind](builder, mats)
    return [builder.to_object(f"{model_id}_body", scene)]


def make_parser() -> sk.ArgumentParser:
    parser = sk.base_parser(
        MODEL,
        "Cooler do processador do Setupscape (peça interna). Variantes publicadas, que o --id "
        "completa sozinho: " + ", ".join(FAMILY),
        color=DEFAULT_COLOR,
    )
    parser.add_argument("--kind", choices=KINDS, default=DEFAULT_KIND, help="torre, torre dupla, baixo ou bomba do AIO")
    return parser


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica o cooler. Devolve None quando só a ajuda (--help) foi pedida."""
    parser = make_parser()
    args = list(sk.script_args() if argv is None else argv)
    if not {"-h", "--help"} & set(args):
        args = sk.family_args(parser, args, FAMILY)
    return sk.run(MODEL, parser, check, build, args)


if __name__ == "__main__":
    main()

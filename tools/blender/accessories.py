"""accessories: acessórios genéricos da rodada 3b do Setupscape (T87).

Um script para dez modelos pequenos, um por --kind (cada um é um modelo-base, sem marca e sem
copiar produto nem personagem real). Contrato completo no STYLE_KIT, seção "Rodada 3b:
acessórios":

    clock_retro    relógio despertador retrô de dois sinos, mostrador claro (categoria clock)
    lamp_small     luminária cogumelo, cúpula em emissive_accent, sem luz (categoria lamp)
    speaker        caixa de som de mesa com cone e tweeter; o site põe um par espelhado (speaker)
    mic_arm        microfone com braço de mesa em pose fixa, preso na borda de trás (mic_arm)
    webcam         webcam presa na borda de cima do monitor, grampo da barra de luz (webcam)
    headset_stand  suporte de headset com socket_headset para o headset_basic (headset_stand)
    gamepad        controle de videogame deitado na mesa (gamepad)
    figure         robozinho de vinil colecionável sobre uma base redonda (figure)
    plant_hanging  planta pendente em vaso para a prateleira, ramos caindo pela frente (plant)
    plant_shelf    cacto pequeno em vaso de prateleira (plant)

Origem no centro da base (no apoio), frente -Y no Blender (+Z no site), exceto:
- webcam: no ponto de apoio da monitor_light_bar (centro da borda de cima do monitor, no meio
  da espessura, na face de cima), com o mesmo grampo (light_fixtures.clamp_profile);
- mic_arm: na borda de trás do tampo, na face de cima, no meio do grampo; o braço vem para a
  frente (+Z do site).

Com prévia, alguns tipos trocam a prévia por um mosaico em contexto (suporte com o headset,
webcam sobre o monitor_27_flat, braço num tampo, planta pendente na wall_shelf).
--sheets (sem publicar nada) grava accessories_sheet.png (todos lado a lado, com um 27" e um
teclado de referência) e accessories_context.png (numa mesa, de dia e de noite).

Executar: veja tools/blender/README.md. Exemplos:
    blender --background --factory-startup --python tools/blender/accessories.py -- --kind speaker
    blender --background --factory-startup --python tools/blender/accessories.py -- --sheets
"""

from __future__ import annotations

import contextlib
import importlib
import math
import os
import random
import sys
from collections.abc import Iterator, Sequence

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # não deixa __pycache__ em tools/blender

import style_kit as sk  # noqa: E402

importlib.reload(sk)  # pega edições do kit ao rodar de novo na mesma sessão do Blender

import headset_basic as hs  # noqa: E402  (medidas do arco: onde o suporte apoia)
import light_fixtures as lf  # noqa: E402  (grampo da barra de luz, reaproveitado na webcam)
import monitor_arm as arm  # noqa: E402  (importar GLB na cena de trabalho, nas prévias)

KINDS = (
    "clock_retro",
    "lamp_small",
    "speaker",
    "mic_arm",
    "webcam",
    "headset_stand",
    "gamepad",
    "figure",
    "plant_hanging",
    "plant_shelf",
)
DEFAULT_KIND = "clock_retro"
SPECS = {
    "clock_retro": sk.ModelSpec("clock_retro", "clock"),
    "lamp_small": sk.ModelSpec("lamp_small", "lamp"),
    "speaker": sk.ModelSpec("speaker", "speaker"),
    "mic_arm": sk.ModelSpec("mic_arm", "mic_arm", preview_view=(1.5, -0.9, 0.7)),
    "webcam": sk.ModelSpec("webcam", "webcam"),
    "headset_stand": sk.ModelSpec("headset_stand", "headset_stand"),
    "gamepad": sk.ModelSpec("gamepad", "gamepad", preview_view=(0.6, -1.2, 1.3)),
    "figure": sk.ModelSpec("figure", "figure"),
    "plant_hanging": sk.ModelSpec("plant_hanging", "plant"),
    "plant_shelf": sk.ModelSpec("plant_shelf", "plant"),
}
DEFAULT_COLORS = {
    "clock_retro": "coral",
    "lamp_small": "wood",
    "speaker": "wood",
    "mic_arm": "body_dark",
    "webcam": "body_dark",
    "headset_stand": "body_dark",
    "gamepad": "body_dark",
    "figure": "body_light",
    "plant_hanging": "body_light",
    "plant_shelf": "coral",
}

FRONT = Matrix.Rotation(math.pi / 2.0, 4, "X")  # leva o +Z local para -Y (a frente)
ALONG_X = Matrix.Rotation(math.pi / 2.0, 4, "Y")  # leva o +Z local para +X


# ---------------------------------------------------------------------------
# Ajudantes de geometria
# ---------------------------------------------------------------------------


def aim(origin: Sequence[float], direction: Sequence[float]) -> Matrix:
    """Matriz que põe a origem local em origin e o +Z local na direção dada (giro em volta do
    eixo qualquer: só para peças redondas)."""
    d = Vector(direction).normalized()
    up = "Y" if abs(d.y) < 0.9 else "X"
    return Matrix.Translation(Vector(origin)) @ d.to_track_quat("Z", up).to_matrix().to_4x4()


def tube(b: sk.MeshBuilder, start, end, radius: float, mat, segments: int = 8, caps: bool = False) -> None:
    """Cilindro de start a end (pontas sem tampa por padrão: entram em outra peça)."""
    a, c = Vector(start), Vector(end)
    with b.transformed(aim((a + c) / 2.0, c - a)):
        b.cylinder(radius, (c - a).length, (0.0, 0.0, 0.0), mat, segments=segments, drop=() if caps else ("+z", "-z"))


def ball(b: sk.MeshBuilder, center, radius: float, mat, segments: int = 10, steps: int = 4) -> None:
    b.lathe(sk.sphere_profile(radius, steps), center, mat, segments=segments)


def leaf(b: sk.MeshBuilder, base, direction, normal, length: float, half_width: float, mat, stations=(0.4,)) -> None:
    """Folha fina com espessura (visível dos dois lados) e nervura marcada: da base à ponta ao
    longo de direction, achatada no plano perpendicular a normal (como as da plant_small)."""
    d = Vector(direction).normalized()
    n0 = Vector(normal)
    n = (n0 - d * d.dot(n0)).normalized()
    w = n.cross(d)
    base = Vector(base)
    rows = [[base.copy()] * 4]
    for t in stations:
        p = base + d * (length * t)
        hw = half_width * math.sin(math.pi * t) ** 0.6
        thick = 0.0012 * (1.0 - 0.5 * t)
        rows.append([p - w * hw - n * (0.25 * hw), p - n * thick, p + w * hw - n * (0.25 * hw), p + n * thick])
    rows.append([base + d * length] * 4)
    b.grid(rows, mat, wrap_points=True, smooth=False)


def spline(points: Sequence[Sequence[float]], step: float) -> list[Vector]:
    """Catmull-Rom pelos pontos, amostrada a cada ~step metros (curva lisa para os ramos)."""
    pts = [Vector(p) for p in points]
    ext = [pts[0] * 2.0 - pts[1], *pts, pts[-1] * 2.0 - pts[-2]]
    out: list[Vector] = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        count = max(1, round((p2 - p1).length / step))
        for s in range(count):
            t = s / count
            out.append(
                0.5
                * (
                    p1 * 2.0
                    + (p2 - p0) * t
                    + (p0 * 2.0 - p1 * 5.0 + p2 * 4.0 - p3) * t * t
                    + (p1 * 3.0 - p0 - p2 * 3.0 + p3) * t**3
                )
            )
    out.append(pts[-1].copy())
    return out


def stem(b: sk.MeshBuilder, path: Sequence[Vector], radius: float, mat, sides: int = 3) -> None:
    """Haste fina ao longo de path, afinando até a ponta (que fecha num ponto)."""
    count = len(path)
    rows = []
    for i, p in enumerate(path):
        t = (path[min(i + 1, count - 1)] - path[max(i - 1, 0)]).normalized()
        u = t.cross(Vector((1.0, 0.0, 0.0)))
        if u.length < 1e-6:
            u = t.cross(Vector((0.0, 1.0, 0.0)))
        u.normalize()
        v = t.cross(u)
        r = radius * (1.0 - 0.5 * i / (count - 1))
        rows.append([p + (u * math.cos(a) + v * math.sin(a)) * r for a in (2.0 * math.pi * k / sides for k in range(sides))])
    rows[-1] = [path[-1].copy()] * sides
    b.grid(rows, mat, wrap_points=True, smooth=True)


def ribbed_column(b: sk.MeshBuilder, profile, ribs: int, depth: float, mat, matrix: Matrix) -> None:
    """Coluna de cacto: anéis com `ribs` gomos (raio alterna r e r × (1 - depth)), do perfil (r, z);
    o último ponto do perfil (r = 0) fecha o topo."""
    rows = []
    for r, z in profile:
        ring = []
        for k in range(2 * ribs):
            a = math.pi * k / ribs
            rr = r * (1.0 if k % 2 == 0 else 1.0 - depth)
            ring.append(matrix @ Vector((rr * math.cos(a), rr * math.sin(a), z)))
        rows.append(ring)
    b.grid(rows, mat, wrap_points=True, smooth=True)


def check_budget(model_id: str, kind: str, objects: Sequence[bpy.types.Object]) -> list[bpy.types.Object]:
    limit = sk.MODEL_BUDGET.get(kind, sk.TRIANGLE_BUDGET[SPECS[kind].category])
    triangles = sk.count_triangles(objects)
    if triangles > limit:
        raise RuntimeError(f"{model_id}: {triangles} triângulos, acima do orçamento de {limit}")
    return list(objects)


def blender_to_site(p: Vector) -> tuple[float, float, float]:
    return (round(p.x, 4), round(p.z, 4), round(-p.y, 4))


# ---------------------------------------------------------------------------
# Relógio retrô (clock_retro). Medidas do relógio de 0,10 m de diâmetro; --diameter escala tudo.
# ---------------------------------------------------------------------------
CLOCK_DIAMETER = 0.10
CLOCK_FOOT = 0.016  # do tampo à borda de baixo do corpo
# Perfil (r, z) do corpo; z ao longo do eixo, para a frente (0 = meio da espessura de 0,04 m).
CLOCK_BODY = ((0.0, -0.02), (0.044, -0.02), (0.05, -0.014), (0.05, 0.014), (0.047, 0.02), (0.041, 0.02), (0.041, 0.017))
CLOCK_FACE_Z = 0.017
CLOCK_BELL = ((0.0, 0.0), (0.027, 0.0), (0.027, 0.004), (0.024, 0.014), (0.016, 0.021), (0.0, 0.024))
CLOCK_BELL_ANGLE = 40.0  # graus do topo, para cada lado
CLOCK_HANDS = (60.0, -60.0)  # ponteiro das horas e dos minutos (10h10), graus a partir do 12


def check_clock(diameter: float) -> None:
    sk.finite_positive(diameter=diameter)
    if not 0.07 <= diameter <= 0.14:
        raise ValueError("diameter fora de 0,07 a 0,14 m")


def build_clock(scene, model_id="clock_retro", color=DEFAULT_COLORS["clock_retro"], kind="clock_retro", diameter=CLOCK_DIAMETER):
    """Corpo redondo de frente, mostrador claro com marcas e ponteiros, dois sinos, martelo e
    dois pés abertos com bolinhas."""
    check_clock(diameter)
    paint = sk.paint_main(color, roughness=0.6, metallic=0.1)
    face = sk.material(f"{model_id}_face", "paper", roughness=0.8)
    metal = sk.material(f"{model_id}_metal", "neutral_gray", roughness=0.6, metallic=0.2)
    ink = sk.material(f"{model_id}_hands", "body_dark", roughness=0.7)
    radius = CLOCK_DIAMETER / 2.0
    height = CLOCK_FOOT + radius
    center = Vector((0.0, 0.0, height))
    b = sk.MeshBuilder()
    with b.transformed(Matrix.Scale(diameter / CLOCK_DIAMETER, 4)):
        with b.transformed(Matrix.Translation(center) @ FRONT):
            b.lathe(CLOCK_BODY, (0.0, 0.0, 0.0), paint, segments=24)
            b.disc(0.041, (0.0, 0.0, CLOCK_FACE_Z), face, segments=24, facing="+z")
            for hour in range(12):
                size = (0.0035, 0.009, 0.001) if hour % 3 == 0 else (0.002, 0.005, 0.001)
                with b.transformed(Matrix.Rotation(math.radians(30.0 * hour), 4, "Z")):
                    b.box(size, (0.0, 0.0375 - size[1] / 2.0, CLOCK_FACE_Z + 0.0005), ink, drop=("-z",))
            for angle, (width, length, lift) in zip(CLOCK_HANDS, ((0.004, 0.024, 0.0008), (0.003, 0.034, 0.0016)), strict=True):
                with b.transformed(Matrix.Rotation(math.radians(angle), 4, "Z")):
                    b.box((width, length, 0.0008), (0.0, length / 2.0 - 0.005, CLOCK_FACE_Z + lift), ink, drop=("-z",))
            b.cylinder(0.003, 0.003, (0.0, 0.0, CLOCK_FACE_Z + 0.0015), metal, segments=8, drop=("-z",))
        for side in (-1.0, 1.0):
            a = math.radians(CLOCK_BELL_ANGLE) * side
            d = Vector((math.sin(a), 0.0, math.cos(a)))
            bell_base = center + d * (radius + 0.007)
            tube(b, center + d * (radius - 0.004), bell_base + d * 0.002, 0.0028, metal, 8)
            with b.transformed(aim(bell_base, d)):
                b.lathe(CLOCK_BELL, (0.0, 0.0, 0.0), metal, segments=16)
            foot = Vector((side * 0.042, 0.0, 0.005))
            tube(b, (side * 0.024, 0.0, height - 0.040), foot, 0.0035, metal, 8)
            ball(b, foot, 0.005, metal, segments=8, steps=4)
        top = center + Vector((0.0, 0.0, radius))
        tube(b, top - Vector((0.0, 0.0, 0.004)), top + Vector((0.0, 0.0, 0.016)), 0.0022, metal, 6)
        ball(b, top + Vector((0.0, 0.0, 0.0185)), 0.0045, metal, segments=8, steps=4)
    return check_budget(model_id, kind, [b.to_object(f"{model_id}_body", scene)])


# ---------------------------------------------------------------------------
# Luminária cogumelo (lamp_small)
# ---------------------------------------------------------------------------
LAMP_HEIGHT = 0.18
LAMP_SHADE = 0.14


def check_lamp(height: float, shade_diameter: float) -> None:
    sk.finite_positive(height=height, shade_diameter=shade_diameter)
    if not 0.12 <= height <= 0.30:
        raise ValueError("height fora de 0,12 a 0,30 m")
    if not 0.08 <= shade_diameter <= 0.22:
        raise ValueError("shade_diameter fora de 0,08 a 0,22 m")
    if shade_diameter > height:
        raise ValueError("shade_diameter maior que height (a cúpula engoliria o pé)")


def build_lamp(scene, model_id="lamp_small", color=DEFAULT_COLORS["lamp_small"], kind="lamp_small", height=LAMP_HEIGHT, shade_diameter=LAMP_SHADE):
    """Base redonda e haste em paint_main; cúpula de cogumelo inteira (de cima e de baixo) em
    emissive_accent, que brilha sem mover luz no site."""
    check_lamp(height, shade_diameter)
    paint = sk.paint_main(color, roughness=0.7, metallic=0.0)
    glow = sk.emissive("emissive_accent")
    r = shade_diameter / 2.0
    dome = 0.43 * r
    rim = height - dome - 0.004
    b = sk.MeshBuilder()
    b.lathe(
        [(0.05, 0.0), (0.05, 0.008), (0.045, 0.0135), (0.012, 0.016), (0.009, 0.03), (0.008, rim + 0.022)],
        (0.0, 0.0, 0.0),
        paint,
        segments=20,
    )
    under = [(0.007, rim + 0.017), (0.35 * r, rim + 0.012), (0.75 * r, rim + 0.005), (0.97 * r, rim), (r, rim + 0.004)]
    cap = [(r * math.cos(t) ** 0.8, rim + 0.004 + dome * math.sin(t)) for t in (math.pi / 2.0 * k / 7 for k in range(1, 8))]
    cap[-1] = (0.0, height)
    b.lathe(under + cap, (0.0, 0.0, 0.0), glow, segments=24)
    return check_budget(model_id, kind, [b.to_object(f"{model_id}_body", scene)])


# ---------------------------------------------------------------------------
# Caixa de som (speaker)
# ---------------------------------------------------------------------------
SPEAKER_SIZE = (0.10, 0.165, 0.12)  # largura (x), altura, fundo


def speaker_layout(width: float, height: float) -> tuple[float, float, float, float]:
    """(altura do woofer, raio do woofer, altura do tweeter, raio do tweeter)."""
    return 0.38 * height, 0.4 * width, 0.80 * height, 0.013


def check_speaker(width: float, height: float, depth: float) -> None:
    sk.finite_positive(width=width, height=height, depth=depth)
    if not 0.08 <= width <= 0.16:
        raise ValueError("width fora de 0,08 a 0,16 m")
    if not 0.12 <= height <= 0.26:
        raise ValueError("height fora de 0,12 a 0,26 m")
    if not 0.09 <= depth <= 0.20:
        raise ValueError("depth fora de 0,09 a 0,20 m")
    zw, rw, zt, rt = speaker_layout(width, height)
    if zw + rw + 0.004 > zt - rt - 0.004 or zw - rw < 0.008:
        raise ValueError("o woofer não cabe na frente com essa largura e altura")


def build_speaker(scene, model_id="speaker", color=DEFAULT_COLORS["speaker"], kind="speaker", width=SPEAKER_SIZE[0], height=SPEAKER_SIZE[1], depth=SPEAKER_SIZE[2]):
    """Caixa com chanfro (paint_main), frente escura, woofer (aro, borda e cone) e tweeter de
    cúpula. Simétrica em X: o par é o mesmo modelo espelhado."""
    check_speaker(width, height, depth)
    paint = sk.paint_main(color, roughness=0.7, metallic=0.0)
    baffle = sk.material(f"{model_id}_baffle", "body_dark", roughness=0.8)
    trim = sk.material(f"{model_id}_trim", "neutral_gray", roughness=0.6, metallic=0.2)
    cone = sk.material(f"{model_id}_cone", "screen_off", roughness=0.8)
    zw, rw, zt, rt = speaker_layout(width, height)
    b = sk.MeshBuilder()
    b.box((width, depth, height), (0.0, 0.0, height / 2.0), paint, bevel=0.006, drop=("-z",), side_mats={"-y": baffle})
    front = -depth / 2.0
    with b.transformed(Matrix.Translation((0.0, front, zw)) @ FRONT):
        b.lathe([(rw, 0.0), (rw, 0.002), (rw - 0.004, 0.003), (rw - 0.006, 0.003)], (0.0, 0.0, 0.0), trim, segments=24)
        b.lathe(
            [(rw - 0.006, 0.003), (rw - 0.009, 0.0055), (rw - 0.012, 0.003), (0.35 * rw, 0.0008), (0.25 * rw, 0.004), (0.0, 0.005)],
            (0.0, 0.0, 0.0),
            cone,
            segments=24,
        )
    with b.transformed(Matrix.Translation((0.0, front, zt)) @ FRONT):
        b.lathe([(rt + 0.004, 0.0), (rt + 0.004, 0.002), (rt, 0.002)], (0.0, 0.0, 0.0), trim, segments=16)
        b.lathe([(rt, 0.002), (0.7 * rt, 0.006), (0.0, 0.008)], (0.0, 0.0, 0.0), cone, segments=16)
    return check_budget(model_id, kind, [b.to_object(f"{model_id}_body", scene)])


# ---------------------------------------------------------------------------
# Microfone com braço (mic_arm). Origem na borda de trás do tampo, na face de cima, no meio do
# grampo: o tampo ocupa y < 0 (à frente, -Y no Blender) e z de -0,03 a 0.
# ---------------------------------------------------------------------------
MIC_LOWER = 0.30  # pivô do pé ao cotovelo
MIC_UPPER = 0.32  # cotovelo à ponta
MIC_LOWER_ANGLE = 65.0  # acima da horizontal
MIC_UPPER_ANGLE = -5.0
MIC_PIVOT = (-0.030, 0.075)  # (y, z) do pivô do pé, no Blender
MIC_HANG = 0.06  # da ponta do braço ao eixo do microfone
MIC_TILT = 10.0  # o microfone aponta para a frente, levantado esses graus
MIC_BODY = ((0.0, -0.07), (0.018, -0.07), (0.022, -0.065), (0.022, 0.015))
MIC_GRILLE = ((0.022, 0.015), (0.0235, 0.018), (0.0235, 0.058), (0.019, 0.068), (0.0, 0.071))
DESK_THICKNESS = 0.03


def mic_points(lower: float, upper: float) -> tuple[Vector, Vector, Vector, Vector]:
    """Pivô do pé, cotovelo, ponta do braço e centro do microfone (Blender)."""
    p0 = Vector((0.0, *MIC_PIVOT))
    a1, a2 = math.radians(MIC_LOWER_ANGLE), math.radians(MIC_UPPER_ANGLE)
    p1 = p0 + Vector((0.0, -math.cos(a1), math.sin(a1))) * lower
    p2 = p1 + Vector((0.0, -math.cos(a2), math.sin(a2))) * upper
    return p0, p1, p2, p2 - Vector((0.0, 0.0, MIC_HANG))


def check_mic(lower_length: float, upper_length: float) -> None:
    sk.finite_positive(lower_length=lower_length, upper_length=upper_length)
    for name, value in (("lower_length", lower_length), ("upper_length", upper_length)):
        if not 0.20 <= value <= 0.40:
            raise ValueError(f"{name} fora de 0,20 a 0,40 m")


def build_mic(scene, model_id="mic_arm", color=DEFAULT_COLORS["mic_arm"], kind="mic_arm", lower_length=MIC_LOWER, upper_length=MIC_UPPER):
    """Grampo em C na borda de trás, pé giratório, dois segmentos de hastes paralelas com mola,
    articulações e microfone num garfo, apontado para quem senta."""
    check_mic(lower_length, upper_length)
    paint = sk.paint_main(color, roughness=0.6, metallic=0.1)
    metal = sk.material(f"{model_id}_metal", "neutral_gray", roughness=0.6, metallic=0.2)
    mic = sk.material(f"{model_id}_mic", "body_dark", roughness=0.7)
    p0, p1, p2, center = mic_points(lower_length, upper_length)
    b = sk.MeshBuilder()
    # Grampo: placa de cima no tampo, placa atrás da borda e mordente embaixo (até 0,024 m da borda).
    clamp = [(-0.05, 0.0), (0.0, 0.0), (0.0, -0.040), (-0.024, -0.040), (-0.024, -0.048), (0.008, -0.048), (0.008, 0.010), (-0.05, 0.010)]
    b.prism(clamp, 0.05, (0.0, 0.0, 0.0), paint, axis="x", bevel=0.0015)
    b.cylinder(0.008, 0.003, (0.0, -0.012, -DESK_THICKNESS - 0.0015), metal, segments=12)
    tube(b, (0.0, -0.012, -0.033), (0.0, -0.012, -0.054), 0.004, metal, 8)
    b.cylinder(0.010, 0.008, (0.0, -0.012, -0.058), metal, segments=12)
    # Pé giratório e poste até o pivô.
    b.cylinder(0.016, 0.008, (0.0, p0.y, 0.014), metal, segments=16, drop=("-z",))
    tube(b, (0.0, p0.y, 0.018), p0, 0.010, paint, 12)
    # Segmentos: duas hastes lado a lado e uma mola por baixo; articulações nos pivôs.
    for start, end in ((p0, p1), (p1, p2)):
        along = (end - start).normalized()
        below = Vector((0.0, -along.z, along.y)) * -1.0  # perpendicular no plano do braço, para baixo
        if below.z > 0.0:
            below = -below
        for x in (-0.008, 0.008):
            tube(b, start + Vector((x, 0.0, 0.0)), end + Vector((x, 0.0, 0.0)), 0.005, paint, 8)
        tube(b, start.lerp(end, 0.2) + below * 0.016, start.lerp(end, 0.75) + below * 0.016, 0.0035, metal, 6)
        tube(b, start.lerp(end, 0.2) + below * 0.003, start.lerp(end, 0.2) + below * 0.0175, 0.002, metal, 4)
        tube(b, start.lerp(end, 0.75) + below * 0.003, start.lerp(end, 0.75) + below * 0.0175, 0.002, metal, 4)
    for pivot in (p0, p1, p2):
        b.cylinder(0.014, 0.03, pivot, metal, segments=16, axis="x")
    # Garfo e microfone.
    yoke_top = p2.z - 0.03
    tube(b, p2, (0.0, p2.y, yoke_top), 0.005, metal, 8)
    b.box((0.072, 0.008, 0.006), (0.0, p2.y, yoke_top), paint, bevel=0.001)
    for side in (-1.0, 1.0):
        b.box((0.006, 0.008, 0.036), (side * 0.033, p2.y, yoke_top - 0.018), paint, bevel=0.001)
        b.cylinder(0.006, 0.010, (side * 0.027, center.y, center.z), metal, segments=8, axis="x")
    with b.transformed(Matrix.Translation(center) @ Matrix.Rotation(math.radians(-MIC_TILT), 4, "X") @ FRONT):
        b.lathe(MIC_BODY, (0.0, 0.0, 0.0), mic, segments=20)
        b.lathe(MIC_GRILLE, (0.0, 0.0, 0.0), metal, segments=20)
    objects = check_budget(model_id, kind, [b.to_object(f"{model_id}_body", scene)])
    front = center + Vector((0.0, -math.cos(math.radians(MIC_TILT)), math.sin(math.radians(MIC_TILT)))) * 0.071
    print(
        f"INFO mic_arm (site): cotovelo {blender_to_site(p1)}, ponta do braço {blender_to_site(p2)}, "
        f"centro do microfone {blender_to_site(center)}, frente do microfone {blender_to_site(front)}"
    )
    return objects


# ---------------------------------------------------------------------------
# Webcam. Origem no ponto de apoio da monitor_light_bar (centro da borda de cima do monitor, no
# meio da espessura, face de cima); o grampo é o da barra (light_fixtures.clamp_profile).
# ---------------------------------------------------------------------------
WEBCAM_WIDTH = 0.085
WEBCAM_RADIUS = 0.0145
WEBCAM_CLAMP = 0.04  # largura do grampo em x
WEBCAM_HINGE = 0.004  # da sela ao corpo
WEBCAM_Y = -0.004  # centro do corpo (Blender): um pouco à frente do meio da borda
WEBCAM_STEPS = 4  # passos de cada quarto de círculo das pontas da cápsula


def check_webcam(width: float, grip: float) -> None:
    sk.finite_positive(width=width, grip=grip)
    if not 0.06 <= width <= 0.12:
        raise ValueError("width fora de 0,06 a 0,12 m")
    if not 0.012 <= grip <= 0.032:
        raise ValueError("grip (abertura do grampo) fora de 0,012 a 0,032 m")


def build_webcam(scene, model_id="webcam", color=DEFAULT_COLORS["webcam"], kind="webcam", width=WEBCAM_WIDTH, grip=lf.GRIP):
    """Corpo em cápsula ao longo de X sobre uma dobradiça, lente na frente (aro, vidro escuro e
    um reflexo), luz de aviso e o grampo em C da barra de luz."""
    check_webcam(width, grip)
    paint = sk.paint_main(color, roughness=0.6, metallic=0.1)
    trim = sk.material(f"{model_id}_trim", "neutral_gray", roughness=0.6, metallic=0.2)
    lens = sk.material(f"{model_id}_lens", "screen_off", roughness=0.6)
    glint = sk.material(f"{model_id}_glint", "accent", roughness=0.6)
    r = WEBCAM_RADIUS
    half = width / 2.0 - r
    z = lf.SADDLE_T + WEBCAM_HINGE + r
    quarter = [math.pi / 2.0 * k / WEBCAM_STEPS for k in range(WEBCAM_STEPS + 1)]
    profile = [(r * math.sin(a), -half - r * math.cos(a)) for a in quarter]
    profile += [(r * math.cos(a), half + r * math.sin(a)) for a in quarter]
    b = sk.MeshBuilder()
    with b.transformed(Matrix.Translation((0.0, WEBCAM_Y, z)) @ ALONG_X):
        b.lathe(profile, (0.0, 0.0, 0.0), paint, segments=20)
    face = WEBCAM_Y - r
    b.cylinder(0.0075, 0.008, (0.0, face - 0.0005, z), trim, segments=20, axis="y", drop=("+y",))
    b.disc(0.0055, (0.0, face - 0.0046, z), lens, segments=20, facing="-y")
    b.disc(0.0011, (0.0024, face - 0.0047, z + 0.0024), glint, segments=6, facing="-y")
    b.disc(0.0012, (0.016, face + 0.0012, z + 0.002), glint, segments=6, facing="-y")
    b.cylinder(0.0035, 0.024, (0.0, 0.0, lf.SADDLE_T + 0.0025), trim, segments=8, axis="x")
    b.prism(lf.clamp_profile(grip), WEBCAM_CLAMP, (0.0, 0.0, 0.0), paint, axis="x", bevel=lf.CLAMP_BEVEL)
    return check_budget(model_id, kind, [b.to_object(f"{model_id}_body", scene)])


# ---------------------------------------------------------------------------
# Suporte de headset (headset_stand). O apoio curvo segue a almofada do arco do headset_basic.
# ---------------------------------------------------------------------------
STAND_HEIGHT = 0.27  # do tampo ao topo do apoio (onde a almofada do headset encosta)
STAND_BASE = 0.06  # raio da base
STAND_REST_SPAN = (50.0, 130.0)  # trecho do apoio, graus a partir de +X (90 = topo)
STAND_REST_T = 0.012  # espessura radial do apoio
STAND_REST_W = 0.044  # largura do apoio em Y (a almofada tem 0,024, o arco 0,03)


def headset_fit() -> tuple[float, float, float]:
    """Do headset_basic publicado: (altura do arco acima da origem, raio de dentro da almofada,
    altura do ponto de apoio acima da origem). A almofada fica a altura - 0,017 da origem em
    qualquer largura (a escala x do site não muda a altura)."""
    cushion_face = hs.DEFAULT_WIDTH / 2.0 - hs.CUP_DEPTH
    band_radius = cushion_face + (hs.CUP_DEPTH + hs.SHELL_PROFILE[0][1]) / 2.0
    band_center = hs.DEFAULT_HEIGHT - band_radius - hs.BAND_THICKNESS / 2.0
    pad_inner = band_radius - hs.BAND_THICKNESS / 2.0 - hs.PAD_THICKNESS
    return band_center, pad_inner, band_center + pad_inner


def check_stand(height: float) -> None:
    sk.finite_positive(height=height)
    if not 0.24 <= height <= 0.32:
        raise ValueError("height fora de 0,24 a 0,32 m (o headset precisa ficar acima da base)")


def build_stand(scene, model_id="headset_stand", color=DEFAULT_COLORS["headset_stand"], kind="headset_stand", height=STAND_HEIGHT):
    """Base redonda, haste, colar e apoio curvo no raio da almofada do headset_basic; o
    socket_headset fica onde vai a origem do headset (sem giro)."""
    check_stand(height)
    paint = sk.paint_main(color, roughness=0.6, metallic=0.1)
    pad = sk.material(f"{model_id}_pad", "neutral_gray", roughness=0.9)
    band_center, pad_inner, rest = headset_fit()
    origin_z = height - rest  # origem do headset acima do tampo
    arc_z = origin_z + band_center
    r_out, r_in = pad_inner, pad_inner - STAND_REST_T
    half, bevel = STAND_REST_W / 2.0, 0.002
    section = [
        (r_in + bevel, -half),
        (r_out - bevel, -half),
        (r_out, -half + bevel),
        (r_out, half - bevel),
        (r_out - bevel, half),
        (r_in + bevel, half),
        (r_in, half - bevel),
        (r_in, -half + bevel),
    ]
    b = sk.MeshBuilder()
    b.lathe(
        [(STAND_BASE, 0.0), (STAND_BASE, 0.007), (STAND_BASE - 0.004, 0.012), (0.014, 0.013), (0.008, 0.013)],
        (0.0, 0.0, 0.0),
        paint,
        segments=24,
    )
    b.cylinder(0.015, 0.006, (0.0, 0.0, 0.016), pad, segments=16, drop=("-z",))
    tube(b, (0.0, 0.0, 0.018), (0.0, 0.0, arc_z + r_in + 0.004), 0.009, paint, 12)
    b.cylinder(0.012, 0.012, (0.0, 0.0, arc_z + r_in - 0.004), paint, segments=12, drop=("+z",))
    start, end = STAND_REST_SPAN
    with b.transformed(Matrix.Translation((0.0, 0.0, arc_z)) @ Matrix.Rotation(math.pi / 2.0, 4, "X") @ Matrix.Rotation(math.radians(start), 4, "Z")):
        b.lathe(section, (0.0, 0.0, 0.0), paint, segments=12, angle=end - start, closed=True)
    # Faixa macia no topo do apoio (onde a almofada encosta), 0,5 mm acima.
    soft = [(r_out - 0.0005, -0.014), (r_out + 0.0015, -0.014), (r_out + 0.0015, 0.014), (r_out - 0.0005, 0.014)]
    with b.transformed(Matrix.Translation((0.0, 0.0, arc_z)) @ Matrix.Rotation(math.pi / 2.0, 4, "X") @ Matrix.Rotation(math.radians(start + 8.0), 4, "Z")):
        b.lathe(soft, (0.0, 0.0, 0.0), pad, segments=10, angle=end - start - 16.0, closed=True)
    objects = [b.to_object(f"{model_id}_body", scene)]
    socket = (0.0, round(origin_z + 0.0015, 4), 0.0)
    objects.append(sk.socket("socket_headset", socket, scene, size=0.03))
    print(f"INFO headset_stand (site): socket_headset {socket}; topo do apoio em y = {height + 0.0015:.4f}")
    return check_budget(model_id, kind, objects)


# ---------------------------------------------------------------------------
# Controle (gamepad), deitado com as pegadas para quem senta (+Z do site).
# ---------------------------------------------------------------------------
PAD_HALF = (  # contorno (x, y) da metade direita, do meio de trás ao meio da frente
    (0.0, 0.040),
    (0.040, 0.042),
    (0.058, 0.040),
    (0.068, 0.034),
    (0.074, 0.024),
    (0.077, 0.010),
    (0.078, -0.008),
    (0.076, -0.028),
    (0.071, -0.045),
    (0.063, -0.058),
    (0.052, -0.063),
    (0.041, -0.060),
    (0.033, -0.050),
    (0.026, -0.036),
    (0.016, -0.028),
    (0.0, -0.026),
)
PAD_SHIFT = 0.0105  # centraliza a caixa em y
PAD_THICKNESS = 0.026


def check_pad(scale: float) -> None:
    sk.finite_positive(scale=scale)
    if not 0.8 <= scale <= 1.25:
        raise ValueError("scale fora de 0,8 a 1,25")


def build_pad(scene, model_id="gamepad", color=DEFAULT_COLORS["gamepad"], kind="gamepad", scale=1.0):
    """Corpo com pegadas (contorno extrudado, chanfro), cruz direcional, quatro botões,
    dois direcionais analógicos, botões do meio e gatilhos de ombro."""
    check_pad(scale)
    paint = sk.paint_main(color, roughness=0.6, metallic=0.1)
    button = sk.material(f"{model_id}_button", "neutral_gray", roughness=0.6, metallic=0.1)
    accent = sk.material(f"{model_id}_accent", "accent", roughness=0.6)
    stick = sk.material(f"{model_id}_stick", "screen_off", roughness=0.8)
    outline = [(x, y + PAD_SHIFT) for x, y in PAD_HALF]
    outline += [(-x, y + PAD_SHIFT) for x, y in reversed(PAD_HALF[1:-1])]
    top = PAD_THICKNESS
    b = sk.MeshBuilder()
    with b.transformed(Matrix.Scale(scale, 4)):
        b.prism(outline, top, (0.0, 0.0, top / 2.0), paint, axis="z", bevel=0.003, drop=("-z",))
        cross = [(-0.011, 0.0035), (-0.0035, 0.0035), (-0.0035, 0.011), (0.0035, 0.011), (0.0035, 0.0035), (0.011, 0.0035), (0.011, -0.0035), (0.0035, -0.0035), (0.0035, -0.011), (-0.0035, -0.011), (-0.0035, -0.0035), (-0.011, -0.0035)]
        b.prism([(x - 0.045, y + 0.012 + PAD_SHIFT) for x, y in cross], 0.004, (0.0, 0.0, top + 0.0015), button, axis="z", drop=("-z",))
        for dx, dy in ((0.011, 0.0), (-0.011, 0.0), (0.0, 0.011), (0.0, -0.011)):
            b.cylinder(0.0048, 0.004, (0.045 + dx, 0.012 + dy + PAD_SHIFT, top + 0.0015), accent, segments=12, drop=("-z",))
        for side in (-1.0, 1.0):
            at = (side * 0.022, -0.016 + PAD_SHIFT)
            b.ring(0.0068, 0.0115, 0.002, (*at, top + 0.0005), stick, segments=16, drop=("-z",))
            b.cylinder(0.0065, 0.008, (*at, top + 0.004), stick, segments=12, drop=("-z",))
            b.lathe([(0.0, 0.0), (0.0105, 0.0), (0.0105, 0.004), (0.009, 0.0055), (0.0, 0.0042)], (*at, top + 0.007), stick, segments=16)
            b.box((0.008, 0.004, 0.0024), (side * 0.016, 0.022 + PAD_SHIFT, top + 0.0007), button, bevel=0.0008, drop=("-z",))
            b.box((0.032, 0.012, 0.011), (side * 0.049, 0.046 + PAD_SHIFT, top - 0.0075), button, bevel=0.002)
        b.cylinder(0.0045, 0.002, (0.0, 0.006 + PAD_SHIFT, top + 0.0005), accent, segments=12, drop=("-z",))
    return check_budget(model_id, kind, [b.to_object(f"{model_id}_body", scene)])


# ---------------------------------------------------------------------------
# Figura (figure): robozinho de vinil sobre uma base redonda. Medidas da figura de 0,15 m.
# ---------------------------------------------------------------------------
FIGURE_HEIGHT = 0.15


def check_figure(height: float) -> None:
    sk.finite_positive(height=height)
    if not 0.08 <= height <= 0.25:
        raise ValueError("height fora de 0,08 a 0,25 m")


def build_figure(scene, model_id="figure", color=DEFAULT_COLORS["figure"], kind="figure", height=FIGURE_HEIGHT):
    """Base de exposição, pés, pernas, tronco com luz no peito, braços, pescoço, cabeça com
    visor escuro e olhos em emissive_accent, orelhas e antena."""
    check_figure(height)
    paint = sk.paint_main(color, roughness=0.6, metallic=0.0)
    trim = sk.material(f"{model_id}_trim", "body_dark", roughness=0.7)
    stand = sk.material(f"{model_id}_stand", "neutral_gray", roughness=0.7, metallic=0.1)
    detail = sk.material(f"{model_id}_detail", "accent", roughness=0.6)
    eyes = sk.emissive("emissive_accent")
    b = sk.MeshBuilder()
    with b.transformed(Matrix.Scale(height / FIGURE_HEIGHT, 4)):
        b.lathe([(0.036, 0.0), (0.036, 0.006), (0.033, 0.008), (0.0, 0.008)], (0.0, 0.0, 0.0), stand, segments=20)
        for side in (-1.0, 1.0):
            b.box((0.022, 0.03, 0.012), (side * 0.0135, -0.003, 0.014), paint, bevel=0.003, drop=("-z",))
            tube(b, (side * 0.012, 0.0, 0.019), (side * 0.012, 0.0, 0.042), 0.0058, trim, 8)
            ball(b, (side * 0.030, 0.0, 0.075), 0.0075, trim, segments=8, steps=4)
            hand = Vector((side * 0.037, -0.006, 0.050))
            tube(b, (side * 0.030, 0.0, 0.075), hand, 0.0055, paint, 8)
            ball(b, hand, 0.0075, trim, segments=8, steps=4)
            b.cylinder(0.008, 0.006, (side * 0.0335, 0.0, 0.113), trim, segments=10, axis="x")
            b.disc(0.0055, (side * 0.012, -0.0279, 0.1145), eyes, segments=12, facing="-y")
        b.box((0.05, 0.038, 0.042), (0.0, 0.0, 0.061), paint, bevel=0.006)
        b.box((0.024, 0.003, 0.016), (0.0, -0.019, 0.064), trim, bevel=0.0008, drop=("+y",))
        b.disc(0.0035, (0.0, -0.0207, 0.064), detail, segments=10, facing="-y")
        tube(b, (0.0, 0.0, 0.080), (0.0, 0.0, 0.092), 0.007, trim, 10)
        b.box((0.064, 0.05, 0.046), (0.0, 0.0, 0.113), paint, bevel=0.009)
        b.box((0.050, 0.004, 0.020), (0.0, -0.0255, 0.1145), trim, bevel=0.002, drop=("+y",))
        tube(b, (0.0, 0.0, 0.134), (0.0, 0.0, 0.143), 0.0018, trim, 6)
        ball(b, (0.0, 0.0, 0.146), 0.004, detail, segments=8, steps=4)
    return check_budget(model_id, kind, [b.to_object(f"{model_id}_body", scene)])


# ---------------------------------------------------------------------------
# Plantas
# ---------------------------------------------------------------------------
HANG_POT = ((0.0, 0.0), (0.042, 0.0), (0.05, 0.07), (0.054, 0.072), (0.054, 0.085), (0.049, 0.085), (0.048, 0.076))
HANG_SOIL = 0.076
HANG_DROP = 0.36  # o ramo mais longo desce isso abaixo da base (da face de cima da prateleira)
HANG_EDGE = 0.10  # borda da frente da prateleira à frente da origem (socket_item_* da wall_shelf)
HANG_CLEAR = 0.006  # folga dos ramos à borda da frente e ao tampo da prateleira
HANG_WALL = 0.10  # parede atrás da origem, no socket_item
# Ramos: (x sobre a borda, deriva em x até a ponta, fração do --drop). Caem pela frente, um pouco
# para a direita (+X).
HANG_VINES = ((0.035, 0.045, 1.0), (0.010, 0.025, 0.78), (-0.025, 0.006, 0.5), (0.058, 0.035, 0.64), (-0.045, -0.012, 0.3))
HANG_TOP_LEAVES = 7
HANG_STEP = 0.024  # passo das hastes
HANG_LEAF_STEP = 0.026  # passo das folhas ao longo de cada ramo
HANG_LEAF = (0.032, 0.014)  # comprimento e meia largura das folhas dos ramos (afinam até a ponta)


def check_hanging(drop: float) -> None:
    sk.finite_positive(drop=drop)
    if not 0.15 <= drop <= 0.50:
        raise ValueError("drop fora de 0,15 a 0,50 m")


def hanging_violations(b: sk.MeshBuilder, first_vert: int) -> list[str]:
    """Confere a folhagem (vértices desde first_vert) contra a prateleira, a parede e a borda do
    vaso, com o vaso no socket_item (borda da frente HANG_EDGE à frente da origem)."""
    b.bm.verts.ensure_lookup_table()
    problems = []
    for index in range(first_vert, len(b.bm.verts)):
        p = b.bm.verts[index].co
        if p.z < HANG_CLEAR and p.y > -(HANG_EDGE + HANG_CLEAR):
            problems.append(f"folha ou ramo atrás da borda da frente abaixo do topo: {tuple(round(c, 4) for c in p)}")
        if p.y > HANG_WALL - 0.01:
            problems.append(f"folha encostando na parede: {tuple(round(c, 4) for c in p)}")
        radius = Vector((p.x, p.y)).length
        if 0.044 <= radius <= 0.058 and p.z < 0.087:
            problems.append(f"ramo atravessando a borda do vaso: {tuple(round(c, 4) for c in p)}")
    return problems[:5]


def build_hanging(scene, model_id="plant_hanging", color=DEFAULT_COLORS["plant_hanging"], kind="plant_hanging", drop=HANG_DROP, leaf_color="leaf_green"):
    """Vaso (paint_main), terra, uma roseta de folhas e cinco ramos que passam sobre a borda do
    vaso, atravessam o tampo da prateleira por cima, viram a borda da frente e caem."""
    check_hanging(drop)
    paint = sk.paint_main(color, roughness=0.7, metallic=0.0)
    soil = sk.material(f"{model_id}_soil", "soil", roughness=0.9)
    green = sk.material(f"{model_id}_leaf", leaf_color, roughness=0.7)
    rng = random.Random(7)
    b = sk.MeshBuilder()
    b.lathe(HANG_POT, (0.0, 0.0, 0.0), paint, segments=16)
    b.disc(HANG_POT[-1][0], (0.0, 0.0, HANG_SOIL), soil, segments=16, facing="+z")
    first = len(b.bm.verts)
    for k in range(HANG_TOP_LEAVES):
        yaw = math.radians(k * 137.508 + 15.0)
        pitch = math.radians(32.0 + 22.0 * ((k * 3) % 5) / 4.0)
        d = Vector((math.cos(yaw) * math.cos(pitch), math.sin(yaw) * math.cos(pitch), math.sin(pitch)))
        base = Vector((0.008 * math.cos(yaw), 0.008 * math.sin(yaw), HANG_SOIL + 0.002))
        normal = Vector((-math.cos(yaw) * math.sin(pitch), -math.sin(yaw) * math.sin(pitch), math.cos(pitch)))
        leaf(b, base, d, normal, 0.042 - 0.002 * (k % 3), 0.021, green, stations=(0.3, 0.66))
    edge = -(HANG_EDGE + HANG_CLEAR + 0.004)
    for x0, drift, share in HANG_VINES:
        length = drop * share
        points = [
            (0.45 * x0, -0.012, HANG_SOIL - 0.002),
            (0.7 * x0, -0.035, 0.098),
            (0.9 * x0, -0.064, 0.094),
            (x0, -0.092, 0.05),
            (x0, edge + 0.001, 0.012),
            (x0, edge - 0.002, -0.03),
        ]
        steps = max(2, math.ceil((length - 0.03) / 0.07))
        for s in range(1, steps + 1):
            t = s / steps
            points.append((x0 + drift * t + 0.006 * math.sin(3.0 * t + x0 * 40.0), edge - 0.002 - 0.018 * t, -0.03 - (length - 0.03) * t))
        path = spline(points, HANG_STEP)
        stem(b, path, 0.0022, green, sides=3)
        lengths = [0.0]
        for a, c in zip(path, path[1:], strict=False):
            lengths.append(lengths[-1] + (c - a).length)
        target, side = HANG_LEAF_STEP * 0.5, 1.0
        for index, p in enumerate(path[1:-1], start=1):
            if lengths[index] < target:
                continue
            target += HANG_LEAF_STEP
            if p.z > -0.02:  # só no trecho que cai, à frente da prateleira
                continue
            t = (path[index + 1] - path[index - 1]).normalized()
            fade = 1.0 - 0.45 * lengths[index] / lengths[-1]
            yaw = math.radians(rng.uniform(-20.0, 20.0))
            out = Vector((side * math.cos(yaw), -0.35 + 0.2 * math.sin(yaw), -0.35))
            length, half_width = HANG_LEAF
            leaf(b, p, out + t * 0.2, (0.0, -1.0, 0.15), length * fade * rng.uniform(0.9, 1.1), half_width * fade, green, stations=(0.3, 0.66))
            side = -side
    problems = hanging_violations(b, first)
    if problems:
        raise ValueError("planta pendente fora do contrato da prateleira: " + "; ".join(problems))
    b.bm.verts.ensure_lookup_table()
    low = min(b.bm.verts[i].co.z for i in range(first, len(b.bm.verts)))
    xs = [b.bm.verts[i].co.x for i in range(first, len(b.bm.verts)) if b.bm.verts[i].co.z < 0.0]
    front = min(b.bm.verts[i].co.y for i in range(first, len(b.bm.verts)) if b.bm.verts[i].co.z < 0.0)
    near = max(b.bm.verts[i].co.y for i in range(first, len(b.bm.verts)) if b.bm.verts[i].co.z < 0.0)
    print(
        f"INFO plant_hanging (site): ramos até y = {low:.4f}; abaixo do tampo, x de {min(xs):.4f} a {max(xs):.4f}, "
        f"z de {-near:.4f} a {-front:.4f}"
    )
    return check_budget(model_id, kind, [b.to_object(f"{model_id}_body", scene)])


SHELF_PLANT_HEIGHT = 0.13
SHELF_POT = ((0.0, 0.0), (0.030, 0.0), (0.036, 0.05), (0.039, 0.052), (0.039, 0.060), (0.035, 0.060), (0.034, 0.054))
SHELF_SOIL = 0.054
CACTUS = ((0.019, 0.050), (0.022, 0.066), (0.022, 0.094), (0.020, 0.108), (0.015, 0.118), (0.008, 0.124), (0.0, 0.126))


def check_shelf_plant(height: float) -> None:
    sk.finite_positive(height=height)
    if not 0.08 <= height <= 0.20:
        raise ValueError("height fora de 0,08 a 0,20 m")


def build_shelf_plant(scene, model_id="plant_shelf", color=DEFAULT_COLORS["plant_shelf"], kind="plant_shelf", height=SHELF_PLANT_HEIGHT, leaf_color="leaf_green"):
    """Vaso pequeno (paint_main), terra, cacto de gomos com um filhote ao lado e uma flor no topo."""
    check_shelf_plant(height)
    paint = sk.paint_main(color, roughness=0.7, metallic=0.0)
    soil = sk.material(f"{model_id}_soil", "soil", roughness=0.9)
    green = sk.material(f"{model_id}_leaf", leaf_color, roughness=0.7)
    flower = sk.material(f"{model_id}_flower", "paper", roughness=0.7)
    b = sk.MeshBuilder()
    with b.transformed(Matrix.Scale(height / SHELF_PLANT_HEIGHT, 4)):
        b.lathe(SHELF_POT, (0.0, 0.0, 0.0), paint, segments=16)
        b.disc(SHELF_POT[-1][0], (0.0, 0.0, SHELF_SOIL), soil, segments=16, facing="+z")
        ribbed_column(b, CACTUS, 9, 0.14, green, Matrix.Translation((-0.004, 0.003, 0.0)))
        pup = Matrix.Translation((0.021, -0.008, 0.030)) @ Matrix.Rotation(math.radians(16.0), 4, "Y") @ Matrix.Scale(0.5, 4)
        ribbed_column(b, CACTUS, 7, 0.14, green, pup)
        b.lathe(
            [(0.0, 0.0), (0.006, 0.0015), (0.0085, 0.004), (0.006, 0.0055), (0.0, 0.004)],
            (-0.004, 0.003, CACTUS[-1][1] - 0.0015),
            flower,
            segments=10,
        )
    return check_budget(model_id, kind, [b.to_object(f"{model_id}_body", scene)])


# ---------------------------------------------------------------------------
# Prévias em contexto
# ---------------------------------------------------------------------------
PREVIEW_SLAB = "accessories_preview_slab"
PREVIEW_WALL = "accessories_preview_wall"


@contextlib.contextmanager
def helpers(scene: bpy.types.Scene, *boxes: tuple[str, str, Sequence[float], Sequence[float]]) -> Iterator[list[bpy.types.Object]]:
    """Caixas só da prévia (nome, cor, tamanho, centro no Blender), apagadas na saída."""
    objects = []
    for name, color_value, size, center in boxes:
        builder = sk.MeshBuilder()
        builder.box(size, center, sk.material(name, color_value, roughness=0.8))
        objects.append(builder.to_object(name, scene))
    try:
        yield objects
    finally:
        for obj in objects:
            bpy.data.objects.remove(obj, do_unlink=True)


def place(objects: Sequence[bpy.types.Object], matrix: Matrix) -> None:
    """Leva os objetos de nível de cima por matrix (só nas prévias)."""
    for obj in objects:
        if obj.parent is None:
            obj.matrix_world = matrix @ obj.matrix_world
    for layer in {scene.view_layers[0] for obj in objects for scene in obj.users_scene}:
        layer.update()


def glb(model_id: str) -> str:
    path = os.path.join(sk.MODELS_DIR, f"{model_id}.glb")
    if not os.path.exists(path):
        raise RuntimeError(f"prévia: falta {path}")
    return path


def site(x: float, y: float, z: float, yaw: float = 0.0, mirror: bool = False) -> Matrix:
    """Pose no sistema do site (posição e giro em graus em volta do Y do site)."""
    matrix = Matrix.Translation(sk.site_to_blender((x, y, z))) @ Matrix.Rotation(math.radians(yaw), 4, "Z")
    return matrix @ Matrix.Scale(-1.0, 4, (1.0, 0.0, 0.0)) if mirror else matrix


def shot(name: str, objects, scene, **options):
    return sk.take_pixels(sk.render_preview(name, [o for o in objects if o.type == "MESH"], scene, **options))


def context_previews(kind: str, model_id: str, scene: bpy.types.Scene) -> None:
    """Troca a prévia de alguns tipos por um mosaico em contexto."""
    model = [o for o in scene.objects if o.get(sk.TAG)]
    images = [shot(f"{model_id}_0", model, scene)]
    if kind == "headset_stand":
        socket = next(o for o in model if o.name.startswith("socket_headset"))
        with arm.imported_glb(glb("headset_basic"), scene) as headset:
            place(headset, Matrix.Translation(socket.matrix_world.translation))
            images.append(shot(f"{model_id}_1", [*model, *headset], scene))
            images.append(shot(f"{model_id}_2", [*model, *headset], scene, view=(1.6, 0.4, 0.5)))
    elif kind == "webcam":
        with arm.imported_glb(glb("monitor_27_flat"), scene) as monitor:
            place(monitor, Matrix.Translation(-sk.site_to_blender((0.0, 0.4657, 0.007))))
            images.append(shot(f"{model_id}_1", [*model, *monitor], scene, camera_at=((0.16, 0.06, 0.24), (0.0, -0.005, 0.0), 30.0)))
            images.append(shot(f"{model_id}_2", [*model, *monitor], scene, camera_at=((0.16, 0.05, -0.24), (0.0, -0.012, 0.0), 30.0)))
    elif kind == "mic_arm":
        with helpers(scene, (PREVIEW_SLAB, "body_light", (0.5, 0.6, DESK_THICKNESS), (0.0, -0.30, -DESK_THICKNESS / 2.0))) as slab:
            images.append(shot(f"{model_id}_1", [*model, *slab], scene, view=(1.5, -0.9, 0.7)))
            images.append(shot(f"{model_id}_2", [*model, *slab], scene, view=(1.2, 1.0, 0.25)))
    elif kind == "plant_hanging":
        with (
            arm.imported_glb(glb("wall_shelf"), scene) as shelf,
            helpers(scene, (PREVIEW_WALL, "wall", (1.0, 0.02, 0.8), (0.0, HANG_WALL + 0.01, -0.2))) as wall,
        ):
            place(shelf, Matrix.Translation((-0.30, HANG_WALL, -0.025)))
            images.append(shot(f"{model_id}_1", [*model, *shelf, *wall], scene, view=(0.9, -1.5, 0.35)))
            images.append(shot(f"{model_id}_2", [*model, *shelf, *wall], scene, view=(1.6, -0.5, 0.2)))
    if len(images) > 1:
        sk.save_mosaic(images, model_id, columns=len(images))
    else:
        sk.save_mosaic(images, model_id, columns=1)


# ---------------------------------------------------------------------------
# Folha de contato e contexto (--sheets)
# ---------------------------------------------------------------------------
SHEET_NAME = "accessories_sheet"
CONTEXT_NAME = "accessories_context"
SHEET_TOP = 0.40  # tampo da folha de contato


def sheets() -> None:
    """accessories_sheet.png: todos na mesma escala sobre um tampo, ao lado de um monitor de 27"
    com a webcam e de um teclado; accessories_context.png: numa mesa com prateleira, de dia e de
    noite. Só lê os GLBs publicados."""
    sk.check_preview_names()
    scene = sk.build_scene()
    top = SHEET_TOP
    sheet = (
        ("mic_arm", (-0.90, top, -0.30), 20.0, False),
        ("clock_retro", (-0.74, top, 0.05), 0.0, False),
        ("lamp_small", (-0.58, top, 0.0), 0.0, False),
        ("speaker", (-0.40, top, -0.12), 0.0, False),
        ("monitor_27_flat", (0.0, top, -0.12), 0.0, False),
        ("webcam", (0.0, top + 0.4657, -0.12 + 0.007), 0.0, False),
        ("keyboard_full", (-0.02, top, 0.14), 0.0, False),
        ("speaker", (0.40, top, -0.12), 0.0, True),
        ("headset_stand", (0.58, top, -0.02), 0.0, False),
        ("gamepad", (0.80, top, 0.10), -10.0, False),
        ("figure", (0.94, top, -0.06), 0.0, False),
        ("plant_shelf", (1.06, top, -0.06), 0.0, False),
        ("plant_hanging", (1.20, top, 0.20), 0.0, False),
    )
    with contextlib.ExitStack() as stack:
        framed = []
        for model_id, (x, y, z), yaw, mirror in sheet:
            objects = stack.enter_context(arm.imported_glb(glb(model_id), scene))
            place(objects, site(x, y, z, yaw, mirror))
            framed += objects
            if model_id == "headset_stand":
                socket = next(o for o in objects if o.name.startswith("socket_headset"))
                headset = stack.enter_context(arm.imported_glb(glb("headset_basic"), scene))
                place(headset, Matrix.Translation(socket.matrix_world.translation))
                framed += headset
        slab = stack.enter_context(
            helpers(scene, (PREVIEW_SLAB, "body_light", (2.30, 0.60, DESK_THICKNESS), (0.15, 0.0, top - DESK_THICKNESS / 2.0)))
        )
        framed += slab
        images = [shot(SHEET_NAME, framed, scene, resolution=(1800, 700), view=(0.12, -1.5, 0.5))]
    sk.save_mosaic(images, SHEET_NAME, columns=1)

    shelf_y = 1.52
    item_y, item_z = shelf_y + 0.025, -0.32 + 0.10
    desk = (
        ("desk_120", (0.0, 0.0, 0.0), 0.0, False),
        ("monitor_27_flat", (0.0, 0.75, -0.12), 0.0, False),
        ("webcam", (0.0, 0.75 + 0.4657, -0.12 + 0.007), 0.0, False),
        ("keyboard_full", (-0.08, 0.75, 0.15), 0.0, False),
        ("speaker", (-0.40, 0.75, -0.14), 0.0, False),
        ("speaker", (0.40, 0.75, -0.14), 0.0, True),
        ("mic_arm", (-0.53, 0.75, -0.30), 15.0, False),
        ("lamp_small", (-0.47, 0.75, 0.12), 0.0, False),
        ("headset_stand", (0.50, 0.75, 0.06), -15.0, False),
        ("gamepad", (0.26, 0.75, 0.19), -12.0, False),
        ("wall_shelf", (0.0, shelf_y, -0.32), 0.0, False),
        ("plant_shelf", (-0.30, item_y, item_z), 0.0, False),
        ("figure", (-0.10, item_y, item_z), -10.0, False),
        ("clock_retro", (0.10, item_y, item_z), 0.0, False),
        ("plant_hanging", (0.30, item_y, item_z), 0.0, False),
    )
    camera = ((1.05, 1.45, 1.6), (-0.02, 1.05, -0.12), 42.0)
    with contextlib.ExitStack() as stack:
        framed = []
        for model_id, (x, y, z), yaw, mirror in desk:
            objects = stack.enter_context(arm.imported_glb(glb(model_id), scene))
            place(objects, site(x, y, z, yaw, mirror))
            framed += objects
            if model_id == "headset_stand":
                socket = next(o for o in objects if o.name.startswith("socket_headset"))
                headset = stack.enter_context(arm.imported_glb(glb("headset_basic"), scene))
                place(headset, socket.matrix_world.normalized())
                framed += headset
        framed += stack.enter_context(helpers(scene, (PREVIEW_WALL, "wall", (3.0, 0.02, 2.4), (0.0, 0.33, 1.2))))
        images = [
            shot(f"{CONTEXT_NAME}_0", framed, scene, camera_at=camera),
            shot(f"{CONTEXT_NAME}_1", framed, scene, camera_at=camera, night=True),
        ]
    sk.save_mosaic(images, CONTEXT_NAME, columns=2)


# ---------------------------------------------------------------------------
# Parâmetros e execução
# ---------------------------------------------------------------------------

BUILDERS = {
    "clock_retro": (check_clock, build_clock),
    "lamp_small": (check_lamp, build_lamp),
    "speaker": (check_speaker, build_speaker),
    "mic_arm": (check_mic, build_mic),
    "webcam": (check_webcam, build_webcam),
    "headset_stand": (check_stand, build_stand),
    "gamepad": (check_pad, build_pad),
    "figure": (check_figure, build_figure),
    "plant_hanging": (check_hanging, build_hanging),
    "plant_shelf": (check_shelf_plant, build_shelf_plant),
}
# Parâmetros de cada tipo: (opção, padrão, ajuda); a cor das folhas usa sk.color_arg.
PARAMS = {
    "clock_retro": (("--diameter", CLOCK_DIAMETER, "diâmetro do corpo (m); escala tudo"),),
    "lamp_small": (("--height", LAMP_HEIGHT, "altura até o topo da cúpula (m)"), ("--shade-diameter", LAMP_SHADE, "diâmetro da cúpula (m)")),
    "speaker": (
        ("--width", SPEAKER_SIZE[0], "largura (m)"),
        ("--height", SPEAKER_SIZE[1], "altura (m)"),
        ("--depth", SPEAKER_SIZE[2], "fundo (m)"),
    ),
    "mic_arm": (("--lower-length", MIC_LOWER, "segmento de baixo, pivô a pivô (m)"), ("--upper-length", MIC_UPPER, "segmento de cima (m)")),
    "webcam": (("--width", WEBCAM_WIDTH, "largura do corpo (m)"), ("--grip", lf.GRIP, "abertura do grampo (m), como na monitor_light_bar")),
    "headset_stand": (("--height", STAND_HEIGHT, "do tampo ao topo do apoio (m)"),),
    "gamepad": (("--scale", 1.0, "escala do controle (0,8 a 1,25)"),),
    "figure": (("--height", FIGURE_HEIGHT, "altura até a antena (m); escala tudo"),),
    "plant_hanging": (("--drop", HANG_DROP, "quanto o ramo mais longo desce abaixo da base (m)"),),
    "plant_shelf": (("--height", SHELF_PLANT_HEIGHT, "altura até a flor (m); escala tudo"),),
}


def make_parser(kind: str = DEFAULT_KIND) -> sk.ArgumentParser:
    """Parâmetros do acessório de kind (os nomes são os argumentos de build). --kind entra com
    o próprio kind como padrão: escolher o modelo nunca conta como variante."""
    parser = sk.base_parser(
        SPECS[kind],
        "Acessórios da rodada 3b do Setupscape: --kind " + ", ".join(KINDS) + ". Cada tipo é um modelo-base.",
        color=DEFAULT_COLORS[kind],
    )
    parser.prog = "accessories.py"
    parser.add_argument("--kind", choices=KINDS, default=kind, help="o acessório")
    for flag, default, text in PARAMS[kind]:
        parser.add_argument(flag, type=float, default=default, help=text)
    if kind in ("plant_hanging", "plant_shelf"):
        parser.add_argument("--leaf-color", default="leaf_green", type=sk.color_arg, help="nome da paleta ou hex das folhas")
    return parser


def pick_kind(argv: Sequence[str]) -> str:
    """O tipo pedido em --kind; sem ele, o do --id (modelo-base ou variante registrada em
    variants.json), senão o padrão."""
    pre = sk.ArgumentParser(prog="accessories.py", add_help=False)
    pre.add_argument("--kind", choices=KINDS, default=None)
    pre.add_argument("--id", dest="model_id", default=None)
    known, _rest = pre.parse_known_args(list(argv))
    if known.kind is not None:
        return known.kind
    owner = sk.read_variants().get(known.model_id, known.model_id)
    return owner if owner in KINDS else DEFAULT_KIND


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica o acessório de --kind (com prévia, os tipos com contexto trocam a
    prévia por um mosaico). --sheets só grava a folha de contato e a prévia de contexto."""
    args = list(sk.script_args() if argv is None else argv)
    if args == ["--sheets"]:
        sheets()
        return None
    kind = pick_kind(args)
    check, build = BUILDERS[kind]
    result = sk.run(SPECS[kind], make_parser(kind), check, build, args)
    if result is not None and result["preview"] is not None and kind in ("headset_stand", "webcam", "mic_arm", "plant_hanging"):
        context_previews(kind, result["entry"]["id"], bpy.data.scenes[sk.BUILD_SCENE])
    return result


if __name__ == "__main__":
    main()

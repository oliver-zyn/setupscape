"""gpu_2fan: placa de vídeo paramétrica do Setupscape (modelo-base de 2 ventoinhas).

O mesmo desenho gera gpu_3fan (tools/blender/gpu_3fan.py muda só os padrões) e as variantes
de FAMILY: gpu_1fan (compacta, 1 ventoinha, 200 mm) e gpu_blower (estilo antigo, turbina
radial na ponta e carcaça fechada, 267 mm).

Padrão: 300 mm de comprimento em X (medida nominal do STYLE_KIT; o catálogo usa
escala x = comprimento_mm / 300; na gpu_1fan a base é 200 mm e na gpu_blower 267 mm),
0,12 m de altura da placa e espessura de 2 slots (2 x 20,32 mm), 2 ventoinhas. Shroud
(carcaça) em paint_main, que o site recolore; backplate e suporte traseiro em <id>_metal
(cinza neutro); fundo das ventoinhas, miolo das aletas e conectores em <id>_dark; aletas
e placa de circuito em <id>_fins; pás em <id>_blades; faixa de luz fina na borda da frente
em emissive_rgb (acento #3d5afe, que o site acende e pode recolorir).

Detalhes de perto (tarefa 012): pás curvas, aletas do dissipador à mostra nas bordas
(placas finas sobre o miolo escuro), placa de circuito entre as aletas e o backplate,
conector de energia (2 x 8 pinos; 1 na compacta) na borda da frente, perto da ponta, e os
encaixes socket_pcie (borda PCIe) e socket_power (face do conector de energia). A caixa
envolvente, as cores e a posição das ventoinhas e da faixa não mudaram: de longe é a mesma.

Orientação (a de uma GPU instalada num gabinete em pé, só sem o giro em Y):
    comprimento  X do site, do suporte traseiro (x = 0) até a ponta (x = 0,30);
    espessura    Y do site: ventoinhas para baixo (-Y), backplate para cima (+Y);
    altura       Z do site: a borda da frente (+Z no site, -Y no Blender), com a
                 faixa de luz e o conector de energia, é a que fica virada para o vidro.
Origem: na ponta do suporte traseiro, na face de baixo (aro das ventoinhas), no meio
da altura da placa. É o ponto de apoio da placa no gabinete: escalar em x estica a
placa para a frente sem tirar o suporte da parede de trás.

No gabinete (pc_case_mid, socket_gpu): o site põe a origem da GPU no socket_gpu e
gira -90 graus em Y (rotation.y = -Math.PI / 2 no three.js). Assim +X da GPU vira +Z
do site (o comprimento corre da traseira para a frente do gabinete) e +Z da GPU (a
borda da frente) vira -X, para o vidro. As ventoinhas continuam para baixo.

Encaixes (sistema do site, relativos à origem, escala 1):
    socket_pcie   (0, placa de circuito, -altura / 2): a borda PCIe, no plano do suporte.
                  Com a placa-mãe detalhada, a GPU vai para que este ponto (girado) caia no
                  socket_pcie_x16 da placa-mãe; na vertical, no socket_gpu_vertical do
                  gabinete (STYLE_KIT, "Interior do PC").
    socket_power  face do conector de energia, na borda da frente: o cable_pcie começa aqui.

Escala no site: scale_axes ["x"]. As ventoinhas ficam ovais quando a escala foge
muito de 1 (por exemplo 0,6 numa placa de 180 mm); de 0,85 a 1,15 mal se nota.

Prévia: girada 180 graus em Y (ventoinhas para cima, como foto de produto), só na
imagem; o GLB sai na orientação acima.

Executar: veja tools/blender/README.md. Exemplos:
    blender --background --factory-startup --python tools/blender/gpu_2fan.py
    blender --background --factory-startup --python tools/blender/gpu_2fan.py -- --id gpu_blower
"""

from __future__ import annotations

import importlib
import math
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

MODEL_ID = "gpu_2fan"
PREVIEW_ROTATION = (0.0, 180.0, 0.0)  # ventoinhas para cima na prévia
MODEL = sk.ModelSpec(MODEL_ID, "gpu", scale_axes=("x",), preview_rotation=PREVIEW_ROTATION)

DEFAULT_FANS = 2
DEFAULT_SLOTS = 2.0
DEFAULT_LENGTH = 0.30  # medida nominal do contrato (escala x = comprimento_mm / 300)
DEFAULT_HEIGHT = 0.12
DEFAULT_COLOR = "body_light"
DEFAULT_STYLE = "axial"
STYLES = ("axial", "blower")  # ventoinhas axiais à mostra ou turbina radial com carcaça fechada
MIN_SLOTS = 1.5  # o máximo (sk.GPU_MAX_SLOTS) fica no kit: o gabinete reserva espaço para ele

# Variantes publicadas da família: id -> parâmetros fora do padrão (nomes de build).
FAMILY = {
    "gpu_1fan": {"fans": 1, "length": 0.2},
    "gpu_blower": {"style": "blower", "fans": 1, "length": 0.267},
}

# Desenho, em metros.
BRACKET_THICKNESS = 0.0015
BACKPLATE_THICKNESS = 0.003
BACKPLATE_INSET = 0.002  # recuo do backplate em relação às bordas do shroud
BACKPLATE_BEVEL = 0.0015
PCB_THICKNESS = 0.0016  # placa de circuito, logo abaixo do backplate
PCB_INSET = 0.0025
FIN_FRACTION = 0.3  # parte da espessura (sem aro e backplate) que é aleta à mostra
FIN_INSET = 0.004  # recuo do miolo escuro das aletas
FIN_EDGE = 0.0015  # recuo das aletas (placas finas) em relação às bordas do shroud
FIN_PITCH = 0.006
FIN_THICKNESS = 0.0008
SHROUD_BEVEL = 0.004
FAN_PROUD = 0.003  # aro das ventoinhas abaixo do shroud
FAN_GAP = 0.004  # entre aros vizinhos
FAN_END_MARGIN = 0.01  # do suporte e da ponta até o aro mais próximo
FAN_SIDE_MARGIN = 0.006  # das bordas da frente e de trás até o aro
RING_WIDTH = 0.0035
RING_SEGMENTS = 32
HUB_FRACTION = 0.28  # raio do miolo em relação à abertura da ventoinha
BLADES = 9
BLADE_THICKNESS = 0.0008
BLADE_ROOT = 20.0  # largura da pá no miolo, em graus
BLADE_TIP = 27.0  # largura da pá na ponta, em graus
BLADE_SWEEP = 26.0  # quanto a ponta gira em relação à raiz, em graus
HUB_CAP = 0.55  # tampa do miolo em relação ao miolo
LIGHT_SPAN = (0.2, 0.85)  # faixa de luz na borda da frente, como fração do comprimento
LIGHT_HEIGHT = 0.004
DETAIL_PROUD = 0.001
PORT_SIZE = (0.017, 0.0065)  # (y, z) das saídas de vídeo no suporte
PORT_YS = (-0.039, -0.013, 0.013, 0.039)
# As saídas de vídeo saltam DETAIL_PROUD do suporte: a face delas fica em x = 0 (origem).
BRACKET_X0 = DETAIL_PROUD
BODY_X0 = BRACKET_X0 + BRACKET_THICKNESS
# Conector de energia de 8 pinos na borda da frente: largura (x), fundo (y) e altura (z).
POWER_PLUG = (0.021, 0.012, 0.0095)
POWER_GAP = 0.002
POWER_FROM_END = 0.07  # da ponta da placa ao centro dos conectores
# Turbina radial (blower): raio externo, raio de dentro das pás, distância da ponta ao centro.
BLOWER = (0.034, 0.021, 0.046)
BLOWER_BLADES = 24
BLOWER_STRIPES = 4  # frisos escuros na face de baixo, entre o suporte e a turbina


@dataclass(frozen=True)
class Card:
    """Medidas derivadas de uma placa (no Blender: X comprimento, Y altura, Z espessura)."""

    length: float
    height: float
    thickness: float

    @property
    def half_h(self) -> float:
        return self.height / 2.0

    @property
    def backplate_bottom(self) -> float:
        return self.thickness - BACKPLATE_THICKNESS

    @property
    def pcb_bottom(self) -> float:
        return self.backplate_bottom - PCB_THICKNESS

    @property
    def shroud_top(self) -> float:
        stack = self.thickness - FAN_PROUD - BACKPLATE_THICKNESS  # shroud + aletas
        return FAN_PROUD + stack * (1.0 - FIN_FRACTION)

    @property
    def body_len(self) -> float:
        return self.length - BODY_X0

    @property
    def body_cx(self) -> float:
        return BODY_X0 + self.body_len / 2.0


def fan_layout(fans: int, length: float, height: float) -> tuple[list[float], float]:
    """Centros (x) e raio externo do aro das ventoinhas, distribuídas no comprimento."""
    usable = length - BODY_X0 - 2.0 * FAN_END_MARGIN
    pitch = usable / fans
    radius = min(pitch / 2.0 - FAN_GAP / 2.0, height / 2.0 - FAN_SIDE_MARGIN)
    if radius < 0.03:
        raise ValueError(f"{fans} ventoinhas não cabem em {length} m (aro de {radius * 2000:.0f} mm)")
    start = BODY_X0 + FAN_END_MARGIN
    return [start + pitch * (i + 0.5) for i in range(fans)], radius


def blade_outline(hub: float, tip: float, start: float) -> list[tuple[float, float]]:
    """Contorno (x, y) de uma pá curvada, da raiz no miolo até a ponta, ângulos em graus:
    borda de ataque e de fuga com um ponto no meio, para a curva aparecer de perto."""
    middle = (hub + tip) / 2.0
    corners = (
        (hub, start),
        (middle, start + BLADE_SWEEP * 0.5),
        (tip, start + BLADE_SWEEP),
        (tip, start + BLADE_SWEEP + BLADE_TIP),
        (middle, start + BLADE_SWEEP * 0.5 + (BLADE_ROOT + BLADE_TIP) / 2.0),
        (hub, start + BLADE_ROOT),
    )
    return [(r * math.cos(math.radians(a)), r * math.sin(math.radians(a))) for r, a in corners]


def power_plugs(fans: int, style: str) -> int:
    """Conectores de 8 pinos: 1 na compacta e na blower, 2 nas outras."""
    return 1 if fans == 1 or style == "blower" else 2


def power_center(card: Card) -> float:
    return card.length - POWER_FROM_END


def check(fans: int, slots: float, length: float, height: float, style: str = DEFAULT_STYLE) -> None:
    """Recusa medidas fora da faixa (roda antes de limpar a cena de trabalho)."""
    sk.finite_positive(slots=slots, length=length, height=height)
    if not 1 <= fans <= 4:
        raise ValueError("ventoinhas fora de 1 a 4")
    if not MIN_SLOTS <= slots <= sk.GPU_MAX_SLOTS:
        raise ValueError(f"espessura fora de {MIN_SLOTS} a {sk.GPU_MAX_SLOTS} slots".replace(".", ","))
    if not 0.15 <= length <= 0.40 or not 0.09 <= height <= 0.16:
        raise ValueError("placa fora de 0,15 a 0,40 m de comprimento e 0,09 a 0,16 m de altura")
    if style not in STYLES:
        raise ValueError(f"estilo desconhecido: {style!r} (use {', '.join(STYLES)})")
    if style == "blower" and fans != 1:
        raise ValueError("a blower tem uma turbina só (--fans 1)")
    if style == "axial":
        fan_layout(fans, length, height)


@dataclass(frozen=True)
class Materials:
    paint: bpy.types.Material
    metal: bpy.types.Material
    dark: bpy.types.Material
    fins: bpy.types.Material
    blades: bpy.types.Material
    light: bpy.types.Material


def materials(model_id: str, color: str) -> Materials:
    return Materials(
        paint=sk.paint_main(color, roughness=0.6, metallic=0.1),
        metal=sk.material(f"{model_id}_metal", "neutral_gray", roughness=0.6, metallic=0.2),
        dark=sk.material(f"{model_id}_dark", "screen_off", roughness=0.8, metallic=0.0),
        fins=sk.material(f"{model_id}_fins", "body_dark", roughness=0.7, metallic=0.2),
        blades=sk.material(f"{model_id}_blades", "body_dark", roughness=0.7, metallic=0.0),
        light=sk.emissive("emissive_rgb"),
    )


def backplate_and_pcb(card_mesh: sk.MeshBuilder, card: Card, mats: Materials) -> None:
    """Backplate no topo e a placa de circuito logo abaixo dele, à mostra nas bordas."""
    card_mesh.box(
        (card.body_len - BACKPLATE_INSET, card.height - 2.0 * BACKPLATE_INSET, BACKPLATE_THICKNESS),
        (BODY_X0 + (card.body_len - BACKPLATE_INSET) / 2.0, 0.0, card.backplate_bottom + BACKPLATE_THICKNESS / 2.0),
        mats.metal,
        bevel=BACKPLATE_BEVEL,
        drop=("-z",),
    )
    card_mesh.box(
        (card.body_len - PCB_INSET, card.height - 2.0 * PCB_INSET, PCB_THICKNESS),
        (BODY_X0 + (card.body_len - PCB_INSET) / 2.0, 0.0, card.pcb_bottom + PCB_THICKNESS / 2.0),
        mats.fins,
        drop=("+z", "-z"),
    )


def fin_stack(card_mesh: sk.MeshBuilder, card: Card, mats: Materials, plugs: int) -> None:
    """Aletas: miolo escuro recuado e placas finas quase rentes às bordas (de perto, as
    aletas aparecem; de longe, continua a faixa escura de antes). Onde fica o conector de
    energia, as aletas começam atrás dele."""
    low, high = card.shroud_top, card.pcb_bottom
    card_mesh.box(
        (card.body_len - FIN_INSET, card.height - 2.0 * FIN_INSET, high - low + 0.002),
        (BODY_X0 + (card.body_len - FIN_INSET) / 2.0, 0.0, (low + high) / 2.0),
        mats.dark,
        drop=("+z", "-z"),
    )
    plug_w = plugs * POWER_PLUG[0] + (plugs - 1) * POWER_GAP
    plug_x0 = power_center(card) - plug_w / 2.0 - 0.002
    plug_x1 = power_center(card) + plug_w / 2.0 + 0.002
    count = int((card.body_len - 2.0 * FIN_EDGE) / FIN_PITCH)
    start = BODY_X0 + (card.body_len - (count - 1) * FIN_PITCH) / 2.0
    for k in range(count):
        x = start + k * FIN_PITCH
        y0 = -card.half_h + FIN_EDGE
        if plug_x0 <= x <= plug_x1:
            y0 = -card.half_h + POWER_PLUG[1] + 0.001
        y1 = card.half_h - FIN_EDGE
        card_mesh.box(
            (FIN_THICKNESS, y1 - y0, high - low),
            (x, (y0 + y1) / 2.0, (low + high) / 2.0),
            mats.fins,
            drop=("+z", "-z"),
        )


def power_connectors(
    card_mesh: sk.MeshBuilder, card: Card, mats: Materials, plugs: int, style: str
) -> tuple[float, float, float]:
    """Conectores de energia na borda da frente, sob a placa de circuito; devolve o centro
    da face deles (Blender), onde fica o socket_power. Nas axiais ficam 0,5 mm para dentro,
    no vão das aletas; na blower, cuja carcaça fechada cobre a borda, saltam 0,5 mm dela."""
    plug_w, plug_d, plug_h = POWER_PLUG
    total = plugs * plug_w + (plugs - 1) * POWER_GAP
    x0 = power_center(card) - total / 2.0
    z = card.pcb_bottom - plug_h / 2.0
    y_face = -card.half_h + (-0.0005 if style == "blower" else 0.0005)
    for k in range(plugs):
        card_mesh.box(
            (plug_w, plug_d, plug_h),
            (x0 + k * (plug_w + POWER_GAP) + plug_w / 2.0, y_face + plug_d / 2.0, z),
            mats.dark,
            bevel=0.0008,
            drop=("+z",),
        )
    return (power_center(card), y_face, z)


def bracket(card_mesh: sk.MeshBuilder, card: Card, mats: Materials, style: str) -> None:
    """Suporte traseiro: saídas de vídeo no slot de cima (lado da placa de circuito, sob o
    backplate) e grade de ventilação abaixo delas (na blower, a saída de ar ocupa o resto)."""
    height, thickness = card.height, card.thickness
    card_mesh.box((BRACKET_THICKNESS, height, thickness), (BRACKET_X0 + BRACKET_THICKNESS / 2.0, 0.0, thickness / 2.0), mats.metal)
    port_w, port_h = PORT_SIZE
    for port_y in PORT_YS:
        card_mesh.box(
            (2.0 * DETAIL_PROUD, port_w * height / DEFAULT_HEIGHT, port_h),
            (BRACKET_X0, port_y * height / DEFAULT_HEIGHT, thickness - sk.GPU_SLOT_PITCH / 2.0),
            mats.dark,
            drop=("+x",),
        )
    vent_h = min(0.01, thickness - sk.GPU_SLOT_PITCH - 0.006)
    vent_w = height * 0.75
    if style == "blower":
        vent_h = thickness - sk.GPU_SLOT_PITCH - 0.004
        vent_w = height * 0.85
    card_mesh.box(
        (2.0 * DETAIL_PROUD, vent_w, vent_h),
        (BRACKET_X0, 0.0, (thickness - sk.GPU_SLOT_PITCH) / 2.0),
        mats.dark,
        drop=("+x",),
    )


def light_strip(card_mesh: sk.MeshBuilder, card: Card, mats: Materials) -> None:
    """Faixa de luz na borda da frente (a que fica virada para o vidro no gabinete)."""
    light_x0, light_x1 = (card.length * f for f in LIGHT_SPAN)
    card_mesh.box(
        (light_x1 - light_x0, 2.0 * DETAIL_PROUD, LIGHT_HEIGHT),
        ((light_x0 + light_x1) / 2.0, -card.half_h, (FAN_PROUD + card.shroud_top) / 2.0),
        mats.light,
        drop=("+y",),
    )


def axial_fans(card_mesh: sk.MeshBuilder, card: Card, mats: Materials, fans: int) -> None:
    """Ventoinhas na face de baixo: aro, fundo escuro, pás curvas e miolo, viradas para -Z."""
    fan_xs, ring_outer = fan_layout(fans, card.length, card.height)
    opening = ring_outer - RING_WIDTH
    blade_z = FAN_PROUD - 0.0005 - BLADE_THICKNESS / 2.0 - 0.0002
    for index, fan_x in enumerate(fan_xs):
        card_mesh.ring(
            opening,
            ring_outer,
            FAN_PROUD + 0.001,
            (fan_x, 0.0, (FAN_PROUD + 0.001) / 2.0),
            mats.paint,
            segments=RING_SEGMENTS,
            drop=("+z",),
        )
        card_mesh.disc(opening, (fan_x, 0.0, FAN_PROUD - 0.0005), mats.dark, segments=RING_SEGMENTS, facing="-z")
        hub = opening * HUB_FRACTION
        offset = index * 360.0 / BLADES / 2.0  # ventoinhas vizinhas com as pás defasadas
        for blade in range(BLADES):
            outline = blade_outline(hub * 0.9, opening - 0.002, offset + blade * 360.0 / BLADES)
            card_mesh.prism(
                [(fan_x + x, y) for x, y in outline],
                BLADE_THICKNESS,
                (0.0, 0.0, blade_z),
                mats.blades,
                axis="z",
            )
        # Miolo: a tampa de cima fica dentro do shroud e sai (drop); tampa escura no centro.
        card_mesh.cylinder(
            hub,
            FAN_PROUD + 0.0005,
            (fan_x, 0.0, (FAN_PROUD + 0.0005) / 2.0 + 0.0005),
            mats.paint,
            segments=16,
            drop=("+z",),
        )
        card_mesh.disc(hub * HUB_CAP, (fan_x, 0.0, 0.0004), mats.metal, segments=16, facing="-z")


def blower_fan(card_mesh: sk.MeshBuilder, card: Card, mats: Materials) -> None:
    """Turbina radial perto da ponta, na face de baixo: aro, fundo escuro, pás curtas em
    volta do miolo; frisos escuros entre ela e o suporte, como a entrada de ar de uma blower."""
    outer, inner, from_end = BLOWER
    x = card.length - from_end
    card_mesh.ring(outer - RING_WIDTH, outer, FAN_PROUD + 0.001, (x, 0.0, (FAN_PROUD + 0.001) / 2.0), mats.paint, segments=RING_SEGMENTS, drop=("+z",))
    card_mesh.disc(outer - RING_WIDTH, (x, 0.0, FAN_PROUD - 0.0005), mats.dark, segments=RING_SEGMENTS, facing="-z")
    depth = FAN_PROUD - 0.0007
    for blade in range(BLOWER_BLADES):
        angle = math.radians(blade * 360.0 / BLOWER_BLADES)
        tip = math.radians(blade * 360.0 / BLOWER_BLADES + 14.0)
        r0, r1 = inner, outer - RING_WIDTH - 0.001
        outline = [
            (x + r0 * math.cos(angle), r0 * math.sin(angle)),
            (x + r1 * math.cos(tip), r1 * math.sin(tip)),
            (x + r1 * math.cos(tip + 0.06), r1 * math.sin(tip + 0.06)),
            (x + r0 * math.cos(angle + 0.05), r0 * math.sin(angle + 0.05)),
        ]
        card_mesh.prism(outline, depth, (0.0, 0.0, depth / 2.0 + 0.0002), mats.blades, axis="z", drop=("+z",))
    card_mesh.cylinder(inner, FAN_PROUD, (x, 0.0, FAN_PROUD / 2.0), mats.paint, segments=16, drop=("+z",))
    card_mesh.disc(inner * HUB_CAP, (x, 0.0, -0.0001), mats.metal, segments=16, facing="-z")
    # Frisos: barras escuras rasas na face de baixo do shroud, do suporte até perto da turbina.
    span0, span1 = BODY_X0 + 0.02, x - outer - 0.012
    for k in range(BLOWER_STRIPES):
        y = card.height * (-0.3 + 0.6 * k / (BLOWER_STRIPES - 1))
        card_mesh.box(
            (span1 - span0, 0.004, 0.0008),
            ((span0 + span1) / 2.0, y, FAN_PROUD - 0.0004),
            mats.dark,
            drop=("+z",),
        )


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    fans: int = DEFAULT_FANS,
    slots: float = DEFAULT_SLOTS,
    length: float = DEFAULT_LENGTH,
    height: float = DEFAULT_HEIGHT,
    color: str = DEFAULT_COLOR,
    style: str = DEFAULT_STYLE,
) -> list[bpy.types.Object]:
    """Cria a placa (shroud, aletas, backplate, suporte, ventoinhas ou turbina, conectores e
    encaixes) e devolve os objetos."""
    check(fans, slots, length, height, style)
    card = Card(length, height, slots * sk.GPU_SLOT_PITCH)
    mats = materials(model_id, color)
    plugs = power_plugs(fans, style)

    card_mesh = sk.MeshBuilder()
    if style == "blower":
        # Carcaça fechada: o shroud cobre também a faixa das aletas, até a placa de circuito.
        card_mesh.box(
            (card.body_len, card.height, card.pcb_bottom - FAN_PROUD),
            (card.body_cx, 0.0, (FAN_PROUD + card.pcb_bottom) / 2.0),
            mats.paint,
            bevel=SHROUD_BEVEL,
        )
        blower_fan(card_mesh, card, mats)
    else:
        # Shroud: a carcaça de baixo, sobre as ventoinhas, e as aletas acima dela.
        card_mesh.box(
            (card.body_len, card.height, card.shroud_top - FAN_PROUD),
            (card.body_cx, 0.0, (FAN_PROUD + card.shroud_top) / 2.0),
            mats.paint,
            bevel=SHROUD_BEVEL,
        )
        fin_stack(card_mesh, card, mats, plugs)
        axial_fans(card_mesh, card, mats, fans)
    backplate_and_pcb(card_mesh, card, mats)
    light_strip(card_mesh, card, mats)
    power = power_connectors(card_mesh, card, mats, plugs, style)
    bracket(card_mesh, card, mats, style)
    objects = [card_mesh.to_object(f"{model_id}_body", scene)]
    pcb_mid = card.pcb_bottom + PCB_THICKNESS / 2.0
    # Encaixes no sistema do site: (x, z do Blender, -y do Blender).
    objects.append(sk.socket("socket_pcie", (0.0, round(pcb_mid, 4), -card.half_h), scene))
    objects.append(sk.socket("socket_power", (round(power[0], 4), round(power[2], 4), round(-power[1], 4)), scene))
    return objects


def make_parser(
    spec: sk.ModelSpec = MODEL, fans: int = DEFAULT_FANS, slots: float = DEFAULT_SLOTS
) -> sk.ArgumentParser:
    """Parâmetros da GPU (os nomes são os argumentos de build). gpu_3fan muda os padrões."""
    description = f"Placa de vídeo paramétrica do Setupscape ({spec.model_id})"
    if spec.model_id == MODEL_ID:
        description += ". Variantes publicadas, que o --id completa sozinho: " + ", ".join(FAMILY)
    parser = sk.base_parser(spec, description, color=DEFAULT_COLOR)
    parser.add_argument("--fans", type=int, default=fans, help="número de ventoinhas (1 a 4)")
    parser.add_argument(
        "--slots",
        type=float,
        default=slots,
        help=f"espessura em slots PCIe ({MIN_SLOTS} a {sk.GPU_MAX_SLOTS})".replace(".", ","),
    )
    parser.add_argument("--length", type=float, default=DEFAULT_LENGTH, help="comprimento em metros (eixo x)")
    parser.add_argument("--height", type=float, default=DEFAULT_HEIGHT, help="altura da placa em metros")
    parser.add_argument("--style", choices=STYLES, default=DEFAULT_STYLE, help="axial (ventoinhas) ou blower (turbina)")
    return parser


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica a GPU. Devolve None quando só a ajuda (--help) foi pedida."""
    parser = make_parser()
    args = list(sk.script_args() if argv is None else argv)
    if not {"-h", "--help"} & set(args):
        args = sk.family_args(parser, args, FAMILY)
    return sk.run(MODEL, parser, check, build, args)


if __name__ == "__main__":
    main()

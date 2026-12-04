"""gpu_2fan: placa de vídeo paramétrica do Setupscape (modelo-base de 2 ventoinhas).

O mesmo desenho gera gpu_3fan (tools/blender/gpu_3fan.py muda só os padrões).

Padrão: 300 mm de comprimento em X (medida nominal do STYLE_KIT; o catálogo usa
escala x = comprimento_mm / 300), 0,12 m de altura da placa e espessura de 2 slots
(2 x 20,32 mm), 2 ventoinhas. Shroud (carcaça) em paint_main, que o site recolore;
backplate e suporte traseiro em <id>_metal (cinza neutro); aletas do dissipador e
fundo das ventoinhas em <id>_dark; pás em <id>_blades; faixa de luz fina na borda da
frente em emissive_rgb (acento #3d5afe, que o site acende e pode recolorir).

Orientação (a de uma GPU instalada num gabinete em pé, só sem o giro em Y):
    comprimento  X do site, do suporte traseiro (x = 0) até a ponta (x = 0,30);
    espessura    Y do site: ventoinhas para baixo (-Y), backplate para cima (+Y);
    altura       Z do site: a borda da frente (+Z no site, -Y no Blender), com a
                 faixa de luz, é a que fica virada para o vidro do gabinete.
Origem: na ponta do suporte traseiro, na face de baixo (aro das ventoinhas), no meio
da altura da placa. É o ponto de apoio da placa no gabinete: escalar em x estica a
placa para a frente sem tirar o suporte da parede de trás.

No gabinete (pc_case_mid, socket_gpu): o site põe a origem da GPU no socket_gpu e
gira -90 graus em Y (rotation.y = -Math.PI / 2 no three.js). Assim +X da GPU vira +Z
do site (o comprimento corre da traseira para a frente do gabinete) e +Z da GPU (a
borda da frente) vira -X, para o vidro. As ventoinhas continuam para baixo.

Escala no site: scale_axes ["x"]. As ventoinhas ficam ovais quando a escala foge
muito de 1 (por exemplo 0,6 numa placa de 180 mm); de 0,85 a 1,15 mal se nota.

Prévia: girada 180 graus em Y (ventoinhas para cima, como foto de produto), só na
imagem; o GLB sai na orientação acima.

Executar: veja tools/blender/README.md. Exemplo de variante:
    blender --background --factory-startup --python tools/blender/gpu_2fan.py -- --id gpu_1fan_mini --fans 1 --length 0.17
"""

from __future__ import annotations

import importlib
import math
import os
import sys
from collections.abc import Sequence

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
MIN_SLOTS = 1.5  # o máximo (sk.GPU_MAX_SLOTS) fica no kit: o gabinete reserva espaço para ele

# Desenho, em metros.
BRACKET_THICKNESS = 0.0015
BACKPLATE_THICKNESS = 0.003
BACKPLATE_INSET = 0.002  # recuo do backplate em relação às bordas do shroud
BACKPLATE_BEVEL = 0.0015
FIN_FRACTION = 0.3  # parte da espessura (sem aro e backplate) que é aleta à mostra
FIN_INSET = 0.004  # recuo das aletas, que vira a faixa escura nas bordas
SHROUD_BEVEL = 0.004
FAN_PROUD = 0.003  # aro das ventoinhas abaixo do shroud
FAN_GAP = 0.004  # entre aros vizinhos
FAN_END_MARGIN = 0.01  # do suporte e da ponta até o aro mais próximo
FAN_SIDE_MARGIN = 0.006  # das bordas da frente e de trás até o aro
RING_WIDTH = 0.0035
RING_SEGMENTS = 32
HUB_FRACTION = 0.28  # raio do miolo em relação à abertura da ventoinha
BLADES = 7
BLADE_THICKNESS = 0.0008
BLADE_ROOT = 25.0  # largura da pá no miolo, em graus
BLADE_TIP = 32.0  # largura da pá na ponta, em graus
BLADE_SWEEP = 22.0  # quanto a ponta gira em relação à raiz, em graus
LIGHT_SPAN = (0.2, 0.85)  # faixa de luz na borda da frente, como fração do comprimento
LIGHT_HEIGHT = 0.004
DETAIL_PROUD = 0.001
PORT_SIZE = (0.017, 0.0065)  # (y, z) das saídas de vídeo no suporte
PORT_YS = (-0.039, -0.013, 0.013, 0.039)
# As saídas de vídeo saltam DETAIL_PROUD do suporte: a face delas fica em x = 0 (origem).
BRACKET_X0 = DETAIL_PROUD
BODY_X0 = BRACKET_X0 + BRACKET_THICKNESS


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
    """Contorno (x, y) de uma pá curvada, da raiz no miolo até a ponta, ângulos em graus."""
    corners = (
        (hub, start),
        (tip, start + BLADE_SWEEP),
        (tip, start + BLADE_SWEEP + BLADE_TIP),
        (hub, start + BLADE_ROOT),
    )
    return [(r * math.cos(math.radians(a)), r * math.sin(math.radians(a))) for r, a in corners]


def check(fans: int, slots: float, length: float, height: float) -> None:
    """Recusa medidas fora da faixa (roda antes de limpar a cena de trabalho)."""
    sk.finite_positive(slots=slots, length=length, height=height)
    if not 1 <= fans <= 4:
        raise ValueError("ventoinhas fora de 1 a 4")
    if not MIN_SLOTS <= slots <= sk.GPU_MAX_SLOTS:
        raise ValueError(f"espessura fora de {MIN_SLOTS} a {sk.GPU_MAX_SLOTS} slots".replace(".", ","))
    if not 0.15 <= length <= 0.40 or not 0.09 <= height <= 0.16:
        raise ValueError("placa fora de 0,15 a 0,40 m de comprimento e 0,09 a 0,16 m de altura")
    fan_layout(fans, length, height)


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    fans: int = DEFAULT_FANS,
    slots: float = DEFAULT_SLOTS,
    length: float = DEFAULT_LENGTH,
    height: float = DEFAULT_HEIGHT,
    color: str = DEFAULT_COLOR,
) -> list[bpy.types.Object]:
    """Cria a placa (shroud, aletas, backplate, suporte e ventoinhas) e devolve os objetos."""
    check(fans, slots, length, height)
    fan_xs, ring_outer = fan_layout(fans, length, height)

    paint = sk.paint_main(color, roughness=0.6, metallic=0.1)
    metal = sk.material(f"{model_id}_metal", "neutral_gray", roughness=0.6, metallic=0.2)
    dark = sk.material(f"{model_id}_dark", "screen_off", roughness=0.8, metallic=0.0)
    blades_mat = sk.material(f"{model_id}_blades", "body_dark", roughness=0.7, metallic=0.0)
    light = sk.emissive("emissive_rgb")

    thickness = slots * sk.GPU_SLOT_PITCH
    stack = thickness - FAN_PROUD - BACKPLATE_THICKNESS  # shroud + aletas
    shroud_top = FAN_PROUD + stack * (1.0 - FIN_FRACTION)
    backplate_bottom = thickness - BACKPLATE_THICKNESS
    body_x0 = BODY_X0
    body_len = length - body_x0
    body_cx = body_x0 + body_len / 2.0
    half_h = height / 2.0

    card = sk.MeshBuilder()
    # Shroud: a carcaça de baixo, sobre as ventoinhas.
    card.box(
        (body_len, height, shroud_top - FAN_PROUD),
        (body_cx, 0.0, (FAN_PROUD + shroud_top) / 2.0),
        paint,
        bevel=SHROUD_BEVEL,
    )
    # Aletas do dissipador: bloco escuro recuado entre o shroud e o backplate.
    card.box(
        (body_len - FIN_INSET, height - 2.0 * FIN_INSET, backplate_bottom - shroud_top + 0.002),
        (body_x0 + (body_len - FIN_INSET) / 2.0, 0.0, (shroud_top + backplate_bottom) / 2.0),
        dark,
        drop=("+z", "-z"),
    )
    # Backplate no topo.
    card.box(
        (body_len - BACKPLATE_INSET, height - 2.0 * BACKPLATE_INSET, BACKPLATE_THICKNESS),
        (body_x0 + (body_len - BACKPLATE_INSET) / 2.0, 0.0, backplate_bottom + BACKPLATE_THICKNESS / 2.0),
        metal,
        bevel=BACKPLATE_BEVEL,
        drop=("-z",),
    )
    # Faixa de luz na borda da frente (a que fica virada para o vidro no gabinete).
    light_x0, light_x1 = (length * f for f in LIGHT_SPAN)
    card.box(
        (light_x1 - light_x0, 2.0 * DETAIL_PROUD, LIGHT_HEIGHT),
        ((light_x0 + light_x1) / 2.0, -half_h, (FAN_PROUD + shroud_top) / 2.0),
        light,
        drop=("+y",),
    )
    # Suporte traseiro (bracket): saídas de vídeo no slot de cima (lado da placa de
    # circuito, sob o backplate) e grade de ventilação abaixo delas.
    card.box((BRACKET_THICKNESS, height, thickness), (BRACKET_X0 + BRACKET_THICKNESS / 2.0, 0.0, thickness / 2.0), metal)
    port_w, port_h = PORT_SIZE
    for port_y in PORT_YS:
        card.box(
            (2.0 * DETAIL_PROUD, port_w * height / DEFAULT_HEIGHT, port_h),
            (BRACKET_X0, port_y * height / DEFAULT_HEIGHT, thickness - sk.GPU_SLOT_PITCH / 2.0),
            dark,
            drop=("+x",),
        )
    card.box(
        (2.0 * DETAIL_PROUD, height * 0.75, min(0.01, thickness - sk.GPU_SLOT_PITCH - 0.006)),
        (BRACKET_X0, 0.0, (thickness - sk.GPU_SLOT_PITCH) / 2.0),
        dark,
        drop=("+x",),
    )

    # Ventoinhas na face de baixo: aro, fundo escuro, pás e miolo, viradas para -Z.
    opening = ring_outer - RING_WIDTH
    blade_z = FAN_PROUD - 0.0005 - BLADE_THICKNESS / 2.0 - 0.0002
    for index, fan_x in enumerate(fan_xs):
        card.ring(
            opening,
            ring_outer,
            FAN_PROUD + 0.001,
            (fan_x, 0.0, (FAN_PROUD + 0.001) / 2.0),
            paint,
            segments=RING_SEGMENTS,
            drop=("+z",),
        )
        card.disc(opening, (fan_x, 0.0, FAN_PROUD - 0.0005), dark, segments=RING_SEGMENTS, facing="-z")
        hub = opening * HUB_FRACTION
        offset = index * 360.0 / BLADES / 2.0  # ventoinhas vizinhas com as pás defasadas
        for blade in range(BLADES):
            outline = blade_outline(hub * 0.9, opening - 0.002, offset + blade * 360.0 / BLADES)
            card.prism(
                [(fan_x + x, y) for x, y in outline],
                BLADE_THICKNESS,
                (0.0, 0.0, blade_z),
                blades_mat,
                axis="z",
            )
        # Miolo: a tampa de cima fica dentro do shroud e sai (drop).
        card.cylinder(
            hub,
            FAN_PROUD + 0.0005,
            (fan_x, 0.0, (FAN_PROUD + 0.0005) / 2.0 + 0.0005),
            paint,
            segments=16,
            drop=("+z",),
        )
    return [card.to_object(f"{model_id}_body", scene)]


def make_parser(
    spec: sk.ModelSpec = MODEL, fans: int = DEFAULT_FANS, slots: float = DEFAULT_SLOTS
) -> sk.ArgumentParser:
    """Parâmetros da GPU (os nomes são os argumentos de build). gpu_3fan muda os padrões."""
    parser = sk.base_parser(spec, f"Placa de vídeo paramétrica do Setupscape ({spec.model_id})", color=DEFAULT_COLOR)
    parser.add_argument("--fans", type=int, default=fans, help="número de ventoinhas (1 a 4)")
    parser.add_argument(
        "--slots",
        type=float,
        default=slots,
        help=f"espessura em slots PCIe ({MIN_SLOTS} a {sk.GPU_MAX_SLOTS})".replace(".", ","),
    )
    parser.add_argument("--length", type=float, default=DEFAULT_LENGTH, help="comprimento em metros (eixo x)")
    parser.add_argument("--height", type=float, default=DEFAULT_HEIGHT, help="altura da placa em metros")
    return parser


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica a GPU. Devolve None quando só a ajuda (--help) foi pedida."""
    return sk.run(MODEL, make_parser(), check, build, argv)


if __name__ == "__main__":
    main()

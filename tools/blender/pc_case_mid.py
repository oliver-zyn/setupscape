"""pc_case_mid: família de gabinetes do Setupscape (torre média clássica e os tipos da rodada 3c).

Modelo-base (--kind classic, o padrão): 0,21 x 0,45 x 0,45 m (largura x altura x
profundidade), sobre 4 pés baixos. Corpo e painel frontal usam paint_main, que o site
recolore. Detalhes fixos: tela de ventilação escura na frente e no topo, faixa de luz
vertical na frente em emissive_rgb (o site acende e pode recolorir), botão de ligar na
cor de acento (sem emissão), aberturas traseiras escuras. Por dentro, uma ventoinha de
exaustão de 120 mm no alto da parede de trás, virada para a frente, com o anel em
emissive_rgb e pás e miolo escuros: é ela que o vidro mostra na vista 3/4 do site (com o
gabinete espelhado). Ventoinhas na parede da frente ficariam viradas para trás, atrás do
painel frontal, e não apareceriam em nenhuma das câmeras do site.

Lateral -X (esquerda de quem olha de frente, igual no Blender e no site): o corpo é
oco, com essa lateral aberta numa moldura de RIM e o interior escuro e liso
(<id>_interior, sem detalhes internos). Duas partes ocupam o mesmo lugar sobre a
abertura, e o site mostra uma ou outra:
    part_glass_panel  vidro fumê translúcido (sk.glass, alphaMode BLEND no GLB);
    part_side_panel   tampa sólida opaca em paint_main (gabinete sem janela).
A tampa sólida fica 1 mm por dentro do vidro: se as duas aparecerem juntas, o vidro
fica na frente, sem briga de profundidade. Escondendo as duas, a lateral fica aberta.
O lado +X é sempre sólido.

Encaixe socket_gpu (só posição, sem rotação): onde fica a GPU instalada no slot
PCIe de cima, como numa placa-mãe ATX presa na parede +X. O ponto marca a origem da
GPU-base (gpu_2fan e gpu_3fan): a ponta do suporte traseiro (bracket), na face de
baixo, no meio da altura da placa. Fica encostado na parede de trás por dentro, com
a borda PCIe da placa a GPU_MOBO_CLEARANCE da parede +X. A GPU-base tem 300 mm em X;
aqui dentro ela corre ao longo de Z (da traseira para a frente), então o site gira a
GPU -90 graus em Y (rotation.y = -Math.PI / 2 no three.js): X da GPU vira +Z do
site (para a frente do gabinete) e a borda da frente da GPU (+Z dela, com a faixa
de luz) vira -X, para o vidro. Ventoinhas para baixo (-Y), como numa GPU instalada
de verdade. Cabe GPU de até ~0,40 m (escala x até ~1,35) sem passar da parede da frente.

Escala no site: scale_axes ["x", "y", "z"]. É uma caixa, então esticar qualquer
eixo (mini ITX a full tower) continua limpo; só pés e botão acompanham a escala. A
ventoinha de trás também: com escala y abaixo de ~0,68 (gpu_3fan) ou ~0,54 (gpu_2fan),
o anel desce até a GPU, que não herda a escala, e os dois se cruzam.
O socket_gpu acompanha a escala do gabinete; a GPU não deve herdar essa escala.

Origem no centro da base, apoiada na mesa (fica no socket_pc da mesa).
Frente para -Y no Blender.

Tipos (--kind, rodada 3c; tabela KINDS): mesmo contrato (origem, frente, paint_main, par
part_glass_panel / part_side_panel na lateral -X, socket_gpu com a mesma convenção,
espelhável com scale.x = -1), mais um interior simplificado onde o vidro mostra: placa-mãe
escura na parede +X, cooler do processador, dois pentes de memória com o topo aceso,
cobertura da fonte em paint_main e ventoinha de exaustão (fixa). A GPU mais grossa aceita
(sk.GPU_MAX_SLOTS) cabe entre o piso e a zona do processador. Um só vidro (<id>_glass)
para lateral e frente; anéis das ventoinhas em emissive_rgb, pás e miolo escuros.
    mesh       frente em módulo com tela de malha escura (barras cruzadas, furos de verdade
               até o fundo escuro do módulo); part_front_wood: ripas verticais de madeira
               sobre a malha (o site mostra na "frente de madeira").
    glass      frente de vidro (fixa, no corpo) com 3 ventoinhas viradas para a frente
               atrás dela (part_fan_1 a part_fan_3, de cima para baixo) e entrada de ar
               na lateral do módulo.
    panoramic  aquário de dupla câmara: vidro na frente (fixo) e na lateral -X, emendados
               no canto sem coluna; câmara da fonte fechada à direita (a divisória escura
               é a parede da placa-mãe); 3 ventoinhas no piso viradas para cima
               (part_fan_1 a part_fan_3, da frente para trás), radiador com 3 ventoinhas
               no teto por dentro e bomba do water cooler na placa.
    compact    caixa baixa e curta (mini-ITX): painel da frente igual ao clássico, cooler
               baixo com a ventoinha virada para o vidro, sem cobertura nem ventoinha de trás.
    mini       como a clássica, menor (micro-ATX), com o interior.
    full       torre alta e funda: frente de malha com 3 ventoinhas de 140 mm logo atrás
               dela, viradas para a frente (part_fan_1 a part_fan_3, de cima para baixo),
               aparecendo pelos furos da malha; placa E-ATX e folga no teto.
Variantes publicadas (FAMILY): o --id de uma delas completa sozinho os parâmetros dela e
recusa outros valores, e cada uma tem orçamento próprio de triângulos (BUDGET).

Interior detalhado (tarefa 012; tabela DETAIL, contrato em STYLE_KIT.md, "Interior do PC"):
o interior simplificado (placa, cooler, memórias, ventoinha de trás do clássico) fica num
nó próprio, <id>_lod_interior, que o site esconde quando monta as peças de verdade; a
cobertura da fonte e o resto do corpo não mudam, e por fora o gabinete fica igual. As
peças entram pelos encaixes (só posição; giros no STYLE_KIT): socket_mb_<atx|matx|itx>
(um por tamanho que cabe, no mesmo ponto), socket_psu, socket_fan_front_N (no módulo da
frente, no lugar das part_fan_N, ou por dentro da parede da frente), socket_fan_top_N,
socket_fan_rear, socket_fan_bottom_N (panorâmico), socket_rad_top, socket_rad_front,
socket_gpu_vertical (menos no mini), socket_floor (a altura do piso onde termina o cabo da
GPU no slot: topo da cobertura, piso de dentro no clássico, base ao lado das ventoinhas do
piso no panorâmico) e socket_floor_vertical (o do cabo da GPU na vertical: no panorâmico,
sobre as ventoinhas do piso). O clássico não tem cobertura: a fonte fica à mostra, atrás e
embaixo; no compacto a SFX fica no alto da frente. Em medidas fora das publicadas, as
ventoinhas da frente e do teto e os radiadores ficam só até onde cabem. Os encaixes acompanham a escala e
o espelhamento do gabinete; as peças não herdam a escala.

Executar: veja tools/blender/README.md. Exemplos:
    blender --background --factory-startup --python tools/blender/pc_case_mid.py -- --id case_panoramic
    blender --background --factory-startup --python tools/blender/pc_case_mid.py -- --id pc_case_mini --height 0.38 --depth 0.38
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

MODEL_ID = "pc_case_mid"
# Prévia pela frente-esquerda e sem a tampa sólida, para mostrar o vidro lateral (-X).
MODEL = sk.ModelSpec(
    MODEL_ID,
    "pc_case",
    scale_axes=("x", "y", "z"),
    preview_view=(-0.9, -1.5, 0.85),
    preview_hide=("part_side_panel",),
)

DEFAULT_WIDTH = 0.21
DEFAULT_HEIGHT = 0.45
DEFAULT_DEPTH = 0.45
DEFAULT_COLOR = "body_light"
CLASSIC = "classic"  # o desenho do modelo-base: painel na frente e interior liso
DEFAULT_KIND = CLASSIC
INTERIOR_COLOR = "body_dark"  # fixo: não acompanha paint_main

# Desenho, em metros.
FOOT_HEIGHT = 0.012
FOOT_SIZE = (0.035, 0.06)
FOOT_INSET = (0.03, 0.05)  # da borda até o centro do pé, em x e y
BODY_BEVEL = 0.008
RIM = 0.014  # moldura em volta da lateral aberta (-X), contada da aresta do corpo
SHELL_WALL = 0.006  # espessura da lateral +X, vista por dentro
FRONT_PROUD = 0.008  # o painel frontal fica à frente do corpo
FRONT_TUCK = 0.004  # quanto o painel frontal entra no corpo
FRONT_REVEAL = 0.005  # vão visível entre a borda do painel frontal e a do corpo
FRONT_BEVEL = 0.004
VENT_BORDER = (0.03, 0.035)  # borda do painel frontal em volta da tela de ventilação (x, z)
LIGHT_WIDTH = 0.006
GLASS_THICKNESS = 0.004
GLASS_OVERLAP = 0.005  # quanto vidro e tampa cobrem a moldura em volta da abertura
SIDE_PANEL_THICKNESS = 0.003
SIDE_PANEL_BEVEL = 0.0015
TOP_VENT = (0.05, 0.55)  # recuo lateral total e fração da profundidade da tela do topo
BUTTON_RADIUS = 0.0075
DETAIL_PROUD = 0.0015

# Posição da GPU instalada (socket_gpu).
GPU_MOBO_CLEARANCE = 0.022  # da parede +X por dentro até a borda PCIe da GPU (bandeja, placa-mãe, slot)
GPU_HALF_HEIGHT = 0.06  # metade da altura da GPU-base (0,12 m)
GPU_BASE_FRACTION = 0.53  # clássico: altura da face de baixo da GPU, como fração da altura do gabinete

# Ventoinha de exaustão de 120 mm no alto da parede de trás, virada para a frente: anel
# em emissive_rgb, pás e miolo em <id>_vent. Fica acima da GPU mais grossa aceita e é a
# que o vidro mostra na vista 3/4 do site (ventoinhas na parede da frente ficariam viradas
# para trás, escondidas pelo painel frontal).
FAN_RADIUS = 0.058  # raio externo do anel
FAN_RING = 0.005  # largura do anel
FAN_DEPTH = 0.006  # quanto o anel sai da parede
FAN_MARGIN = 0.008  # do teto da cavidade até o anel
FAN_GPU_CLEARANCE = 0.004  # da GPU mais grossa até o anel
FAN_MIN_RADIUS = 0.035  # menor que isso, a ventoinha fica de fora
FAN_SEGMENTS = 24
FAN_BLADES = 7
FAN_HUB = 0.36  # raio do miolo em relação ao anel
BLADE_THICKNESS = 0.0012
BLADE_ROOT, BLADE_TIP, BLADE_SWEEP = 24.0, 30.0, 26.0  # graus: largura na raiz e na ponta, giro da ponta

# Tipos da rodada 3c, em metros.
FAN_BODY = 0.02  # profundidade das ventoinhas dos tipos: a parede de fora do anel aparece de lado
FAN120 = 0.057  # raio externo do anel: ventoinha de 120 mm
FAN140 = 0.066  # 140 mm
FAN92 = 0.044  # 92 mm
FAN_GAP = 0.006  # entre os anéis de ventoinhas vizinhas
MODULE_RIM = 0.012  # moldura do módulo da frente em volta do vidro ou da malha
MODULE_BACK = 0.008  # parede de trás do módulo (FRONT_TUCK dela fica dentro do corpo)
MESH_PITCH = 0.009  # passo da malha
MESH_BAR = 0.0035  # largura das barras (furos de ~5,5 mm)
MESH_THICKNESS = 0.0015
MESH_RECESS = 0.008  # da face da moldura até a malha; as ripas de madeira cabem aqui
WOOD_SLATS = 7
WOOD_WIDTH = 0.015
SIDE_INTAKE = (0.5, 0.6)  # entrada de ar na lateral -X do módulo de vidro (frações da profundidade e da altura)
BOARDS = {"atx": (0.244, 0.305), "matx": (0.244, 0.244), "itx": (0.17, 0.17), "eatx": (0.30, 0.305)}  # (y, z)
CPU_FROM_BACK = {"atx": 0.11, "matx": 0.11, "eatx": 0.11, "itx": 0.085}  # da borda de trás da placa ao processador
STANDOFF = 0.006  # da parede da placa-mãe até a placa
BOARD_THICKNESS = 0.002
BOARD_EDGE = 0.008  # da placa até a parede de trás
ZONE = {"tower": 0.12, "aio": 0.12, "low": 0.095}  # altura da zona do processador (cooler, memória, ventoinha de trás)
ZONE_MARGIN = 0.004  # da zona do processador até o topo da placa
GPU_FLOOR_GAP = 0.02  # mínimo entre o piso (cobertura ou ventoinhas) e a face das ventoinhas da GPU
TOWER = (0.14, 0.05, 0.006)  # cooler torre: altura máxima (saindo da placa), espessura do bloco, tampa
TOWER_GLASS_GAP = 0.03  # do cooler torre até o vidro
LOW = (0.035, 0.095, 0.015)  # cooler baixo: altura do bloco, lado, profundidade da ventoinha de 92 mm
PUMP = (0.03, 0.06, 0.026, 0.01)  # bomba: altura do bloco, lado, raio e altura da tampa
PUMP_RING = (0.019, 0.023, 0.002)  # anel aceso da tampa: raios e altura
RAM = (0.032, 0.006, 0.011, 0.012)  # memória: altura, espessura, passo, folga até o cooler
RAM_LIGHT = 0.003  # topo aceso da memória
RAM_FRONT = 0.02  # mini-ITX: da borda da frente da placa até a memória
PSU_CHAMBER = 0.075  # panorâmico: câmara da fonte, da divisória até a lateral +X
BASE_T = 0.03  # panorâmico: base e teto (moldura do vidro) e parede de trás
TOP_T = 0.025
BACK_T = 0.015
PANO_BEVEL = 0.004
RAD = (0.124, 0.027, 0.006, 0.008)  # radiador: largura, espessura, folga até o vidro e até frente e trás

# Interior detalhado (tarefa 012): encaixes das peças internas (motherboard.py, psu.py,
# case_fan.py, aio_radiator.py, gpu_riser.py). As medidas abaixo são as dessas peças.
PSU_HEIGHT = {"atx": 0.0875, "sfx": 0.065}  # altura da fonte com a grade da ventoinha
DETAIL_FAN_DEPTH = 0.025  # ventoinha de gabinete (fan_120 e fan_140)
DETAIL_FAN_PITCH = 0.126  # de centro a centro, ventoinhas de 120 mm em fila
DETAIL_FAN_SIZE = {FAN120: 0.12, FAN140: 0.14}  # lado de fan_120 e fan_140, pelo raio do anel simplificado
DETAIL_RADIATOR = {1: 0.155, 2: 0.275, 3: 0.395}  # comprimento do radiador por ventoinhas (aio_rad_120 a aio_rad_360)
CPU_BELOW_TOP = 0.072  # do topo da placa-mãe ao processador (motherboard.CPU)
REAR_FAN_FROM_BOARD = 0.11  # do plano de montagem da placa ao centro da ventoinha de trás
TOP_FAN_FROM_BOARD = 0.075  # do plano de montagem ao centro das ventoinhas e do radiador do topo
VERTICAL_GPU = (0.077, 0.02)  # socket_gpu_vertical: do vidro (x) e do piso (z)
DETAIL_MARGIN = 0.004  # folga entre peças vizinhas do interior detalhado
SMALLER_BOARDS = {"eatx": ("atx", "matx", "itx"), "atx": ("atx", "matx", "itx"), "matx": ("matx", "itx"), "itx": ("itx",)}


@dataclass(frozen=True)
class Detail:
    """Interior detalhado de um tipo: onde vão as peças internas (os encaixes socket_*)."""

    board_gap: float | None  # do teto da cavidade ao topo da placa-mãe (None: logo acima da fonte)
    top_fans: int = 0  # ventoinhas no teto (socket_fan_top_N)
    front_fans: int = 0  # ventoinhas na parede da frente, por dentro (socket_fan_front_N)
    module_fans: bool = False  # ventoinhas da frente no módulo, no lugar das part_fan_N
    rad_top: int = 0  # maior radiador no teto (ventoinhas; 0: sem socket_rad_top)
    rad_front: int = 0  # maior radiador na frente (0: sem socket_rad_front)
    psu: str = "floor"  # fonte: "floor" (no piso), "sfx" (SFX no alto da frente) ou "" (sem)
    vertical_gpu: bool = True  # socket_gpu_vertical (no mini, a GPU de 3 ventoinhas bate no cooler torre)


DETAIL = {
    CLASSIC: Detail(None, front_fans=3, rad_front=3),
    "mesh": Detail(0.031, top_fans=2, front_fans=2, rad_front=2),
    "glass": Detail(0.031, top_fans=2, module_fans=True, rad_front=2),
    "panoramic": Detail(0.055, top_fans=3, rad_top=3, psu=""),
    "compact": Detail(0.004, psu="sfx"),
    "mini": Detail(0.031, top_fans=2, front_fans=2, rad_front=2, vertical_gpu=False),
    "full": Detail(0.06, top_fans=3, module_fans=True, rad_top=3, rad_front=3),
}


@dataclass(frozen=True)
class Kind:
    """Desenho de um tipo de gabinete (KINDS), em metros."""

    front: str  # "panel" (o painel do clássico), "mesh", "glass" ou "panoramic"
    board: str = "atx"  # placa-mãe (BOARDS)
    cooler: str = "tower"  # "tower" (torre), "low" (baixo, ventoinha para o vidro) ou "aio" (bomba; radiador no teto)
    shroud: float = 0.0  # altura da cobertura da fonte (0: sem)
    rear_fan: bool = True  # ventoinha de exaustão na parede de trás (fixa)
    top_gap: float = 0.0  # folga livre acima da zona do processador
    module_depth: float = 0.0  # módulo da frente (malha ou vidro), da face da frente até o corpo
    front_fans: int = 0  # no módulo, viradas para a frente (part_fan_N, de cima para baixo)
    front_fan_radius: float = FAN120
    bottom_fans: int = 0  # no piso, viradas para cima (part_fan_N, da frente para trás)
    wood: bool = False  # part_front_wood sobre a malha


KINDS = {
    "mesh": Kind("mesh", shroud=0.08, module_depth=0.022, wood=True),
    "glass": Kind("glass", shroud=0.08, module_depth=0.035, front_fans=3),
    "panoramic": Kind("panoramic", cooler="aio", bottom_fans=3),
    "compact": Kind("panel", board="itx", cooler="low", rear_fan=False),
    "mini": Kind("panel", board="matx", shroud=0.075),
    "full": Kind(
        "mesh", board="eatx", shroud=0.1, top_gap=0.05, module_depth=0.04, front_fans=3, front_fan_radius=FAN140
    ),
}

# Variantes publicadas da família: id -> parâmetros fora do padrão (nomes de build).
FAMILY = {
    "case_mid_mesh": {"kind": "mesh", "height": 0.46},
    "case_mid_glass": {"kind": "glass", "width": 0.22, "height": 0.47},
    "case_panoramic": {"kind": "panoramic", "width": 0.28, "depth": 0.43},
    "case_compact": {"kind": "compact", "width": 0.18, "height": 0.3, "depth": 0.36},
    "case_mini": {"kind": "mini", "width": 0.2, "height": 0.4, "depth": 0.4},
    "case_full": {"kind": "full", "width": 0.24, "height": 0.58, "depth": 0.5},
}
# Orçamento de triângulos de cada variante (a categoria permite 4.000; panorâmico e torre
# completa têm limite próprio no kit, sk.MODEL_BUDGET).
BUDGET = {
    "case_mid_mesh": 3500,
    "case_mid_glass": 3500,
    "case_panoramic": 4500,
    "case_compact": 3000,
    "case_mini": 3000,
    "case_full": 5000,
}


@dataclass(frozen=True)
class Box:
    """Caixa alinhada aos eixos, em coordenadas do Blender."""

    x0: float
    x1: float
    y0: float
    y1: float
    z0: float
    z1: float

    @property
    def size(self) -> tuple[float, float, float]:
        return (self.x1 - self.x0, self.y1 - self.y0, self.z1 - self.z0)

    @property
    def center(self) -> tuple[float, float, float]:
        return ((self.x0 + self.x1) / 2.0, (self.y0 + self.y1) / 2.0, (self.z0 + self.z1) / 2.0)


@dataclass(frozen=True)
class Shell:
    """Corpo de uma torre (clássico e tipos com painel, malha ou vidro na frente), no Blender."""

    width: float
    height: float
    depth: float
    side_x: float  # face da lateral aberta, sob o vidro
    front_y: float  # face da frente do painel, da moldura do módulo ou de trás do vidro da frente
    shell_front_y: float  # face da frente do corpo
    back_y: float
    top_z: float

    @property
    def body_w(self) -> float:
        return self.width / 2.0 - self.side_x

    @property
    def body_cx(self) -> float:
        return (self.side_x + self.width / 2.0) / 2.0

    @property
    def body_h(self) -> float:
        return self.top_z - FOOT_HEIGHT

    @property
    def body_mid_z(self) -> float:
        return FOOT_HEIGHT + self.body_h / 2.0

    @property
    def body_d(self) -> float:
        return self.back_y - self.shell_front_y

    @property
    def body_cy(self) -> float:
        return (self.shell_front_y + self.back_y) / 2.0

    @property
    def front_w(self) -> float:
        """Largura do painel frontal (ou do módulo da frente)."""
        return self.body_w - 2.0 * FRONT_REVEAL

    @property
    def front_h(self) -> float:
        return self.body_h - 2.0 * FRONT_REVEAL

    @property
    def cavity(self) -> Box:
        """Interior visto pela lateral aberta (open_box: moldura de RIM, parede +X de SHELL_WALL)."""
        return Box(
            self.side_x,
            self.width / 2.0 - SHELL_WALL,
            self.shell_front_y + RIM,
            self.back_y - RIM,
            FOOT_HEIGHT + RIM,
            self.top_z - RIM,
        )

    @property
    def module(self) -> Box:
        """Módulo da frente (malha ou vidro), entrando FRONT_TUCK no corpo."""
        return Box(
            self.body_cx - self.front_w / 2.0,
            self.body_cx + self.front_w / 2.0,
            self.front_y,
            self.shell_front_y + FRONT_TUCK,
            self.body_mid_z - self.front_h / 2.0,
            self.body_mid_z + self.front_h / 2.0,
        )

    @property
    def opening(self) -> Box:
        """Abertura do módulo da frente (dentro da moldura), da face da frente ao fundo."""
        module = self.module
        return Box(
            module.x0 + MODULE_RIM,
            module.x1 - MODULE_RIM,
            module.y0,
            module.y1 - MODULE_BACK,
            module.z0 + MODULE_RIM,
            module.z1 - MODULE_RIM,
        )


Fan = tuple[tuple[float, float, float], float, str]  # centro na superfície de apoio (Blender), raio, direção


@dataclass(frozen=True)
class Layout:
    """Interior de um tipo (KINDS): onde fica cada peça, no Blender, e o socket_gpu no site."""

    cavity: Box  # parte do interior que os vidros mostram
    floor_top: float  # topo do que fica no piso (cobertura da fonte ou ventoinhas)
    zone: tuple[float, float]  # zona do processador (z), acima da GPU mais grossa aceita
    board: Box  # placa-mãe
    cpu_y: float
    gpu_socket: tuple[float, float, float]  # sistema do site
    gpu_max: float  # maior GPU (comprimento, m) entre a parede de trás e a da frente
    part_fans: tuple[Fan, ...]  # part_fan_1, part_fan_2, ...
    fixed_fans: tuple[Fan, ...]  # ventoinha de trás e as do radiador
    radiator: Box | None


def gpu_socket_position(width: float, height: float, depth: float) -> tuple[float, float, float]:
    """socket_gpu (clássico) no sistema do site: origem da GPU-base instalada no slot de cima."""
    x = width / 2.0 - SHELL_WALL - GPU_MOBO_CLEARANCE - GPU_HALF_HEIGHT
    y = GPU_BASE_FRACTION * height
    z = -(depth / 2.0 - DETAIL_PROUD - RIM)  # parede de trás, por dentro
    return (round(x, 4), round(y, 4), round(z, 4))


def rear_fan(width: float, height: float, depth: float) -> tuple[Vector, float] | None:
    """Ventoinha de trás (clássico) em coordenadas do Blender: (centro na parede, raio externo
    do anel), ou None quando não cabe entre a GPU mais grossa aceita e o teto da cavidade."""
    x0, x1 = -width / 2.0 + GLASS_THICKNESS, width / 2.0 - SHELL_WALL
    back_y = depth / 2.0 - DETAIL_PROUD - RIM
    ceiling = height - DETAIL_PROUD - RIM
    gpu_top = GPU_BASE_FRACTION * height + sk.GPU_MAX_SLOTS * sk.GPU_SLOT_PITCH  # a GPU mais grossa aceita
    radius = min(FAN_RADIUS, (x1 - x0) / 2.0 - FAN_MARGIN, (ceiling - FAN_MARGIN - gpu_top - FAN_GPU_CLEARANCE) / 2.0)
    if radius < FAN_MIN_RADIUS:
        return None
    return Vector(((x0 + x1) / 2.0, back_y, ceiling - FAN_MARGIN - radius)), radius


def add_fan(
    builder: sk.MeshBuilder,
    center: Sequence[float],
    radius: float,
    facing: str,
    ring_mat: bpy.types.Material,
    dark_mat: bpy.types.Material,
    depth: float = FAN_DEPTH,
) -> None:
    """Ventoinha presa numa superfície (center fica nela): anel aceso, pás curvas e miolo
    escuros. depth: quanto o anel sai da superfície (o clássico usa a rasa, FAN_DEPTH)."""
    turn = Vector((0.0, 0.0, 1.0)).rotation_difference(sk.FACE_DIRECTIONS[facing]).to_matrix().to_4x4()
    inner = radius - FAN_RING
    hub = inner * FAN_HUB
    with builder.transformed(Matrix.Translation(Vector(center)) @ turn):
        # Montada com o eixo em +Z local e a superfície em z = 0 (faces encostadas saem).
        builder.ring(inner, radius, depth, (0.0, 0.0, depth / 2.0), ring_mat, FAN_SEGMENTS, drop=("-z",))
        builder.cylinder(hub, depth * 0.7, (0.0, 0.0, depth * 0.35), dark_mat, segments=12, drop=("-z",))
        for blade in range(FAN_BLADES):
            start = blade * 360.0 / FAN_BLADES
            corners = (
                (hub, start),
                (inner - 0.002, start + BLADE_SWEEP),
                (inner - 0.002, start + BLADE_SWEEP + BLADE_TIP),
                (hub, start + BLADE_ROOT),
            )
            outline = [(r * math.cos(math.radians(a)), r * math.sin(math.radians(a))) for r, a in corners]
            # A tampa virada para a superfície (-z local) nunca aparece: sai.
            builder.prism(outline, BLADE_THICKNESS, (0.0, 0.0, depth * 0.5), dark_mat, axis="z", drop=("-z",))


def fan_row(count: int, radius: float, middle: float) -> list[float]:
    """Centros de count ventoinhas vizinhas em fila, do menor para o maior, em volta de middle."""
    pitch = 2.0 * radius + FAN_GAP
    return [middle + (k - (count - 1) / 2.0) * pitch for k in range(count)]


def classic_shell(width: float, height: float, depth: float) -> Shell:
    """Corpo do clássico (e dos tipos com painel na frente): caixa envolvente exata, com o
    vidro (-X), a tela da frente (-Y), as aberturas de trás (+Y) e a tela do topo saltados."""
    front_y = -depth / 2.0 + DETAIL_PROUD  # face da frente do painel frontal
    return Shell(
        width,
        height,
        depth,
        side_x=-width / 2.0 + GLASS_THICKNESS,
        front_y=front_y,
        shell_front_y=front_y + FRONT_PROUD,
        back_y=depth / 2.0 - DETAIL_PROUD,
        top_z=height - DETAIL_PROUD,
    )


def module_shell(width: float, height: float, depth: float, kind: Kind) -> Shell:
    """Corpo dos tipos com módulo na frente (malha ou vidro), sem detalhes atrás."""
    front_y = -depth / 2.0 + (GLASS_THICKNESS if kind.front == "glass" else 0.0)
    return Shell(
        width,
        height,
        depth,
        side_x=-width / 2.0 + GLASS_THICKNESS,
        front_y=front_y,
        shell_front_y=front_y + kind.module_depth,
        back_y=depth / 2.0,
        top_z=height - DETAIL_PROUD,
    )


def kind_shell(width: float, height: float, depth: float, kind: Kind) -> Shell:
    return classic_shell(width, height, depth) if kind.front == "panel" else module_shell(width, height, depth, kind)


def panoramic_cavity(width: float, height: float, depth: float) -> Box:
    """Câmara principal do panorâmico: do vidro lateral à divisória, do vidro da frente à
    parede de trás, da base ao teto."""
    return Box(
        -width / 2.0 + GLASS_THICKNESS,
        width / 2.0 - PSU_CHAMBER,
        -depth / 2.0 + GLASS_THICKNESS,
        depth / 2.0 - BACK_T,
        FOOT_HEIGHT + BASE_T,
        height - DETAIL_PROUD - TOP_T,
    )


def layout_for(width: float, height: float, depth: float, kind: Kind) -> Layout:
    """Posições do interior do tipo. ValueError se alguma peça não couber nas medidas."""
    radiator = None
    part_fans: list[Fan] = []
    fixed_fans: list[Fan] = []
    if kind.front == "panoramic":
        cavity = panoramic_cavity(width, height, depth)
        rad_w, rad_t, rad_side, rad_end = RAD
        radiator = Box(
            cavity.x0 + rad_side,
            cavity.x0 + rad_side + rad_w,
            cavity.y0 + rad_end,
            cavity.y1 - rad_end,
            cavity.z1 - rad_t,
            cavity.z1,
        )
        upper = radiator.z0 - FAN_BODY - ZONE_MARGIN
    else:
        shell = kind_shell(width, height, depth, kind)
        cavity = shell.cavity
        upper = cavity.z1 - kind.top_gap
    floor_top = cavity.z0 + (FAN_BODY if kind.bottom_fans else kind.shroud)

    zone_z1 = upper - FAN_MARGIN
    zone_z0 = zone_z1 - ZONE[kind.cooler]
    gpu_z = zone_z0 - FAN_GPU_CLEARANCE - sk.GPU_MAX_SLOTS * sk.GPU_SLOT_PITCH
    if gpu_z < floor_top + GPU_FLOOR_GAP:
        raise ValueError(f"gabinete baixo demais para o tipo: a GPU mais grossa não cabe ({gpu_z:.3f} m)")
    gpu_x = cavity.x1 - GPU_MOBO_CLEARANCE - GPU_HALF_HEIGHT
    if gpu_x - GPU_HALF_HEIGHT < cavity.x0 + 0.005:
        raise ValueError("gabinete estreito demais para o tipo: a GPU não cabe até o vidro")
    board_w, board_h = BOARDS[kind.board]
    board_y1 = cavity.y1 - BOARD_EDGE
    if board_y1 - board_w < cavity.y0 + BOARD_EDGE:
        raise ValueError("gabinete raso demais para a placa-mãe do tipo")
    board_z1 = zone_z1 + ZONE_MARGIN
    board_face = cavity.x1 - STANDOFF - BOARD_THICKNESS
    board = Box(board_face, board_face + BOARD_THICKNESS, board_y1 - board_w, board_y1, max(board_z1 - board_h, floor_top), board_z1)
    zone_mid = (zone_z0 + zone_z1) / 2.0

    if kind.rear_fan:
        rear_x = (cavity.x0 + board_face) / 2.0
        radius = min(FAN120, (board_face - cavity.x0) / 2.0 - 0.004, ZONE[kind.cooler] / 2.0 - 0.003)
        fixed_fans.append(((rear_x, cavity.y1, zone_mid), radius, "-y"))
    if kind.cooler == "tower" and board_face - cavity.x0 - TOWER_GLASS_GAP < 2.0 * FAN92:
        raise ValueError("gabinete estreito demais para o cooler torre do tipo")
    if kind.front_fans:
        shell = kind_shell(width, height, depth, kind)
        opening = shell.opening
        radius = kind.front_fan_radius
        if kind.front_fans * (2.0 * radius + FAN_GAP) > opening.z1 - opening.z0 or 2.0 * radius > opening.x1 - opening.x0:
            raise ValueError("a frente do tipo não tem lugar para as ventoinhas")
        in_front = MESH_RECESS + 2.0 * MESH_THICKNESS if kind.front == "mesh" else 0.0  # malha ou vidro
        if opening.y1 - FAN_BODY < opening.y0 + in_front + 0.003:
            raise ValueError("módulo da frente raso demais para as ventoinhas")
        x = (opening.x0 + opening.x1) / 2.0
        for z in reversed(fan_row(kind.front_fans, radius, (opening.z0 + opening.z1) / 2.0)):
            part_fans.append(((x, opening.y1, z), radius, "-y"))
    if kind.bottom_fans:
        x = (cavity.x0 + cavity.x1) / 2.0
        if kind.bottom_fans * (2.0 * FAN120 + FAN_GAP) > cavity.y1 - cavity.y0 - 0.01:
            raise ValueError("gabinete raso demais para as ventoinhas do piso")
        for y in fan_row(kind.bottom_fans, FAN120, (cavity.y0 + cavity.y1) / 2.0):
            part_fans.append(((x, y, cavity.z0), FAN120, "+z"))
    if radiator is not None:
        x, y, _z = radiator.center
        for fan_y in fan_row(3, FAN120, y):
            fixed_fans.append(((x, fan_y, radiator.z0), FAN120, "-z"))

    socket = (round(gpu_x, 4), round(gpu_z, 4), round(-cavity.y1, 4))
    gpu_max = math.floor((cavity.y1 - cavity.y0 - 0.005) * 100.0) / 100.0
    return Layout(
        cavity,
        floor_top,
        (zone_z0, zone_z1),
        board,
        board_y1 - CPU_FROM_BACK[kind.board],
        socket,
        gpu_max,
        tuple(part_fans),
        tuple(fixed_fans),
        radiator,
    )


def site_point(point: Sequence[float]) -> tuple[float, float, float]:
    """Ponto do Blender no sistema do site, arredondado para o manifesto."""
    x, y, z = point
    return (round(x, 4), round(z, 4), round(-y, 4))


def detail_sockets(width: float, height: float, depth: float, kind_name: str) -> list[tuple[str, tuple[float, float, float]]]:
    """Encaixes do interior detalhado (sistema do site), na ordem do manifesto.

    Placa-mãe: socket_mb_<tamanho> no canto de cima e de trás do plano de montagem, um por
    tamanho que cabe (todos no mesmo ponto). Fonte: socket_psu no centro da borda de baixo
    da face de trás. Ventoinhas e radiadores: no centro da face de montagem. GPU vertical:
    socket_gpu_vertical, onde fica o socket_pcie da GPU girada. socket_floor e
    socket_floor_vertical: no meio do piso onde termina o cabo da GPU no slot e o da GPU na
    vertical (só a altura importa). Giros em STYLE_KIT, "Interior do PC".

    Nas medidas publicadas cabe tudo o que a linha de DETAIL pede; em outras medidas (uma
    variante mais baixa ou mais rasa), as ventoinhas da parede da frente e do teto e os
    radiadores ficam só até onde cabem, e sem lugar nem para a ITX o gabinete fica sem
    encaixes do interior. ValueError se as ventoinhas do módulo da frente não couberem."""
    detail = DETAIL[kind_name]
    if kind_name == CLASSIC:
        shell = classic_shell(width, height, depth)
        cavity, board_kind, rear, part_fans, radiator = shell.cavity, "atx", True, (), None
        floor = cavity.z0 + PSU_HEIGHT["atx"] + DETAIL_MARGIN / 2.0  # a fonte fica à mostra, atrás e embaixo
        front_floor = cavity.z0  # a fonte fica atrás: na frente, as peças vão até o piso
        board_floor = floor
    else:
        kind = KINDS[kind_name]
        layout = layout_for(width, height, depth, kind)
        shell = kind_shell(width, height, depth, kind) if kind.front != "panoramic" else None
        cavity, board_kind, rear, part_fans, radiator = layout.cavity, kind.board, kind.rear_fan, layout.part_fans, layout.radiator
        floor = cavity.z0 + DETAIL_FAN_DEPTH + DETAIL_MARGIN if kind.bottom_fans else layout.floor_top
        front_floor = floor
        board_floor = cavity.z0 if kind.bottom_fans else floor
    # Cabo da GPU no slot: desce ao lado do vidro, até a cobertura (no clássico, o piso; no
    # panorâmico, a base ao lado das ventoinhas do piso). O da GPU na vertical desce atrás dela
    # até o piso onde o riser fica (no panorâmico, sobre as ventoinhas do piso).
    cable_floor = cavity.z0 if kind_name != CLASSIC and KINDS[kind_name].bottom_fans else front_floor
    vertical_cable_floor = floor if kind_name != CLASSIC and KINDS[kind_name].bottom_fans else front_floor
    plane = cavity.x1 - STANDOFF
    center_x = (cavity.x0 + cavity.x1) / 2.0
    board_rear = cavity.y1 - BOARD_EDGE
    if detail.board_gap is None:  # logo acima da fonte, sem passar do teto numa variante mais baixa
        board_top = min(board_floor + BOARDS["atx"][1], cavity.z1 - DETAIL_MARGIN)
    else:
        board_top = cavity.z1 - detail.board_gap
    sockets: list[tuple[str, tuple[float, float, float]]] = []
    for size in SMALLER_BOARDS[board_kind]:
        board_y, board_z = BOARDS[size]
        if board_top - board_z >= board_floor - 1e-9 and board_rear - board_y >= cavity.y0 + DETAIL_MARGIN:
            sockets.append((f"socket_mb_{size}", (plane, board_rear, board_top)))
    if not sockets:
        return []  # variante baixa demais até para a ITX: fica sem interior detalhado (só o de longe)
    if detail.psu == "floor":
        # Sob a cobertura a fonte afunda no piso (fica escondida), sem passar do fundo do corpo.
        psu_z = min(cavity.z0, max(FOOT_HEIGHT + 0.0005, floor - PSU_HEIGHT["atx"] - DETAIL_MARGIN / 2.0))
        sockets.append(("socket_psu", (center_x, cavity.y1, psu_z)))
    elif detail.psu == "sfx":
        board_front = board_rear - BOARDS[board_kind][0]
        sockets.append(("socket_psu", (center_x, board_front - DETAIL_MARGIN, cavity.z1 - PSU_HEIGHT["sfx"] - DETAIL_MARGIN / 2.0)))
    half = DETAIL_FAN_SIZE[FAN120] / 2.0  # meia ventoinha de 120 mm (fan_120)
    if detail.module_fans:
        opening = shell.opening
        in_front = MESH_RECESS + 2.0 * MESH_THICKNESS if KINDS[kind_name].front == "mesh" else 0.0
        face = max(opening.y1 - DETAIL_FAN_DEPTH, opening.y0 + in_front + 0.003)
        # Módulo mais raso que a ventoinha (case_full: 3 mm): o fundo dela entra na parede de
        # trás do módulo, que é maciça (MODULE_BACK), sem aparecer do outro lado.
        if face + DETAIL_FAN_DEPTH > opening.y1 + MODULE_BACK - 0.003:
            raise ValueError("módulo da frente raso demais para as ventoinhas do interior detalhado")
        # Mesma fila das part_fan_N (de cima para baixo), com o passo das ventoinhas de verdade.
        size = DETAIL_FAN_SIZE[KINDS[kind_name].front_fan_radius]
        zs = list(reversed(fan_row(len(part_fans), size / 2.0, (opening.z0 + opening.z1) / 2.0)))
        if zs[0] + size / 2.0 > shell.module.z1 or zs[-1] - size / 2.0 < shell.module.z0:
            raise ValueError("as ventoinhas do módulo da frente não cabem no tipo")
        for index, ((x, _y, _z), z) in enumerate(zip([fan[0] for fan in part_fans], zs), start=1):
            sockets.append((f"socket_fan_front_{index}", (x, face, z)))
    front_fans = detail.front_fans
    while front_fans and front_floor + DETAIL_MARGIN + 2.0 * half + (front_fans - 1) * DETAIL_FAN_PITCH > cavity.z1:
        front_fans -= 1  # variante mais baixa: só as que cabem
    for index in range(front_fans):
        z = front_floor + DETAIL_MARGIN + half + (front_fans - 1 - index) * DETAIL_FAN_PITCH
        sockets.append((f"socket_fan_front_{index + 1}", (center_x, cavity.y0, z)))
    top_x = plane - TOP_FAN_FROM_BOARD
    if radiator is not None:
        # Sob o radiador do panorâmico: as do radiador simplificado, a 120 mm de passo (lado a lado).
        top_x = radiator.center[0]
        top_ys = list(fan_row(detail.top_fans, FAN120, radiator.center[1]))
    else:
        top_ys = [cavity.y1 - DETAIL_MARGIN - half - k * DETAIL_FAN_PITCH for k in range(detail.top_fans)]
        top_ys = [y for y in top_ys if y - half >= cavity.y0 + DETAIL_MARGIN]  # variante mais rasa: só as que cabem
    for index, y in enumerate(top_ys, start=1):
        sockets.append((f"socket_fan_top_{index}", (top_x, y, cavity.z1)))
    if rear:
        rear_x = max(plane - REAR_FAN_FROM_BOARD, cavity.x0 + DETAIL_MARGIN + half)
        sockets.append(("socket_fan_rear", (rear_x, cavity.y1, board_top - CPU_BELOW_TOP)))
    for index, (center, _radius, facing) in enumerate(part_fans, start=1):
        if facing == "+z":
            sockets.append((f"socket_fan_bottom_{index}", tuple(center)))
    # Radiadores: o maior da linha de DETAIL que couber (variante menor: um menor, ou nenhum).
    for fans in range(detail.rad_top, 0, -1):
        length = DETAIL_RADIATOR[fans]
        y = radiator.center[1] if radiator is not None else cavity.y1 - DETAIL_MARGIN - length / 2.0
        if y - length / 2.0 >= cavity.y0:
            sockets.append(("socket_rad_top", (top_x, y, cavity.z1)))
            break
    for fans in range(detail.rad_front, 0, -1):
        length = DETAIL_RADIATOR[fans]
        z = front_floor + DETAIL_MARGIN + length / 2.0
        if z + length / 2.0 <= cavity.z1:
            sockets.append(("socket_rad_front", (center_x, cavity.y0, z)))
            break
    if detail.vertical_gpu:
        gpu_x, gpu_z = VERTICAL_GPU
        sockets.append(("socket_gpu_vertical", (cavity.x0 + gpu_x, cavity.y1, floor + gpu_z)))
    # Pisos onde terminam os cabos da GPU (no slot e na vertical).
    sockets.append(("socket_floor", (center_x, (cavity.y0 + cavity.y1) / 2.0, cable_floor)))
    if detail.vertical_gpu:
        sockets.append(("socket_floor_vertical", (center_x, (cavity.y0 + cavity.y1) / 2.0, vertical_cable_floor)))
    return [(name, site_point(point)) for name, point in sockets]


def check(width: float, height: float, depth: float, kind: str = DEFAULT_KIND) -> None:
    """Recusa medidas fora da faixa (roda antes de limpar a cena de trabalho)."""
    sk.finite_positive(width=width, height=height, depth=depth)
    if width < 0.14 or height < 0.25 or depth < 0.25:
        raise ValueError("gabinete pequeno demais: mínimo 0,14 x 0,25 x 0,25 m")
    if width > 0.35 or height > 0.75 or depth > 0.7:
        raise ValueError("gabinete grande demais: máximo 0,35 x 0,75 x 0,70 m")
    if kind != CLASSIC and kind not in KINDS:
        raise ValueError(f"tipo desconhecido: {kind!r} (use {', '.join((CLASSIC, *KINDS))})")
    detail_sockets(width, height, depth, kind)  # confere também o layout simplificado do tipo


@dataclass(frozen=True)
class Materials:
    paint: bpy.types.Material
    dark: bpy.types.Material  # telas de ventilação, pés, placa-mãe, pás e miolo das ventoinhas
    accent: bpy.types.Material
    rgb: bpy.types.Material
    interior: bpy.types.Material
    glass: bpy.types.Material
    metal: bpy.types.Material | None = None  # cooler, memória, radiador (só nos tipos)
    mesh: bpy.types.Material | None = None
    wood: bpy.types.Material | None = None


def materials(model_id: str, color: str, kind: Kind | None = None) -> Materials:
    """Materiais do gabinete; os dos tipos (metal, malha, madeira) só quando o tipo usa."""
    paint = sk.paint_main(color, roughness=0.6, metallic=0.1)
    dark = sk.material(f"{model_id}_vent", "screen_off", roughness=0.9, metallic=0.0)
    accent = sk.material(f"{model_id}_light", "accent", roughness=0.6, metallic=0.0)
    rgb = sk.emissive("emissive_rgb")
    interior = sk.material(f"{model_id}_interior", INTERIOR_COLOR, roughness=0.9, metallic=0.0)
    glass = sk.glass(f"{model_id}_glass")
    if kind is None:
        return Materials(paint, dark, accent, rgb, interior, glass)
    return Materials(
        paint,
        dark,
        accent,
        rgb,
        interior,
        glass,
        metal=sk.material(f"{model_id}_metal", "neutral_gray", roughness=0.6, metallic=0.2),
        mesh=sk.material(f"{model_id}_mesh", "body_dark", roughness=0.8, metallic=0.1) if kind.front == "mesh" else None,
        wood=sk.material(f"{model_id}_wood", "wood", roughness=0.8, metallic=0.0) if kind.wood else None,
    )


def body_shell(case: sk.MeshBuilder, shell: Shell, mats: Materials) -> None:
    """Corpo oco: lateral -X aberta numa moldura, cavidade escura até a parede +X."""
    case.open_box(
        (shell.body_w, shell.body_d, shell.body_h),
        (shell.body_cx, shell.body_cy, shell.body_mid_z),
        mats.paint,
        mats.interior,
        side="-x",
        rim=RIM,
        wall=SHELL_WALL,
        bevel=BODY_BEVEL,
    )


def panel_front(case: sk.MeshBuilder, shell: Shell, mats: Materials) -> None:
    """Painel frontal um pouco menor que o corpo, saltado para a frente, com a tela de
    ventilação escura e a faixa de luz vertical do lado do vidro."""
    front_w, front_h = shell.front_w, shell.front_h
    case.box(
        (front_w, FRONT_PROUD + FRONT_TUCK, front_h),
        (shell.body_cx, shell.front_y + (FRONT_PROUD + FRONT_TUCK) / 2.0, shell.body_mid_z),
        mats.paint,
        bevel=FRONT_BEVEL,
        drop=("+y",),
    )
    vent_w = front_w - 2.0 * VENT_BORDER[0]
    vent_h = front_h - 2.0 * VENT_BORDER[1]
    case.box(
        (vent_w, 2.0 * DETAIL_PROUD, vent_h),
        (shell.body_cx + VENT_BORDER[0] / 2.0, shell.front_y, shell.body_mid_z),
        mats.dark,
        drop=("+y",),
    )
    light_x = shell.body_cx - front_w / 2.0 + VENT_BORDER[0] / 2.0 + LIGHT_WIDTH / 2.0
    case.box(
        (LIGHT_WIDTH, 2.0 * DETAIL_PROUD, vent_h),
        (light_x, shell.front_y, shell.body_mid_z),
        mats.rgb,
        drop=("+y",),
    )


def top_details(case: sk.MeshBuilder, shell: Shell, mats: Materials) -> None:
    """Topo: tela de ventilação atrás e botão de ligar na frente."""
    top_vent_d = shell.body_d * TOP_VENT[1]
    case.box(
        (shell.body_w - TOP_VENT[0], top_vent_d, 2.0 * DETAIL_PROUD),
        (shell.body_cx, shell.back_y - BODY_BEVEL - 0.02 - top_vent_d / 2.0, shell.top_z),
        mats.dark,
        drop=("-z",),
    )
    case.cylinder(
        BUTTON_RADIUS,
        2.0 * DETAIL_PROUD,
        (shell.body_cx + shell.body_w / 4.0, shell.shell_front_y + 0.035, shell.top_z),
        mats.accent,
        segments=12,
    )


def rear_details(case: sk.MeshBuilder, shell: Shell, mats: Materials) -> None:
    """Traseira: saída do cooler e abertura da fonte, escuras."""
    body_w = shell.body_w
    case.box(
        (body_w * 0.55, 2.0 * DETAIL_PROUD, body_w * 0.55),
        (shell.body_cx - body_w * 0.08, shell.back_y, shell.top_z - 0.05 - body_w * 0.275),
        mats.dark,
        drop=("-y",),
    )
    case.box(
        (body_w * 0.7, 2.0 * DETAIL_PROUD, 0.075),
        (shell.body_cx, shell.back_y, FOOT_HEIGHT + 0.06),
        mats.dark,
        drop=("-y",),
    )


def feet(case: sk.MeshBuilder, center: tuple[float, float], size: tuple[float, float], hide: float, mat: bpy.types.Material) -> None:
    """Pés de borracha sob a base de tamanho size (x, y) centrada em center; entram hide na
    base (a altura do chanfro, escondidos)."""
    foot_w, foot_d = FOOT_SIZE
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            case.box(
                (foot_w, foot_d, FOOT_HEIGHT + hide),
                (
                    center[0] + sx * (size[0] / 2.0 - FOOT_INSET[0]),
                    center[1] + sy * (size[1] / 2.0 - FOOT_INSET[1]),
                    (FOOT_HEIGHT + hide) / 2.0,
                ),
                mat,
                bevel=0.006,
                bevel_edges="vertical",
                drop=("+z", "-z"),
            )


@dataclass(frozen=True)
class Span:
    """Contorno de vidro e tampa na lateral -X: centro e tamanho em y e z."""

    y_mid: float
    z_mid: float
    depth: float
    height: float


def side_parts(
    scene: bpy.types.Scene,
    side_x: float,
    span: Span,
    mats: Materials,
    glass_drop: tuple[str, ...] = ("+x",),
) -> list[bpy.types.Object]:
    """part_glass_panel e part_side_panel no mesmo lugar, por fora de side_x, cobrindo span:
    a tampa sólida 1 mm por dentro do vidro."""
    glass_part = sk.MeshBuilder()
    glass_part.box(
        (GLASS_THICKNESS, span.depth, span.height),
        (side_x - GLASS_THICKNESS / 2.0, span.y_mid, span.z_mid),
        mats.glass,
        drop=glass_drop,
    )
    side_part = sk.MeshBuilder()
    side_part.box(
        (SIDE_PANEL_THICKNESS, span.depth, span.height),
        (side_x - SIDE_PANEL_THICKNESS / 2.0, span.y_mid, span.z_mid),
        mats.paint,
        bevel=SIDE_PANEL_BEVEL,
        drop=("+x",),
    )
    return [glass_part.to_object("part_glass_panel", scene), side_part.to_object("part_side_panel", scene)]


def classic_side_span(shell: Shell) -> Span:
    """Vidro e tampa: o contorno da abertura mais GLASS_OVERLAP, apoiados na moldura."""
    return Span(
        shell.body_cy,
        shell.body_mid_z,
        shell.body_d - 2.0 * (RIM - GLASS_OVERLAP),
        shell.body_h - 2.0 * (RIM - GLASS_OVERLAP),
    )


def build_classic(
    scene: bpy.types.Scene, model_id: str, width: float, height: float, depth: float, color: str
) -> list[bpy.types.Object]:
    """O modelo-base: corpo oco, painel frontal, vidro, tampa lateral e encaixe da GPU."""
    mats = materials(model_id, color)
    shell = classic_shell(width, height, depth)
    case = sk.MeshBuilder()
    body_shell(case, shell, mats)
    panel_front(case, shell, mats)
    top_details(case, shell, mats)
    rear_details(case, shell, mats)
    feet(case, (shell.body_cx, shell.body_cy), (shell.body_w, shell.body_d), BODY_BEVEL, mats.dark)
    objects = [case.to_object(f"{model_id}_body", scene)]
    # Ventoinha de exaustão por dentro, com o anel aceso (RGB), vista pelo vidro: o interior
    # simplificado do clássico (<id>_lod_interior).
    fan = rear_fan(width, height, depth)
    if fan is not None:
        inner = sk.MeshBuilder()
        add_fan(inner, *fan, "-y", mats.rgb, mats.dark)
        objects.append(inner.to_object(f"{model_id}_lod_interior", scene))
    objects.extend(side_parts(scene, shell.side_x, classic_side_span(shell), mats))
    objects.append(sk.socket("socket_gpu", gpu_socket_position(width, height, depth), scene))
    objects.extend(sk.socket(name, position, scene) for name, position in detail_sockets(width, height, depth, CLASSIC))
    return objects


def module_front(case: sk.MeshBuilder, shell: Shell, kind: Kind, mats: Materials) -> None:
    """Módulo da frente: moldura em paint_main com o fundo escuro e, na abertura, a malha
    (barras cruzadas, furos de verdade) ou o vidro (com entrada de ar na lateral -X)."""
    module = shell.module
    case.open_box(module.size, module.center, mats.paint, mats.dark, side="-y", rim=MODULE_RIM, wall=MODULE_BACK, bevel=FRONT_BEVEL)
    opening = shell.opening
    open_w, _open_d, open_h = opening.size
    open_x, _y, open_z = opening.center
    if kind.front == "glass":
        case.box(
            (module.x1 - module.x0, GLASS_THICKNESS, module.z1 - module.z0),
            (open_x, module.y0 - GLASS_THICKNESS / 2.0, open_z),
            mats.glass,
            drop=("+y",),
        )
        intake_d, intake_h = SIDE_INTAKE
        case.box(
            (2.0 * DETAIL_PROUD, kind.module_depth * intake_d, open_h * intake_h),
            (module.x0, module.y0 + kind.module_depth / 2.0, open_z),
            mats.dark,
            drop=("+x",),
        )
        return
    # Malha: barras horizontais na frente e verticais logo atrás, com as pontas na moldura.
    mesh_y = module.y0 + MESH_RECESS
    rows = max(1, round(open_h / MESH_PITCH))
    for k in range(rows):
        case.box(
            (open_w, MESH_THICKNESS, MESH_BAR),
            (open_x, mesh_y + MESH_THICKNESS / 2.0, opening.z0 + open_h * (k + 0.5) / rows),
            mats.mesh,
            drop=("+y", "-x", "+x"),
        )
    columns = max(1, round(open_w / MESH_PITCH))
    for k in range(columns):
        case.box(
            (MESH_BAR, MESH_THICKNESS, open_h),
            (opening.x0 + open_w * (k + 0.5) / columns, mesh_y + 1.5 * MESH_THICKNESS, open_z),
            mats.mesh,
            drop=("+y", "-z", "+z"),
        )


def wood_part(scene: bpy.types.Scene, shell: Shell, mats: Materials) -> bpy.types.Object:
    """part_front_wood: ripas verticais de madeira sobre a malha, dentro do rebaixo da moldura."""
    opening = shell.opening
    open_w, _open_d, open_h = opening.size
    depth = MESH_RECESS - 0.0015
    slats = sk.MeshBuilder()
    for k in range(WOOD_SLATS):
        slats.box(
            (WOOD_WIDTH, depth, open_h),
            (opening.x0 + open_w * (k + 0.5) / WOOD_SLATS, opening.y0 + 0.0005 + depth / 2.0, opening.center[2]),
            mats.wood,
            drop=("+y", "-z", "+z"),
        )
    return slats.to_object("part_front_wood", scene)


def panoramic_shell(case: sk.MeshBuilder, width: float, height: float, depth: float, layout: Layout, mats: Materials) -> Span:
    """Aquário: base e teto (moldura dos vidros), câmara da fonte à direita (a face -X é a
    divisória escura), parede de trás e o vidro da frente (fixo). Devolve o contorno do
    vidro lateral. Base, teto e câmara recuam DETAIL_PROUD na frente: a faixa de luz da
    câmara e o vidro da frente chegam à face da frente da caixa envolvente."""
    cavity = layout.cavity
    half_w, half_d = width / 2.0, depth / 2.0
    top_z = height - DETAIL_PROUD
    frame_d = depth - DETAIL_PROUD
    frame_y = DETAIL_PROUD / 2.0
    span_h = cavity.z1 - cavity.z0
    mid_z = (cavity.z0 + cavity.z1) / 2.0
    case.box(
        (width, frame_d, BASE_T),
        (0.0, frame_y, FOOT_HEIGHT + BASE_T / 2.0),
        mats.paint,
        bevel=PANO_BEVEL,
        side_mats={"+z": mats.interior},
    )
    case.box(
        (width, frame_d, TOP_T),
        (0.0, frame_y, top_z - TOP_T / 2.0),
        mats.paint,
        bevel=PANO_BEVEL,
        side_mats={"-z": mats.interior},
    )
    case.box(
        (half_w - cavity.x1, frame_d, span_h),
        ((cavity.x1 + half_w) / 2.0, frame_y, mid_z),
        mats.paint,
        bevel=PANO_BEVEL,
        bevel_edges="vertical",
        drop=("+z", "-z"),
        side_mats={"-x": mats.interior},
    )
    case.box(
        (cavity.x1 + half_w, BACK_T, span_h),
        ((cavity.x1 - half_w) / 2.0, half_d - BACK_T / 2.0, mid_z),
        mats.paint,
        drop=("+z", "-z", "+x"),
        side_mats={"-y": mats.interior},
    )
    # Vidro da frente: entra nos chanfros da base, do teto e da câmara, que ficam atrás dele.
    glass_x1 = cavity.x1 + PANO_BEVEL
    case.box(
        (glass_x1 - cavity.x0, GLASS_THICKNESS, span_h + 2.0 * PANO_BEVEL),
        ((cavity.x0 + glass_x1) / 2.0, -half_d + GLASS_THICKNESS / 2.0, mid_z),
        mats.glass,
        drop=("+y", "-x", "+x", "+z", "-z"),
    )
    # Faixa de luz vertical na frente da câmara da fonte, ao lado do vidro.
    case.box(
        (LIGHT_WIDTH, 2.0 * DETAIL_PROUD, span_h * 0.8),
        (cavity.x1 + PANO_BEVEL + 0.01 + LIGHT_WIDTH / 2.0, -half_d + DETAIL_PROUD, mid_z),
        mats.rgb,
        drop=("+y",),
    )
    # Topo: tela sobre o radiador e botão de ligar sobre a câmara da fonte.
    radiator = layout.radiator
    rad_x, rad_y, _z = radiator.center
    case.box(
        (radiator.x1 - radiator.x0, (radiator.y1 - radiator.y0) * 0.9, 2.0 * DETAIL_PROUD),
        (rad_x, rad_y, top_z),
        mats.dark,
        drop=("-z",),
    )
    case.cylinder(BUTTON_RADIUS, 2.0 * DETAIL_PROUD, ((cavity.x1 + half_w) / 2.0, -half_d + 0.035, top_z), mats.accent, segments=12)
    feet(case, (0.0, frame_y), (width, frame_d), PANO_BEVEL, mats.dark)
    return Span((cavity.y1 - half_d) / 2.0, mid_z, cavity.y1 + half_d, span_h + 2.0 * PANO_BEVEL)


def add_ring(
    builder: sk.MeshBuilder, center: Sequence[float], radii: tuple[float, float], depth: float, facing: str, mat: bpy.types.Material
) -> None:
    """Anel raso preso numa superfície (center fica nela), virado para facing."""
    turn = Vector((0.0, 0.0, 1.0)).rotation_difference(sk.FACE_DIRECTIONS[facing]).to_matrix().to_4x4()
    with builder.transformed(Matrix.Translation(Vector(center)) @ turn):
        builder.ring(radii[0], radii[1], depth, (0.0, 0.0, depth / 2.0), mat, FAN_SEGMENTS, drop=("-z",))


def psu_shroud(case: sk.MeshBuilder, layout: Layout, kind: Kind, mats: Materials) -> None:
    """Cobertura da fonte, no corpo: fica também com o interior detalhado."""
    if kind.shroud:
        cavity = layout.cavity
        shroud = Box(cavity.x0 + 0.002, cavity.x1, cavity.y0, cavity.y1, cavity.z0, layout.floor_top)
        case.box(shroud.size, shroud.center, mats.paint, drop=("+x", "-z", "+y", "-y"))


def interior(case: sk.MeshBuilder, layout: Layout, kind: Kind, mats: Materials) -> None:
    """O interior simplificado de longe (<id>_lod_interior): placa-mãe, cooler, memória,
    radiador e ventoinhas fixas."""
    cavity, board = layout.cavity, layout.board
    case.box(board.size, board.center, mats.dark, drop=("+x",))
    face = board.x0
    zone_z0, zone_z1 = layout.zone
    zone_mid = (zone_z0 + zone_z1) / 2.0
    cpu_y = layout.cpu_y
    if kind.cooler == "tower":
        height, thick, cap = TOWER
        height = min(height, face - cavity.x0 - TOWER_GLASS_GAP)
        block = Box(face - height, face, cpu_y - thick / 2.0, cpu_y + thick / 2.0, zone_z0, zone_z1 - cap)
        case.box(block.size, block.center, mats.metal, drop=("+x",))
        top = Box(block.x0, face, block.y0, block.y1, block.z1, zone_z1)
        case.box(top.size, top.center, mats.dark, drop=("+x", "-z"))
        radius = min(FAN120, height / 2.0 - 0.003, (zone_z1 - zone_z0) / 2.0 - 0.003)
        add_fan(case, ((block.x0 + face) / 2.0, block.y0, zone_mid), radius, "-y", mats.rgb, mats.dark, FAN_BODY)
        ram_front = block.y0 - FAN_BODY - RAM[3]
    elif kind.cooler == "low":
        height, side, fan_depth = LOW
        block = Box(face - height, face, cpu_y - side / 2.0, cpu_y + side / 2.0, zone_mid - side / 2.0, zone_mid + side / 2.0)
        case.box(block.size, block.center, mats.metal, drop=("+x",))
        add_fan(case, (block.x0, cpu_y, zone_mid), FAN92, "-x", mats.rgb, mats.dark, fan_depth)
        ram_front = board.y0 + RAM_FRONT + 2.0 * RAM[2]
    else:  # bomba do water cooler, com o anel aceso na tampa
        height, side, cap_radius, cap_h = PUMP
        block = Box(face - height, face, cpu_y - side / 2.0, cpu_y + side / 2.0, zone_mid - side / 2.0, zone_mid + side / 2.0)
        case.box(block.size, block.center, mats.dark, drop=("+x",))
        case.cylinder(cap_radius, cap_h, (block.x0 - cap_h / 2.0, cpu_y, zone_mid), mats.metal, segments=FAN_SEGMENTS, axis="x", drop=("+x",))
        inner, outer, ring_h = PUMP_RING
        add_ring(case, (block.x0 - cap_h, cpu_y, zone_mid), (inner, outer), ring_h, "-x", mats.rgb)
        ram_front = block.y0 - RAM[3]
    # Dois pentes de memória na frente do processador, com o topo (virado para o vidro) aceso.
    ram_h, ram_t, ram_pitch, _gap = RAM
    for k in range(2):
        y = ram_front - k * ram_pitch - ram_t / 2.0
        stick = Box(face - ram_h, face, y - ram_t / 2.0, y + ram_t / 2.0, zone_z0 + 0.003, zone_z1 - 0.003)
        case.box(stick.size, stick.center, mats.metal, drop=("+x",))
        light = Box(stick.x0 - RAM_LIGHT, stick.x0, stick.y0, stick.y1, stick.z0, stick.z1)
        case.box(light.size, light.center, mats.rgb, drop=("+x",))
    if layout.radiator is not None:
        radiator = layout.radiator
        case.box(radiator.size, radiator.center, mats.metal, drop=("+z",))
    for center, radius, facing in layout.fixed_fans:
        add_fan(case, center, radius, facing, mats.rgb, mats.dark, FAN_BODY)


def build_kind(
    scene: bpy.types.Scene, model_id: str, width: float, height: float, depth: float, color: str, kind: Kind
) -> list[bpy.types.Object]:
    """Um tipo de KINDS: corpo, frente, interior, vidro e tampa, ventoinhas part_fan_N,
    ripas de madeira (part_front_wood) e socket_gpu."""
    mats = materials(model_id, color, kind)
    layout = layout_for(width, height, depth, kind)
    case = sk.MeshBuilder()
    if kind.front == "panoramic":
        span = panoramic_shell(case, width, height, depth, layout, mats)
        side_x = layout.cavity.x0
        glass_drop: tuple[str, ...] = ("+x", "+y", "+z", "-z")  # a ponta da frente fica: é o canto sem coluna
    else:
        shell = kind_shell(width, height, depth, kind)
        body_shell(case, shell, mats)
        if kind.front == "panel":
            panel_front(case, shell, mats)
        else:
            module_front(case, shell, kind, mats)
        top_details(case, shell, mats)
        if kind.front == "panel":
            rear_details(case, shell, mats)
        feet(case, (shell.body_cx, shell.body_cy), (shell.body_w, shell.body_d), BODY_BEVEL, mats.dark)
        span = classic_side_span(shell)
        side_x = shell.side_x
        glass_drop = ("+x",)
    psu_shroud(case, layout, kind, mats)
    inner = sk.MeshBuilder()
    interior(inner, layout, kind, mats)
    objects = [case.to_object(f"{model_id}_body", scene), inner.to_object(f"{model_id}_lod_interior", scene)]
    objects.extend(side_parts(scene, side_x, span, mats, glass_drop))
    for index, (center, radius, facing) in enumerate(layout.part_fans, start=1):
        fan = sk.MeshBuilder()
        add_fan(fan, center, radius, facing, mats.rgb, mats.dark, FAN_BODY)
        objects.append(fan.to_object(f"part_fan_{index}", scene))
    if kind.wood:
        objects.append(wood_part(scene, kind_shell(width, height, depth, kind), mats))
    objects.append(sk.socket("socket_gpu", layout.gpu_socket, scene))
    objects.extend(sk.socket(name, position, scene) for name, position in detail_sockets(width, height, depth, name_of(kind)))
    return objects


def name_of(kind: Kind) -> str:
    return next(name for name, value in KINDS.items() if value is kind)


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    width: float = DEFAULT_WIDTH,
    height: float = DEFAULT_HEIGHT,
    depth: float = DEFAULT_DEPTH,
    color: str = DEFAULT_COLOR,
    kind: str = DEFAULT_KIND,
) -> list[bpy.types.Object]:
    """Monta o gabinete do tipo na cena de trabalho e devolve os objetos do modelo."""
    check(width, height, depth, kind)
    if kind == CLASSIC:
        objects = build_classic(scene, model_id, width, height, depth, color)
    else:
        objects = build_kind(scene, model_id, width, height, depth, color, KINDS[kind])
    limit = BUDGET.get(model_id)
    triangles = sk.count_triangles(objects)
    if limit is not None and triangles > limit:
        raise RuntimeError(f"{model_id}: {triangles} triângulos, acima do orçamento de {limit}")
    return objects


def make_parser() -> sk.ArgumentParser:
    """Parâmetros do gabinete (os nomes são os argumentos de build)."""
    parser = sk.base_parser(
        MODEL,
        "Família de gabinetes do Setupscape. Variantes publicadas, que o --id completa "
        "sozinho: " + ", ".join(FAMILY),
        color=DEFAULT_COLOR,
    )
    parser.add_argument("--width", type=float, default=DEFAULT_WIDTH, help="largura em metros (eixo x do site)")
    parser.add_argument("--height", type=float, default=DEFAULT_HEIGHT, help="altura em metros, com os pés")
    parser.add_argument("--depth", type=float, default=DEFAULT_DEPTH, help="profundidade em metros (eixo z do site)")
    parser.add_argument(
        "--kind",
        default=DEFAULT_KIND,
        choices=(CLASSIC, *KINDS),
        help="tipo: classic (o modelo-base) ou um dos tipos da rodada 3c",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica o gabinete. Devolve None quando só a ajuda (--help) foi pedida."""
    parser = make_parser()
    args = list(sk.script_args() if argv is None else argv)
    if not {"-h", "--help"} & set(args):
        args = sk.family_args(parser, args, FAMILY)
    return sk.run(MODEL, parser, check, build, args)


if __name__ == "__main__":
    main()

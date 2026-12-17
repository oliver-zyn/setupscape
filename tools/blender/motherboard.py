"""motherboard: placa-mãe do Setupscape (peça interna, tarefa 012).

Modelo-base mb_atx (305 x 244 mm); variantes mb_matx (244 x 244 mm) e mb_itx (170 x 170 mm).
Placa de circuito em paint_main (o site recolore; padrão body_dark), dissipadores (VRM,
chipset e M.2), tampa do painel traseiro e soquete do processador em <id>_metal, slots,
conectores e etiqueta do soquete em <id>_dark. Nada de marca: só volumes de placa genérica.

Montada como instalada num gabinete em pé (sistema do site): a placa fica no plano YZ, com
a face dos componentes virada para -X (para o vidro) e o verso em x = 0 (o plano de
montagem, onde ficam os espaçadores). Origem no canto de cima e de trás da placa: ela desce
até y = -altura e vai para a frente (+Z) até z = comprimento. O gabinete tem um encaixe
socket_mb_<tamanho> nesse ponto; a placa entra sem giro.

Encaixes (sistema do site, relativos à origem):
    socket_cpu       topo do processador (centro do IHS): origem dos coolers e da bomba.
    socket_ram_1..4  topo de cada slot de memória, no meio do comprimento (2 na ITX). O
                     pente (ram_stick) entra sem giro: ele sai do slot para -X.
    socket_pcie_x16  borda PCIe da placa de vídeo instalada no slot principal, no plano
                     do suporte (a parede de trás do gabinete, 8 mm atrás da placa). A
                     GPU gira -90 graus em Y e fica com o socket_pcie dela neste ponto.
    socket_24pin     topo do conector de 24 pinos, na borda da frente: o cable_24pin
                     entra sem giro.

Executar: veja tools/blender/README.md. Exemplos:
    blender --background --factory-startup --python tools/blender/motherboard.py
    blender --background --factory-startup --python tools/blender/motherboard.py -- --id mb_itx
"""

from __future__ import annotations

import importlib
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

MODEL_ID = "mb_atx"
# Prévia: a face dos componentes (-X) virada para a câmera.
MODEL = sk.ModelSpec(MODEL_ID, "motherboard", preview_rotation=(0.0, 0.0, 90.0))

DEFAULT_SIZE = "atx"
DEFAULT_COLOR = "body_dark"

# Variantes publicadas: id -> parâmetros fora do padrão (nomes de build).
FAMILY = {
    "mb_matx": {"size": "matx"},
    "mb_itx": {"size": "itx"},
}

# Medidas da placa: (comprimento da traseira à frente, altura), em metros.
BOARDS = {"atx": (0.244, 0.305), "matx": (0.244, 0.244), "itx": (0.17, 0.17)}
SIZES = tuple(BOARDS)

# As posições abaixo usam u (da borda de trás para a frente) e w (da borda de cima para
# baixo), em metros; h é a altura a partir do plano de montagem (verso da placa).
PCB = 0.0016
CPU = {"atx": (0.11, 0.072), "matx": (0.11, 0.072), "itx": (0.085, 0.072)}  # centro do soquete
CPU_FRAME = (0.055, 0.063, 0.0045)  # moldura do soquete: u, w, altura
IHS = (0.04, 0.04, 0.003)  # tampa do processador: u, w, altura
IHS_TOP = PCB + CPU_FRAME[2] + IHS[2]  # socket_cpu (h)
KEEPOUT = 0.047  # raio livre em volta do processador para peças altas (o cooler baixo tem 0,045)
IO_COVER = 0.036  # altura da tampa do painel traseiro
IO_END = {"atx": 0.04, "matx": 0.04, "itx": 0.034}  # fim da tampa do painel traseiro (u)
VRM = 0.03  # altura dos dissipadores de VRM
VRM_TOP = (0.006, 0.024)  # faixa (w) do dissipador de cima
VRM_REAR_END = 0.115  # fim (w) do dissipador de trás
RAM_SLOTS = {"atx": 4, "matx": 4, "itx": 2}
RAM_OFFSET = {"atx": 0.064, "matx": 0.064, "itx": 0.05}  # do processador ao primeiro slot (u)
RAM_PITCH = 0.0095
RAM_SLOT = (0.006, 0.141, 0.0085)  # u, w, altura
RAM_MIDDLE = 0.078  # centro dos slots (w)
SLOT_TOP = PCB + RAM_SLOT[2]  # socket_ram_N (h)
PCIE_W = 0.16  # linha de centro do slot principal (w): o primeiro slot de expansão
PCIE_U0 = 0.043  # começo dos slots PCIe (u)
PCIE_PITCH = sk.GPU_SLOT_PITCH
PCIE_SLOT = (0.0075, 0.011)  # largura (w) e altura
PCIE_LENGTH = {"x16": 0.089, "x1": 0.025}
# Slots de expansão por tamanho: (posição a partir do principal, tipo). O primeiro é o
# principal, com reforço de metal.
EXPANSION = {
    "atx": ((0, "x16"), (1, "x1"), (3, "x16"), (5, "x1")),
    "matx": ((0, "x16"), (1, "x1"), (3, "x16")),
    "itx": ((0, "x16"),),
}
# Do plano de montagem até a borda PCIe da GPU: 0,5 mm acima do topo do slot principal (com o
# reforço de metal), como uma placa encaixada. É 2,4 mm mais perto da placa que o socket_gpu
# do gabinete (GPU_MOBO_CLEARANCE - STANDOFF = 16 mm), que fica como estava para a vista de longe.
GPU_EDGE = PCB + PCIE_SLOT[1] + 0.0005 + 0.0005
BRACKET_BEHIND = 0.008  # do fundo da placa até o plano do suporte da GPU (pc_case_mid.BOARD_EDGE)
PLUG_24 = (0.0095, 0.052, 0.0134)  # conector de 24 pinos: u, w, altura
PLUG_24_W = 0.105  # centro (w)
PLUG_24_EDGE = 0.0085  # da borda da frente ao centro (u)
M2 = {"atx": (0.05, 0.135), "matx": (0.05, 0.135), "itx": (0.04, 0.12)}  # dissipador do M.2 (u)
M2_W = (0.123, 0.147)
M2_H = 0.0065
CHIPSET = {"atx": (0.2, 0.25), "matx": (0.175, 0.225)}  # faixa (w); u de 0,16 a 0,215
CHIPSET_H = 0.009
SATA = {"atx": (0.215, 0.255), "matx": (0.185, 0.225)}  # conectores SATA na borda da frente (w)
HEADERS = ((0.06, 0.08), (0.1, 0.12), (0.17, 0.19))  # conectores da borda de baixo (u)
HOLE_RADIUS = 0.0035
DETAIL = 0.0002  # frisos e anéis saltam isto da face


@dataclass(frozen=True)
class Materials:
    paint: bpy.types.Material
    metal: bpy.types.Material
    dark: bpy.types.Material


def materials(model_id: str, color: str) -> Materials:
    return Materials(
        paint=sk.paint_main(color, roughness=0.75, metallic=0.0),
        metal=sk.material(f"{model_id}_metal", "neutral_gray", roughness=0.6, metallic=0.2),
        dark=sk.material(f"{model_id}_dark", "screen_off", roughness=0.8, metallic=0.0),
    )


def site(u: float, w: float, h: float) -> tuple[float, float, float]:
    """Ponto (u, w, h) da placa no sistema do site, arredondado para o manifest."""
    return (round(-h, 4), round(-w, 4), round(u, 4))


class Board:
    """Monta as peças da placa num MeshBuilder em coordenadas (u, w, h)."""

    def __init__(self, builder: sk.MeshBuilder) -> None:
        self.builder = builder

    def block(
        self,
        u: tuple[float, float],
        w: tuple[float, float],
        h: tuple[float, float],
        mat: bpy.types.Material,
        bevel: float = 0.0,
        hide_base: bool = True,
    ) -> None:
        """Caixa de u[0] a u[1], w[0] a w[1] e h[0] a h[1]; a base (encostada na placa) sai."""
        size = (h[1] - h[0], u[1] - u[0], w[1] - w[0])  # Blender: x = -h, y = -u, z = -w
        center = (-(h[0] + h[1]) / 2.0, -(u[0] + u[1]) / 2.0, -(w[0] + w[1]) / 2.0)
        self.builder.box(size, center, mat, bevel=bevel, drop=("+x",) if hide_base else ())

    def ring(self, u: float, w: float, h: float, mat: bpy.types.Material) -> None:
        """Anel de metal de um furo de fixação, rente à face."""
        self.builder.disc(HOLE_RADIUS, (-h, -u, -w), mat, segments=8, facing="-x")


def heatsinks(board: Board, size: str, mats: Materials) -> None:
    """Tampa do painel traseiro, dissipadores de VRM (em L, em volta do processador) com
    frisos, bobinas na frente deles, chipset e M.2."""
    cpu_u, cpu_w = CPU[size]
    io_end = IO_END[size]
    board.block((0.002, io_end), (0.004, 0.095), (PCB, IO_COVER), mats.metal, bevel=0.002)
    # Portas do painel traseiro; as de baixo param 2 mm antes do backplate da GPU no slot.
    for w0, w1, depth in ((0.095, 0.118, 0.03), (0.12, 0.138, 0.026), (0.14, 0.154, 0.022)):
        board.block((0.0, depth), (w0, w1), (PCB, PCB + 0.014), mats.dark)
    top = (io_end + 0.002, min(cpu_u + 0.055, ram_slot_us(size)[0] - RAM_SLOT[0] / 2.0 - 0.003))
    board.block(top, VRM_TOP, (PCB, VRM), mats.metal, bevel=0.002)
    for k in range(5):
        u = top[0] + (k + 1) * (top[1] - top[0]) / 6.0
        board.block((u - 0.00075, u + 0.00075), (VRM_TOP[0] + 0.002, VRM_TOP[1] - 0.002), (VRM, VRM + DETAIL), mats.dark)
    rear = (io_end + 0.002, cpu_u - KEEPOUT)
    if rear[1] - rear[0] >= 0.008:
        board.block(rear, (VRM_TOP[1], VRM_REAR_END), (PCB, VRM), mats.metal, bevel=0.002)
        for k in range(4):
            w = VRM_TOP[1] + (k + 1) * (VRM_REAR_END - VRM_TOP[1]) / 5.0
            board.block((rear[0] + 0.002, rear[1] - 0.002), (w - 0.00075, w + 0.00075), (VRM, VRM + DETAIL), mats.dark)
    # Bobinas (chokes) do VRM: baixas, na frente do dissipador de cima.
    choke = 0.0075
    start = cpu_u - 0.04
    for k in range(int((top[1] - start) / (choke + 0.0015))):
        u = start + k * (choke + 0.0015)
        board.block((u, u + choke), (VRM_TOP[1] + 0.001, VRM_TOP[1] + 0.001 + choke), (PCB, PCB + 0.006), mats.dark)
    m2 = M2[size]
    board.block(m2, M2_W, (PCB, M2_H), mats.metal, bevel=0.0015)
    board.block((m2[0] + 0.006, m2[1] - 0.006), (M2_W[0] + 0.009, M2_W[0] + 0.011), (M2_H, M2_H + DETAIL), mats.dark)
    if size in CHIPSET:
        board.block((0.16, 0.215), CHIPSET[size], (PCB, CHIPSET_H), mats.metal, bevel=0.002)


def cpu_socket(board: Board, size: str, mats: Materials) -> None:
    """Moldura do soquete e a tampa (IHS) do processador."""
    cpu_u, cpu_w = CPU[size]
    fu, fw, fh = CPU_FRAME
    board.block((cpu_u - fu / 2.0, cpu_u + fu / 2.0), (cpu_w - fw / 2.0, cpu_w + fw / 2.0), (PCB, PCB + fh), mats.dark)
    iu, iw, _ih = IHS
    board.block((cpu_u - iu / 2.0, cpu_u + iu / 2.0), (cpu_w - iw / 2.0, cpu_w + iw / 2.0), (PCB + fh, IHS_TOP), mats.metal, bevel=0.001)
    # Alavanca do soquete, no lado de trás da moldura.
    board.block((cpu_u - fu / 2.0 - 0.003, cpu_u - fu / 2.0 - 0.001), (cpu_w - fw / 2.0, cpu_w + fw / 2.0 - 0.006), (PCB, PCB + 0.003), mats.metal)


def ram_slot_us(size: str) -> list[float]:
    cpu_u = CPU[size][0]
    return [cpu_u + RAM_OFFSET[size] + k * RAM_PITCH for k in range(RAM_SLOTS[size])]


def ram_slots(board: Board, size: str, mats: Materials) -> None:
    """Slots de memória com as travas nas pontas."""
    su, sw, _sh = RAM_SLOT
    w0, w1 = RAM_MIDDLE - sw / 2.0, RAM_MIDDLE + sw / 2.0
    for u in ram_slot_us(size):
        board.block((u - su / 2.0, u + su / 2.0), (w0, w1), (PCB, SLOT_TOP), mats.dark)
        for latch in ((w0 - 0.004, w0), (w1, w1 + 0.004)):
            board.block((u - su / 2.0 + 0.0005, u + su / 2.0 - 0.0005), latch, (PCB, SLOT_TOP + 0.0025), mats.metal)


def expansion_slots(board: Board, size: str, mats: Materials) -> None:
    """Slots PCIe: o principal com reforço de metal e trava na ponta."""
    width, height = PCIE_SLOT
    for index, (step, kind) in enumerate(EXPANSION[size]):
        w = PCIE_W + step * PCIE_PITCH
        length = PCIE_LENGTH[kind]
        if index == 0:
            board.block((PCIE_U0 - 0.001, PCIE_U0 + length + 0.001), (w - width / 2.0 - 0.0005, w + width / 2.0 + 0.0005), (PCB, PCB + height + 0.0005), mats.metal)
        else:
            board.block((PCIE_U0, PCIE_U0 + length), (w - width / 2.0, w + width / 2.0), (PCB, PCB + height), mats.dark)
        if kind == "x16":
            end = PCIE_U0 + length + 0.001
            board.block((end, end + 0.007), (w - width / 2.0, w + width / 2.0), (PCB, PCB + height - 0.002), mats.dark)


def connectors(board: Board, size: str, mats: Materials) -> None:
    """Conector de 24 pinos, SATA e os conectores da borda de baixo."""
    length, height = BOARDS[size]
    pu, pw, ph = PLUG_24
    u = length - PLUG_24_EDGE
    board.block((u - pu / 2.0, u + pu / 2.0), (PLUG_24_W - pw / 2.0, PLUG_24_W + pw / 2.0), (PCB, ph + PCB), mats.dark, bevel=0.0006)
    if size in SATA:
        w0, w1 = SATA[size]
        board.block((length - 0.012, length - 0.001), (w0, w1), (PCB, PCB + 0.011), mats.dark)
        for header in HEADERS:
            board.block(header, (height - 0.011, height - 0.005), (PCB, PCB + 0.009), mats.dark)


def mounting_holes(board: Board, size: str, mats: Materials) -> None:
    length, height = BOARDS[size]
    front = length - 0.008
    holes = [(front, 0.01), (front, height - 0.01), (0.008, height - 0.01)]
    if height > 0.2:  # o furo do meio da borda da frente (na ITX ele cairia sobre o de baixo)
        holes.insert(1, (front, 0.155))
    for u, w in holes:
        board.ring(u, w, PCB + DETAIL, mats.metal)


def check(size: str) -> None:
    """Recusa tamanho desconhecido (roda antes de limpar a cena de trabalho)."""
    if size not in BOARDS:
        raise ValueError(f"tamanho desconhecido: {size!r} (use {', '.join(SIZES)})")


def build(
    scene: bpy.types.Scene,
    model_id: str = MODEL_ID,
    size: str = DEFAULT_SIZE,
    color: str = DEFAULT_COLOR,
) -> list[bpy.types.Object]:
    """Monta a placa-mãe na cena de trabalho e devolve os objetos do modelo."""
    check(size)
    mats = materials(model_id, color)
    length, height = BOARDS[size]
    builder = sk.MeshBuilder()
    board = Board(builder)
    builder.box((PCB, length, height), (-PCB / 2.0, -length / 2.0, -height / 2.0), mats.paint)
    heatsinks(board, size, mats)
    cpu_socket(board, size, mats)
    ram_slots(board, size, mats)
    expansion_slots(board, size, mats)
    connectors(board, size, mats)
    mounting_holes(board, size, mats)
    objects = [builder.to_object(f"{model_id}_body", scene)]
    cpu_u, cpu_w = CPU[size]
    objects.append(sk.socket("socket_cpu", site(cpu_u, cpu_w, IHS_TOP), scene))
    for index, u in enumerate(ram_slot_us(size), start=1):
        objects.append(sk.socket(f"socket_ram_{index}", site(u, RAM_MIDDLE, SLOT_TOP), scene))
    objects.append(sk.socket("socket_pcie_x16", site(-BRACKET_BEHIND, PCIE_W, GPU_EDGE), scene))
    objects.append(sk.socket("socket_24pin", site(length - PLUG_24_EDGE, PLUG_24_W, PCB + PLUG_24[2]), scene))
    return objects


def make_parser() -> sk.ArgumentParser:
    parser = sk.base_parser(
        MODEL,
        "Placa-mãe do Setupscape (peça interna). Variantes publicadas, que o --id completa "
        "sozinho: " + ", ".join(FAMILY),
        color=DEFAULT_COLOR,
    )
    parser.add_argument("--size", choices=SIZES, default=DEFAULT_SIZE, help="formato da placa")
    return parser


def main(argv: Sequence[str] | None = None) -> dict | None:
    """Gera, confere e publica a placa-mãe. Devolve None quando só a ajuda (--help) foi pedida."""
    parser = make_parser()
    args = list(sk.script_args() if argv is None else argv)
    if not {"-h", "--help"} & set(args):
        args = sk.family_args(parser, args, FAMILY)
    return sk.run(MODEL, parser, check, build, args)


if __name__ == "__main__":
    main()

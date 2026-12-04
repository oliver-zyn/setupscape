"""desk_140: mesa de 1,40 x 0,70 m.

Mesmo desenho de tools/blender/desk_120.py (tampo <id>_wood com chanfro leve, pernas
quadradas chanfradas e travessas em paint_main escuro), com as medidas e os encaixes
do formato desk_140 em SHAPES, tampo a 0,75 m, origem no centro da base do tampo
principal e scale_axes ["x", "z"]. O contrato (posição no site, encaixes, espaços
livres) está no STYLE_KIT.md, "Rodada 2: contrato das mesas". Este script só fixa o id.

Executar: veja tools/blender/README.md.
    blender --background --factory-startup --python tools/blender/desk_140.py
"""

from __future__ import annotations

import os
import runpy

DESK = runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), "desk_120.py"))

MODEL_ID = "desk_140"
build, main = DESK["desk_entry"](MODEL_ID)

if __name__ == "__main__":
    main()

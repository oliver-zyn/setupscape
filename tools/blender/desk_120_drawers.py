"""desk_120_drawers: mesa de 1,20 x 0,60 m com gaveteiro de três gavetas sob o lado
esquerdo, no lugar das pernas da esquerda.

Mesmo desenho de tools/blender/desk_120.py (tampo <id>_wood com chanfro leve, pernas
quadradas chanfradas e travessas em paint_main escuro), com as medidas e os encaixes
do formato desk_120_drawers em SHAPES, tampo a 0,75 m, origem no centro da base do tampo
principal e scale_axes ["x", "z"]. O contrato (posição no site, encaixes, espaços
livres) está no STYLE_KIT.md, "Rodada 2: contrato das mesas". Este script só fixa o id.

Executar: veja tools/blender/README.md.
    blender --background --factory-startup --python tools/blender/desk_120_drawers.py
"""

from __future__ import annotations

import os
import runpy

DESK = runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), "desk_120.py"))

MODEL_ID = "desk_120_drawers"
build, main = DESK["desk_entry"](MODEL_ID)

if __name__ == "__main__":
    main()

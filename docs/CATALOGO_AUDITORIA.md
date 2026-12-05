# Auditoria do catálogo: monitores e gabinetes

> Gerado por `npx tsx scripts/catalog-audit.ts` (T93). Não edite à mão: rode o script de novo.

Fonte: buildcores-open-db, commit `2ec9462` (2026-09-04), pastas `PCCase` e `Monitor`, e o catálogo importado em `data/catalog` (`pc_case.json`, `monitor.json`, `ram.json`, `storage.json`, `psu.json`).

Como ler:

- **Base**: todos os registros da pasta da categoria (gabinetes: 3.772; monitores: 3.851).
- **Catálogo**: as peças que o site mostra, cruzadas com o registro da base pelo id (gabinetes: 3.239; monitores: 1.523). O catálogo guarda só nome, marca e poucas specs; os outros campos vêm do registro da base.
- **Com valor**: nem nulo, nem texto em branco, nem lista ou objeto vazios. Zero e `false` contam como valor; os zeros aparecem à parte porque a base usa 0 para "desconhecido" em alguns campos (`response_time`, `refresh_rate`).
- `identifiers` e `general_product_information` (códigos de barras, lojas, link do fabricante) entram só como chave, sem descer.
- **Nome cru**: `metadata.name` da base. **Nome mostrado**: o `nome` do catálogo (no gabinete, cortado antes de "with").
- Registros ilegíveis: 0. Peças do catálogo sem registro na base: 0.

## Resumo

- **Gabinete sem campo de ventoinha nem de frente.** A quantidade de ventoinhas só aparece no nome cru de 25 (0,8%) gabinetes do catálogo (12 no nome mostrado).
- **Tipo de gabinete pelos campos:** `form_factor` e formatos de placa-mãe em quase 100%. No catálogo: 303 compactos (Mini ITX Tower ou placa até Mini-ITX), 548 com placa até Micro ATX, 295 torres completas; o resto é torre média.
- **Lateral:** vidro ou acrílico em 2.618 (80,8%) do catálogo (`side_panel` em 99,8%).
- **Panorâmico:** não há campo; 12 gabinetes do catálogo dizem "Panoramic" ou "Dual Chamber" no nome, e 113 contando linhas conhecidas (Lian Li O11, HYTE Y40/Y60/Y70, NZXT H9...).
- **Malha:** "Mesh", "Airflow", "Flow" ou "Air" no nome cru de 381 (11,8%) gabinetes do catálogo.
- **Monitor sem campo de curvatura.** Pista de curvo no nome em 497 (32,6%) do catálogo: 339 de 1.336 16:9, 127 de 152 21:9 e 31 de 34 32:9.
- **Proporção pela resolução** (catálogo): 1.336 16:9, 152 21:9, 34 32:9, 0 16:10 e 1 outra. O `aspect_ratio` declarado diverge da resolução em 4 registros da base inteira.
- **Nomes:** sufixo de código da Acer em 134 (8,8%) dos monitores do catálogo e código longo em 153 (10,0%); gabinete com código em 1,2%; RAM 1,6%, Armazenamento 1,6%, Fonte 2,6%.

## Gabinetes

### Gabinetes: campos em destaque

| Pista | Campo | Base: com valor | Catálogo: com valor |
| --- | --- | --- | --- |
| Tipo | `form_factor` | 3.770 (99,9%) | 3.239 (100,0%) |
| Formatos de placa-mãe | `supported_motherboard_form_factors` | 3.770 (99,9%) | 3.238 (100,0%) |
| Lateral | `side_panel` | 3.767 (99,9%) | 3.234 (99,8%) |
|  | `has_transparent_side_panel` | 3.749 (99,4%) | 3.231 (99,8%) |
| Cor | `color` | 3.563 (94,5%) | 3.094 (95,5%) |
|  | `metadata.manufacturer_color` | 308 (8,2%) | 294 (9,1%) |
|  | `metadata.variant` | 485 (12,9%) | 410 (12,7%) |
| Iluminação | `lighting` | 213 (5,6%) | 205 (6,3%) |
| Ventoinhas | nenhum campo (procurei chaves com fan, vent ou blower) | — | — |
| Frente | nenhum campo (procurei chaves com front, fora as portas USB da frente) | — | — |
| Dimensões | `dimensions` | 3.138 (83,2%) | 2.687 (83,0%) |
|  | `dimensions_mm.height` | 1.148 (30,4%) | 1.004 (31,0%) |
|  | `max_video_card_length` | 3.608 (95,7%) | 3.136 (96,8%) |
|  | `max_cpu_cooler_height` | 1.267 (33,6%) | 1.083 (33,4%) |
| Volume | `volume` | 3.204 (84,9%) | 2.761 (85,2%) |
| Série | `metadata.series` | 3.744 (99,3%) | 3.226 (99,6%) |

### Gabinetes: todos os campos

| Campo | Tipos | Base: com valor | Catálogo: com valor | Zeros (base) |
| --- | --- | --- | --- | --- |
| `color` | lista | 3.563 (94,5%) | 3.094 (95,5%) |  |
| `dimensions` | nulo, texto | 3.138 (83,2%) | 2.687 (83,0%) |  |
| `dimensions_mm` | objeto | 1.148 (30,4%) | 1.004 (31,0%) |  |
| `dimensions_mm.depth` | número | 1.148 (30,4%) | 1.004 (31,0%) |  |
| `dimensions_mm.height` | número | 1.148 (30,4%) | 1.004 (31,0%) |  |
| `dimensions_mm.width` | número | 1.148 (30,4%) | 1.004 (31,0%) |  |
| `expansion_slots` | nulo, número | 3.721 (98,6%) | 3.210 (99,1%) | 9 |
| `external_3_5_bays` | nulo, número | 160 (4,2%) | 154 (4,8%) | 159 |
| `external_5_25_bays` | nulo, número | 163 (4,3%) | 157 (4,8%) | 160 |
| `form_factor` | texto | 3.770 (99,9%) | 3.239 (100,0%) |  |
| `front_panel_usb` | nulo, texto | 3.599 (95,4%) | 3.084 (95,2%) |  |
| `front_usb_ports` | lista | 1.134 (30,1%) | 993 (30,7%) |  |
| `general_product_information` | objeto | 703 (18,6%) | 624 (19,3%) |  |
| `has_transparent_side_panel` | sim/não | 3.749 (99,4%) | 3.231 (99,8%) |  |
| `identifiers` | objeto | 3.756 (99,6%) | 3.231 (99,8%) |  |
| `internal_2_5_bays` | número | 3.749 (99,4%) | 3.231 (99,8%) | 502 |
| `internal_3_5_bays` | número | 3.746 (99,3%) | 3.228 (99,7%) | 195 |
| `lighting` | lista | 213 (5,6%) | 205 (6,3%) |  |
| `max_cpu_cooler_height` | nulo, número | 1.267 (33,6%) | 1.083 (33,4%) | 11 |
| `max_psu_length` | número | 236 (6,3%) | 229 (7,1%) |  |
| `max_video_card_length` | nulo, número | 3.608 (95,7%) | 3.136 (96,8%) | 9 |
| `metadata` | objeto | 3.772 (100,0%) | 3.239 (100,0%) |  |
| `metadata.last_manually_spec_verified_at` | texto | 1.038 (27,5%) | 900 (27,8%) |  |
| `metadata.manufacturer` | texto | 3.757 (99,6%) | 3.239 (100,0%) |  |
| `metadata.manufacturer_color` | texto | 308 (8,2%) | 294 (9,1%) |  |
| `metadata.name` | texto | 3.772 (100,0%) | 3.239 (100,0%) |  |
| `metadata.part_numbers` | lista | 3.582 (95,0%) | 3.057 (94,4%) |  |
| `metadata.releaseYear` | nulo, número | 318 (8,4%) | 304 (9,4%) |  |
| `metadata.series` | nulo, texto | 3.744 (99,3%) | 3.226 (99,6%) |  |
| `metadata.variant` | nulo, texto | 485 (12,9%) | 410 (12,7%) |  |
| `opendb_id` | texto | 3.772 (100,0%) | 3.239 (100,0%) |  |
| `power_supply` | nulo, texto | 3.603 (95,5%) | 3.129 (96,6%) |  |
| `power_supply_included` | sim/não | 409 (10,8%) | 359 (11,1%) |  |
| `power_supply_shroud` | sim/não | 372 (9,9%) | 349 (10,8%) |  |
| `riser_expansion_slots` | nulo, número | 223 (5,9%) | 202 (6,2%) | 95 |
| `side_panel` | texto | 3.767 (99,9%) | 3.234 (99,8%) |  |
| `supported_motherboard_form_factors` | lista, nulo | 3.770 (99,9%) | 3.238 (100,0%) |  |
| `supported_power_supply_form_factors` | lista | 288 (7,6%) | 273 (8,4%) |  |
| `supports_rear_connecting_motherboard` | sim/não | 323 (8,6%) | 310 (9,6%) |  |
| `volume` | nulo, número | 3.204 (84,9%) | 2.761 (85,2%) | 84 |
| `weight` | nulo, número | 1.261 (33,4%) | 1.079 (33,3%) | 11 |

O que o catálogo guarda em `specs` hoje: `formato` 100,0%, `gpu_max_mm` 96,8%, `painel_lateral` 99,8%.

### Gabinetes por tipo (`form_factor`)

O importador só aceita torres (`Tower` no formato, sem `Slim`): HTPC, desktop e bancada ficam fora do catálogo.

| form_factor | Base | Catálogo |
| --- | --- | --- |
| ATX Mid Tower | 2.323 (61,6%) | 2.055 (63,4%) |
| Micro ATX Mini Tower | 393 (10,4%) | 362 (11,2%) |
| Mini ITX Tower | 336 (8,9%) | 303 (9,4%) |
| ATX Full Tower | 314 (8,3%) | 282 (8,7%) |
| Micro ATX Mid Tower | 216 (5,7%) | 187 (5,8%) |
| HTPC | 45 (1,2%) | 0 (0,0%) |
| Micro ATX Desktop | 44 (1,2%) | 0 (0,0%) |
| EATX Mid Tower | 29 (0,8%) | 19 (0,6%) |
| ATX Mini Tower | 19 (0,5%) | 18 (0,6%) |
| EATX Full Tower | 16 (0,4%) | 13 (0,4%) |
| Micro ATX Slim Tower | 13 (0,3%) | 0 (0,0%) |
| ATX Desktop | 11 (0,3%) | 0 (0,0%) |
| ATX Test Bench | 7 (0,2%) | 0 (0,0%) |
| Mini ITX Test Bench | 4 (0,1%) | 0 (0,0%) |
| (sem dado) | 2 (0,1%) | 0 (0,0%) |

### Gabinetes por lateral

| side_panel | Base | Catálogo |
| --- | --- | --- |
| Tempered Glass | 2.443 (64,8%) | 2.104 (65,0%) |
| Solid | 590 (15,6%) | 490 (15,1%) |
| Acrylic | 434 (11,5%) | 392 (12,1%) |
| Mesh | 148 (3,9%) | 113 (3,5%) |
| Tinted Tempered Glass | 128 (3,4%) | 115 (3,6%) |
| Aluminum | 9 (0,2%) | 8 (0,2%) |
| Steel | 8 (0,2%) | 5 (0,2%) |
| Tinted Acrylic | 7 (0,2%) | 7 (0,2%) |
| (sem dado) | 5 (0,1%) | 5 (0,2%) |

| has_transparent_side_panel | Base | Catálogo |
| --- | --- | --- |
| sim | 3.130 (83,0%) | 2.703 (83,5%) |
| não | 619 (16,4%) | 528 (16,3%) |
| (sem dado) | 23 (0,6%) | 8 (0,2%) |

Catálogo: tipo × lateral agrupada.

| form_factor | Total | vidro | acrílico | malha | sólida | outra | sem dado |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ATX Mid Tower | 2.055 | 1.549 | 255 | 16 | 230 | 0 | 5 |
| Micro ATX Mini Tower | 362 | 244 | 27 | 14 | 77 | 0 | 0 |
| Mini ITX Tower | 303 | 96 | 18 | 64 | 125 | 0 | 0 |
| ATX Full Tower | 282 | 157 | 79 | 6 | 40 | 0 | 0 |
| Micro ATX Mid Tower | 187 | 137 | 19 | 8 | 23 | 0 | 0 |
| EATX Mid Tower | 19 | 19 | 0 | 0 | 0 | 0 | 0 |
| ATX Mini Tower | 18 | 4 | 1 | 5 | 8 | 0 | 0 |
| EATX Full Tower | 13 | 13 | 0 | 0 | 0 | 0 | 0 |

### Formatos de placa-mãe

Cada gabinete conta uma vez em cada formato que aceita.

| Formato aceito | Base | Catálogo |
| --- | --- | --- |
| Mini-ITX | 3.768 (99,9%) | 3.236 (99,9%) |
| Micro ATX | 3.383 (89,7%) | 2.933 (90,6%) |
| ATX | 2.720 (72,1%) | 2.387 (73,7%) |
| EATX | 332 (8,8%) | 281 (8,7%) |
| Mini DTX | 8 (0,2%) | 8 (0,2%) |
| SSI EEB | 8 (0,2%) | 6 (0,2%) |
| DTX | 5 (0,1%) | 5 (0,2%) |
| (sem dado) | 2 (0,1%) | 1 (0,0%) |
| Flex ATX | 1 (0,0%) | 1 (0,0%) |
| SSI CEB | 1 (0,0%) | 1 (0,0%) |
| XL ATX | 1 (0,0%) | 1 (0,0%) |

Maior formato aceito (o que separa compacto, mini torre e torre):

| Maior formato | Base | Catálogo |
| --- | --- | --- |
| ATX | 2.387 (63,3%) | 2.105 (65,0%) |
| Micro ATX | 665 (17,6%) | 548 (16,9%) |
| Mini-ITX | 382 (10,1%) | 300 (9,3%) |
| EATX | 325 (8,6%) | 276 (8,5%) |
| SSI EEB | 8 (0,2%) | 6 (0,2%) |
| (sem dado) | 2 (0,1%) | 1 (0,0%) |
| Mini DTX | 2 (0,1%) | 2 (0,1%) |
| Flex ATX | 1 (0,0%) | 1 (0,0%) |

Catálogo: tipo × maior formato aceito.

| form_factor | Total | Mini-ITX | Micro ATX | ATX | EATX | SSI EEB |
| --- | --- | --- | --- | --- | --- | --- |
| ATX Mid Tower | 2.055 | 0 | 0 | 1.851 | 200 | 3 |
| Micro ATX Mini Tower | 362 | 0 | 362 | 0 | 0 | 0 |
| Mini ITX Tower | 303 | 300 | 0 | 0 | 0 | 0 |
| ATX Full Tower | 282 | 0 | 0 | 235 | 44 | 3 |
| Micro ATX Mid Tower | 187 | 0 | 186 | 1 | 0 | 0 |
| EATX Mid Tower | 19 | 0 | 0 | 0 | 19 | 0 |
| ATX Mini Tower | 18 | 0 | 0 | 18 | 0 | 0 |
| EATX Full Tower | 13 | 0 | 0 | 0 | 13 | 0 |

### Cor e iluminação

| color | Base | Catálogo |
| --- | --- | --- |
| BLACK | 2.607 (69,1%) | 2.259 (69,7%) |
| WHITE | 895 (23,7%) | 771 (23,8%) |
| (sem dado) | 209 (5,5%) | 145 (4,5%) |
| GREY | 201 (5,3%) | 161 (5,0%) |
| RED | 120 (3,2%) | 102 (3,1%) |
| BLUE | 91 (2,4%) | 73 (2,3%) |
| PINK | 63 (1,7%) | 55 (1,7%) |
| BROWN | 61 (1,6%) | 51 (1,6%) |
| GREEN | 56 (1,5%) | 53 (1,6%) |
| ORANGE | 36 (1,0%) | 32 (1,0%) |
| RGB | 34 (0,9%) | 33 (1,0%) |
| YELLOW | 21 (0,6%) | 17 (0,5%) |
| GOLD | 20 (0,5%) | 18 (0,6%) |
| PURPLE | 19 (0,5%) | 16 (0,5%) |

| metadata.manufacturer_color | Base | Catálogo |
| --- | --- | --- |
| (sem dado) | 3.464 (91,8%) | 2.945 (90,9%) |
| Black | 124 (3,3%) | 120 (3,7%) |
| White | 86 (2,3%) | 80 (2,5%) |
| Chalk White | 5 (0,1%) | 5 (0,2%) |
| Panda | 4 (0,1%) | 3 (0,1%) |
| Pitch Black | 4 (0,1%) | 4 (0,1%) |
| Snow White | 4 (0,1%) | 4 (0,1%) |
| Beige | 3 (0,1%) | 3 (0,1%) |
| Charcoal Black | 3 (0,1%) | 3 (0,1%) |
| Black / Brown | 2 (0,1%) | 2 (0,1%) |
| Black / Brown Wood | 2 (0,1%) | 2 (0,1%) |
| Black Cherry | 2 (0,1%) | 2 (0,1%) |
| Matcha Milk | 2 (0,1%) | 2 (0,1%) |
| Olive Drab | 2 (0,1%) | 2 (0,1%) |
| Pink | 2 (0,1%) | 2 (0,1%) |

(56 valores menos comuns não aparecem.)

| lighting | Base | Catálogo |
| --- | --- | --- |
| (sem dado) | 3.559 (94,4%) | 3.034 (93,7%) |
| None | 116 (3,1%) | 114 (3,5%) |
| ARGB | 73 (1,9%) | 68 (2,1%) |
| RGB | 20 (0,5%) | 20 (0,6%) |
| Display | 6 (0,2%) | 5 (0,2%) |

### Dimensões e volume (catálogo, por tipo)

`volume` em litros; `dimensions_mm` (altura × largura × profundidade) só existe em parte dos registros; `dimensions` é o mesmo dado em texto.

| form_factor | Peças | Com volume | Volume p10 / mediana / p90 (L) | Com dimensions_mm | Mediana A × L × P (mm) |
| --- | --- | --- | --- | --- | --- |
| ATX Mid Tower | 2.055 | 1.712 | 37,0 / 48,6 / 67,4 | 664 | 475 × 232 × 462 |
| Micro ATX Mini Tower | 362 | 312 | 22,2 / 33,6 / 46,8 | 97 | 400 × 210 × 390 |
| Mini ITX Tower | 303 | 261 | 7,2 / 18,2 / 34,6 | 75 | 295 × 208 × 300 |
| ATX Full Tower | 282 | 238 | 61,4 / 77,9 / 127,6 | 83 | 532 × 265 × 550 |
| Micro ATX Mid Tower | 187 | 144 | 25,7 / 36,1 / 46,2 | 57 | 395 × 220 × 420 |
| EATX Mid Tower | 19 | 15 | 49,5 / 61,5 / 83,5 | 14 | 492 × 235 × 481 |
| ATX Mini Tower | 18 | 16 | 14,9 / 37,0 / 45,4 | 3 | 392 × 273 × 424 |
| EATX Full Tower | 13 | 11 | 66,9 / 84,4 / 113,0 | 11 | 532 × 303 × 503 |

### Gabinetes: séries mais comuns (`metadata.series`)

| Série | Base | Catálogo |
| --- | --- | --- |
| MasterBox | 79 (2,1%) | 68 (2,1%) |
| Define | 60 (1,6%) | 57 (1,8%) |
| View | 53 (1,4%) | 50 (1,5%) |
| Carbide | 52 (1,4%) | 45 (1,4%) |
| Meshify | 46 (1,2%) | 42 (1,3%) |
| Core | 44 (1,2%) | 37 (1,1%) |
| Enthoo | 44 (1,2%) | 40 (1,2%) |
| Eclipse | 43 (1,1%) | 37 (1,1%) |
| Versa | 31 (0,8%) | 28 (0,9%) |
| Elite | 30 (0,8%) | 25 (0,8%) |
| MAG | 30 (0,8%) | 26 (0,8%) |
| (sem série) | 28 (0,7%) | 13 (0,4%) |
| The | 28 (0,7%) | 24 (0,7%) |
| iCUE | 26 (0,7%) | 23 (0,7%) |
| Dark | 24 (0,6%) | 23 (0,7%) |
| FARA | 24 (0,6%) | 23 (0,7%) |
| LANCOOL | 24 (0,6%) | 22 (0,7%) |
| Phantom | 24 (0,6%) | 22 (0,7%) |
| XPG | 24 (0,6%) | 19 (0,6%) |
| CTE | 23 (0,6%) | 19 (0,6%) |
| HAF | 23 (0,6%) | 18 (0,6%) |
| MPG | 22 (0,6%) | 18 (0,6%) |
| MasterCase | 22 (0,6%) | 21 (0,6%) |
| Pure | 22 (0,6%) | 21 (0,6%) |
| Silent | 21 (0,6%) | 20 (0,6%) |
| H7 | 20 (0,5%) | 13 (0,4%) |
| Model | 20 (0,5%) | 15 (0,5%) |
| Pop | 20 (0,5%) | 19 (0,6%) |
| KING | 19 (0,5%) | 16 (0,5%) |
| Observatory | 19 (0,5%) | 18 (0,6%) |
| Graphite | 18 (0,5%) | 17 (0,5%) |
| MATREXX | 17 (0,5%) | 14 (0,4%) |
| Divider | 16 (0,4%) | 16 (0,5%) |
| Nova | 16 (0,4%) | 15 (0,5%) |
| AIR | 15 (0,4%) | 13 (0,4%) |
| Obsidian | 15 (0,4%) | 13 (0,4%) |
| Ceres | 14 (0,4%) | 11 (0,3%) |
| Hummer | 14 (0,4%) | 13 (0,4%) |
| Level | 14 (0,4%) | 12 (0,4%) |
| Crystal | 13 (0,3%) | 12 (0,4%) |

(1.255 valores menos comuns não aparecem.)

### Pistas de tipo no nome

O importador corta o nome do gabinete antes de "with", então a pista pode estar só no nome cru. As três colunas medem a base inteira, o nome cru das peças do catálogo e o nome que o site mostra.

| Pista | Base (nome cru) | Catálogo (nome cru) | Catálogo (nome mostrado) |
| --- | --- | --- | --- |
| Mesh | 261 (6,9%) | 208 (6,4%) | 169 (5,2%) |
| Airflow / Air Flow | 66 (1,7%) | 51 (1,6%) | 48 (1,5%) |
| Flow (sem Air antes) | 50 (1,3%) | 39 (1,2%) | 39 (1,2%) |
| Air (sozinho) | 108 (2,9%) | 95 (2,9%) | 95 (2,9%) |
| **malha: alguma** | 464 (12,3%) | 381 (11,8%) | 342 (10,6%) |
| Panoramic | 12 (0,3%) | 8 (0,2%) | 8 (0,2%) |
| Aquarium | 0 (0,0%) | 0 (0,0%) | 0 (0,0%) |
| Dual Chamber | 6 (0,2%) | 4 (0,1%) | 4 (0,1%) |
| Fishtank / Fish Tank | 0 (0,0%) | 0 (0,0%) | 0 (0,0%) |
| 360 sozinho | 3 (0,1%) | 3 (0,1%) | 2 (0,1%) |
| **panorâmico: alguma** | 19 (0,5%) | 15 (0,5%) | 14 (0,4%) |
| Mini-ITX / Mini ITX | 334 (8,9%) | 298 (9,2%) | 298 (9,2%) |
| ITX (qualquer) | 341 (9,0%) | 303 (9,4%) | 303 (9,4%) |
| SFF | 0 (0,0%) | 0 (0,0%) | 0 (0,0%) |
| Small Form Factor | 2 (0,1%) | 1 (0,0%) | 1 (0,0%) |
| **compacto: alguma** | 341 (9,0%) | 303 (9,4%) | 303 (9,4%) |
| Wood / Wooden | 33 (0,9%) | 33 (1,0%) | 33 (1,0%) |
| Walnut | 3 (0,1%) | 3 (0,1%) | 1 (0,0%) |
| **madeira: alguma** | 36 (1,0%) | 36 (1,1%) | 34 (1,0%) |
| RGB / ARGB / D-RGB | 562 (14,9%) | 490 (15,1%) | 470 (14,5%) |
| **iluminação: alguma** | 562 (14,9%) | 490 (15,1%) | 470 (14,5%) |

Linhas de produto vendidas como panorâmicas (candidatas para a tabela fechada da T96):

| Pista | Base (nome cru) | Catálogo (nome cru) | Catálogo (nome mostrado) |
| --- | --- | --- | --- |
| Lian Li O11 Dynamic / O11D / O11 Vision | 38 (1,0%) | 30 (0,9%) | 30 (0,9%) |
| HYTE Y40 / Y60 / Y70 | 34 (0,9%) | 26 (0,8%) | 26 (0,8%) |
| NZXT H9 | 10 (0,3%) | 7 (0,2%) | 7 (0,2%) |
| NZXT H6 Flow | 4 (0,1%) | 4 (0,1%) | 4 (0,1%) |
| Corsair 2500X / 6500X | 14 (0,4%) | 11 (0,3%) | 11 (0,3%) |
| Phanteks NV5 / NV7 / NV9 | 8 (0,2%) | 8 (0,2%) | 8 (0,2%) |
| Montech King 95 | 9 (0,2%) | 6 (0,2%) | 6 (0,2%) |
| Thermaltake View 380 | 13 (0,3%) | 13 (0,4%) | 13 (0,4%) |
| **panorâmico: alguma** | 130 (3,4%) | 105 (3,2%) | 105 (3,2%) |

Catálogo (nome cru): grupo de pista × tipo, nos tipos mais comuns. Um gabinete com pistas de dois grupos conta nos dois.

| Grupo | Total | ATX Mid Tower | Micro ATX Mini Tower | Mini ITX Tower | ATX Full Tower | Micro ATX Mid Tower | EATX Mid Tower |
| --- | --- | --- | --- | --- | --- | --- | --- |
| (nenhuma) | 2.178 | 1.479 | 275 | 1 | 242 | 150 | 10 |
| iluminação | 490 | 371 | 50 | 10 | 26 | 23 | 8 |
| malha | 381 | 240 | 35 | 65 | 17 | 13 | 4 |
| compacto | 303 | 0 | 2 | 301 | 0 | 0 | 0 |
| madeira | 36 | 21 | 11 | 1 | 1 | 2 | 0 |
| panorâmico | 15 | 14 | 0 | 0 | 0 | 0 | 0 |

### Panorâmicos

Peças do catálogo com pista panorâmica forte (no nome cru, sem o "360" sozinho, que quase sempre é radiador, ou numa linha da tabela acima): 113. Por tipo e maior placa-mãe:

| form_factor | Total | Mini-ITX | Micro ATX | ATX | EATX |
| --- | --- | --- | --- | --- | --- |
| ATX Mid Tower | 89 | 0 | 0 | 47 | 42 |
| ATX Full Tower | 12 | 0 | 0 | 4 | 8 |
| Micro ATX Mid Tower | 4 | 0 | 4 | 0 | 0 |
| ATX Mini Tower | 3 | 0 | 0 | 3 | 0 |
| Micro ATX Mini Tower | 3 | 0 | 3 | 0 | 0 |
| EATX Full Tower | 2 | 0 | 0 | 0 | 2 |

- Corsair 2500X Micro ATX Mini Tower Satin White / Gray Tempered Glass (lateral: Tempered Glass)
- Corsair 2500X Micro ATX Mini Tower Walnut (lateral: Tempered Glass)
- Corsair 2500X Micro ATX Mini Tower White (lateral: Tempered Glass)
- Corsair 6500X ATX Mid Tower Black / Brown (lateral: Tempered Glass)
- Corsair 6500X ATX Mid Tower Black / Gray Tempered Glass Side Panel (lateral: Tempered Glass)
- Corsair 6500X ATX Mid Tower Black Tempered Glass Side Panel (lateral: Tempered Glass)
- Corsair 6500X ATX Mid Tower White / Brown Tempered Glass (lateral: Tempered Glass)
- Corsair 6500X ATX Mid Tower White / Gray (lateral: Tempered Glass)
- Corsair 6500X ATX Mid Tower White Tempered Glass (lateral: Tempered Glass)
- Corsair FRAME 4500X LX-R RGB iCUE LINK Panoramic Glass Mid-Tower PC Case Black (lateral: Tempered Glass)
- Corsair FRAME 4500X LX-R RGB iCUE LINK Panoramic Glass Mid-Tower PC Case White (lateral: Tempered Glass)
- Corsair FRAME 4500X RS-R ARGB Panoramic Glass Mid-Tower PC Case Black (lateral: Tempered Glass)
- Corsair FRAME 4500X RS-R ARGB Panoramic Glass Mid-Tower PC Case White (lateral: Tempered Glass)
- Corsair iCUE LINK 6500X RGB ATX Mid Tower Black (lateral: Tempered Glass)
- Corsair iCUE LINK 6500X RGB ATX Mid Tower White Tempered Glass (lateral: Tempered Glass)
- Gigabyte C500 ATX Mid Tower Black PANORAMIC STEALTH Tempered Glass Side Panel (lateral: Tempered Glass)
- Gigabyte C500 PANORAMIC STEALTH ATX Mid Tower White Tempered Glass Side Panel (lateral: Tempered Glass)
- HYTE - Y70 Touch Infinite Dual Chamber ATX Mid Tower Modern Aesthetic Case (White) (lateral: Tempered Glass)
- HYTE - Y70 touch infinite Dual Chamber ATX Mid Tower Modern Aesthetic Case (Black) (lateral: Tempered Glass)
- HYTE Gundam Wing Y70 Touch Infinite ATX Mid Tower White / Gold (lateral: Tempered Glass)
- HYTE Mori Calliope Y40 ATX Mid Tower Black / Pink (lateral: Tempered Glass)
- HYTE Watson Amelia Y40 ATX Mid Tower Gold / Black (lateral: Tempered Glass)
- HYTE Y40 ATX Mid Tower Black Tempered Glass (lateral: Tempered Glass)
- HYTE Y40 ATX Mid Tower Red / Black (lateral: Tempered Glass)
- HYTE Y40 ATX Mid Tower White / Black (lateral: Tempered Glass)
- HYTE Y40 ATX Mid Tower White Tempered Glass Side Panel (lateral: Tempered Glass)
- HYTE Y60 ATX Mid Tower Red / Black (lateral: Tempered Glass)
- HYTE Y60 ATX Mid Tower White / Black (lateral: Tempered Glass)
- HYTE Y60 Ouro Kronii ATX Mid Tower White / Black (lateral: Tempered Glass)
- HYTE Y60 Persona 3 Reload Edition ATX Mid Tower Black / Blue Tempered Glass Side Panel (lateral: Tempered Glass)
- HYTE Y70 ATX Mid Tower Black Cherry / Red Tempered Glass (lateral: Tempered Glass)
- HYTE Y70 ATX Mid Tower Blue Tempered Glass Side Panel (lateral: Tempered Glass)
- HYTE Y70 ATX Mid Tower Matcha Milk Tempered Glass Side Panel (lateral: Tempered Glass)
- HYTE Y70 ATX Mid Tower Pitch Black (lateral: Tempered Glass)
- HYTE Y70 ATX Mid Tower Strawberry Milk Pink Tempered Glass Side Panel (lateral: Tempered Glass)
- HYTE Y70 ATX Mid Tower Taro Milk Purple Tempered Glass Side Panel (lateral: Tempered Glass)
- HYTE Y70 CS-HYTE-Y70-WW Dual Chamber Mid-Tower ATX Case (lateral: Tempered Glass)
- HYTE Y70 Persona 3 Reload Edition ATX Mid Tower Black / Multicolor (lateral: Tempered Glass)
- HYTE Y70 Silver Wolf ATX Mid Tower Black / Purple (lateral: Tempered Glass)
- HYTE Y70 Touch ATX Mid Tower Black / Red Tempered Glass Side Panel (lateral: Tempered Glass)
- HYTE Y70 Touch ATX Mid Tower Black / White (lateral: Tempered Glass)
- HYTE Y70 Touch ATX Mid Tower White (lateral: Tempered Glass)
- Hyte Y70 Touch Infinite Dual Chamber ATX Mid Tower Modern Aesthetic Case (lateral: Tempered Glass)
- Lian Li O11 Dynamic EVO ATX Mid Tower Black Tinted Tempered Glass Side Panel (lateral: Tinted Tempered Glass)
- Lian Li O11 Dynamic EVO ATX Mid Tower White / Gray Tempered Glass Side Panel (lateral: Tempered Glass)
- Lian Li O11 Dynamic EVO RGB ATX Mid Tower Black Tempered Glass Side Panel (lateral: Tempered Glass)
- Lian Li O11 Dynamic EVO RGB ATX Mid Tower Tempered Glass Side Panel (lateral: Tempered Glass)
- Lian Li O11 Dynamic EVO XL ATX Full Tower Black (lateral: Tempered Glass)
- Lian Li O11 Dynamic EVO XL ATX Full Tower Black Tempered Glass (lateral: Tempered Glass)
- Lian Li O11 Dynamic EVO XL ATX Full Tower White Tempered Glass (lateral: Tempered Glass)
- Lian Li O11 Dynamic Mini ATX Mid Tower Black (lateral: Tempered Glass)
- Lian Li O11 Dynamic Mini ATX Mid Tower Case (lateral: Tempered Glass)
- Lian Li O11 Dynamic Mini ATX Mid Tower Snow Edition Tempered Glass Side Panel (lateral: Tempered Glass)
- Lian Li O11 Dynamic Mini V2 ATX Mini Tower Black (lateral: Tempered Glass)
- Lian Li O11 Dynamic Mini V2 Flow ATX Mini Tower Black (lateral: Tempered Glass)
- Lian Li O11 Dynamic Mini V2 Flow ATX Mini Tower White Tempered Glass Side Panel (lateral: Tempered Glass)
- Lian Li O11 VISION COMPACT ATX Mid Tower Black (lateral: Tempered Glass)
- Lian Li O11 VISION COMPACT ATX Mid Tower White Tempered Glass Side Panel (lateral: Tempered Glass)
- Lian Li O11 Vision ATX Mid Tower Black Tempered Glass Side Panel (lateral: Tempered Glass)
- Lian Li O11 Vision ATX Mid Tower Chrome Tinted Tempered Glass Side Panel (lateral: Tinted Tempered Glass)
- Lian Li O11 Vision ATX Mid Tower White Tempered Glass Side Panel (lateral: Tempered Glass)
- Lian Li O11 Vision M Black (lateral: Tempered Glass)
- Lian Li O11 Vision M Digital Black (lateral: Tempered Glass)
- Lian Li O11 Vision M Digital White (lateral: Tempered Glass)
- Lian Li O11 Vision M White (lateral: Tempered Glass)
- Lian Li O11D EVO RGB Automobili Lamborghini ATX Mid Tower Black / Gold Tempered Glass (lateral: Tempered Glass)
- Lian Li O11D XL-A ATX Full Tower Silver / Black Tempered Glass (lateral: Tempered Glass)
- Lian Li O11D XL-W ATX Full Tower White / Black Tempered Glass (lateral: Tempered Glass)
- Lian Li O11D XL-X ATX Full Tower Black (lateral: Tempered Glass)
- Lian Li O11D-PCMR ATX Full Tower Black Tinted Tempered Glass (lateral: Tinted Tempered Glass)
- Lian Li PC-O11 Dynamic ATX Full Tower Black Tempered Glass Side Panel (lateral: Tempered Glass)
- Lian Li PC-O11 Dynamic ATX Full Tower White Tempered Glass Side Panel (lateral: Tempered Glass)
- Lian Li PC-O11 Dynamic Razer ATX Full Tower Black (lateral: Tempered Glass)
- Montech KING 95 ATX Mid Tower Black (lateral: Tempered Glass)
- Montech KING 95 ATX Mid Tower Red / Black Tempered Glass Side Panel (lateral: Tempered Glass)
- Montech KING 95 ATX Mid Tower White (lateral: Tempered Glass)
- Montech KING 95 PRO ATX Mid Tower Black Tempered Glass Side Panel (lateral: Tempered Glass)
- Montech KING 95 PRO ATX Mid Tower Blue / Black (lateral: Tempered Glass)
- Montech KING 95 PRO ATX Mid Tower Red / Black Tempered Glass Side Panel (lateral: Tempered Glass)
- NZXT H6 Flow ATX Mid Tower Black (lateral: Tempered Glass)
- NZXT H6 Flow ATX Mid Tower White Tempered Glass Side Panel (lateral: Tempered Glass)
- NZXT H6 Flow RGB ATX Mid Tower Black Tempered Glass (lateral: Tempered Glass)
- NZXT H6 Flow RGB ATX Mid Tower White Tempered Glass (lateral: Tempered Glass)
- NZXT H9 Elite ATX Mid Tower Black Tempered Glass Side Panel (lateral: Tempered Glass)
- NZXT H9 Elite ATX Mid Tower White (lateral: Tempered Glass)
- NZXT H9 Flow ATX Mid Tower Black Tempered Glass Side Panel (lateral: Tempered Glass)
- NZXT H9 Flow ATX Mid Tower White (lateral: Tempered Glass)
- NZXT H9 Flow RGB (2025) ATX Mid Tower White (lateral: Tempered Glass)
- NZXT H9 Flow RGB+ (2025) ATX Mid Tower Black (lateral: Tinted Tempered Glass)
- NZXT H9 Flow RGB+ (2025) ATX Mid Tower White Tempered Glass (lateral: Tempered Glass)
- Phanteks NV5 ATX Mid Tower Black Tempered Glass Side Panel (lateral: Tempered Glass)
- Phanteks NV5 ATX Mid Tower White Tempered Glass (lateral: Tempered Glass)
- Phanteks NV5 MKII ATX Mid Tower Black Tempered Glass Side Panel (lateral: Tempered Glass)
- Phanteks NV5 MKII ATX Mid Tower White Tempered Glass Side Panel (lateral: Tempered Glass)
- Phanteks NV7 ATX Full Tower Black (lateral: Tempered Glass)
- Phanteks NV7 ATX Full Tower White Tempered Glass (lateral: Tempered Glass)
- Phanteks NV9 ATX Full Tower Black (lateral: Tempered Glass)
- Phanteks NV9 ATX Full Tower White (lateral: Tempered Glass)
- TRYX LUCA L70 White ATX PC Case Panoramic Glass (lateral: Tempered Glass)
- TRYX Luca L70 ATX PC Case Panoramic Glass (lateral: Tempered Glass)
- Thermaltake View 380 ARGB ATX Mid Tower Black Tinted Tempered Glass (lateral: Tinted Tempered Glass)
- Thermaltake View 380 ARGB ATX Mid Tower Blue (lateral: Tinted Tempered Glass)
- Thermaltake View 380 ARGB ATX Mid Tower Green Tinted Tempered Glass Side Panel (lateral: Tinted Tempered Glass)
- Thermaltake View 380 ARGB ATX Mid Tower Pink / Blue (lateral: Tempered Glass)
- Thermaltake View 380 ARGB ATX Mid Tower White (lateral: Tinted Tempered Glass)
- Thermaltake View 380 XL ATX Mid Tower (Snow) White Tempered Glass (lateral: Tempered Glass)
- Thermaltake View 380 XL ATX Mid Tower Bumblebee (lateral: Tempered Glass)
- Thermaltake View 380 XL ATX Mid Tower Red / Copper Tempered Glass ARGB (Gravel Sand) (lateral: Tempered Glass)
- Thermaltake View 380 XL TG ARGB ATX Mid Tower Black Tempered Glass (lateral: Tempered Glass)
- Thermaltake View 380 XL TG ARGB ATX Mid Tower Purple Tempered Glass (Future Dusk) (lateral: Tempered Glass)
- Thermaltake View 380 XL WS ARGB Mid Tower Chassis Wood Edition Black (lateral: Tempered Glass)
- Thermaltake View 380 XL WS ARGB Mid Tower Chassis Wood Edition Matcha (lateral: Tempered Glass)
- Thermaltake View 380 XL WS ARGB Mid Tower Chassis Wood Edition Snow (lateral: Tempered Glass)

### Ventoinhas

A base não tem campo de ventoinha (nem incluída, nem suportada). A única fonte é o nome: "3 x 120mm", "4x ARGB Fans", "Four Rainbow LED Fans", "(3 Fan)", "Fanless".

| No nome | Base (nome cru) | Catálogo (nome cru) | Catálogo (nome mostrado) |
| --- | --- | --- | --- |
| 0 ventoinha(s) | 10 (0,3%) | 8 (0,2%) | 3 (0,1%) |
| 1 ventoinha(s) | 8 (0,2%) | 6 (0,2%) | 4 (0,1%) |
| 2 ventoinha(s) | 3 (0,1%) | 1 (0,0%) | 0 (0,0%) |
| 3 ventoinha(s) | 19 (0,5%) | 7 (0,2%) | 1 (0,0%) |
| 4 ventoinha(s) | 12 (0,3%) | 7 (0,2%) | 3 (0,1%) |
| 5 ventoinha(s) | 3 (0,1%) | 2 (0,1%) | 2 (0,1%) |
| 6 ventoinha(s) | 1 (0,0%) | 0 (0,0%) | 0 (0,0%) |
| 7 ventoinha(s) | 2 (0,1%) | 2 (0,1%) | 2 (0,1%) |
| cita ventoinha sem número | 9 (0,2%) | 7 (0,2%) | 2 (0,1%) |
| não cita ventoinha | 3.705 (98,2%) | 3.199 (98,8%) | 3.222 (99,5%) |

### Gabinetes: nomes confusos

Heurística (`nameIssues` em `src/lib/catalog/audit.ts`), por palavra do nome: **sufixo de código** (+3) é o código de recursos da Acer e da AOPEN (`Sbiipx`, `PBIIPX`, `Pbmiiphx`, `M3biiph`: começa com b, só letras de recurso, termina em x, z, p, h ou r); **código longo** (+3) é part number (10 ou mais caracteres em que letra e algarismo se alternam 3 vezes, ou 3 pedaços separados por hífen, ponto ou barra); **letra de variante** (+2) é uma letra, ou letra e algarismo, logo depois de um código de modelo (`ED270U P`, `ED270R S3`); **dois ou mais códigos de modelo** (+1); **repete spec ou descrição** (+1 por item: tamanho, resolução, taxa, painel e tempo de resposta, que o catálogo já guarda; no gabinete, formato e lateral, mais portas e fonte inclusa); **nome longo** (+1, mais de 60 caracteres); **sem a marca no nome** (+1).

Quantos nomes têm cada motivo (base: nome cru; catálogo: nome mostrado):

| Motivo | Base | Catálogo |
| --- | --- | --- |
| sufixo de código | 0 (0,0%) | 0 (0,0%) |
| código longo | 66 (1,7%) | 39 (1,2%) |
| letra de variante depois do código | 33 (0,9%) | 29 (0,9%) |
| dois ou mais códigos de modelo | 30 (0,8%) | 19 (0,6%) |
| repete spec ou descrição | 3.638 (96,4%) | 3.122 (96,4%) |
| nome longo | 2.695 (71,4%) | 1.015 (31,3%) |
| sem a marca no nome | 13 (0,3%) | 12 (0,4%) |
| **sufixo ou código longo** | 66 (1,7%) | 39 (1,2%) |

Trechos encontrados no catálogo:

- Sufixos de código: nenhum.
- Letras de variante: V2 (21), V3 (2), A3 (1), T3 (1), Ti (1), U3 (1), X3 (1), X4 (1).
- Códigos longos (os 40 mais comuns): A4-SFXv4.1 (2), 721TQ-350B2 (1), A6605BS.450 (1), ARGB-Q1.V2 (1), BE-10B-300 (1), BK623.BH300TB3 (1), BK623.BN300TBL (1), BM639.AD160TBL (1), BP655.FH300TB3 (1), BQ656T.AD120TBL (1), BQ656T.AD150TB3 (1), BQS656.DD120BL (1), BS-10B-300 (1), BT-02B-U3-250VS (1), BT-04B-U3-250VS (1), BU-12B-300 (1), BX-10B-OP (1), CA-S340W-B4 (1), CC-9011098-WW (1), CC-9011132-WW (1), CS-109-G (1), CS-12B-300 (1), CS-HYTE-Y70-WW (1), DIY-ATX08-Wood (1), DIY-mATX06-Wood (1), ECA892BG-1350 (1), FBM-X2-400-HELIX (1), Glass-Black-V100X (1), Glass-White-V100W (1), IW-BP655.300TBL (1), IW-BQ656T.AD120TB3 (1), Maxcool-W-15 (1), RS-MI-01 (1), Sama-S88-BK (1), TP-3030BB-450 (1), TX-606-U3 (1), UK-02B-OP (1), X-FIT-100 (1).

Os 30 nomes de maior pontuação no catálogo, no máximo 6 por marca (empate em ordem alfabética):

| # | Nome | Marca | Pontos | Motivos |
| --- | --- | --- | --- | --- |
| 1 | Apex TX-606-U3 Micro ATX Mid Tower Black w/300 W Power Supply | Apex | 6 | +3 código longo (TX-606-U3); +2 repete spec ou descrição (formato: Micro ATX, fonte inclusa: w/300 W); +1 nome longo (61 caracteres) |
| 2 | Athenatech A6605BS.450 ATX Mini Tower Black / Silver w/450 W Power Supply | Athenatech | 6 | +3 código longo (A6605BS.450); +2 repete spec ou descrição (formato: ATX, fonte inclusa: w/450 W); +1 nome longo (73 caracteres) |
| 3 | CORSAIR CARBIDE 275R Mid-Tower Gaming Case, Tempered Glass- Black (CC-9011132-WW) | Corsair | 6 | +3 código longo (CC-9011132-WW); +2 repete spec ou descrição (formato: Mid-Tower, painel lateral: Tempered Glass); +1 nome longo (81 caracteres) |
| 4 | Chieftec BS-10B-300 Micro ATX Mini Tower Black w/300 W Power Supply | Chieftec | 6 | +3 código longo (BS-10B-300); +2 repete spec ou descrição (formato: Micro ATX, fonte inclusa: w/300 W); +1 nome longo (67 caracteres) |
| 5 | Chieftec BT-02B-U3-250VS Mini-ITX Tower Black w/250W PSU, 230V | Chieftec | 6 | +3 código longo (BT-02B-U3-250VS); +2 repete spec ou descrição (formato: Mini-ITX, fonte inclusa: w/250W); +1 nome longo (62 caracteres) |
| 6 | Chieftec BU-12B-300 Mini-ITX Tower Black w/300 W Power Supply | Chieftec | 6 | +3 código longo (BU-12B-300); +2 repete spec ou descrição (formato: Mini-ITX, fonte inclusa: w/300 W); +1 nome longo (61 caracteres) |
| 7 | Chieftec CS-12B-300 Micro ATX Mini Tower Black w/300 W Power Supply | Chieftec | 6 | +3 código longo (CS-12B-300); +2 repete spec ou descrição (formato: Micro ATX, fonte inclusa: w/300 W); +1 nome longo (67 caracteres) |
| 8 | Corsair Crystal Series 570X RGB CC-9011098-WW Steel / Tempered Glass ATX Mid Tower Case | Corsair | 6 | +3 código longo (CC-9011098-WW); +2 repete spec ou descrição (formato: ATX, painel lateral: Tempered Glass); +1 nome longo (87 caracteres) |
| 9 | DAN Cases A4-SFXv4.1 Mini-ITX Desktop Black USB 3.2 Gen 2 Type-C | DAN Cases | 6 | +3 código longo (A4-SFXv4.1); +2 repete spec ou descrição (formato: Mini-ITX, portas: USB); +1 nome longo (64 caracteres) |
| 10 | Enermax ECA892BG-1350 ATX Mid Tower Black w/1350 W Power Supply | Enermax | 6 | +3 código longo (ECA892BG-1350); +2 repete spec ou descrição (formato: ATX, fonte inclusa: w/1350 W); +1 nome longo (63 caracteres) |
| 11 | In Win BK623.BH300TB3 Micro ATX Mini Tower Case Black / Silver w/300 W Power Supply | InWin | 6 | +3 código longo (BK623.BH300TB3); +2 repete spec ou descrição (formato: Micro ATX, fonte inclusa: w/300 W); +1 nome longo (83 caracteres) |
| 12 | In Win BP655.FH300TB3 Mini-ITX Tower Black / Blue w/300 W Power Supply | InWin | 6 | +3 código longo (BP655.FH300TB3); +2 repete spec ou descrição (formato: Mini-ITX, fonte inclusa: w/300 W); +1 nome longo (70 caracteres) |
| 13 | In Win BQ656T.AD120TBL Mini-ITX Desktop Black w/120 W Power Supply | InWin | 6 | +3 código longo (BQ656T.AD120TBL); +2 repete spec ou descrição (formato: Mini-ITX, fonte inclusa: w/120 W); +1 nome longo (66 caracteres) |
| 14 | In Win BQ656T.AD150TB3 Mini-ITX Tower Black w/150 W Power Supply | InWin | 6 | +3 código longo (BQ656T.AD150TB3); +2 repete spec ou descrição (formato: Mini-ITX, fonte inclusa: w/150 W); +1 nome longo (64 caracteres) |
| 15 | In Win BQS656.DD120BL Mini-ITX Desktop Black w/120 W Power Supply | InWin | 6 | +3 código longo (BQS656.DD120BL); +2 repete spec ou descrição (formato: Mini-ITX, fonte inclusa: w/120 W); +1 nome longo (65 caracteres) |
| 16 | In Win IW-BQ656T.AD120TB3 Mini-ITX Tower Case Black w/120 W Power Supply | InWin | 6 | +3 código longo (IW-BQ656T.AD120TB3); +2 repete spec ou descrição (formato: Mini-ITX, fonte inclusa: w/120 W); +1 nome longo (72 caracteres) |
| 17 | Lian Li Vector V100 ATX Mid-Tower PC Case-Tempered Glass-Black-V100X | Lian Li | 6 | +3 código longo (Glass-Black-V100X); +2 repete spec ou descrição (formato: ATX, painel lateral: Tempered Glass); +1 nome longo (68 caracteres) |
| 18 | Lian Li Vector V100 ATX Mid-Tower PC Case-Tempered Glass-White-V100W | Lian Li | 6 | +3 código longo (Glass-White-V100W); +2 repete spec ou descrição (formato: ATX, painel lateral: Tempered Glass); +1 nome longo (68 caracteres) |
| 19 | Rosewill FBM-X2-400-HELIX Micro ATX Mini Tower Black w/400 W Power Supply | Rosewill | 6 | +3 código longo (FBM-X2-400-HELIX); +2 repete spec ou descrição (formato: Micro ATX, fonte inclusa: w/400 W); +1 nome longo (73 caracteres) |
| 20 | SAMA Maxcool-W-15 Micro ATX Mid Tower Black / Red Acrylic Side Panel | SAMA | 6 | +3 código longo (Maxcool-W-15); +2 repete spec ou descrição (formato: Micro ATX, painel lateral: Acrylic); +1 nome longo (68 caracteres) |
| 21 | Supermicro SuperChassis 721TQ-350B2 Mini-ITX Tower Black w/350 W Power Supply | Supermicro | 6 | +3 código longo (721TQ-350B2); +2 repete spec ou descrição (formato: Mini-ITX, fonte inclusa: w/350 W); +1 nome longo (77 caracteres) |
| 22 | Topower TP-3030BB-450 Micro ATX Mini Tower Black w/450 W Power Supply | Topower | 6 | +3 código longo (TP-3030BB-450); +2 repete spec ou descrição (formato: Micro ATX, fonte inclusa: w/450 W); +1 nome longo (69 caracteres) |
| 23 | Aerocool CS-109-G ATX Mid Tower Black Tempered Glass | AeroCool | 5 | +3 código longo (CS-109-G); +2 repete spec ou descrição (formato: ATX, painel lateral: Tempered Glass) |
| 24 | Antec VSK3000E U3 Micro ATX Mini Tower Black USB 3.2 Gen 1 Type-A | Antec | 5 | +2 letra de variante depois do código (U3); +2 repete spec ou descrição (formato: Micro ATX, portas: USB); +1 nome longo (65 caracteres) |
| 25 | Cooler Master MasterBox MB600L V2 ATX Mid Tower Black (Tempered Glass) | Cooler Master | 5 | +2 letra de variante depois do código (V2); +2 repete spec ou descrição (formato: ATX, painel lateral: Tempered Glass); +1 nome longo (70 caracteres) |
| 26 | Cooler Master Q300L V2 MicroATX Mini Tower Black Tempered Glass Side Panel | Cooler Master | 5 | +2 letra de variante depois do código (V2); +2 repete spec ou descrição (formato: MicroATX, painel lateral: Tempered Glass); +1 nome longo (74 caracteres) |
| 27 | Cooler Master Q300L V2 MicroATX Mini Tower White Tempered Glass Side Panel | Cooler Master | 5 | +2 letra de variante depois do código (V2); +2 repete spec ou descrição (formato: MicroATX, painel lateral: Tempered Glass); +1 nome longo (74 caracteres) |
| 28 | Deepcool CC560 V2 ATX Mid Tower Black Tempered Glass Side Panel | DeepCool | 5 | +2 letra de variante depois do código (V2); +2 repete spec ou descrição (formato: ATX, painel lateral: Tempered Glass); +1 nome longo (63 caracteres) |
| 29 | Lian Li A4-H20 A3 Mini-ITX Desktop Silver/Black Mesh Side Panel | Lian Li | 5 | +2 letra de variante depois do código (A3); +2 repete spec ou descrição (formato: Mini-ITX, painel lateral: Side Panel); +1 nome longo (63 caracteres) |
| 30 | NZXT S340 Elite ATX Mid Tower Computer Case, Matte Black/Red (CA-S340W-B4) | NZXT | 5 | +3 código longo (CA-S340W-B4); +1 repete spec ou descrição (formato: ATX); +1 nome longo (74 caracteres) |

## Monitores

### Monitores: campos em destaque

| Pista | Campo | Base: com valor | Catálogo: com valor |
| --- | --- | --- | --- |
| Tamanho | `screen_size` | 3.755 (97,5%) | 1.523 (100,0%) |
| Resolução | `resolution.horizontalRes` | 3.839 (99,7%) | 1.523 (100,0%) |
|  | `resolution.verticalRes` | 3.839 (99,7%) | 1.523 (100,0%) |
| Taxa | `refresh_rate` | 3.840 (99,7%) | 1.523 (100,0%) |
| Painel | `panel_type` | 3.516 (91,3%) | 1.477 (97,0%) |
| Curvatura | nenhum campo (procurei chaves com curv, radius ou raio) | — | — |
| Proporção declarada | `aspect_ratio` | 3.822 (99,2%) | 1.514 (99,4%) |
| HDR | `hdr` | 142 (3,7%) | 70 (4,6%) |
| Brilho | `max_brightness` | 3.395 (88,2%) | 1.346 (88,4%) |
| Tempo de resposta | `response_time` | 3.682 (95,6%) | 1.475 (96,8%) |
| Série | `metadata.series` | 307 (8,0%) | 146 (9,6%) |

### Monitores: todos os campos

| Campo | Tipos | Base: com valor | Catálogo: com valor | Zeros (base) |
| --- | --- | --- | --- | --- |
| `adaptive_sync` | texto | 3.693 (95,9%) | 1.489 (97,8%) |  |
| `aspect_ratio` | texto | 3.822 (99,2%) | 1.514 (99,4%) |  |
| `color` | lista | 2.277 (59,1%) | 1.184 (77,7%) |  |
| `connectors` | texto | 3.702 (96,1%) | 1.467 (96,3%) |  |
| `general_product_information` | objeto | 97 (2,5%) | 79 (5,2%) |  |
| `hdr` | nulo, texto | 142 (3,7%) | 70 (4,6%) |  |
| `identifiers` | objeto | 3.851 (100,0%) | 1.523 (100,0%) |  |
| `lighting` | lista | 146 (3,8%) | 65 (4,3%) |  |
| `max_brightness` | número | 3.395 (88,2%) | 1.346 (88,4%) |  |
| `metadata` | objeto | 3.851 (100,0%) | 1.523 (100,0%) |  |
| `metadata.last_manually_spec_verified_at` | texto | 54 (1,4%) | 44 (2,9%) |  |
| `metadata.manufacturer` | texto | 3.850 (100,0%) | 1.523 (100,0%) |  |
| `metadata.manufacturer_color` | texto | 157 (4,1%) | 76 (5,0%) |  |
| `metadata.name` | texto | 3.851 (100,0%) | 1.523 (100,0%) |  |
| `metadata.part_numbers` | lista | 3.755 (97,5%) | 1.478 (97,0%) |  |
| `metadata.releaseYear` | número | 155 (4,0%) | 75 (4,9%) |  |
| `metadata.series` | texto | 307 (8,0%) | 146 (9,6%) |  |
| `metadata.variant` | texto | 2.180 (56,6%) | 1.154 (75,8%) |  |
| `mprt_response_time` | número | 3 (0,1%) | 3 (0,2%) |  |
| `opendb_id` | texto | 3.851 (100,0%) | 1.523 (100,0%) |  |
| `panel_type` | nulo, texto | 3.516 (91,3%) | 1.477 (97,0%) |  |
| `refresh_rate` | número | 3.840 (99,7%) | 1.523 (100,0%) | 311 |
| `resolution` | objeto | 3.839 (99,7%) | 1.523 (100,0%) |  |
| `resolution.horizontalRes` | número | 3.839 (99,7%) | 1.523 (100,0%) |  |
| `resolution.verticalRes` | número | 3.839 (99,7%) | 1.523 (100,0%) |  |
| `response_time` | nulo, número | 3.682 (95,6%) | 1.475 (96,8%) | 734 |
| `screen_size` | número | 3.755 (97,5%) | 1.523 (100,0%) |  |
| `video_outputs` | objeto | 39 (1,0%) | 28 (1,8%) |  |
| `video_outputs.displayport_1_4a` | número | 33 (0,9%) | 24 (1,6%) |  |
| `video_outputs.displayport_2_1` | número | 3 (0,1%) | 3 (0,2%) |  |
| `video_outputs.hdmi_2_0` | número | 7 (0,2%) | 6 (0,4%) |  |
| `video_outputs.hdmi_2_0b` | número | 1 (0,0%) | 1 (0,1%) |  |
| `video_outputs.hdmi_2_1` | número | 31 (0,8%) | 21 (1,4%) |  |
| `video_outputs.hdmi_2_2` | número | 1 (0,0%) | 0 (0,0%) |  |
| `video_outputs.usb_c` | número | 12 (0,3%) | 11 (0,7%) |  |
| `viewing_angle` | texto | 3.411 (88,6%) | 1.376 (90,3%) |  |

O que o catálogo guarda em `specs` hoje: `painel` 97,0%, `proporcao` 99,4%, `resolucao` 100,0%, `tamanho_pol` 100,0%, `taxa_hz` 100,0%, `tempo_resposta_ms` 66,6%.

### Monitores por proporção

Calculada pela resolução (largura/altura): 16:9 de 1,74 a 1,82; 16:10 de 1,55 a 1,65; 21:9 de 2,3 a 2,5 (2560x1080, 3440x1440, 3840x1600, 5120x2160); 32:9 de 3,4 a 3,7 (3840x1080, 5120x1440); o resto é "outra" (5:4, 4:3, 3:2, 17:9...).

| Proporção calculada | Base | Catálogo |
| --- | --- | --- |
| 16:9 | 3.210 (83,4%) | 1.336 (87,7%) |
| 16:10 | 123 (3,2%) | 0 (0,0%) |
| 21:9 | 371 (9,6%) | 152 (10,0%) |
| 32:9 | 56 (1,5%) | 34 (2,2%) |
| outra | 79 (2,1%) | 1 (0,1%) |
| (sem resolução) | 12 (0,3%) | 0 (0,0%) |

Calculada × declarada (`aspect_ratio` passado pelas mesmas faixas), no catálogo:

| Calculada | Total | 16:9 | 16:10 | 21:9 | 32:9 | outra | (sem declarada) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 16:9 | 1.336 | 1.330 | 0 | 1 | 0 | 0 | 5 |
| 21:9 | 152 | 1 | 0 | 149 | 0 | 0 | 2 |
| 32:9 | 34 | 0 | 0 | 0 | 32 | 0 | 2 |
| outra | 1 | 0 | 0 | 0 | 0 | 1 | 0 |

O mesmo na base:

| Calculada | Total | 16:9 | 16:10 | 21:9 | 32:9 | outra | (sem declarada) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 16:9 | 3.210 | 3.193 | 1 | 2 | 0 | 0 | 14 |
| 21:9 | 371 | 1 | 0 | 368 | 0 | 0 | 2 |
| 16:10 | 123 | 0 | 123 | 0 | 0 | 0 | 0 |
| outra | 79 | 0 | 0 | 0 | 0 | 79 | 0 |
| 32:9 | 56 | 0 | 0 | 0 | 54 | 0 | 2 |
| (sem resolução) | 12 | 0 | 0 | 1 | 0 | 0 | 11 |

Onde divergem (base inteira):

- 1920x1080 declarado 16:10 (calculado 16:9): 1
- 1920x1080 declarado 21:9 (calculado 16:9): 1
- 2560x1080 declarado 16:9 (calculado 21:9): 1
- 2560x1440 declarado 21:9 (calculado 16:9): 1

### Tamanho por proporção

Catálogo (o filtro do importador deixa só de 23 a 49 polegadas e 144 Hz ou mais):

| Proporção | Total | até 23,9" | 24 a 25,9" | 26 a 29,9" | 30 a 33,9" | 34 a 36,9" | 37 a 41,9" | 42 a 46,9" | 47" ou mais | (sem tamanho) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 16:9 | 1.336 | 142 | 217 | 702 | 267 | 0 | 4 | 4 | 0 | 0 |
| 21:9 | 152 | 0 | 0 | 8 | 3 | 114 | 20 | 7 | 0 | 0 |
| 32:9 | 34 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 31 | 0 |
| outra | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |

Base:

| Proporção | Total | até 23,9" | 24 a 25,9" | 26 a 29,9" | 30 a 33,9" | 34 a 36,9" | 37 a 41,9" | 42 a 46,9" | 47" ou mais | (sem tamanho) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 16:9 | 3.210 | 913 | 418 | 1.281 | 465 | 0 | 13 | 31 | 16 | 73 |
| 21:9 | 371 | 0 | 6 | 34 | 4 | 268 | 40 | 7 | 1 | 11 |
| 16:10 | 123 | 64 | 51 | 1 | 7 | 0 | 0 | 0 | 0 | 0 |
| outra | 79 | 65 | 0 | 8 | 4 | 0 | 0 | 2 | 0 | 0 |
| 32:9 | 56 | 1 | 0 | 0 | 0 | 0 | 0 | 4 | 50 | 1 |
| (sem resolução) | 12 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 11 |

### Resoluções mais comuns

| Resolução (proporção) | Base | Catálogo |
| --- | --- | --- |
| 1920x1080 (16:9) | 1.780 (46,2%) | 622 (40,8%) |
| 2560x1440 (16:9) | 793 (20,6%) | 541 (35,5%) |
| 3840x2160 (16:9) | 513 (13,3%) | 171 (11,2%) |
| 3440x1440 (21:9) | 261 (6,8%) | 119 (7,8%) |
| 2560x1080 (21:9) | 70 (1,8%) | 18 (1,2%) |
| 1600x900 (16:9) | 63 (1,6%) | 0 (0,0%) |
| 1920x1200 (16:10) | 56 (1,5%) | 0 (0,0%) |
| 1280x1024 (outra) | 52 (1,4%) | 0 (0,0%) |
| 5120x1440 (32:9) | 47 (1,2%) | 29 (1,9%) |
| 1366x768 (16:9) | 45 (1,2%) | 0 (0,0%) |
| 1680x1050 (16:10) | 28 (0,7%) | 0 (0,0%) |
| 1440x900 (16:10) | 27 (0,7%) | 0 (0,0%) |
| 3840x1600 (21:9) | 24 (0,6%) | 11 (0,7%) |
| 5120x2160 (21:9) | 14 (0,4%) | 4 (0,3%) |
| (sem resolução) | 12 (0,3%) | 0 (0,0%) |
| 2560x1600 (16:10) | 10 (0,3%) | 0 (0,0%) |
| 1024x768 (outra) | 8 (0,2%) | 0 (0,0%) |
| 3840x1080 (32:9) | 6 (0,2%) | 5 (0,3%) |
| 1360x768 (16:9) | 5 (0,1%) | 0 (0,0%) |
| 1600x1200 (outra) | 5 (0,1%) | 0 (0,0%) |
| 5120x2880 (16:9) | 5 (0,1%) | 1 (0,1%) |
| 4096x2160 (outra) | 4 (0,1%) | 0 (0,0%) |
| 3840x2560 (outra) | 3 (0,1%) | 0 (0,0%) |
| 6016x3384 (16:9) | 3 (0,1%) | 0 (0,0%) |
| 1400x900 (16:10) | 2 (0,1%) | 0 (0,0%) |

(11 valores menos comuns não aparecem.)

### Painel, proporção declarada, HDR e brilho

| panel_type | Base | Catálogo |
| --- | --- | --- |
| IPS | 1.854 (48,1%) | 649 (42,6%) |
| VA | 908 (23,6%) | 503 (33,0%) |
| TN | 517 (13,4%) | 157 (10,3%) |
| (sem dado) | 335 (8,7%) | 46 (3,0%) |
| QD-OLED | 89 (2,3%) | 80 (5,3%) |
| OLED | 67 (1,7%) | 48 (3,2%) |
| PLS | 21 (0,5%) | 0 (0,0%) |
| Mini LED VA | 16 (0,4%) | 11 (0,7%) |
| Mini LED IPS | 14 (0,4%) | 10 (0,7%) |
| Nano IPS | 9 (0,2%) | 4 (0,3%) |
| WOLED | 9 (0,2%) | 7 (0,5%) |
| Mini LED | 7 (0,2%) | 5 (0,3%) |
| AHVA | 3 (0,1%) | 1 (0,1%) |
| PVA | 1 (0,0%) | 1 (0,1%) |
| QD-VA | 1 (0,0%) | 1 (0,1%) |

| aspect_ratio (declarado) | Base | Catálogo |
| --- | --- | --- |
| 16:9 | 3.194 (82,9%) | 1.331 (87,4%) |
| 21:9 | 339 (8,8%) | 139 (9,1%) |
| 16:10 | 124 (3,2%) | 0 (0,0%) |
| 32:9 | 54 (1,4%) | 32 (2,1%) |
| 5:4 | 52 (1,4%) | 0 (0,0%) |
| (sem dado) | 29 (0,8%) | 9 (0,6%) |
| 12:5 | 22 (0,6%) | 10 (0,7%) |
| 4:3 | 13 (0,3%) | 0 (0,0%) |
| 64:27 | 10 (0,3%) | 1 (0,1%) |
| 256:135 | 4 (0,1%) | 0 (0,0%) |
| 3:2 | 3 (0,1%) | 0 (0,0%) |
| 16:5 | 2 (0,1%) | 0 (0,0%) |
| 8:9 | 2 (0,1%) | 0 (0,0%) |
| 11:6 | 1 (0,0%) | 1 (0,1%) |
| 1:1 | 1 (0,0%) | 0 (0,0%) |
| 683:240 | 1 (0,0%) | 0 (0,0%) |

| hdr | Base | Catálogo |
| --- | --- | --- |
| (sem dado) | 3.709 (96,3%) | 1.453 (95,4%) |
| HDR | 52 (1,4%) | 26 (1,7%) |
| HDR10 | 50 (1,3%) | 22 (1,4%) |
| SDR | 10 (0,3%) | 2 (0,1%) |
| DisplayHDR 400 | 7 (0,2%) | 4 (0,3%) |
| DisplayHDR 400 True Black | 6 (0,2%) | 4 (0,3%) |
| VESA DisplayHDR 500 True Black | 4 (0,1%) | 4 (0,3%) |
| VESA DisplayHDR 400 | 3 (0,1%) | 3 (0,2%) |
| VESA DisplayHDR True Black 400 | 3 (0,1%) | 2 (0,1%) |
| DisplayHDR 1000 | 1 (0,0%) | 1 (0,1%) |
| DisplayHDR 600 | 1 (0,0%) | 0 (0,0%) |
| DisplayHDR400 | 1 (0,0%) | 0 (0,0%) |
| HDR1400 | 1 (0,0%) | 1 (0,1%) |
| Retina XDR; 2000 nits peak HDR, 1000 nits SDR, 1,000,000:1 contrast ratio | 1 (0,0%) | 0 (0,0%) |
| VESA DisplayHDR 600 | 1 (0,0%) | 0 (0,0%) |

(1 valor menos comum não aparece.)

| max_brightness | Base | Catálogo |
| --- | --- | --- |
| 250 nits | 1.301 (33,8%) | 259 (17,0%) |
| 300 nits | 753 (19,6%) | 261 (17,1%) |
| 350 nits | 460 (11,9%) | 232 (15,2%) |
| (sem dado) | 456 (11,8%) | 177 (11,6%) |
| 400 nits | 436 (11,3%) | 341 (22,4%) |
| 1000 nits | 91 (2,4%) | 80 (5,3%) |
| 200 nits | 71 (1,8%) | 3 (0,2%) |
| 450 nits | 56 (1,5%) | 41 (2,7%) |
| 600 nits | 37 (1,0%) | 27 (1,8%) |
| 320 nits | 36 (0,9%) | 22 (1,4%) |
| 500 nits | 17 (0,4%) | 10 (0,7%) |
| 550 nits | 14 (0,4%) | 14 (0,9%) |
| 1300 nits | 12 (0,3%) | 11 (0,7%) |
| 275 nits | 12 (0,3%) | 11 (0,7%) |
| 1200 nits | 8 (0,2%) | 4 (0,3%) |

(38 valores menos comuns não aparecem.)

### Monitores: séries mais comuns (`metadata.series`)

| Série | Base | Catálogo |
| --- | --- | --- |
| (sem série) | 3.544 (92,0%) | 1.377 (90,4%) |
| MAG | 36 (0,9%) | 35 (2,3%) |
| PRO | 19 (0,5%) | 7 (0,5%) |
| 1500R | 11 (0,3%) | 7 (0,5%) |
| ROG Swift OLED | 9 (0,2%) | 8 (0,5%) |
| MPG | 6 (0,2%) | 6 (0,4%) |
| HX1AA | 5 (0,1%) | 3 (0,2%) |
| ROG Strix | 4 (0,1%) | 4 (0,3%) |
| HK2AA | 3 (0,1%) | 0 (0,0%) |
| PX246 | 3 (0,1%) | 0 (0,0%) |
| ROG Strix OLED | 3 (0,1%) | 3 (0,2%) |
| C255B-FWT240 | 2 (0,1%) | 0 (0,0%) |
| C275B-FWT240 | 2 (0,1%) | 0 (0,0%) |
| C345B-QUT168 | 2 (0,1%) | 1 (0,1%) |
| CE3AA | 2 (0,1%) | 1 (0,1%) |
| E255B-FWD240 | 2 (0,1%) | 2 (0,1%) |
| E275W-FW100T | 2 (0,1%) | 0 (0,0%) |
| ES-G34C5 | 2 (0,1%) | 2 (0,1%) |
| H25T7 | 2 (0,1%) | 2 (0,1%) |
| JE0AA | 2 (0,1%) | 2 (0,1%) |
| PG32UCDM | 2 (0,1%) | 0 (0,0%) |
| QS2AA | 2 (0,1%) | 0 (0,0%) |
| TUF Gaming | 2 (0,1%) | 2 (0,1%) |
| 0DCR4 | 1 (0,0%) | 0 (0,0%) |
| 1440-AMD | 1 (0,0%) | 1 (0,1%) |
| 1JVR9 | 1 (0,0%) | 1 (0,1%) |
| 221V8LB | 1 (0,0%) | 0 (0,0%) |
| 221V8LB3 | 1 (0,0%) | 0 (0,0%) |
| 22B2HM2 | 1 (0,0%) | 0 (0,0%) |
| 22B35HM23 | 1 (0,0%) | 0 (0,0%) |
| 22E2N1100 | 1 (0,0%) | 0 (0,0%) |
| 24B35H3 | 1 (0,0%) | 0 (0,0%) |
| 24E2N2100 | 1 (0,0%) | 0 (0,0%) |
| 24E2QA | 1 (0,0%) | 0 (0,0%) |
| 24E40 | 1 (0,0%) | 0 (0,0%) |
| 24E6CA | 1 (0,0%) | 1 (0,1%) |
| 24G4 | 1 (0,0%) | 0 (0,0%) |
| 24G42HE | 1 (0,0%) | 1 (0,1%) |
| 24G51F | 1 (0,0%) | 1 (0,1%) |
| 24N1A | 1 (0,0%) | 0 (0,0%) |

(167 valores menos comuns não aparecem.)

### Monitores: linhas de produto pelo nome

`metadata.series` está vazio em mais de 90% dos monitores. Como base para a tabela de linhas da T99, a primeira palavra do nome depois da marca, das medidas e de palavras genéricas ("Samsung 27-inch Odyssey G5" dá Odyssey); quando essa palavra é um código, a linha fica "(código de modelo)". Catálogo, as 40 mais comuns:

| Marca | Linha | Monitores | Com pista de curvo | 21:9 ou 32:9 |
| --- | --- | --- | --- | --- |
| Acer | (código de modelo) | 134 | 44 | 13 |
| MSI | Optix | 98 | 58 | 9 |
| AOC | (código de modelo) | 95 | 30 | 8 |
| Samsung | Odyssey | 88 | 38 | 22 |
| ASUS | ROG | 83 | 15 | 9 |
| LG | (código de modelo) | 71 | 20 | 21 |
| MSI | MAG | 70 | 19 | 4 |
| ASUS | TUF | 50 | 16 | 3 |
| Pixio | (código de modelo) | 49 | 4 | 0 |
| Gigabyte | (código de modelo) | 44 | 17 | 6 |
| ViewSonic | (código de modelo) | 43 | 16 | 2 |
| MSI | (código de modelo) | 34 | 12 | 1 |
| Acer | Predator | 31 | 8 | 6 |
| KTC | (código de modelo) | 31 | 10 | 1 |
| LG | UltraGear | 30 | 7 | 10 |
| Acer | Nitro | 29 | 4 | 2 |
| Dell | (código de modelo) | 29 | 9 | 2 |
| Samsung | (código de modelo) | 29 | 22 | 3 |
| ASUS | (código de modelo) | 23 | 3 | 0 |
| Dell | Alienware | 23 | 6 | 5 |
| AOC | AGON | 22 | 4 | 4 |
| MSI | MPG | 22 | 9 | 7 |
| BenQ | (código de modelo) | 20 | 3 | 1 |
| Gigabyte | AORUS | 17 | 3 | 1 |
| SANSUI | (código de modelo) | 16 | 14 | 2 |
| BenQ | ZOWIE | 15 | 0 | 0 |
| Sceptre | (código de modelo) | 15 | 8 | 3 |
| HP | OMEN | 14 | 2 | 1 |
| Lenovo | (código de modelo) | 13 | 3 | 1 |
| VIOTEK | (código de modelo) | 13 | 10 | 2 |
| KOORUI | (código de modelo) | 12 | 5 | 2 |
| iiyama | G-MASTER | 12 | 3 | 2 |
| HP | (código de modelo) | 11 | 2 | 1 |
| Philips | Evnia | 11 | 6 | 4 |
| ASRock | Phantom | 10 | 6 | 2 |
| BenQ | MOBIUZ | 10 | 2 | 2 |
| ASRock | (código de modelo) | 9 | 4 | 2 |
| Titan Army | (código de modelo) | 9 | 2 | 0 |
| Corsair | XENEON | 8 | 1 | 2 |
| Lenovo | Legion | 8 | 2 | 2 |

### Monitores curvos

Não existe campo de curvatura na base. As pistas são o nome cru (`metadata.name`; o importador não corta nome de monitor, então nome cru e nome mostrado têm as mesmas pistas) e a série. Cada monitor conta uma vez em cada pista que tem.

Catálogo:

| Proporção | Monitores | "Curved"/"Curve" no nome | Raio solto no nome (1500R) | CUR no código (34HC5CUR) | Raio na série | Alguma pista | "Flat" no nome | Ultrawide no nome |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 16:9 | 1.336 | 339 | 8 | 1 | 7 | 339 (25,4%) | 0 | 2 |
| 16:10 | 0 | 0 | 0 | 0 | 0 | 0 (—) | 0 | 0 |
| 21:9 | 152 | 127 | 0 | 1 | 0 | 127 (83,6%) | 0 | 9 |
| 32:9 | 34 | 31 | 0 | 0 | 0 | 31 (91,2%) | 0 | 6 |
| outra | 1 | 0 | 0 | 0 | 0 | 0 (0,0%) | 0 | 0 |
| (sem resolução) | 0 | 0 | 0 | 0 | 0 | 0 (—) | 0 | 0 |

Base:

| Proporção | Monitores | "Curved"/"Curve" no nome | Raio solto no nome (1500R) | CUR no código (34HC5CUR) | Raio na série | Alguma pista | "Flat" no nome | Ultrawide no nome |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 16:9 | 3.210 | 439 | 10 | 3 | 9 | 439 (13,7%) | 0 | 4 |
| 16:10 | 123 | 0 | 0 | 0 | 0 | 0 (0,0%) | 0 | 0 |
| 21:9 | 371 | 255 | 0 | 3 | 0 | 256 (69,0%) | 0 | 28 |
| 32:9 | 56 | 51 | 2 | 1 | 2 | 51 (91,1%) | 0 | 8 |
| outra | 79 | 2 | 0 | 0 | 0 | 2 (2,5%) | 0 | 0 |
| (sem resolução) | 12 | 4 | 0 | 0 | 0 | 4 (33,3%) | 0 | 0 |

Padrões achados na base:

- Raios soltos no nome: 1500R (12).
- Códigos com CUR: 321CURX (1), 34HC5CUR (1), CB342CUR (1), CB382CUR (1), EI491CUR (1), MAG321CURV (1), XG24CURV (1).
- Séries com raio: 1500R (11).

Falsos positivos possíveis (não contam como pista):

- Palavras com "cur" que não são curva nem código: nenhum.
- Códigos que terminam como raio, colados ao modelo (o "R" da Acer e da BenQ, o "-4000R" da Sceptre, que é plano): B1740R (1), C248W-1920R (1), EX2710R (1), EX3203R (1), EX3210R (1), EX3410R (1), EX3415R (1), EX3501R (1), U275W-4000R (1), U278W-4000R (1), U279W-4000R (1), U28E850R (1).
- "Curved" em monitor 16:9 não é falso positivo: há 16:9 curvos de verdade (Acer ED270R, Samsung CRG50).

Ultrawides (21:9 e 32:9) do catálogo sem nenhuma pista de curvo: 28.

- AOC AGON AG405UXC 40" 3440x1440 144Hz IPS Monitor (3440x1440)
- AOC AGON Pro AG344UXM 34" 3440x1440 170Hz Mini LED IPS Monitor (3440x1440)
- AOC U34G3XM/EU 34" 3440x1440 144Hz VA Monitor (3440x1440)
- ASUS ROG Swift PG34WCDN 34-inch Tandem RGB QD-OLED (3440x1440)
- Acer XV340CK Pbmiipphzx 34" 1440p 144Hz IPS Monitor (3440x1440)
- Acer XV340CK Pbmiipphzx 34" 3440x1440 144Hz IPS Monitor (3440x1440)
- Asus ROG Strix XG309CM 29.5" 2560x1080 220Hz IPS Monitor (2560x1080)
- BenQ XR3501 35" 2560x1080 144Hz VA Monitor (2560x1080)
- Cooler Master GM34-CWQ2 34" 1440p 180Hz VA Monitor (3440x1440)
- Corsair XENEON 34WQHD240-C 34" WQHD 240Hz QD-OLED Monitor (3440x1440)
- Dell Alienware AW3821DW 37.5" 3840x1600 144Hz IPS Monitor (3840x1600)
- Gigabyte M34WQ 34" 1440p 144Hz IPS Monitor (3440x1440)
- HP X34 34" 3440x1440 165Hz IPS Monitor (3440x1440)
- LG 34UC80-B UltraWide (2560x1080)
- LG 38GN95B-B 37.5" 3840x1600 160Hz IPS Monitor (3840x1600)
- LG UltraGear 34GS95QE-B 34" 1440p 240Hz OLED Monitor (3440x1440)
- LG UltraGear 38GN950-B 38" 3840x1600 160Hz IPS Monitor (3840x1600)
- LG UltraGear 39GS95QE-B 39" 3440x1440 240Hz OLED Monitor (3440x1440)
- MSI MAG 272QP QD-OLED X24 (2560x1080)
- MSI MAG 346CQ (3440x1440)
- MSI MAG401QR 40" 1440p 155Hz IPS Monitor (3440x1440)
- MSI MPG 341CQR QD-OLED X36 (3440x1440)
- MSI Optix MAG301RF 29.5" 2560x1080 200Hz IPS Monitor (2560x1080)
- MSI Optix MPG341QR 34" 3440x1440 144Hz IPS Monitor (3440x1440)
- Samsung C49J890DKE 48.9" 3840x1080 144Hz VA Monitor (3840x1080)
- Samsung Odyssey G9 49-inch G95C DQHD 240Hz Gaming Monitor (5120x1440)
- Samsung Odyssey G9 G93SC 49" 5120x1440 240Hz QD-OLED Monitor (5120x1440)
- iiyama GB3461WQSU-B1 34" 1440p 144Hz IPS Monitor (3440x1440)

### Monitores: nomes confusos

Heurística (`nameIssues` em `src/lib/catalog/audit.ts`), por palavra do nome: **sufixo de código** (+3) é o código de recursos da Acer e da AOPEN (`Sbiipx`, `PBIIPX`, `Pbmiiphx`, `M3biiph`: começa com b, só letras de recurso, termina em x, z, p, h ou r); **código longo** (+3) é part number (10 ou mais caracteres em que letra e algarismo se alternam 3 vezes, ou 3 pedaços separados por hífen, ponto ou barra); **letra de variante** (+2) é uma letra, ou letra e algarismo, logo depois de um código de modelo (`ED270U P`, `ED270R S3`); **dois ou mais códigos de modelo** (+1); **repete spec ou descrição** (+1 por item: tamanho, resolução, taxa, painel e tempo de resposta, que o catálogo já guarda; no gabinete, formato e lateral, mais portas e fonte inclusa); **nome longo** (+1, mais de 60 caracteres); **sem a marca no nome** (+1).

Quantos nomes têm cada motivo (base: nome cru; catálogo: nome mostrado):

| Motivo | Base | Catálogo |
| --- | --- | --- |
| sufixo de código | 197 (5,1%) | 134 (8,8%) |
| código longo | 405 (10,5%) | 153 (10,0%) |
| letra de variante depois do código | 101 (2,6%) | 38 (2,5%) |
| dois ou mais códigos de modelo | 102 (2,6%) | 76 (5,0%) |
| repete spec ou descrição | 3.774 (98,0%) | 1.489 (97,8%) |
| nome longo | 177 (4,6%) | 119 (7,8%) |
| sem a marca no nome | 5 (0,1%) | 3 (0,2%) |
| **sufixo ou código longo** | 602 (15,6%) | 287 (18,8%) |

Trechos encontrados no catálogo:

- Sufixos de código: Pbmiipx (7), Pbmiiphx (5), PBMIIPHX (4), Pbmiippx (4), Sbmiipx (4), Xbmiipx (4), Abidpx (3), Pbiip (3), Pbiipx (3), Pbmiipphzx (3), Pbmiiprx (3), Pbmiiprzx (3), Sbiipx (3), bmiprz (3), Bbmiiprx (2), Cbmiiprx (2), M3biiph (2), Pbidpx (2), Pbmiiipx (2), Sbiip (2), Sbmiipphx (2), Xbmiiphx (2), Xbmiprzx (2), Zbmiiprx (2), bmiiprzx (2), bmijpphzx (2), bmiphzx (2), bmjdpr (2), Abmiipx (1), Bbmiiprzx (1), Bbmipux (1), FBMIIPRX (1), Fbmiiprx (1), GSbmiiprzx (1), GXbmiipruzx (1), Gpbmiiprzx (1), Gxbmiipprzx (1), Gxbmiiprzx (1), KFbmiipruzx (1), KVBMIIPRUZX (1), KVbmiiphzx (1), KVbmiiprzx (1), Kvbmiiphuzx (1), Kvbmiiprzx (1), LVbmiiphx (1), LVbmiiprx (1), LVbmiipx (1), M3Bmiiprfx (1), M3biip (1), M3bmiiprx (1), M3bmiipx (1), Mbiipx (1), Mbmiiprx (1), P3biip (1), P3biiprx (1), PBIIPX (1), PBMIIPPHUZX (1), Pbipx (1), Pbmidpx (1), Pbmiiphzx (1), Pbmiippruzx (1), Pbmiipprzx (1), Pbmiphzx (1), Sbmiiprx (1), Sbmiprzx (1), V3bmiiphx (1), Vbmiiprx (1), W2bmiiprx (1), X1bmiiphx (1), X1bmiiprx (1), X3bmiiphuzx (1), Xbmiipruzx (1), Xbmiiprx (1), Xbmiiprzx (1), Zbmiipx (1), bmiidprzx (1), bmiiphuzx (1), bmiiphzx (1), bmiipruzx (1), bmijphz (1) e mais 2.
- Letras de variante: E2 (13), A (5), S (3), V (3), P (2), P3 (2), S3 (2), T1 (2), E3 (1), V3 (1), W2 (1), X (1), X3 (1), Z (1).
- Códigos longos (os 40 mais comuns): C345B-QUT168 (2), E255B-FWD240 (2), LS27FG706ENXZA (2), 242E1GAJ/75 (1), 24G2SAE/BK (1), 24G2SPAE/BK (1), 24GL600F-B (1), 24M1N3200VL (1), 24M2N3201A/00 (1), 272G5DYEB/27 (1), 27GK750F-B (1), 27GL650F-B (1), 27GR95QE-B (1), 27GR95QR-B (1), 27GR95UM-B (1), 27GS93QE-B (1), 27GS95QE-B (1), 27M1N3200VL (1), 27M2C5501/01 (1), 32GK650F-B (1), 32GK650G-B (1), 32GK850F-B (1), 32GK850G-B (1), 32GQ950P-B (1), 32GS95UE-B (1), 32GS95UV-B (1), 32GS95UV-W (1), 32UHD144-A (1), 34GK950F-B (1), 34GP950G-B (1), 34GS95QE-B (1), 34WP65CP-B (1), 34WQHD240-C (1), 38GL950G-B (1), 38WN95CP-W (1), 38WR85QC-W (1), 39GS95QE-B (1), 39GS95QE-W (1), 45GR65DC-B (1), 45GR95QE-B (1) e mais 110.

Os nomes que o dono citou, como a heurística os vê:

| Citado | Nome no catálogo | Pontos | Motivos |
| --- | --- | --- | --- |
| ED270R Sbiipx | Acer ED270R Sbiipx 27" 1080p 165Hz VA Curved Monitor | 7 | +3 sufixo de código (Sbiipx); +4 repete spec ou descrição (tamanho: 27", resolução: 1080p, taxa: 165Hz, painel: VA) |
| ED270R PBIIPX | Acer ED270R PBIIPX 27" 1080p 165Hz VA Curved Monitor | 7 | +3 sufixo de código (PBIIPX); +4 repete spec ou descrição (tamanho: 27", resolução: 1080p, taxa: 165Hz, painel: VA) |
| ED270R S3 | Acer ED270R S3 27" 1080p 180Hz VA Curved Monitor | 6 | +2 letra de variante depois do código (S3); +4 repete spec ou descrição (tamanho: 27", resolução: 1080p, taxa: 180Hz, painel: VA) |
| ED270U P | Acer ED270U P 31.5" 1440p 165Hz VA Curved Monitor | 6 | +2 letra de variante depois do código (P); +4 repete spec ou descrição (tamanho: 31.5", resolução: 1440p, taxa: 165Hz, painel: VA) |
| AOPEN 25XV2Q | Acer AOPEN 25XV2Q Fbmiiprx 24.5" 1080p 390Hz IPS Monitor | 7 | +3 sufixo de código (Fbmiiprx); +4 repete spec ou descrição (tamanho: 24.5", resolução: 1080p, taxa: 390Hz, painel: IPS) |
| 34HC5CUR | Acer AOPEN 34HC5CUR Pbmiiphx 34" 3440x1440 144Hz VA Curved Monitor | 8 | +3 sufixo de código (Pbmiiphx); +4 repete spec ou descrição (tamanho: 34", resolução: 3440x1440, taxa: 144Hz, painel: VA); +1 nome longo (66 caracteres) |

Os 30 nomes de maior pontuação no catálogo, no máximo 6 por marca (empate em ordem alfabética):

| # | Nome | Marca | Pontos | Motivos |
| --- | --- | --- | --- | --- |
| 1 | Samsung 27-inch Odyssey OLED G5 G50SF QHD 180Hz Gaming Monitor LS27FG500SNXZA | Samsung | 9 | +3 código longo (LS27FG500SNXZA); +1 dois ou mais códigos de modelo (G5, G50SF); +4 repete spec ou descrição (tamanho: 27-inch, resolução: QHD, taxa: 180Hz, painel: OLED); +1 nome longo (77 caracteres) |
| 2 | Samsung 27-inch Odyssey OLED G6 G60SF QHD 500Hz Gaming Monitor (LS27FG602SNXZA) | Samsung | 9 | +3 código longo (LS27FG602SNXZA); +1 dois ou mais códigos de modelo (G6, G60SF); +4 repete spec ou descrição (tamanho: 27-inch, resolução: QHD, taxa: 500Hz, painel: OLED); +1 nome longo (79 caracteres) |
| 3 | Samsung 27-inch Odyssey OLED G6 G61SH QHD 240Hz Gaming Monitor LS27HG612SNXZA | Samsung | 9 | +3 código longo (LS27HG612SNXZA); +1 dois ou mais códigos de modelo (G6, G61SH); +4 repete spec ou descrição (tamanho: 27-inch, resolução: QHD, taxa: 240Hz, painel: OLED); +1 nome longo (77 caracteres) |
| 4 | Samsung 49-inch Odyssey OLED G9 G91SD Dual QHD 144Hz Curved Gaming Monitor LS49DG910SNXZA | Samsung | 9 | +3 código longo (LS49DG910SNXZA); +1 dois ou mais códigos de modelo (G9, G91SD); +4 repete spec ou descrição (tamanho: 49-inch, resolução: QHD, taxa: 144Hz, painel: OLED); +1 nome longo (89 caracteres) |
| 5 | ASUS 90LM03HE-B01KB0 32-inch 4K UHD 240Hz QD-OLED Monitor QD-OLED, OLED | ASUS | 8 | +3 código longo (90LM03HE-B01KB0); +4 repete spec ou descrição (tamanho: 32-inch, resolução: 4K, taxa: 240Hz, painel: QD-OLED); +1 nome longo (71 caracteres) |
| 6 | Acer AOPEN 34HC5CUR Pbmiiphx 34" 3440x1440 144Hz VA Curved Monitor | Acer | 8 | +3 sufixo de código (Pbmiiphx); +4 repete spec ou descrição (tamanho: 34", resolução: 3440x1440, taxa: 144Hz, painel: VA); +1 nome longo (66 caracteres) |
| 7 | Acer EI342CKR Sbmiipphx Curved 34" 3440x1440 144Hz VA Monitor | Acer | 8 | +3 sufixo de código (Sbmiipphx); +4 repete spec ou descrição (tamanho: 34", resolução: 3440x1440, taxa: 144Hz, painel: VA); +1 nome longo (61 caracteres) |
| 8 | Acer Nitro KG1 KG251Q P3biip 24.5" 1080p 180Hz VA Monitor | Acer | 8 | +3 sufixo de código (P3biip); +1 dois ou mais códigos de modelo (KG1, KG251Q); +4 repete spec ou descrição (tamanho: 24.5", resolução: 1080p, taxa: 180Hz, painel: VA) |
| 9 | Acer Nitro RX1 RX241Y Pbmiiphx 23.6" 1080p 165Hz IPS Monitor | Acer | 8 | +3 sufixo de código (Pbmiiphx); +1 dois ou mais códigos de modelo (RX1, RX241Y); +4 repete spec ou descrição (tamanho: 23.6", resolução: 1080p, taxa: 165Hz, painel: IPS) |
| 10 | Acer Nitro XV1 XV271U M3bmiiprx 27" 1440p 180Hz IPS Monitor | Acer | 8 | +3 sufixo de código (M3bmiiprx); +1 dois ou mais códigos de modelo (XV1, XV271U); +4 repete spec ou descrição (tamanho: 27", resolução: 1440p, taxa: 180Hz, painel: IPS) |
| 11 | Acer PREDATOR X35 bmiphzx 35" 3440x1440 200Hz VA Curved Monitor | Acer | 8 | +3 sufixo de código (bmiphzx); +4 repete spec ou descrição (tamanho: 35", resolução: 3440x1440, taxa: 200Hz, painel: VA); +1 nome longo (63 caracteres) |
| 12 | Amazon Basics G24M2020GNA 24-inch FHD 165Hz IPS Monitor Adaptive Sync | Amazon Basics | 8 | +3 código longo (G24M2020GNA); +4 repete spec ou descrição (tamanho: 24-inch, resolução: FHD, taxa: 165Hz, painel: IPS); +1 nome longo (69 caracteres) |
| 13 | Amazon Basics G27M2020GNA 27-inch FHD 165Hz IPS Monitor Adaptive Sync | Amazon Basics | 8 | +3 código longo (G27M2020GNA); +4 repete spec ou descrição (tamanho: 27-inch, resolução: FHD, taxa: 165Hz, painel: IPS); +1 nome longo (69 caracteres) |
| 14 | LG UltraGear 34GP950G-B 34" 3440x1440 180Hz IPS Curved Monitor | LG | 8 | +3 código longo (34GP950G-B); +4 repete spec ou descrição (tamanho: 34", resolução: 3440x1440, taxa: 180Hz, painel: IPS); +1 nome longo (62 caracteres) |
| 15 | LG UltraGear 45GS96QB-B 44.5" 3440x1440 240Hz OLED Curved Monitor | LG | 8 | +3 código longo (45GS96QB-B); +4 repete spec ou descrição (tamanho: 44.5", resolução: 3440x1440, taxa: 240Hz, painel: OLED); +1 nome longo (65 caracteres) |
| 16 | LG UltraGear 45GX950A-B 44.5" 5120x2160 165Hz OLED Curved Monitor | LG | 8 | +3 código longo (45GX950A-B); +4 repete spec ou descrição (tamanho: 44.5", resolução: 5120x2160, taxa: 165Hz, painel: OLED); +1 nome longo (65 caracteres) |
| 17 | LG UltraGear OLED 39GS95QE-W 39" 3440x1440 240Hz OLED Curved Monitor | LG | 8 | +3 código longo (39GS95QE-W); +4 repete spec ou descrição (tamanho: 39", resolução: 3440x1440, taxa: 240Hz, painel: OLED); +1 nome longo (68 caracteres) |
| 18 | SANSUI ES-G24C1-US 24-inch FHD 180Hz VA Monitor Curved, Ultrawide, FreeSync | SANSUI | 8 | +3 código longo (ES-G24C1-US); +4 repete spec ou descrição (tamanho: 24-inch, resolução: FHD, taxa: 180Hz, painel: VA); +1 nome longo (75 caracteres) |
| 19 | SANSUI ESA-G27F6Q 27-inch QHD 260Hz IPS Monitor Curved, FreeSync | SANSUI | 8 | +3 código longo (ESA-G27F6Q); +4 repete spec ou descrição (tamanho: 27-inch, resolução: QHD, taxa: 260Hz, painel: IPS); +1 nome longo (64 caracteres) |
| 20 | Samsung 32-inch Smart Monitor M9 M90SF 4K OLED (LS32FM902SNXZA) | Samsung | 8 | +3 código longo (LS32FM902SNXZA); +1 dois ou mais códigos de modelo (M9, M90SF); +3 repete spec ou descrição (tamanho: 32-inch, resolução: 4K, painel: OLED); +1 nome longo (63 caracteres) |
| 21 | Samsung 49-inch Odyssey OLED G9 G95SD Dual QHD Curved Gaming Monitor (LS49DG956SNXGO) | Samsung | 8 | +3 código longo (LS49DG956SNXGO); +1 dois ou mais códigos de modelo (G9, G95SD); +3 repete spec ou descrição (tamanho: 49-inch, resolução: QHD, painel: OLED); +1 nome longo (85 caracteres) |
| 22 | Sceptre E255B-FWD240 25-inch FHD 240Hz VA Monitor, FreeSync Premium | Sceptre | 8 | +3 código longo (E255B-FWD240); +4 repete spec ou descrição (tamanho: 25-inch, resolução: FHD, taxa: 240Hz, painel: VA); +1 nome longo (67 caracteres) |
| 23 | Sceptre NEBULA C275B-QWN168W 27" 1440p 165Hz VA Curved Monitor | Sceptre | 8 | +3 código longo (C275B-QWN168W); +4 repete spec ou descrição (tamanho: 27", resolução: 1440p, taxa: 165Hz, painel: VA); +1 nome longo (62 caracteres) |
| 24 | ViewSonic VX2768-2KPC-MHD OMNI 27" 1440p 144Hz VA Curved Monitor | ViewSonic | 8 | +3 código longo (VX2768-2KPC-MHD); +4 repete spec ou descrição (tamanho: 27", resolução: 1440p, taxa: 144Hz, painel: VA); +1 nome longo (64 caracteres) |
| 25 | iiyama G-Master GB3266QSU-B1 31.5" 1440p 144Hz VA Curved Monitor | iiyama | 8 | +3 código longo (GB3266QSU-B1); +4 repete spec ou descrição (tamanho: 31.5", resolução: 1440p, taxa: 144Hz, painel: VA); +1 nome longo (64 caracteres) |
| 26 | iiyama G-Master GB3466WQSU-B1 34" 3440x1440 144Hz VA Curved Monitor | iiyama | 8 | +3 código longo (GB3466WQSU-B1); +4 repete spec ou descrição (tamanho: 34", resolução: 3440x1440, taxa: 144Hz, painel: VA); +1 nome longo (67 caracteres) |
| 27 | iiyama G-Master GCB3486WQSCP-B1 Gold Phoenix 34" 3440x1440 240Hz VA Monitor Curved | iiyama | 8 | +3 código longo (GCB3486WQSCP-B1); +4 repete spec ou descrição (tamanho: 34", resolução: 3440x1440, taxa: 240Hz, painel: VA); +1 nome longo (82 caracteres) |
| 28 | AOC 24G2SAE/BK 23.8" 1080p 165Hz VA Monitor | AOC | 7 | +3 código longo (24G2SAE/BK); +4 repete spec ou descrição (tamanho: 23.8", resolução: 1080p, taxa: 165Hz, painel: VA) |
| 29 | AOC 24G2SPAE/BK 23.8" 1080p 165Hz IPS Monitor | AOC | 7 | +3 código longo (24G2SPAE/BK); +4 repete spec ou descrição (tamanho: 23.8", resolução: 1080p, taxa: 165Hz, painel: IPS) |
| 30 | AOC C27G2ZE/BK 27" 1080p 240Hz VA Curved Monitor | AOC | 7 | +3 código longo (C27G2ZE/BK); +4 repete spec ou descrição (tamanho: 27", resolução: 1080p, taxa: 240Hz, painel: VA) |

## RAM, armazenamento e fontes: o mesmo problema de nome?

Catálogo (nome mostrado), com as mesmas regras de código das seções acima. Monitor e gabinete entram para comparar.

| Categoria | Peças | Sufixo de código | Código longo | Algum código | Marcas com mais códigos |
| --- | --- | --- | --- | --- | --- |
| Monitor | 1.523 | 134 (8,8%) | 153 (10,0%) | 287 (18,8%) | Acer (134), LG (30), Samsung (30), ViewSonic (21), iiyama (17), Sceptre (16), AOC (11), Philips (6) |
| Gabinete | 3.239 | 0 (0,0%) | 39 (1,2%) | 39 (1,2%) | InWin (9), Chieftec (8), DIYPC (3), Corsair (2), DAN Cases (2), Lian Li (2), Rosewill (2), SAMA (2) |
| RAM | 2.312 | 0 (0,0%) | 37 (1,6%) | 37 (1,6%) | OLOy (11), Silicon Power (11), Crucial (7), G.SKILL (3), KINGBANK (3), Corsair (1), Timetec (1) |
| Armazenamento | 1.011 | 0 (0,0%) | 16 (1,6%) | 16 (1,6%) | Timetec (4), GameStop (2), Mushkin (2), Oyen Digital (2), Corsair (1), Crucial (1), Gigabyte (1), Lenovo (1) |
| Fonte | 1.584 | 0 (0,0%) | 41 (2,6%) | 41 (2,6%) | DeepCool (6), Super Flower (5), Xilence (5), SeaSonic (4), Azza (3), Silverstone (3), Vetroo (3), Asus (2) |

RAM: 10 exemplos (no máximo 3 por marca).

| Nome | Marca | Código |
| --- | --- | --- |
| Corsair CMT32GX5M2X7800C36 Black DDR5-7800 CL36 32GB (2x16GB) | Corsair | CMT32GX5M2X7800C36 |
| Crucial CT2K16G4DFRA32A Green / Black DDR4-3200 CL22 32GB (2x16GB) | Crucial | CT2K16G4DFRA32A |
| Crucial CT2K32G4DFD832A Green / Black DDR4-3200 CL22 64GB (2x32GB) | Crucial | CT2K32G4DFD832A |
| Crucial CT2K8G4DFS832A Green / Black DDR4-3200 CL22 16GB (2x8GB) | Crucial | CT2K8G4DFS832A |
| G.SKILL Ripjaws S5 Series 32GB (2 x 16GB) DDR5 5600 CL28 F5-5600J2834F16GX2-RS5K | G.SKILL | F5-5600J2834F16GX2-RS5K |
| G.Skill F4-3200C16D-32GTZ Gray / Red DDR4-3200 CL16 32GB (2x16GB) | G.SKILL | F4-3200C16D-32GTZ |
| G.Skill F5-6000J3636F32GX2-FX5 Black DDR5-6000 CL36 64GB (2x32GB) | G.SKILL | F5-6000J3636F32GX2-FX5 |
| OLOy DDR4 RAM 16GB (2x8GB) 3200 MHz CL16 UDIMM (MD4U0832160BHRDA) RED | OLOy | MD4U0832160BHRDA |
| OLOy DDR4 RAM 32GB (2x16GB) 3200 MHz CL16 1.35V (MD4U1632161DHRDA) RED | OLOy | MD4U1632161DHRDA |
| OLOy DDR4 RAM 32GB (2x16GB) 3200 MHz CL16 1.35V White MD4U1632161BHWDA | OLOy | MD4U1632161BHWDA |

Armazenamento: 10 exemplos (no máximo 3 por marca).

| Nome | Marca | Código |
| --- | --- | --- |
| Corsair CSSD-F4000GBMP600PHX 4TB SSD M.2-2280 PCIe 4.0 x4 NVMe | Corsair | CSSD-F4000GBMP600PHX |
| GameStop 23VG-GSPL-GameStop 1TB SSD Heatsink M.2 PCIe 4.0 NVMe | GameStop | 23VG-GSPL-GameStop |
| GameStop 23VG-GSPL-GameStop NVMe SSD-Heatsink 2TB SSD M.2-2280 PCIe 4.0 NVMe | GameStop | 23VG-GSPL-GameStop |
| Silicon Power 1TB NVMe PCIe Gen3 x4 M.2 2280 SSD (SU001TBP34A60M28SN) | Silicon Power | SU001TBP34A60M28SN |
| Western Digital WDS100T1XHE w/Heatsink 1TB SSD M.2 PCIe 4.0 NVMe | Western Digital | WDS100T1XHE |
| Crucial CT1000E100SSD8 1TB M.2-2280 SSD PCIe 4.0 X4 NVMe | Crucial | CT1000E100SSD8 |
| Gigabyte GP-GSM2NE3100TNTD 1TB SSD M.2 PCIe 3.0 NVMe | Gigabyte | GP-GSM2NE3100TNTD |
| Lenovo 4XB0W79582 1TB SSD M.2-2280 PCIe 3.0 x4 NVMe | Lenovo | 4XB0W79582 |
| Mushkin MKNSSDED1TB-D8 1TB SSD M.2-2280 PCIe 4.0 NVMe | Mushkin | MKNSSDED1TB-D8 |
| Mushkin MKNSSDED2TB-D8 2TB M.2-2280 SSD PCIe 4.0 X4 NVMe | Mushkin | MKNSSDED2TB-D8 |

Fonte: 10 exemplos (no máximo 3 por marca).

| Nome | Marca | Código |
| --- | --- | --- |
| Aerocool AER-P7-P650W ATX 650W Fully Modular 80+ Platinum Certified | Aerocool | AER-P7-P650W |
| Asus ROG-STRIX-850G 850W Fully Modular 80+ Gold Certified ATX | Asus | ROG-STRIX-850G |
| Asus ROG-STRIX-850G-GUNDAM-EDITION White 850W Fully Modular 80+ Gold | Asus | ROG-STRIX-850G-GUNDAM-EDITION |
| Azza PSAZ-850PT14 ATX 850W Semi-Modular 80+ Platinum Certified | Azza | PSAZ-850PT14 |
| Deepcool DQ1000M-V3L Black 1000W Fully Modular 80+ Gold Certified ATX | DeepCool | DQ1000M-V3L |
| Deepcool DQ650-M-V2L ATX 650W Fully Modular 80+ Gold Certified | DeepCool | DQ650-M-V2L |
| Deepcool DQ750-M-V2L Black / Green 750W Fully Modular 80+ Gold Certified | DeepCool | DQ750-M-V2L |
| GALAX PGO1AGPFNAFB0 Black ATX 1000W Fully Modular 80+ Gold Certified | GALAX | PGO1AGPFNAFB0 |
| GALAX PGO1BGPFNAFB0 ATX 1200W Fully Modular 80+ Gold Certified | GALAX | PGO1BGPFNAFB0 |
| Inter-Tech HA-1200BA4 Black 1200W Fully Modular 80+ Gold Certified ATX | Inter-Tech | HA-1200BA4 |

## O que isso indica para as próximas tarefas

### T94 (nome legível)

- Monitores são o problema maior. Tirar do nome principal o sufixo de recursos da Acer e da AOPEN (134 (8,8%), lista completa na seção de nomes confusos; regra `isSuffixCode`), o part number quando o nome já tem o modelo (Samsung `G50SF` mais `LS27FG500SNXZA`, ASUS `90LM03HE-B01KB0`) e o sufixo de cor ou região colado ao código (LG `-B`/`-W`, AOC `/BK` e `/EU`, iiyama `-B1`). Código longo em 153 (10,0%).
- Manter o código central (`ED270R`, `25XV2Q`, `34HC5CUR`, `XG27AQM`): é o que separa um modelo do outro.
- A letra de variante (38 (2,5%): `ED270U P`, `ED270R S3`, `VG272U W2`) separa produtos diferentes do mesmo código: sai do nome principal, fica nos detalhes, e o agrupamento da T29 distingue as variantes pelas características que mudam.
- Specs repetidas: 1.489 (97,8%) dos nomes de monitor repetem tamanho, resolução, taxa, painel ou tempo de resposta. A linha de características substitui tudo isso; também saem "Monitor", "Gaming" e "Curved" (que vira "curvo" na linha).
- Gabinetes quase não têm código (1,2%); o problema é comprimento e repetição: 3.122 (96,4%) repetem formato, lateral ou portas e 1.015 (31,3%) passam de 60 caracteres no nome mostrado. Tirar formato ("ATX Mid Tower"), "Tempered Glass", "Side Panel", portas USB, "Case"/"Chassis" e "w/… Power Supply".
- RAM, armazenamento e fontes não têm sufixo da Acer; só part numbers (RAM 1,6%, Armazenamento 1,6%, Fonte 2,6%), concentrados em poucas marcas (tabela da última seção). Estender a T94 a elas com a mesma regra de código longo é barato, mas não é urgente.

### T96 (famílias de gabinete)

- Campos confiáveis: `form_factor` e `supported_motherboard_form_factors` (quase 100%) e `side_panel` (99,8%). Não existe campo de frente, de ventoinha nem de panorâmico; `metadata.series` existe (99%), mas é só a primeira palavra da linha ("MasterBox", "The", "Dark").
- Ordem sugerida: (1) panorâmico pelo nome ("Panoramic", "Dual Chamber") e por uma tabela fechada de linhas (Lian Li O11 Dynamic e Vision, HYTE Y40/Y60/Y70, NZXT H9 e H6 Flow, Corsair 2500X, 6500X e FRAME 4500X, Phanteks NV5/NV7/NV9, Montech King 95, Thermaltake View 380, TRYX Luca, Gigabyte C500 Panoramic): 113 peças, 24 delas fora da torre média, por isso antes do tamanho; (2) compacto: `Mini ITX Tower` ou placa até Mini-ITX (303); (3) mini_torre: placa até Micro ATX (548); (4) torre_completa: `Full Tower` no formato (295); (5) torre média com malha pelo nome ("Mesh", "Airflow", "Flow" ou "Air" em 381 nomes crus; a série Meshify soma 50) ou com vidro pela lateral; (6) o resto, torre média.
- Ler o nome cru (`metadata.name`), não o nome mostrado: o corte depois de "with" perde 39 pistas de malha e 13 quantidades de ventoinha.
- Ventoinhas frontais: só 25 (0,8%) gabinetes do catálogo dizem a quantidade no nome. Usar um padrão por tipo (por exemplo 3 em malha e vidro, 0 em sólida) e corrigir por `overrides.json`.
- Frente: madeira pelo nome ("Wood", "Walnut": 36); malha pelo nome; vidro nos panorâmicos; sólida é palpite. A lateral de malha (`side_panel` Mesh) é quase toda de Mini ITX e não diz nada da frente.
- Não usar "360" sozinho (é radiador: Cooler Master Elite 360, HAVN BF 360 Flow) nem "Mini-ITX" no nome como prova de compacto (muitos nomes listam os formatos aceitos); "Aquarium", "Fishtank" e "SFF" não aparecem na base.
- `bancada`: a base tem 11 gabinetes Test Bench, mas o importador filtra tudo o que não é torre. Incluir bancada exige mudar esse filtro (decisão do dono).

### T99 (classificação de monitor)

- Proporção pela resolução, com as faixas desta auditoria (`aspectClass`): no catálogo, 1.336 16:9, 152 21:9, 34 32:9, 0 16:10 e 1 outra. O `aspect_ratio` declarado só diverge em 4 registros da base: serve de conferência, não de fonte. Os 16:10 da base (123) não passam dos filtros do importador (144 Hz ou mais, de 23 a 49 polegadas), então hoje nenhum 16:10 chega ao catálogo; a faixa separada evita o erro se algum entrar.
- Curvo: não existe campo. "Curved"/"Curve" no nome marca 497 (32,6%) do catálogo; raio solto ("1500R", o único raio que aparece), série "1500R" e "CUR" no código não acrescentam nenhum monitor no catálogo além do "Curved", mas servem de reforço.
- Não ler como raio o "R" no fim de um código: 12 códigos da base, como `EX3415R` (BenQ) e `U275W-4000R` (Sceptre, plano). Exigir o raio solto, sem letra ou hífen colado antes.
- 28 ultrawides do catálogo não têm nenhuma pista de curvo (lista na seção de curvos). Vários são curvos de verdade (Samsung Odyssey G9 e C49J890, Alienware AW3821DW, LG 38GN950): precisam da tabela de linhas (a seção de linhas pelo nome mostra quais concentram curvos) ou de `specs.curvo` em `overrides.json`.
- Painel: `panel_type` em 1.477 (97,0%) do catálogo (IPS, VA, TN, QD-OLED, OLED, Mini LED).

### T100 (lacunas)

- Monitores: há peças reais de todas as classes da T98: 16:9 sem pista de curvo (997), 16:9 curvo (339), 21:9 curvo (127) e 32:9 curvo (31). O 21:9 plano depende de a T99 decidir os 25 21:9 sem pista (há planos de verdade entre eles, como o Gigabyte M34WQ). Nenhuma lacuna.
- Gabinetes: há peças reais de compacto (303), mini torre (548), torre completa (295), panorâmico (113 pela linha de produto ou pelo nome) e torre média com vidro ou malha. A única lacuna é `bancada`, que o importador filtra (11 na base). Peça genérica só se o dono quiser bancada sem mudar o filtro.

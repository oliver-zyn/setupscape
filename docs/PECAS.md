# Peças, setups prontos e modelos 3D

Como as peças são descritas, como cadastrar uma opção nova, como funcionam os setups prontos e onde ficam os modelos 3D.

## Peças por opções

O site não usa produtos reais, marcas nem modelos de fabricante: cada peça é escolhida por opções visuais (formato, tamanho, estilo e cor). Depois de montar, a pessoa procura as peças reais por conta própria. O caminho de uma opção até a cena:

| Arquivo | Papel |
| --- | --- |
| `src/lib/pieces/options.ts` | As opções de cada peça (tamanhos e estilos do gabinete, formatos e polegadas do monitor, tipos de cadeira, tamanhos do tapete, tipos de extra e suas variantes), o modelo 3D de cada uma e a cor padrão. Sem Zod: entra no navegador. |
| `src/lib/scene/schema.ts` | O schema da cena aceita só essas opções (`z.enum` sobre as mesmas listas). |
| `src/lib/pieces/resolve.ts` | Resolve a opção escolhida no modelo 3D e nos parâmetros dele (cor do `paint_main`, escala e partes visíveis). |
| `src/lib/pieces/describe.ts` | O nome da peça em português, com concordância de gênero ("Teclado 65% preto", "Cadeira gamer vermelha"), usado na lista de peças e no "Copiar lista". |
| `src/lib/pieces/categories.ts` | As categorias das peças desenhadas, com o rótulo e a cor da caixa genérica. |
| `src/lib/pieces/interior.ts` | As peças de dentro do PC, as regras do que cabe em cada gabinete e os padrões (`interiorRules`, `resolveInterior`, `fitInterior`). |
| `src/components/groups/*Group.tsx` | O conteúdo de cada grupo do editor (Mesa, PC, Monitor, Periféricos, Cadeira, Quarto e Decoração). |

Peça sem modelo aparece como uma caixa na cor da categoria: o site nunca depende do Blender.

### Cadastrar uma opção nova

1. Acrescente a opção em `src/lib/pieces/options.ts`, com o rótulo em português, o modelo 3D (um id do `public/models/manifest.json`) e a cor padrão. Um extra novo entra em `EXTRA_TYPES` e `EXTRA_TYPE_INFO`; uma variante de um extra que já existe, na lista `variants` dele (a primeira é a padrão).
2. Se a peça é de uma categoria nova, acrescente-a em `src/lib/pieces/categories.ts`. Se o modelo é de uma categoria nova, ela precisa entrar também no `tools/blender/style_kit.py` e em `MODEL_CATEGORIES` (`src/lib/models/contract.ts`): sem isso, o site recusa o `manifest.json`.
3. Confira o nome em `src/lib/pieces/describe.ts`. Nenhuma marca ou nome de produto real, nem em texto de teste; o nome começa com maiúscula, e quantidades vão à parte ("2× Pente de memória preto").
4. Gere o modelo pelo script do Blender (veja "Modelos 3D" abaixo) e confira a prévia.
5. Rode `npx vitest run src/lib/pieces src/lib/scene src/lib/models` e, no fim, `npm test`.

Uma opção nova muda o que a cena aceita gravar. Os setups já salvos continuam válidos, mas uma mudança que troca ou tira campos segue a regra de versão da cena: veja [CENA.md](CENA.md#versões-antigas).

## Setups prontos

A galeria "Setups prontos" (botão no cabeçalho do editor) aplica uma cena pronta. Ela abre sozinha só no editor vazio, sem setup salvo neste navegador, com o título "Comece por um setup pronto" e o botão "Montar do zero". Há nove: Roxo sonhador, Gamer vermelho, Minimalista branco, Streamer, Aconchegante, Neon, Tudo branco, Preto com RGB e Sleeper.

- Cada um é um arquivo `data/presets/<id>.json`, no formato `PresetSchema` (`src/lib/presets/schema.ts`): `id` (minúsculas, números e hífen, até 40), `nome` (até 40 caracteres, sem marca), `descricao` (até 120), `luz` (`dia` ou `noite`) e `cena` (a cena na versão atual). A galeria mostra também a amostra das cores, calculada da cena.
- A ordem da galeria é a de `PRESET_FILES`, em `src/lib/presets/presets.ts`.
- O `src/lib/presets/presets.test.ts` confere os nomes e a ordem, ids únicos, que cada arquivo passa no schema sem mudar nada, que o setup "abre e cabe" (nada recusado nem escondido: monitores, extras, prateleira, fitas, apoio de pulso, barra de luz, braço, posição e interior do PC) e que a cena fica abaixo de 100 mil triângulos.

Para criar um novo:

1. Monte o setup no editor e salve: no desenvolvimento, a cena fica em `.data/setups.json` (ou copie um arquivo de `data/presets/` e edite).
2. Grave em `data/presets/<id>.json` com `id`, `nome`, `descricao`, `luz` e `cena`.
3. Importe-o em `src/lib/presets/presets.ts`, na ordem da galeria, e acrescente o nome na lista do `presets.test.ts`.
4. Gere a miniatura (veja abaixo) e rode `npx vitest run src/lib/presets`.

### Miniaturas

Cada setup pronto tem uma miniatura em `public/setups-prontos/<id>.webp`, e o "Montar do zero" tem a `vazio.webp`; o `src/lib/presets/thumbnails.test.ts` cobra todas. Com o app de pé, `node scripts/miniaturas-setups-prontos.mjs <endereço>` (padrão `http://localhost:3000`) abre cada setup no Chromium do Playwright, no modo "Visualizar", com a qualidade Alta e o tema claro, e grava WebP de 480 × 300.

O script regrava todas, e as que não mudaram saem só com ruído de render: confira as imagens e grave apenas as que mudaram de verdade.

## Modelos 3D

Os modelos são gerados por scripts Python no Blender, nunca baixados de bancos prontos. Cada modelo tem um script em `tools/blender/<id>.py`, que usa o kit comum `tools/blender/style_kit.py` (paleta, materiais, geometria, encaixes, exportação, manifesto e prévia).

```bash
blender --background --factory-startup --python tools/blender/desk_120.py
```

- Cada execução grava `public/models/<id>.glb` (glTF com compressão Draco), atualiza a linha do modelo em `public/models/manifest.json` e salva uma prévia em `tools/blender/previews/<id>.png`, que deve ser conferida.
- As variantes de uma família saem de um script parametrizado: por exemplo, os monitores do `monitor_27_flat.py` e os gabinetes por tipo do `pc_case_mid.py` com `--kind`.
- Scripts de conjunto montam as peças juntas, sem exportar nem mexer no manifesto. O `desk_set.py` confere que nada se cruza nas seis mesas, o `case_set.py` confere a placa de vídeo em cada gabinete e o `interior_set.py` confere o interior do PC (`-- --check-only` só confere, sem prévias). O `monitor_set.py`, o `chair_set.py`, o `keyboard_set.py`, o `deskmat_set.py` e o `pilot_set.py` geram prévias lado a lado para comparar.
- Depois de mexer num modelo do interior ou num gabinete, rode o `interior_set.py -- --check-only` e `npx vitest run src/lib/models`.
- Modelos sem logos nem marcas reais e sem copiar produto real. Papéis de parede, estrelas e desenhos do desk mat são gerados em código, sem imagem externa.
- O site só lê os GLBs e o manifesto. O decodificador Draco fica em `public/draco/`, sem CDN.

As regras de estilo, o orçamento de triângulos e o contrato com o site (encaixes `socket_*`, partes `part_*`, cor aplicável `paint_main`, materiais `emissive_*`, medidas e o interior do PC) estão em [MODELOS_3D.md](MODELOS_3D.md). Os parâmetros dos scripts, as variantes e o uso dentro de um Blender aberto estão em [`tools/blender/README.md`](../tools/blender/README.md).

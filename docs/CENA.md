# Cena: setups salvos, compatibilidade e desempenho

Como a cena é gravada e compartilhada, o que acontece com setups de versões antigas e como a cena 3D se ajusta ao aparelho.

## A cena em JSON

A cena é um JSON validado pelo Zod (`src/lib/scene/schema.ts`) e é a única fonte de verdade para desenhar, salvar e compartilhar. Toda cena vinda de fora (o link público, o "Montar o meu", o que vai ser gravado) passa pelo `parseScene`.

- A versão atual é a 4 (`SCENE_VERSION`). As peças são descritas por opções (formato, tamanho, estilo e cor), sem marca nem produto: veja [PECAS.md](PECAS.md).
- Limites do schema (`SCENE_SLOT_LIMITS`, em `src/lib/scene/slots.ts`): 1 PC, 2 monitores, 1 teclado, 1 mouse, 1 tapete de mesa, 1 cadeira e até 16 extras. O editor põe no máximo 12 extras (`SLOTS.extra.maxItems`); o `id` de cada extra é único na cena.
- O campo opcional `luz` (`dia` ou `noite`) guarda a luz em que o setup abre no `/s` e no card. Sem ele, vale a preferência de quem olha.
- A cena gravada tem no máximo 16 KB de JSON (`MAX_SCENE_BYTES`, em `src/lib/setups/scene-size.ts`); o banco ainda confere 32 KB na coluna.
- Cenas novas abrem com a parede `#41485d` (`NEW_SCENE_WALL_COLOR`); cada cena grava a cor da parede dela.
- Se o par de monitores não cabe na mesa (por exemplo, depois de trocar para uma mesa menor), a cena mostra só o principal, o primeiro da lista, e a lista de peças mostra o outro com "(não coube na mesa)". A cena continua guardando os dois: numa mesa maior, o segundo volta (`shownMonitors`, em `src/lib/scene/assembly-monitors.ts`).

## Setups salvos

"Salvar e compartilhar" grava a cena e o título como um setup novo e leva ao link público `/s/<slug>`. Não há conta: o link não expira, o setup salvo não muda, e salvar de novo cria outro link. Uma cena vazia não é salva.

- **Título:** opcional, até 60 caracteres (`SETUP_TITLE_MAX_LENGTH`, em `src/lib/setups/title.ts`), sem caracteres de controle nem de direção. Aparece no card, na página pública e na prévia do link.
- **Imagem da prévia:** a cena capturada ao salvar, em JPEG de 720 × 630 e até 300 KB (`src/lib/setups/setup-image.ts`). Ela vai na metade esquerda da imagem do link (1200 × 630). Sem ela, o setup é salvo igual, e a prévia mostra o título grande no lugar da cena.
- **Slug:** 10 caracteres sorteados com `crypto.getRandomValues` do alfabeto `SLUG_ALPHABET` (`src/lib/setups/slug.ts`), base62 sem `0`, `O`, `I` e `l`, que se confundem. Os links aceitam qualquer slug base62 de 10 caracteres (`SLUG_PATTERN`), então os antigos (como `Vitrine001`) continuam válidos. Outro tamanho dá "não encontrado".
- **Limite de links** (`src/lib/setups/save-limit.ts`): cada IP cria até 10 links em 10 minutos e 50 por dia (o IPv6 conta pela rede /64), e o site todo até 300 por hora e 1500 por dia. Passou disso, o salvar diz em quanto tempo tentar de novo. A conta fica na memória do processo e zera quando o servidor reinicia. O IP só é lido do `X-Forwarded-For` com `TRUST_PROXY` acima de 0; sem IP confiável, vale só o limite do site.
- **Card de imagem:** Story (1080 × 1920) e Feed (1080 × 1350), sempre no tema escuro, com a marca, a cena, o título e o link ("Veja em 3D e as peças em …"). A lista das peças fica no link, não no card.

## Versões antigas

Os setups de versões anteriores da cena **não são migrados**. Um link antigo cai no "não encontrado", sem derrubar o site. O teste fica em `src/lib/setups/shared-setup.test.ts` e no e2e `compartilhar` (a vitrine `/s/Antiga0001`).

Ao mudar o schema:

- Mudança no que a cena grava pede versão nova (`SCENE_VERSION`) e campos novos opcionais.
- Migrar ou não é decisão de cada mudança. Sem migração, os setups antigos ficam no banco e caem no "não encontrado", porque os links não expiram.
- O que muda a montagem da cena (lugar ou escala das peças) precisa de teste em `src/lib/scene`.

## Desempenho

A cena tem três níveis de qualidade, definidos em `QUALITY_SETTINGS` (`src/lib/scene/quality.ts`):

| | Alta | Média | Baixa |
| --- | --- | --- | --- |
| Pós-processamento | sim, MSAA 4x | sim, MSAA 2x | não (antisserrilhado do próprio canvas) |
| Oclusão ambiente (N8AO, meia resolução) | sim | não | não |
| Bloom nos emissivos (desfoque em mipmap) | 7 níveis | 5 níveis | não |
| Mapa de sombra da luz principal | 1024 px | 512 px | não |
| Sombras de contato (chão e tampo) | 512 e 256 px | 256 e 128 px | não |
| Densidade de pixels máxima | 2 | 1,75 | 1,5 |
| Vidro fosco do site | sim | sim | não (`--glass-filter: none` no `<html>`) |
| Decalques de brilho das luzes | sim | sim | não (só a tinta das luzes) |
| Estrelas do projetor | sim | não | não |
| Imagem da tela do monitor | 1024 px | 768 px | 384 px |
| Interior do PC pelo vidro | sim | sim | não (o modelo simplificado `<id>_lod_interior`) |

- As estrelas só aparecem à noite, com o projetor de estrelas na cena, e redesenham a 12 quadros por segundo (`SceneStars.tsx`). Com `prefers-reduced-motion`, nada cintila: as estrelas ficam paradas.
- Na Baixa e com `prefers-reduced-motion`, nada anima: as peças trocam direto.

Alguns pontos valem para todos os níveis:

- A cena só desenha quando algo pede (`frameloop="demand"`).
- O mapa de sombra e as sombras de contato só são desenhados de novo quando a cena muda: uma peça entra, sai, se mexe ou termina de carregar. Mexer a câmera ou trocar a luz não redesenha as sombras (`src/lib/scene/scene-signature.ts`).
- Com o pós-processamento, o canvas fica sem antisserrilhado próprio; ligar ou desligar o compositor recria o canvas.
- O bloom segue a luz: de dia, o limiar fica acima do corpo claro das peças e da janela, e quase nada brilha; à noite, as telas, o RGB e as luzes ganham halo.
- As sombras de contato liberam os alvos de desenho ao trocar de nível, então trocar várias vezes não vaza memória da GPU.

**Escolha automática** (`chooseQualityLevel`, com o perfil do aparelho lido uma vez por página em `src/lib/scene/device-profile.ts`):

- **Baixa:** sem WebGL; contexto que só abre sem `failIfMajorPerformanceCaveat`; renderer em software pelo `WEBGL_debug_renderer_info` (SwiftShader, llvmpipe, softpipe, Microsoft Basic Render Driver); até 2 núcleos (`hardwareConcurrency`); ou até 2 GB (`deviceMemory`).
- **Média:** ponteiro grosso (`pointer: coarse`, celular e tablet); até 4 núcleos; menos de 8 GB; ou mais pixels físicos que uma tela 4K, contando a densidade até 2.
- **Alta:** o resto.

O que o navegador não informa não pesa na escolha. `prefers-reduced-motion` não muda o nível: só tira as animações.

**Seletor.** No editor, o menu Ajustes do cabeçalho (a engrenagem) tem "Qualidade da cena": Auto, Alta, Média e Baixa, com o nível que o automático escolheu escrito embaixo. A preferência fica no `localStorage` (`setupscape:qualidade-da-cena`) e vale também na página `/s`, que não tem seletor.

**Queda para a Baixa.** Se o navegador não desenha em alvos de ponto flutuante, a cena cai para a Baixa ao criar o canvas. Se a cena lança um erro ao montar com efeitos ligados (WebGL ou criação do compositor), o `SceneErrorBoundary` cai para a Baixa e monta a cena de novo. Só se a cena falhar também na Baixa aparece o aviso. Um erro dentro do laço de desenho (`useFrame`, `composer.render`) não chega ao boundary, porque o R3F roda o laço fora do React. A queda vale até a pessoa escolher outro nível no seletor.

### Orçamento de luz e de triângulos

Além da luz principal, a cena tem no máximo 4 luzes dinâmicas: o brilho das telas, o RGB e a luminária (pontuais) e um spot compartilhado. Fora do "Ver por dentro", o spot é a barra de luz do monitor, sempre montado, com intensidade zero quando a barra não está na cena. No "Ver por dentro", o mesmo spot vira o preenchimento do interior do PC pelo lado do vidro, sem luz a mais; a oclusão ambiente, na Alta, passa para a escala das peças. Só a luz principal faz sombra. O resto do brilho vem dos materiais `emissive_*`, do bloom e de decalques aditivos. O `src/components/scene/light-budget.test.ts` conta as luzes no código.

A cena inteira fica abaixo de ~100 mil triângulos. O orçamento de cada modelo está em [MODELOS_3D.md](MODELOS_3D.md#orçamento-de-triângulos), e o teste dos setups prontos confere cada um.

### Números medidos

Medidos em 2026-12-20 com o setup pronto "Roxo sonhador" (dois monitores no braço, prateleira com painel hexagonal, fitas, barra de luz, quarto vestido, extras e o PC com o interior à mostra) no editor, com 1280 × 800 px de canvas e densidade 1, durante a troca da vista 3/4 para a de frente. O navegador era o Chromium headless com SwiftShader, que desenha na CPU. Os números só servem para comparar os níveis entre si e não representam uma GPU real. A medição envolveu as chamadas de desenho do WebGL para contar as chamadas e os triângulos de cada quadro; o script não está no repositório.

| Nível | Luz | Chamadas de desenho por quadro | Triângulos por quadro | Tempo de quadro (mediana) | Quadros por segundo com a cena parada |
| --- | --- | --- | --- | --- | --- |
| Alta | noite | 191 | 19.898 | ~900 ms | 1,2 (estrelas) |
| Alta | dia | 189 | 19.898 | ~850 ms | 0 |
| Média | noite | 160 | 19.838 | ~330 ms | 0 |
| Média | dia | 160 | 19.838 | ~370 ms | 0 |
| Baixa | noite | 110 | 13.047 | ~150 ms | 0 |
| Baixa | dia | 110 | 13.047 | ~130 ms | 0 |

Na Baixa, o PC usa o modelo simplificado em vez do interior: por isso os triângulos caem. Na Alta à noite, as estrelas pedem um quadro a cada 1/12 s, então a cena parada continua desenhando: no SwiftShader isso ocupa a CPU o tempo todo (1,2 quadros por segundo, limitado pelo custo do quadro); numa GPU real são 12 quadros por segundo. Por isso o automático nunca escolhe a Alta num renderer em software. Nos outros casos, a cena parada não desenha nada.

**Como medir num aparelho real.**

1. No editor, escolha o nível no menu Ajustes (ele vale também no `/s`).
2. No Chrome, abra DevTools > Performance e grave enquanto troca a vista e a luz. O tempo de cada quadro aparece em "Frames".
3. Para contar as chamadas de desenho, use a extensão Spector.js e capture um quadro.
4. O `chrome://gpu` mostra qual renderer o automático viu.

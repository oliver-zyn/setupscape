# Setupscape

Monte o setup dos sonhos num quarto 3D, escolha as peças por formato, tamanho, estilo e cor, e compartilhe por link ou por imagem.

**No ar:** https://setupscape.oliverzyn.com

![O editor com o setup pronto "Roxo sonhador"](docs/demo.webp)

## Funcionalidades

- Quarto 3D na tela toda, com câmera livre (girar e aproximar, vistas de frente e 3/4) e luz de dia ou de noite.
- Sete grupos de peças: mesa (seis modelos), PC, até dois monitores (com pé ou braço), periféricos, cadeira, quarto e decoração.
- Peças escolhidas por opções visuais, sem marca nem produto real: o modelo 3D segue a escolha.
- "Ver por dentro" do PC: placa-mãe, cooler ou water cooler, memória, placa de vídeo, fonte, ventoinhas e cabos, com o que não cabe no gabinete bloqueado.
- Clima do quarto: luz colorida, fitas de LED, barra de luz do monitor, prateleira com painel hexagonal e 13 tipos de decoração.
- Nove setups prontos para começar.
- Link público só de leitura (`/s/<slug>`), sem conta e sem prazo, com a lista das peças, e card de imagem para story e feed.
- Três níveis de qualidade da cena escolhidos pelo aparelho, tema claro e escuro, versão para celular e controles acessíveis por teclado e leitor de tela.

## Stack

- Next.js 16 (App Router), React 19 e TypeScript estrito
- three.js com React Three Fiber, drei e postprocessing
- Zustand para o estado e Zod para o schema da cena
- CSS Modules com tokens próprios, Base UI e fontes locais
- PostgreSQL (driver `postgres`, SQL puro), ou arquivos no desenvolvimento
- Vitest e Playwright
- Blender (scripts Python) para gerar os modelos GLB

## Como rodar

Requer Node.js 22.12+ (linha 22), 24 ou 26+.

```bash
npm ci
cp .env.example .env.local
npm run dev            # http://localhost:3000
```

Os modelos 3D já estão no repositório, e não é preciso banco: sem `DATABASE_URL`, os setups salvos ficam em arquivos.

| Variável | Para quê |
| --- | --- |
| `APP_URL` | Origem pública dos links e das prévias. Obrigatória em produção. |
| `DATABASE_URL` | PostgreSQL dos setups. Obrigatória em produção. |
| `TRUST_PROXY` | Quantos proxies há na frente (`1` ou `0`). Obrigatória em produção. |
| `DATA_DIR` | Pasta dos setups em arquivo, sem banco (padrão `.data`). |

O `.env.example` explica cada uma, e a lista completa está em [docs/DESENVOLVIMENTO.md](docs/DESENVOLVIMENTO.md#variáveis-de-ambiente).

## Testes

```bash
npm run lint && npm run typecheck && npm test   # rodam em cada pull request
npm run test:e2e:prod                           # Playwright contra o build de produção
```

O e2e fica fora do GitHub Actions: é pesado e desenha o WebGL na CPU. Detalhes em [docs/DESENVOLVIMENTO.md](docs/DESENVOLVIMENTO.md#testes).

## Publicar

Cada push na `main` roda os testes, gera a imagem Docker (`ghcr.io/oliver-zyn/setupscape`) e faz o deploy numa VPS por SSH. Imagem, variáveis de produção, banco e deploy em [docs/PUBLICAR.md](docs/PUBLICAR.md).

## Documentação

- [Desenvolvimento](docs/DESENVOLVIMENTO.md): variáveis, scripts, testes, estrutura e bibliotecas.
- [Cena](docs/CENA.md): setups salvos, compatibilidade, qualidade e desempenho.
- [Peças](docs/PECAS.md): opções das peças, setups prontos e modelos 3D.
- [Publicar](docs/PUBLICAR.md): Docker, banco e deploy.
- [Modelos 3D](docs/MODELOS_3D.md) e [direção visual](docs/UI_DIRECTION.md).

## Status

No ar e em desenvolvimento.

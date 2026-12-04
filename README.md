# Setupscape

Monte o setup dos sonhos em um quarto 3D, escolha as peças e compartilhe por link ou imagem. As regras de trabalho estão em `CLAUDE.md` (a especificação completa, `planejamento.md`, é um arquivo local do dono e não vai para o git).

## Como rodar

Requer Node.js 22.12+ ou 24+ (versões ímpares como 23 e 25 não são suportadas pelo Vitest) e npm.

```bash
npm install
cp .env.example .env.local
npm run dev
```

O site abre em http://localhost:3000.

## Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção |
| `npm start` | Serve o build de produção |
| `npm run lint` | ESLint em todo o projeto |
| `npm run typecheck` | Gera os tipos de rota do Next.js e roda `tsc --noEmit` |
| `npm test` | Testes de unidade com Vitest |
| `npm run seed:catalog` | Importa o catálogo de peças da buildcores-open-db |

## Estrutura de pastas

| Pasta | Conteúdo |
| --- | --- |
| `src/app` | Rotas do Next.js (App Router), layout e estilos globais |
| `src/components/scene` | Componentes 3D (React Three Fiber): quarto, mesa, slots e câmera |
| `src/components/ui` | Componentes de interface: painéis, botões e rodapé |
| `src/lib/scene` | Schema Zod da cena e montagem da cena a partir das peças |
| `src/lib/catalog` | Tipos do catálogo e `CatalogRepository` |
| `src/lib/setups` | `SetupRepository`, slugs e expiração dos links |
| `src/lib/auth` | Login por link mágico e `MailSender` |
| `src/lib/models` | Leitura do `public/models/manifest.json` e parâmetros 3D |
| `src/store` | Estado da cena no navegador (Zustand) |
| `scripts` | Scripts de linha de comando, como a importação do catálogo |
| `data/catalog` | Catálogo de peças em JSON, editável sem mexer no código |
| `public/models` | Modelos GLB gerados no Blender e o manifesto |
| `tools/blender` | Scripts Python que geram os modelos 3D |

Pastas ainda vazias são criadas pelas tarefas que trazem o conteúdo delas.

## Dados de peças

Os dados de peças vêm da [buildcores-open-db](https://github.com/buildcores/buildcores-open-db), licença [ODC-By](https://opendatacommons.org/licenses/by/1-0/). A atribuição fica visível no rodapé do site.

# Componentes por módulo — design

**Data:** 2026-11-15
**Status:** aprovado pelo autor antes de qualquer código
**Substitui:** a regra de localização de arquivos de
[`2026-11-12-sidebar-e-layouts-design.md`](2026-11-12-sidebar-e-layouts-design.md)
("componentes de app vão para `components/salas/`"). Aquele documento continua
como registro do que foi decidido em 12/11; o que muda aqui é só onde os
componentes moram.

## Objetivo

Duas faxinas no front, sem mudar comportamento:

1. **Tirar os comentários explicativos** do código das telas. O que estava em
   blocos como *"Tela Encaixes (protótipo `telas-alocacao.js`): a lista de aulas
   sem sala…"* descrevia o arquivo para quem o abriu uma vez, e ficou no caminho
   de quem lê o código hoje.
2. **Quebrar o `components/salas/`** — um diretório que tinha virado sinônimo de
   "tudo que não é shadcn", incluindo módulos que pertencem a Alocação,
   Preparação e Administração, não a Salas.

Nenhum comportamento muda. Nenhuma rota muda. Nenhuma tela muda de aparência.

Foram **1.942 linhas de comentário removidas em 129 arquivos**, e um `TODO`
preservado.

## Decisões tomadas com o autor

| Assunto | Decisão |
| --- | --- |
| Alcance dos comentários | `app/` e `components/` inteiros, **menos** `components/ui/` (gerado por `npx shadcn add` — o comentário volta no próximo `add`) e menos `hooks/use-mobile.ts` / `lib/utils.ts`, que são ajuda de ordem mesma. |
| Testes | **Conservam os comentários.** Em `*.test.ts(x)` o comentário diz o que a asserção espera, que é justamente onde quem lê precisa dele. |
| Marcadores de trabalho | `TODO`, `FIXME` e diretivas de ferramenta ficam. Não são prosa. Sobrou um: `// TODO(auth)` no `login-form.tsx`. |
| Estratégia de reorganização | **Subir um nível só.** `components/salas/<módulo>/` → `components/<módulo>/`, sem renomear módulo nenhum. Reagrupar espelhando os quatro grupos do menu foi a alternativa; ficou para depois porque troca nome de diretório por nada e infla o diff. |
| Arquivos soltos na raiz de `salas/` | Dividem-se em `shared/` (controles reaproveitados) e `layout/` (casca do app). |
| `home-data.ts` | Vai para `components/home/`, junto do módulo que o usa — não para `shared/`, porque só `home/` o consome. |
| Docs | README atualizado e este spec escrito. Specs e plans de datas antigas não são reescritos. |

## Estrutura

```
components/
  ui/          primitivas shadcn — intocadas
  shared/      controles que vários módulos usam
  layout/      casca do app: sidebar, cabeçalho, navegação, marca
  home/        Início (dashboard)
  agenda/  allocation/  backlog/  bookings/  calendar/  classes/
  fits/    free-rooms/  import/    inspection/ registry/  room-map/
  schedule/  semesters/ usage/     users/      uses/
```

Cada módulo continua com a lógica (`*-logic.ts`), os dados de exemplo
(`*-data.ts`), o store e os testes ao lado do componente — como já vinha. O que
mudou é o endereço, não o conteúdo do diretório.

| Destino | O que há dentro |
| --- | --- |
| `components/shared/` | `section-card`, `section-title`, `notice`, `info-note`, `status-chip`, `filter-select`, `filter-chip`, `filter-neutral`, `pagination`, `pagination-logic`, `entity-dialog`, `empty-state`, `metric-card`, `columns-menu`, `criterion`, `file-drop`, `row-actions-menu`, `wizard-steps` |
| `components/layout/` | `app-header`, `app-sidebar`, `brand-lockup`, `nav-model`, `header-data` |
| `components/home/` | o dashboard que já existia, mais `home-data.ts`, que estava solto na raiz |

Os nomes de módulo são os do protótipo (`fits`, `backlog`, `registry`), não os
slugs de rota (`encaixes`, `pendencias`, `cadastros`). Foi a escolha explícita
para manter o diff mínimo; alinhar os dois é troca de nome, não de estrutura, e
pode ser um commit separado se um dia valer a pena.

## Como os imports reagiram

| Categoria | Quantidade | O que houve |
| --- | --- | --- |
| Imports absolutos `@/components/salas/…` | 212 em 64 arquivos | Reescritos para `@/components/<módulo>/…`, `@/components/shared/…` ou `@/components/layout/…` |
| Imports relativos entre módulos (`../classes/detail-logic`) | 211 | **Nada.** Os dois lados sobem juntos um nível, então o alvo continua o mesmo |
| Imports relativos que precisaram de correção | 21 | 2 em `nav-model.ts` (`./backlog/…` → `../backlog/…`) e 19 apontando para a antiga raiz (`../filter-neutral` → `../shared/filter-neutral`) |

O que tornou isso mecânico é que toda referência entre módulos já usava o alias
`@/`; quase nada dependia de profundidade de diretório.

## O que ficou de fora, dito sem rodeio

1. **`components/import/` mantém o nome.** `import` como segmento de caminho é
   legal, mas lê estranho. Renomear é um commit à parte.
2. **`components/salas/map/` foi apagado.** Estava vazio — git não guarda
   diretório vazio, então era só sujeira de sistema de arquivos.
3. **Os comentários removidos não foram movidos para lugar nenhum.** Se alguma
   daquelas explicações ainda merecer existir, o lugar é um `.md` no próprio
   módulo ou o spec correspondente, não o topo do arquivo.
4. **`next build` continua falhando no type check**, e falhava igual antes:
   `packages/banco/test/*` importa `@electric-sql/pglite`, que não está
   instalado. Conferido contra um worktree em `HEAD` — mesma lista de erros,
   nenhum novo.

## Verificação

`npx tsc --noEmit`, `npx eslint app components`, `npx vitest run` e `next build`,
todos comparados com a linha de base tirada antes de mexer em qualquer coisa:
54 arquivos de teste e 587 testes passando, zero erros de tipo fora de
`packages/`, e os mesmos 8 erros pré-existentes do pacote do banco antes e
depois.

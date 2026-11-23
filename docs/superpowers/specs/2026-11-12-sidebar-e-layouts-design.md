# Sidebar e layouts (público / privado) — design

**Data:** 2026-11-12
**Status:** aprovado pelo autor antes de qualquer código
**Figma:** `0lRRQkrKbJArQJCNjJpDdn` — `234:433` (especificação da Sidebar), `235:669` (Barra superior), `107:2` (Início, casca real)

## Objetivo

Colocar no app a casca das telas internas — sidebar de 16rem com o menu do
protótipo e barra superior de 67px — e separar as rotas em grupos público e
privado. Só UI: nenhuma chamada de autenticação, nenhuma origem de dados.

## Decisões tomadas com o autor

| Assunto | Decisão |
| --- | --- |
| Gate de autenticação | **Nenhum.** Só route groups e layouts. `(private)/layout.tsx` é a costura onde a checagem de sessão entra depois. |
| Escopo de rotas agora | Casca + Início (`/`) + Turmas (`/alocacao/turmas`). Os outros 13 links já têm rota no modelo, página vem depois. |
| `/login` | Move para `app/(public)/login/`. Route group não muda URL: continua `/login`. |
| `SidebarMenuBadge` | Só aparece quando `count > 0`. Sem camada de dados, a sidebar não mostra badge nenhum. |
| Lado direito da barra superior | **Fica vazio.** `AppHeader` recebe `semester` e `user` opcionais e só renderiza os controles quando vierem. Nada de usuário inventado. |
| Colapso da sidebar | `collapsible="offcanvas"` + `SidebarTrigger` na barra. No mobile vira drawer (`sheet.tsx` e `hooks/use-mobile.ts` já existem). O Figma nunca desenhou o gatilho; ele empurra o breadcrumb ~36px para a direita no desktop. |

## Estrutura de rotas

```
app/
  layout.tsx                      raiz — inalterado (html, body, fontes, metadata)
  (public)/
    login/                        git mv de app/login/; URL continua /login
      page.tsx
      login-form.tsx
      login-form.test.tsx
  (private)/
    layout.tsx                    NOVO — SidebarProvider + AppSidebar + AppHeader + SidebarInset
    page.tsx                      NOVO — Início            → /
    alocacao/turmas/page.tsx      NOVO — Turmas            → /alocacao/turmas
```

- `app/page.tsx` (o placeholder `<h1>Aloca</h1>`) é **apagado**. Deixá-lo cria
  conflito de rota com `(private)/page.tsx`, que também resolve para `/`.
- `(public)` **não ganha arquivo de layout**. O layout raiz já fornece tudo que
  uma página pública precisa; um `layout.tsx` que só devolve `children` é ruído.
  A diferença entre os grupos é justamente esta: `(private)` tem casca, `(public)` não.
- Os dois layouts são *nested*, não root: `app/layout.tsx` continua acima deles.
  Por isso não se aplica o caveat de full page load ao navegar entre grupos.

## Slugs — espelham os grupos do menu

O rótulo do grupo vira segmento pai. É o que torna o breadcrumb verdadeiro sem
tabela de consulta, e é o exemplo que o próprio design system usa
(`Alocação > Turmas > 911C`, card `235:669`).

| Item do menu | Rota |
| --- | --- |
| Início | `/` |
| **Alocação** · Pendências · Turmas · Encaixes · Usos fixos e destinações | `/alocacao/pendencias` · `/alocacao/turmas` · `/alocacao/encaixes` · `/alocacao/usos-fixos` |
| **Salas** · Agenda acadêmica · Salas livres · Reservas · Mapa de salas · Uso e aproveitamento | `/salas/agenda` · `/salas/salas-livres` · `/salas/reservas` · `/salas/mapa` · `/salas/uso` |
| **Preparação** · Horário oficial · Vistoria · Cadastros · Semestres | `/preparacao/horario-oficial` · `/preparacao/vistoria` · `/preparacao/cadastros` · `/preparacao/semestres` |
| **Administração** · Usuários e papéis | `/administracao/usuarios` |

Sem acento, sem espaço, kebab-case. Esta tabela é a cara de mudar depois — os 15
hrefs já nascem nela.

## Arquivos novos

| Arquivo | Tipo | Papel |
| --- | --- | --- |
| `components/salas/nav-model.ts` | dados | Os 15 itens: grupo, rótulo, href, ícone lucide, `badge?`. Fonte única do menu **e** do breadcrumb. |
| `components/salas/brand-lockup.tsx` | logo + nome, usados pela sidebar **e** pelo login |
| `components/salas/app-sidebar.tsx` | client | `SidebarHeader` com a marca + grupos; item ativo por `usePathname`; badge só com `count > 0`. |
| `components/salas/app-header.tsx` | client | `sticky bg-background/92 backdrop-blur border-b`, `h-[67px]`, `px-7`: `SidebarTrigger` + `Breadcrumb` à esquerda; controles da direita opcionais. |
| `app/(private)/layout.tsx` | server | `SidebarProvider` → `AppSidebar` + `SidebarInset`( `AppHeader` + `children` ). |

Componentes de app vão para `components/salas/` pela regra do design system
(section 5): *"Os componentes vão para components/ui; os próprios do sistema,
para components/salas."* Nada novo em `components/ui/` — `sidebar`, `breadcrumb`,
`select`, `dropdown-menu`, `sheet`, `tooltip`, `separator`, `skeleton` e `badge`
já estão instalados.

## Especificação visual (do Figma)

**Sidebar** — 256px (16rem), `variant="sidebar"`. Marca no topo: logo 38×38 em
`primary` arredondado, "Sistema de Salas" 15/700 branco, "D.A.A · IFAL Campus
Maceió" 12/400. Itens `h-8 text-sm`; rótulo de grupo 12/600.

As cores já existem no tema — nenhum token novo:

| Figma | Token |
| --- | --- |
| fundo da sidebar | `--sidebar` `oklch(0.311 0.065 155.5)` |
| texto do item `#dcebe1` | `--sidebar-foreground` `oklch(0.926 0.021 156.8)` |
| rótulo de grupo `#8fb59a` | `--sidebar-muted` `oklch(0.738 0.056 153.9)` |
| item ativo verde | `--sidebar-primary` `oklch(0.617 0.165 145.8)` |
| hover (branco 8%) | `--sidebar-accent` `oklch(1 0 0 / 0.08)` |

**Barra superior** — card `235:669`: *"Topo de toda tela interna (.topo): fundo
background/92 com blur, border-b; trilha à esquerda; à direita o semestre de
trabalho e o menu do usuário"*. No frame `107:2` ela mede 1184×67 com
padding 12/28 e `gap-16px`, alinhada ao centro.

**Ícones** (lucide, pelo mapeamento do design system): `House`, `TriangleAlert`,
`LayoutGrid`, `ArrowLeftRight`, `Layers`, `Calendar`, `Search`, `CalendarCheck`,
`Map`, `UsersRound`, `Clock`, `ClipboardCheck`, `Building`, `Users`.

## Por que client component

A doc de `layout.js` deste Next é explícita: layouts não re-renderizam na
navegação e **não têm acesso a pathname**. Então o destaque do item ativo e o
breadcrumb leem `usePathname` dentro de client components — `AppSidebar` e
`AppHeader` são client; o layout fica server.

Breadcrumb derivado do caminho + `nav-model`: `/` vira um único degrau "Início"
(como no frame `107:2`); `/alocacao/turmas` vira "Alocação > Turmas" (os dois
níveis do card `235:669`).

## O que fica de fora, dito sem rodeio

1. **Nada redireciona.** `/alocacao/turmas` está acessível deslogado. A costura
   da checagem de sessão é `app/(private)/layout.tsx`. `better-auth` segue
   instalado e importado por ninguém; não há schema, não há `middleware.ts`.
2. **O lado direito da barra fica vazio** até existir sessão e semestre. É
   escolha, não esquecimento: encher com "Paulo Henrique Lima · papel: alocação"
   seria o mesmo tipo de dado de protótipo que já saiu do formulário de login.
3. **Sem avatar.** O círculo com iniciais ("PL"/"DA") sai de graça num `div`
   arredondado quando `user` chegar; `avatar.tsx` não está instalado e não vale
   a instalação agora.

## Verificação

TDD: teste antes do código para o modelo de navegação (hrefs únicos, badge
ausente em 0) e para a sidebar (item ativo acompanha `usePathname`). Depois
`tsc --noEmit`, `eslint`, `vitest run`, `next build`, e visual QA em 1440×900 e
390×844 contra os frames do Figma — sidebar 256px, barra 67px, rótulo de grupo
`#8fb59a`, item ativo em `--sidebar-primary`.

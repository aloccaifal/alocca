# Sidebar e layouts (público / privado) — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Colocar a casca das telas internas (sidebar de 16rem com o menu do protótipo + barra superior de 67px) e separar as rotas em grupos `(public)` e `(private)`.

**Architecture:** Route groups do Next com layout raiz único: `(private)/layout.tsx` monta `SidebarProvider` → `AppSidebar` + `SidebarInset`( `AppHeader` + página ); `(public)` não ganha layout. O modelo de navegação é um arquivo de dados que alimenta menu e breadcrumb. Sem gate de autenticação — a costura fica documentada.

**Tech Stack:** Next 16 (App Router), React 19, Tailwind v4, shadcn/ui (`sidebar`, `breadcrumb`, `sheet`, `tooltip`), vitest 5 + @testing-library/react 16 + jsdom.

**Spec:** `docs/superpowers/specs/2026-11-12-sidebar-e-layouts-design.md`

## Global Constraints

- **Nenhum commit automático.** O autor revisa e commita manualmente. Os passos de checkpoint abaixo substituem os passos "Commit" do formato de plano: rode as verificações, reporte o resultado e **pare**. Não rode `git commit`, `git add` nem `--amend`. O único `git` permitido é `git mv` (movimento de arquivo, pedido explícito na Task 1).
- Sem dados inventados: nada de usuário fictício, semestre fictício ou contagem fictícia na UI.
- Sem pacotes novos. Tudo já instalado.
- Copia em pt-BR, sem acento em slug.
- Componentes de app em `components/salas/`; primitivas em `components/ui/` (regra do design system, section 5).
- Nenhum token novo de tema, exceto `--sidebar-muted` no bloco `.dark` (correção de bug pré-existente, Task 4).

## Estrutura de arquivos

| Arquivo | Responsabilidade |
| --- | --- |
| `app/(public)/login/*` | página pública de entrada (movida, conteúdo intacto) |
| `app/(private)/layout.tsx` | casca: provider + sidebar + header + inset |
| `app/(private)/page.tsx` | Início (`/`) |
| `app/(private)/alocacao/turmas/page.tsx` | Turmas (`/alocacao/turmas`) |
| `components/salas/nav-model.ts` | os 15 itens, `isActiveNav`, `crumbsFor` — fonte única |
| `components/salas/brand-lockup.tsx` | logo + nome, usado pela sidebar e pelo login |
| `components/salas/app-sidebar.tsx` | sidebar com item ativo e badge |
| `components/salas/app-header.tsx` | barra sticky com gatilho e breadcrumb |
| `vitest.setup.ts` | stub de `matchMedia` (jsdom não tem; `hooks/use-mobile` usa) |

`app/page.tsx` é apagado na Task 6 — antes disso `/` ainda resolve nele.

---

### Task 1: Mover `/login` para o grupo público

**Files:**
- Move: `app/login/` → `app/(public)/login/` (3 arquivos: `page.tsx`, `login-form.tsx`, `login-form.test.tsx`)

**Interfaces:**
- Consumes: nada.
- Produz: `app/(public)/login/page.tsx` resolvendo `/login`. Nenhum import externo aponta para `app/login`, então nada mais muda.

- [ ] **Step 1: Mover com git mv (preserva histórico)**

```bash
cd /home/filipezaidan/Documents/aloca
mkdir -p "app/(public)"
git mv app/login "app/(public)/login"
ls "app/(public)/login"
```

Esperado: `login-form.test.tsx  login-form.tsx  page.tsx`.

- [ ] **Step 2: Confirmar que nenhum import apontava para o caminho antigo**

```bash
grep -rn "app/login\|from \"./login" --include=*.tsx --include=*.ts . | grep -v node_modules
```

Esperado: só `app/(public)/login/login-form.test.tsx` importando `./login-form` — relativo, continua válido.

- [ ] **Step 3: Verificar**

```bash
npx tsc --noEmit && npx eslint "app/(public)" && npx vitest run && npx next build
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3111/login
```

Esperado: tsc/eslint limpos, 9 testes passando, build com `/login` estático, HTTP 200.

- [ ] **Step 4: Checkpoint — reporte e pare (sem commit)**

---

### Task 2: Extrair `BrandLockup` para `components/salas/`

A marca da sidebar e a do login são a mesma peça (logo 38×38 em `bg-ring`, nome 15px semibold, subtítulo 12px `text-sidebar-muted`). Extrair evita duas cópias do SVG.

**Files:**
- Create: `components/salas/brand-lockup.tsx`
- Modify: `app/(public)/login/page.tsx` (remover `LogoMark` e `BrandLockup` locais, importar o novo)

**Interfaces:**
- Consumes: nada.
- Produz: `BrandLockup({ className?: string })` — export nomeado de `@/components/salas/brand-lockup`. Usado na Task 4 pela sidebar.

- [ ] **Step 1: Criar o componente**

`components/salas/brand-lockup.tsx`:

```tsx
import { cn } from "cn"

function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 22 22"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.83333}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M3.66667 19.25V5.04167L11 2.75L18.3333 5.04167V19.25" />
      <path d="M2.29167 19.25H19.7083" />
      <path d="M8.25 19.25V14.6667H13.75V19.25" />
      <path d="M7.79167 7.79167H9.62501M12.375 7.79167H14.2083M7.79167 11H9.62501M12.375 11H14.2083" />
    </svg>
  )
}

export function BrandLockup({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div className="grid size-[38px] shrink-0 place-items-center rounded-lg bg-ring">
        <LogoMark className="size-[22px] text-primary-foreground" />
      </div>
      <div className="flex flex-col">
        <p className="text-[15px] font-semibold text-primary-foreground">
          Sistema de Salas
        </p>
        <p className="text-xs text-sidebar-muted">D.A.A · IFAL Campus Maceió</p>
      </div>
    </div>
  )
}
```

Copiado verbatim de `app/(public)/login/page.tsx` — mesma marca, mesma cor.

- [ ] **Step 2: Usar no login e apagar as cópias locais**

Em `app/(public)/login/page.tsx`: apagar as duas funções `LogoMark` e `BrandLockup` e adicionar o import:

```tsx
import { BrandLockup } from "@/components/salas/brand-lockup"
```

Os dois usos existentes (`<BrandLockup />` no aside, `<BrandLockup className="mb-6 lg:hidden" />` no main) ficam intactos.

- [ ] **Step 3: Verificar**

```bash
npx tsc --noEmit && npx eslint app components && npx vitest run && npx next build
```

Esperado: tudo limpo, 9 testes passando, `/login` ainda estático.

- [ ] **Step 4: Conferir visualmente que o login não mudou**

Compare em 1440×900 e 390×844 contra `/tmp/final_desktop2.png` e `/tmp/final_mobile2.png`. Deve ser pixel-idêntico.

- [ ] **Step 5: Checkpoint — reporte e pare (sem commit)**

---

### Task 3: Modelo de navegação (`nav-model.ts`)

**Files:**
- Create: `components/salas/nav-model.ts`
- Test: `components/salas/nav-model.test.ts`
- Create: `vitest.setup.ts`
- Modify: `vitest.config.mts` (adicionar `setupFiles`)

**Interfaces:**
- Consumes: `lucide-react`.
- Produz:
  - `type NavItem = { label: string; href: string; icon: LucideIcon; badge?: number }`
  - `type NavGroup = { label: string; slug: string; items: NavItem[] }`
  - `navTop: NavItem` (Início), `navGroups: NavGroup[]` (4 grupos, 14 itens)
  - `isActiveNav(href: string, pathname: string): boolean`
  - `crumbsFor(pathname: string): string[]`
  - A Task 4 consome `navTop`/`navGroups`/`isActiveNav`; a Task 5 consome `crumbsFor`.

- [ ] **Step 1: Criar `vitest.setup.ts`**

`hooks/use-mobile` chama `window.matchMedia`, que o jsdom não implementa. Sem isto, os testes da Task 4 estouram na renderização.

```ts
import { vi } from "vitest"

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: () => false,
  }),
})
```

Em `vitest.config.mts`, dentro de `test:`, adicionar:

```ts
    setupFiles: ["./vitest.setup.ts"],
```

- [ ] **Step 2: Escrever o teste que falha**

`components/salas/nav-model.test.ts`:

```ts
import { describe, expect, it } from "vitest"

import { crumbsFor, isActiveNav, navGroups, navTop } from "./nav-model"

const todos = [navTop, ...navGroups.flatMap((g) => g.items)]

describe("nav model", () => {
  it("lists Início plus 14 items in 4 groups", () => {
    expect(navGroups.length).toBe(4)
    expect(todos.length).toBe(15)
  })

  it("has a unique href per item", () => {
    const hrefs = todos.map((i) => i.href)
    expect(new Set(hrefs).size).toBe(hrefs.length)
  })

  it("keeps slugs free of accents, spaces and uppercase", () => {
    for (const item of todos) {
      expect(item.href).toMatch(/^\/[a-z0-9/-]+$/)
    }
  })
})

describe("isActiveNav", () => {
  it("matches Início only on the root", () => {
    expect(isActiveNav("/", "/")).toBe(true)
    expect(isActiveNav("/", "/salas/mapa")).toBe(false)
  })

  it("matches an exact href and its children", () => {
    expect(isActiveNav("/alocacao/turmas", "/alocacao/turmas")).toBe(true)
    expect(isActiveNav("/alocacao/turmas", "/alocacao/turmas/911C")).toBe(true)
    expect(isActiveNav("/alocacao/turmas", "/alocacao/turmas-x")).toBe(false)
  })
})

describe("crumbsFor", () => {
  it("is a single crumb on the root", () => {
    expect(crumbsFor("/")).toEqual(["Início"])
  })

  it("is group then item on a known route", () => {
    expect(crumbsFor("/alocacao/turmas")).toEqual(["Alocação", "Turmas"])
  })

  it("falls back to the raw segment on an unknown child", () => {
    expect(crumbsFor("/salas/911C")).toEqual(["Salas", "911C"])
  })
})
```

- [ ] **Step 3: Rodar e ver falhar**

```bash
npx vitest run components/salas/nav-model.test.ts
```

Esperado: FAIL — falha ao resolver `./nav-model` (arquivo ainda não existe).

- [ ] **Step 4: Implementar `components/salas/nav-model.ts`**

```ts
import {
  ArrowLeftRight,
  Building,
  Calendar,
  CalendarCheck,
  ClipboardCheck,
  Clock,
  House,
  Layers,
  LayoutGrid,
  Map,
  Search,
  TriangleAlert,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react"

export type NavItem = {
  label: string
  href: string
  icon: LucideIcon
  /** Contagem de pendências. Só renderiza quando maior que zero. */
  badge?: number
}

export type NavGroup = {
  label: string
  /** Segmento pai da rota; vira o primeiro degrau do breadcrumb. */
  slug: string
  items: NavItem[]
}

/** Início fica fora de grupo: é o único degrau do breadcrumb em "/". */
export const navTop: NavItem = {
  label: "Início",
  href: "/",
  icon: House,
}

export const navGroups: NavGroup[] = [
  {
    label: "Alocação",
    slug: "alocacao",
    items: [
      { label: "Pendências", href: "/alocacao/pendencias", icon: TriangleAlert },
      { label: "Turmas", href: "/alocacao/turmas", icon: LayoutGrid },
      { label: "Encaixes", href: "/alocacao/encaixes", icon: ArrowLeftRight },
      {
        label: "Usos fixos e destinações",
        href: "/alocacao/usos-fixos",
        icon: Layers,
      },
    ],
  },
  {
    label: "Salas",
    slug: "salas",
    items: [
      { label: "Agenda acadêmica", href: "/salas/agenda", icon: Calendar },
      { label: "Salas livres", href: "/salas/salas-livres", icon: Search },
      { label: "Reservas", href: "/salas/reservas", icon: CalendarCheck },
      { label: "Mapa de salas", href: "/salas/mapa", icon: Map },
      { label: "Uso e aproveitamento", href: "/salas/uso", icon: UsersRound },
    ],
  },
  {
    label: "Preparação",
    slug: "preparacao",
    items: [
      { label: "Horário oficial", href: "/preparacao/horario-oficial", icon: Clock },
      { label: "Vistoria", href: "/preparacao/vistoria", icon: ClipboardCheck },
      { label: "Cadastros", href: "/preparacao/cadastros", icon: Building },
      { label: "Semestres", href: "/preparacao/semestres", icon: Calendar },
    ],
  },
  {
    label: "Administração",
    slug: "administracao",
    items: [
      { label: "Usuários e papéis", href: "/administracao/usuarios", icon: Users },
    ],
  },
]

export function isActiveNav(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/"
  return pathname === href || pathname.startsWith(`${href}/`)
}

/** Trilha da barra superior. Grupo + item conhecidos; segmento cru nos outros. */
export function crumbsFor(pathname: string): string[] {
  const parts = pathname.split("/").filter(Boolean)
  if (parts.length === 0) return [navTop.label]

  const group = navGroups.find((g) => g.slug === parts[0])
  const groupLabel = group ? group.label : parts[0]
  const href = `/${parts.join("/")}`
  const item = group?.items.find((i) => i.href === href)

  return [groupLabel, item ? item.label : parts[parts.length - 1]]
}
```

- [ ] **Step 5: Rodar e ver passar**

```bash
npx vitest run
```

Esperado: 1 arquivo novo + os 9 do login, todos passando.

- [ ] **Step 6: Checkpoint — reporte e pare (sem commit)**

---

### Task 4: `AppSidebar`

Três desvios do padrão shadcn que o Figma exige, todos resolvidos por `className` (nenhum mexe em `components/ui/`):

| Peça | Padrão do shadcn | Figma | Correção |
| --- | --- | --- | --- |
| Item ativo | `data-[active=true]:bg-sidebar-accent` (branco 8%) | verde vivo | `data-[active=true]:bg-sidebar-primary` |
| Badge | `text-sidebar-foreground` | vermelho | `bg-destructive text-white` |
| Rótulo de grupo | `text-sidebar-foreground/70` | `#8fb59a` | `text-sidebar-muted` |

`--sidebar-muted` existe só no bloco claro; o `.dark` não o define, então o subtítulo da marca (já usado no login) e os rótulos de grupo quebrariam em tema escuro. Corrigir aqui.

**Files:**
- Create: `components/salas/app-sidebar.tsx`
- Test: `components/salas/app-sidebar.test.tsx`
- Modify: `app/globals.css` (bloco `.dark`, adicionar `--sidebar-muted`)

**Interfaces:**
- Consumes: `navTop`, `navGroups`, `isActiveNav` (Task 3); `BrandLockup` (Task 2); `sidebar.tsx`.
- Produz: `AppSidebar({ groups }: { groups?: NavGroup[] })` — export nomeado. A Task 6 renderiza `<AppSidebar />` sem props; o parâmetro `groups` é a costura de teste da regra do badge.

- [ ] **Step 1: Escrever o teste que falha**

`components/salas/app-sidebar.test.tsx`:

```tsx
import { cleanup, render } from "@testing-library/react"
import { House } from "lucide-react"
import { afterEach, describe, expect, it, vi } from "vitest"

const { path } = vi.hoisted(() => ({ path: { value: "/" } }))
vi.mock("next/navigation", () => ({ usePathname: () => path.value }))

import { AppSidebar } from "./app-sidebar"

afterEach(cleanup)

const buttons = () =>
  [...document.querySelectorAll('[data-slot="sidebar-menu-button"]')]

const activeLabels = () =>
  buttons()
    .filter((el) => el.getAttribute("data-active") === "true")
    .map((el) => el?.textContent?.trim())

describe("AppSidebar", () => {
  it("renders one button per menu item", () => {
    path.value = "/"
    render(<AppSidebar />)
    expect(buttons().length).toBe(15)
  })

  it("marks Início active on /", () => {
    path.value = "/"
    render(<AppSidebar />)
    expect(activeLabels()).toEqual(["Início"])
  })

  it("marks Turmas active on /alocacao/turmas", () => {
    path.value = "/alocacao/turmas"
    render(<AppSidebar />)
    expect(activeLabels()).toEqual(["Turmas"])
  })

  it("keeps Turmas active on a child route", () => {
    path.value = "/alocacao/turmas/911C"
    render(<AppSidebar />)
    expect(activeLabels()).toEqual(["Turmas"])
  })

  it("renders no badge when no item carries a count", () => {
    path.value = "/"
    render(<AppSidebar />)
    expect(
      document.querySelectorAll('[data-slot="sidebar-menu-badge"]').length,
    ).toBe(0)
  })

  it("renders a destructive badge only when the count is above zero", () => {
    path.value = "/"
    render(
      <AppSidebar
        groups={[
          {
            slug: "x",
            label: "X",
            items: [
              { label: "Com", href: "/x/com", icon: House, badge: 7 },
              { label: "Sem", href: "/x/sem", icon: House, badge: 0 },
            ],
          },
        ]}
      />,
    )
    const badges = document.querySelectorAll('[data-slot="sidebar-menu-badge"]')
    expect(badges.length).toBe(1)
    expect(badges[0]?.textContent).toBe("7")
    expect(badges[0]?.className).toContain("bg-destructive")
  })
})
```

- [ ] **Step 2: Rodar e ver falhar**

```bash
npx vitest run components/salas/app-sidebar.test.tsx
```

Esperado: FAIL — não resolve `./app-sidebar`.

- [ ] **Step 3: Implementar `components/salas/app-sidebar.tsx`**

```tsx
"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"

import { BrandLockup } from "./brand-lockup"
import { isActiveNav, navGroups, navTop, type NavGroup } from "./nav-model"

/**
 * O item ativo do protótipo é verde (sidebar-primary); o shadcn usa
 * sidebar-accent. Sobrescrever por className deixa components/ui intacto.
 */
const ATIVO =
  "data-[active=true]:bg-sidebar-primary data-[active=true]:text-sidebar-primary-foreground"

export function AppSidebar({ groups = navGroups }: { groups?: NavGroup[] }) {
  const pathname = usePathname()
  const TopIcon = navTop.icon

  return (
    <Sidebar collapsible="offcanvas">
      <SidebarHeader className="px-2 pt-4 pb-2">
        <BrandLockup />
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                isActive={isActiveNav(navTop.href, pathname)}
                className={ATIVO}
              >
                <Link href={navTop.href}>
                  <TopIcon />
                  <span>{navTop.label}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>

        {groups.map((group) => (
          <SidebarGroup key={group.slug}>
            <SidebarGroupLabel className="text-sidebar-muted">
              {group.label}
            </SidebarGroupLabel>
            <SidebarMenu>
              {group.items.map((item) => {
                const active = isActiveNav(item.href, pathname)
                const Icon = item.icon
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      className={active ? ATIVO : undefined}
                    >
                      <Link href={item.href}>
                        <Icon />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                    {item.badge ? (
                      <SidebarMenuBadge className="bg-destructive text-white">
                        {item.badge}
                      </SidebarMenuBadge>
                    ) : null}
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>
    </Sidebar>
  )
}
```

`variant="sidebar"` e `collapsible="offcanvas"` já são o default do `sidebar.tsx` do repo; passar `collapsible` explícito documenta a intenção do drawer no mobile.

- [ ] **Step 4: Adicionar `--sidebar-muted` ao tema escuro**

Em `app/globals.css`, no bloco `.dark`, junto dos tokens de sidebar (por volta da linha 177, depois de `--sidebar-border`):

```css
  --sidebar-muted: oklch(0.738 0.056 153.9);
```

Mesmo valor do bloco claro. Sem isto, `text-sidebar-muted` resolve para cor nenhuma no tema escuro.

- [ ] **Step 5: Rodar e ver passar**

```bash
npx vitest run && npx tsc --noEmit && npx eslint components/salas
```

Esperado: 15 testes passando (9 do login + 6 da sidebar), tsc e eslint limpos.

- [ ] **Step 6: Checkpoint — reporte e pare (sem commit)**

---

### Task 5: `AppHeader`

Medidas do frame `107:2`: 1184×67, padding vertical 12 / horizontal 28, `gap` 16px. Copo: `bg-background/92` com blur e `border-b` (card `235:669`).

**Files:**
- Create: `components/salas/app-header.tsx`
- Test: `components/salas/app-header.test.tsx`

**Interfaces:**
- Consumes: `crumbsFor` (Task 3); `SidebarTrigger` do `sidebar.tsx`; `breadcrumb.tsx`.
- Produz: `AppHeader()` — export nomeado, sem props. A Task 6 o renderiza dentro de `SidebarInset`.

- [ ] **Step 1: Escrever o teste que falha**

`components/salas/app-header.test.tsx`:

```tsx
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

const { path } = vi.hoisted(() => ({ path: { value: "/" } }))
vi.mock("next/navigation", () => ({ usePathname: () => path.value }))

import { AppHeader } from "./app-header"

afterEach(cleanup)

const trail = () => screen.getByLabelText("breadcrumb").textContent

describe("AppHeader", () => {
  it("shows a single crumb on the root", () => {
    path.value = "/"
    render(<AppHeader />)
    expect(trail()).toBe("Início")
  })

  it("shows group then page on a nested route", () => {
    path.value = "/alocacao/turmas"
    render(<AppHeader />)
    expect(trail()).toBe("AlocaçãoTurmas")
  })

  it("marks the last crumb as the current page", () => {
    path.value = "/alocacao/turmas"
    render(<AppHeader />)
    expect(screen.getByText("Turmas").getAttribute("aria-current")).toBe("page")
  })

  it("renders no fake user or semester control", () => {
    path.value = "/"
    render(<AppHeader />)
    expect(screen.queryByText(/papel|Semestre/)).toBeNull()
  })
})
```

`"AlocaçãoTurmas"` sem espaço é o `textContent` concatenado dos `<li>` — é assim que o teste lê uma lista, não um erro de digitação.

- [ ] **Step 2: Rodar e ver falhar**

```bash
npx vitest run components/salas/app-header.test.tsx
```

Esperado: FAIL — não resolve `./app-header`.

- [ ] **Step 3: Implementar `components/salas/app-header.tsx`**

```tsx
"use client"

import { Fragment } from "react"
import { usePathname } from "next/navigation"

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { SidebarTrigger } from "@/components/ui/sidebar"

import { crumbsFor } from "./nav-model"

/**
 * Topo de toda tela interna (card 235:669): fundo background/92 com blur,
 * border-b, trilha à esquerda.
 *
 * O lado direito fica vazio de propósito. O Figma mostra ali o Select de
 * semestre e o menu do usuário; sem sessão e sem modelo de semestre,
 * preencher seria inventar pessoa e semestre. Quando auth e semestre
 * chegarem, os controles entram aqui.
 */
export function AppHeader() {
  const crumbs = crumbsFor(usePathname())

  return (
    <header className="flex h-[67px] shrink-0 items-center gap-4 border-b bg-background/92 px-7 backdrop-blur">
      <SidebarTrigger className="-ms-2 shrink-0" />

      <Breadcrumb>
        <BreadcrumbList>
          {crumbs.map((label, index) => {
            const last = index === crumbs.length - 1
            return (
              <Fragment key={label}>
                {index > 0 ? <BreadcrumbSeparator /> : null}
                <BreadcrumbItem>
                  {last ? (
                    <BreadcrumbPage>{label}</BreadcrumbPage>
                  ) : (
                    <span className="text-muted-foreground">{label}</span>
                  )}
                </BreadcrumbItem>
              </Fragment>
            )
          })}
        </BreadcrumbList>
      </Breadcrumb>
    </header>
  )
}
```

Os degraus de grupo são texto, não link: `/alocacao` e `/salas` não têm página ainda, e um link que dá 404 é pior que o texto. Viram `BreadcrumbLink` quando as páginas de índice existirem.

- [ ] **Step 4: Rodar e ver passar**

```bash
npx vitest run && npx tsc --noEmit && npx eslint components/salas
```

Esperado: 19 testes passando, tsc e eslint limpos.

- [ ] **Step 5: Checkpoint — reporte e pare (sem commit)**

---

### Task 6: Layout privado, páginas e remover `app/page.tsx`

Apagar `app/page.tsx` e criar `app/(private)/page.tsx` na **mesma** task: os dois resolvem `/`, e no intervalo entre as duas tarefas o build quebraria com conflito de rota.

**Files:**
- Create: `app/(private)/layout.tsx`
- Create: `app/(private)/page.tsx`
- Create: `app/(private)/alocacao/turmas/page.tsx`
- Delete: `app/page.tsx`

**Interfaces:**
- Consumes: `AppSidebar` (Task 4), `AppHeader` (Task 5), `SidebarProvider`/`SidebarInset`.
- Produz: rotas `/` e `/alocacao/turmas` sob a casca.

- [ ] **Step 1: Criar `app/(private)/layout.tsx`**

```tsx
import type { ReactNode } from "react"

import { AppHeader } from "@/components/salas/app-header"
import { AppSidebar } from "@/components/salas/app-sidebar"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"

/**
 * Casca das telas internas. Sem checagem de sessão por enquanto: esta é a
 * costura onde ela entra (spec, seção "O que fica de fora").
 */
export default function PrivateLayout({ children }: { children: ReactNode }) {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <AppHeader />
        {children}
      </SidebarInset>
    </SidebarProvider>
  )
}
```

- [ ] **Step 2: Criar `app/(private)/page.tsx` (Início)**

```tsx
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Início",
}

export default function InicioPage() {
  return (
    <div className="flex flex-1 flex-col gap-4 p-7">
      <h1 className="text-[34px] leading-tight font-semibold">Início</h1>
    </div>
  )
}
```

Só o título. O painel do Início (linha de resumo, os quatro cards de 270×110 e
as duas colunas de 673 + 435 do frame `107:2`) é uma tela própria, fora desta
planilha. Escrever uma frase explicando que a página está incompleta seria o
mesmo tipo de texto de protótipo que já saiu do formulário de login.

- [ ] **Step 3: Criar `app/(private)/alocacao/turmas/page.tsx`**

```tsx
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Turmas",
}

export default function TurmasPage() {
  return (
    <div className="flex flex-1 flex-col gap-4 p-7">
      <h1 className="text-[34px] leading-tight font-semibold">Turmas</h1>
    </div>
  )
}
```

- [ ] **Step 4: Apagar o placeholder da raiz**

```bash
git rm app/page.tsx
```

Sem isto, `app/page.tsx` e `app/(private)/page.tsx` resolvem ambos para `/` e o Next erro de conflito de rota.

- [ ] **Step 5: Verificar**

```bash
npx tsc --noEmit && npx eslint app components && npx vitest run && npx next build
```

Esperado: build listando `/`, `/alocacao/turmas` e `/login`.

- [ ] **Step 6: Conferir no navegador**

```bash
for p in / /alocacao/turmas /login; do printf "%-20s %s\n" "$p" "$(curl -s -o /dev/null -w '%{http_code}' http://localhost:3111$p)"; done
```

Esperado: 200 nas três. Em `/`, a sidebar deve mostrar Início em verde; em `/alocacao/turmas`, Turmas em verde e o breadcrumb "Alocação > Turmas".

- [ ] **Step 7: Checkpoint — reporte e pare (sem commit)**

---

### Task 7: Visual QA contra o Figma

**Files:** nenhuma (só capturas em `/tmp`).

- [ ] **Step 1: Capturar desktop e mobile**

Em 1440×900 e 390×844, screenshots de `/` e `/alocacao/turmas`, salvos em `/tmp/qa_desktop.png`, `/tmp/qa_mobile.png`, `/tmp/qa_turmas.png`.

- [ ] **Step 2: Medir e comparar com o Figma**

| Medição | Alvo |
| --- | --- |
| largura da sidebar | 256px |
| altura da barra superior | 67px |
| altura de cada item do menu | 32px (`h-8`) |
| rótulo de grupo | `#8fb59a` |
| item ativo | `--sidebar-primary` `oklch(0.617 0.165 145.8)` |
| texto de item inativo | ≈ `#dcebe1` |
| padding horizontal da barra | 28px |

Use amostragem de pixel nas screenshots (PIL) e `getBoundingClientRect` no browser.

- [ ] **Step 3: Testar o drawer no mobile**

Em 390×844: a sidebar deve estar fechada; o `SidebarTrigger` no canto superior esquerdo deve abri-la como `Sheet`, e o fechamento deve funcionar. Confirmar que o cookie `sidebar_state` é escrito.

- [ ] **Step 4: Verificação final completa**

```bash
npx tsc --noEmit && npx eslint app components && npx vitest run && npx next build
```

Esperado: tudo limpo, 19 testes, `/`, `/alocacao/turmas` e `/login` estáticos.

- [ ] **Step 5: Reportar ao autor e parar — o commit é dele**

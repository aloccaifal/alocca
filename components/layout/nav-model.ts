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

import type { Area, Permissoes } from "@aloca/contracts"

import { codigoDaTurma } from "../classes/classes-data"

/** A contagem da insígnia vem das turmas da tela: o menu a calcula ao desenhar. */
export const PENDENCIAS_HREF = "/alocacao/pendencias"

export type NavItem = {
  label: string
  href: string
  icon: LucideIcon
  /** A área do sistema da tela: sem acesso a ela, o item sai do menu (RN45). */
  area?: Area

  badge?: number
}

export type NavGroup = {
  label: string

  slug: string
  items: NavItem[]
}

export type Crumb = { label: string; href?: string }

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
      {
        label: "Pendências",
        href: PENDENCIAS_HREF,
        icon: TriangleAlert,
        area: "alocacao",
      },
      { label: "Turmas", href: "/alocacao/turmas", icon: LayoutGrid, area: "alocacao" },
      { label: "Encaixes", href: "/alocacao/encaixes", icon: ArrowLeftRight, area: "alocacao" },
      {
        label: "Usos fixos e destinações",
        href: "/alocacao/usos-fixos",
        icon: Layers,
        area: "alocacao",
      },
    ],
  },
  {
    label: "Salas",
    slug: "salas",
    items: [
      { label: "Agenda acadêmica", href: "/salas/agenda", icon: Calendar, area: "disponibilidade_e_reservas" },
      { label: "Salas livres", href: "/salas/salas-livres", icon: Search, area: "disponibilidade_e_reservas" },
      { label: "Reservas", href: "/salas/reservas", icon: CalendarCheck, area: "disponibilidade_e_reservas" },
      { label: "Mapa de salas", href: "/salas/mapa", icon: Map, area: "mapa_de_salas" },
      { label: "Uso e aproveitamento", href: "/salas/uso", icon: UsersRound, area: "disponibilidade_e_reservas" },
    ],
  },
  {
    label: "Preparação",
    slug: "preparacao",
    items: [
      {
        label: "Horário oficial",
        href: "/preparacao/horario-oficial",
        icon: Clock,
        area: "horario_oficial",
      },
      { label: "Vistoria", href: "/preparacao/vistoria", icon: ClipboardCheck, area: "vistoria" },
      { label: "Cadastros", href: "/preparacao/cadastros", icon: Building, area: "cadastros" },
      { label: "Semestres", href: "/preparacao/semestres", icon: Calendar, area: "semestres" },
    ],
  },
  {
    label: "Administração",
    slug: "administracao",
    items: [
      { label: "Usuários e papéis", href: "/administracao/usuarios", icon: Users, area: "administracao" },
    ],
  },
]

/** O menu de quem entrou: sem as telas das áreas a que os papéis dele não têm acesso, e sem grupo vazio. */
export function gruposDoUsuario(permissoes: Permissoes, groups: NavGroup[] = navGroups): NavGroup[] {
  return groups
    .map((g) => ({ ...g, items: g.items.filter((i) => !i.area || permissoes[i.area] !== "sem_acesso") }))
    .filter((g) => g.items.length > 0)
}

export function isActiveNav(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/"
  return pathname === href || pathname.startsWith(`${href}/`)
}

/**
 * O rótulo do registro na trilha. O cabeçalho não lê o banco: quem tem o nome o passa em
 * `rotulos`; senão, a URL da turma do banco (`12-211c-manha`) já traz o código no slug.
 * As URLs do fixture (`912c-manha`), que a tela de alocação ainda usa, saem do fixture.
 */
function rotuloDoRegistro(segmento: string, rotulos: Record<string, string>): string {
  const doBanco = /^\d+-(.+)$/.exec(segmento)
  return (
    rotulos[segmento] ??
    (doBanco ? doBanco[1].replace(/-(manha|tarde|noite)$/, "").replace(/-/g, " ").toUpperCase() : undefined) ??
    codigoDaTurma(segmento) ??
    capitalize(segmento)
  )
}

export function crumbsFor(pathname: string, rotulos: Record<string, string> = {}): Crumb[] {
  const parts = pathname.split("/").filter(Boolean)
  if (parts.length === 0) return [{ label: navTop.label }]

  const group = navGroups.find((g) => g.slug === parts[0])

  if (!group) return [{ label: capitalize(parts[0]) }]

  if (parts.length === 1) return [{ label: group.label }]

  const item = group.items.find((i) => i.href === `/${parts.slice(0, 2).join("/")}`)
  if (!item) return [{ label: group.label }, { label: capitalize(parts[parts.length - 1]) }]

  if (parts.length === 2) return [{ label: group.label }, { label: item.label }]

  const itemComVolta = { label: item.label, href: item.href }
  const registro = `/${parts.slice(0, 3).join("/")}`
  const subrotulos: Record<string, string> = {
    alocar: "Alocação",
    versoes: "Versões",
    placas: "Placas",
  }
  if (parts.length === 3) {
    const ultimo = parts[parts.length - 1]
    return [
      { label: group.label },
      itemComVolta,
      { label: subrotulos[ultimo] ?? rotuloDoRegistro(ultimo, rotulos) },
    ]
  }

  const ultimo = parts[parts.length - 1]
  // O semestre não tem página própria: a preparação é um passo dele, como no protótipo.
  if (ultimo === "preparar") return [{ label: group.label }, itemComVolta, { label: `Preparar ${parts[2]}` }]
  return [
    { label: group.label },
    itemComVolta,
    { label: rotuloDoRegistro(parts[2], rotulos), href: registro },
    { label: subrotulos[ultimo] ?? capitalize(ultimo) },
  ]
}

function capitalize(segment: string): string {
  return segment.charAt(0).toUpperCase() + segment.slice(1)
}

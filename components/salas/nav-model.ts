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

import { pendenciasTotal } from "./pendencias/pendencias-data"
import { codigoDaTurma } from "./turmas/turmas-data"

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

/**
 * Um degrau da trilha. `href` só existe onde há página atrás do degrau: o
 * degrau em que a pessoa já está não é link de si mesmo, e o grupo não tem
 * página própria — ligar /alocacao seria um 404 disfarçado.
 */
export type Crumb = { label: string; href?: string }

/** Início fica fora de grupo: é o único degrau do breadcrumb em "/". */
export const navTop: NavItem = {
  label: "Início",
  href: "/",
  icon: House,
}

/**
 * Grupos e itens do protótipo (Figma 234:433). Os hrefs espelham os grupos:
 * o rótulo do grupo é o segmento pai, o que mantém o breadcrumb verdadeiro.
 */
export const navGroups: NavGroup[] = [
  {
    label: "Alocação",
    slug: "alocacao",
    items: [
      {
        label: "Pendências",
        href: "/alocacao/pendencias",
        icon: TriangleAlert,
        // O protótipo desenha 15 no menu. A contagem vem do mesmo fixture que
        // a tela alimenta, então menu e tela não podem discordar.
        badge: pendenciasTotal,
      },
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
      {
        label: "Horário oficial",
        href: "/preparacao/horario-oficial",
        icon: Clock,
      },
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
export function crumbsFor(pathname: string): Crumb[] {
  const parts = pathname.split("/").filter(Boolean)
  if (parts.length === 0) return [{ label: navTop.label }]

  const group = navGroups.find((g) => g.slug === parts[0])
  // Rota fora do menu (/perfil): um degrau só, senão o mesmo nome sai duas vezes.
  if (!group) return [{ label: capitalize(parts[0]) }]
  // Segmento nu do grupo (/salas): só o rótulo do grupo.
  if (parts.length === 1) return [{ label: group.label }]

  const item = group.items.find((i) => i.href === `/${parts.slice(0, 2).join("/")}`)
  if (!item) return [{ label: group.label }, { label: capitalize(parts[parts.length - 1]) }]

  if (parts.length === 2) return [{ label: group.label }, { label: item.label }]

  /*
    Rota abaixo de um item do menu é a tela de um só registro — o detalhe da
    turma. O último degrau é o que aquele registro se chama, não o slug da
    rota: /alocacao/turmas/912c-manha se lê "Alocação › Turmas › 912C". O
    degrau do item ganha href: é assim que se volta à lista sem ir pelo menu.
  */
  const itemComVolta = { label: item.label, href: item.href }
  const registro = `/${parts.slice(0, 3).join("/")}`
  if (parts.length === 3) {
    const ultimo = parts[parts.length - 1]
    return [
      { label: group.label },
      itemComVolta,
      { label: codigoDaTurma(ultimo) ?? capitalize(ultimo) },
    ]
  }

  /*
    E abaixo do registro há a tela de uma ação dele: /…/912c-manha/alocar é a
    alocação DA 912C, então o código da turma continua na trilha — e leva de
    volta à tela da turma.
  */
  const subrotulos: Record<string, string> = { alocar: "Alocação" }
  const ultimo = parts[parts.length - 1]
  return [
    { label: group.label },
    itemComVolta,
    { label: codigoDaTurma(parts[2]) ?? capitalize(parts[2]), href: registro },
    { label: subrotulos[ultimo] ?? capitalize(ultimo) },
  ]
}

/** "perfil" → "Perfil"; "911C" fica como está. */
function capitalize(segment: string): string {
  return segment.charAt(0).toUpperCase() + segment.slice(1)
}

"use client"

import { Fragment } from "react"
import { useState, useTransition } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { LogOut, UserRound } from "lucide-react"

import { authCliente } from "@/lib/auth-client"

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { SidebarTrigger } from "@/components/ui/sidebar"

import { crumbsFor } from "./nav-model"

/** Quem entrou, como o cabeçalho mostra. */
export interface UsuarioDoCabecalho {
  nome: string
  iniciais: string
  papel: string
}

/** `usuario` nulo: a sessão ainda está sendo lida, e o menu da conta espera. */
type Situacao = "de_trabalho" | "em_preparacao" | "encerrado"

/** O semestre que as telas mostram, e os semestres do banco para escolher. */
export type SemestresDoCabecalho = {
  atual: { id: number; codigo: string; anoLetivo: string | null; situacao: Situacao }
  opcoes: { id: number; codigo: string; situacao: Situacao }[]
}

type Escolher = (id: number) => Promise<{ ok: true } | { ok: false; motivo: string }>

const ROTULO: Record<Situacao, string> = { de_trabalho: "de trabalho", em_preparacao: "em preparação", encerrado: "encerrado" }

export function AppHeader({
  usuario,
  semestre,
  escolher,
}: {
  usuario: UsuarioDoCabecalho | null
  /** `null`: o banco não tem semestre. Ausente: ainda carregando. */
  semestre?: SemestresDoCabecalho | null
  /** Guarda a escolha de quem está usando; as telas passam a mostrar e editar esse semestre. */
  escolher?: Escolher
}) {
  const crumbs = crumbsFor(usePathname())
  const router = useRouter()
  const [erroAoSair, setErroAoSair] = useState(false)

  /**
   * Só vai para o login se a sessão foi mesmo encerrada. Senão, a pessoa veria o
   * login com a sessão ainda aberta, o que é perigoso num computador compartilhado.
   */
  async function sair() {
    setErroAoSair(false)
    try {
      const { error } = await authCliente.signOut()
      if (error) {
        setErroAoSair(true)
        return
      }
    } catch {
      setErroAoSair(true)
      return
    }
    router.replace("/login")
    router.refresh()
  }

  return (
    <header className="flex min-h-[67px] shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b bg-background/92 px-7 py-2 backdrop-blur">
      <SidebarTrigger className="-ms-2 shrink-0" />

      <Breadcrumb className="min-w-0">
        <BreadcrumbList>
          {crumbs.map(({ label, href }, index) => {
            const last = index === crumbs.length - 1
            return (
              // A posição entra na chave: em /alocacao/turmas/…/alocar, o grupo e a última etapa se chamam "Alocação".
              <Fragment key={`${index}-${href ?? ""}${label}`}>
                {index > 0 ? <BreadcrumbSeparator /> : null}
                <BreadcrumbItem className="whitespace-nowrap">
                  {last ? (
                    <BreadcrumbPage>{label}</BreadcrumbPage>
                  ) : href ? (
                    <BreadcrumbLink asChild className="text-muted-foreground">
                      <Link href={href}>{label}</Link>
                    </BreadcrumbLink>
                  ) : (
                    <span className="text-muted-foreground">{label}</span>
                  )}
                </BreadcrumbItem>
              </Fragment>
            )
          })}
        </BreadcrumbList>
      </Breadcrumb>

      <div className="ml-auto flex shrink-0 items-center gap-3">
        {/* `undefined`: ainda carregando. Sem semestre no banco, o caminho é Semestres. */}
        {semestre === undefined ? null : semestre === null ? (
          <Link
            href="/preparacao/semestres"
            className="rounded-lg border border-input bg-card px-3 py-1.5 text-[13px] font-semibold text-warning hover:bg-muted"
          >
            Sem semestre de trabalho
          </Link>
        ) : (
          <SeletorDeSemestre semestre={semestre} escolher={escolher} />
        )}

        {erroAoSair ? (
          <p role="alert" className="text-xs text-destructive">
            Não foi possível sair. Tente de novo.
          </p>
        ) : null}

        {usuario ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={`Menu da conta de ${usuario.nome}`}
                className="flex h-[42px] items-center gap-2.5 rounded-lg outline-hidden focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <span className="grid size-[34px] shrink-0 place-items-center rounded-full bg-accent text-[13px] font-bold text-sidebar">
                  {usuario.iniciais}
                </span>
                <span className="hidden flex-col items-start sm:flex">
                  <span className="text-[13px] font-bold text-foreground">
                    {usuario.nome}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    papel: {usuario.papel}
                  </span>
                </span>
              </button>
            </DropdownMenuTrigger>

            <DropdownMenuContent align="end" className="w-[240px]">
              <DropdownMenuLabel className="font-normal">
                <p className="text-sm font-bold">{usuario.nome}</p>
                <p className="text-xs text-muted-foreground">
                  papel: {usuario.papel}
                </p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/perfil">
                  <UserRound />
                  Meu perfil
                </Link>
              </DropdownMenuItem>

              <DropdownMenuItem variant="destructive" onSelect={sair}>
                <LogOut />
                Sair
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <span
            aria-label="Carregando a conta"
            className="flex h-[42px] items-center gap-2.5"
          >
            <span className="size-[34px] shrink-0 animate-pulse rounded-full bg-muted" />
            <span className="hidden h-3 w-28 animate-pulse rounded bg-muted sm:block" />
          </span>
        )}
      </div>
    </header>
  )
}

/**
 * O semestre que as telas mostram e editam, como no protótipo: escolher outro troca o semestre de todas as
 * telas para quem escolheu. O de trabalho continua o mesmo para todos; o encerrado fica só para consulta.
 */
function SeletorDeSemestre({ semestre, escolher }: { semestre: SemestresDoCabecalho; escolher?: Escolher }) {
  const router = useRouter()
  const [trocando, iniciar] = useTransition()
  const [recusa, setRecusa] = useState<string | null>(null)
  const { atual, opcoes } = semestre

  function trocar(id: number) {
    if (!escolher || id === atual.id) return
    setRecusa(null)
    iniciar(async () => {
      try {
        const r = await escolher(id)
        if (!r.ok) return setRecusa(r.motivo)
        router.refresh()
      } catch {
        setRecusa("Não deu para trocar o semestre. Tente de novo.")
      }
    })
  }

  return (
    <div className="flex items-center gap-2">
      <label className="flex items-center gap-2 rounded-lg border border-input bg-card px-3 py-1 text-sm">
        <span className="hidden text-[13px] text-muted-foreground md:inline">Semestre</span>
        <select
          aria-label="Semestre das telas"
          className="bg-transparent text-[13px] font-bold text-foreground outline-none"
          value={atual.id}
          disabled={trocando || !escolher}
          onChange={(e) => trocar(Number(e.target.value))}
        >
          {opcoes.map((o) => (
            <option key={o.id} value={o.id}>
              {o.codigo} · {ROTULO[o.situacao]}
            </option>
          ))}
        </select>
        {atual.anoLetivo ? (
          <span className="hidden text-[11px] text-muted-foreground lg:inline">ano letivo do técnico: {atual.anoLetivo}</span>
        ) : null}
      </label>
      {atual.situacao === "encerrado" ? (
        <span className="text-[11px] font-semibold text-warning">encerrado: só consulta</span>
      ) : atual.situacao === "em_preparacao" ? (
        <span className="text-[11px] font-semibold text-info-foreground">em preparação</span>
      ) : null}
      {recusa ? (
        <p role="alert" className="text-xs text-destructive">
          {recusa}
        </p>
      ) : null}
    </div>
  )
}

"use client"

import { Fragment } from "react"
import { useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { ChevronDown, LogOut, UserRound } from "lucide-react"

import { authCliente } from "@/lib/auth-cliente"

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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select"
import { SidebarTrigger } from "@/components/ui/sidebar"

import { semestre } from "./header-data"
import { crumbsFor } from "./nav-model"
import { useTurmas } from "../classes/store"

/** Quem entrou, como o cabeçalho mostra. */
export interface UsuarioDoCabecalho {
  nome: string
  iniciais: string
  papel: string
}

/** `usuario` nulo: a sessão ainda está sendo lida, e o menu da conta espera. */
export function AppHeader({ usuario }: { usuario: UsuarioDoCabecalho | null }) {
  const turmas = useTurmas()
  const crumbs = crumbsFor(usePathname(), turmas)
  const router = useRouter()
  const [semestreAtual, setSemestreAtual] = useState(semestre.atual)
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
              <Fragment key={`${href ?? ""}${label}`}>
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
        <Select value={semestreAtual} onValueChange={setSemestreAtual}>
          <SelectTrigger

            className="w-auto gap-2 rounded-lg border-input bg-card px-3 text-sm [&>svg]:hidden"
            aria-label="Semestre de trabalho"
          >
            <span className="hidden text-[13px] text-muted-foreground md:inline">
              Semestre de trabalho
            </span>
            <span className="flex items-center gap-1">
              <span className="text-[13px] font-bold text-foreground">
                {semestreAtual}
              </span>
              <ChevronDown className="size-4 shrink-0 opacity-50" />
            </span>
            <span className="hidden text-[11px] text-muted-foreground lg:inline">
              ano letivo do técnico: {semestre.anoLetivoTecnico}
            </span>
          </SelectTrigger>

          <SelectContent position="popper" align="end">
            {semestre.opcoes.map((opcao) => (
              <SelectItem key={opcao} value={opcao}>
                {opcao}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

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

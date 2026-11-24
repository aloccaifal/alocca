"use client"

import { Fragment } from "react"
import { useState } from "react"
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
/** O semestre de trabalho no banco, com o ano letivo do técnico quando ele forma um. */
export type SemestreDoCabecalho = { codigo: string; anoLetivo: string | null }

export function AppHeader({
  usuario,
  semestre,
}: {
  usuario: UsuarioDoCabecalho | null
  /** `null`: o banco não tem semestre de trabalho. Ausente: ainda carregando. */
  semestre?: SemestreDoCabecalho | null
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
        {/* O semestre de trabalho é o que o banco marca; trocar é em Semestres. `undefined`: ainda carregando. */}
        {semestre === undefined ? null : (
          <Link
            href="/preparacao/semestres"
            className="flex items-center gap-2 rounded-lg border border-input bg-card px-3 py-1.5 text-sm hover:bg-muted"
          >
            {semestre ? (
              <>
                <span className="hidden text-[13px] text-muted-foreground md:inline">Semestre de trabalho</span>
                <span className="sr-only md:hidden">Semestre de trabalho</span>
                <span className="text-[13px] font-bold text-foreground">{semestre.codigo}</span>
                {semestre.anoLetivo ? (
                  <span className="hidden text-[11px] text-muted-foreground lg:inline">
                    ano letivo do técnico: {semestre.anoLetivo}
                  </span>
                ) : null}
              </>
            ) : (
              <span className="text-[13px] font-semibold text-warning">Sem semestre de trabalho</span>
            )}
          </Link>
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

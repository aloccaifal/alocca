"use client"

import { Fragment } from "react"
import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ChevronDown, LogOut, UserRound } from "lucide-react"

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

import { semestre, usuario } from "./header-data"
import { crumbsFor } from "./nav-model"

/**
 * Topo de toda tela interna (Figma 107:127 / card 235:669): fundo
 * background/92 com blur, border-b, trilha à esquerda; à direita o semestre de
 * trabalho e o menu do usuário. Medidas: 67px de altura, padding horizontal
 * 28, gap 16.
 *
 * Os degraus de grupo são texto, não link: /alocacao e /salas ainda não têm
 * página, e um link que dá 404 é pior que o texto. Os degraus abaixo do grupo,
 * quando têm página, são link — é por eles que se volta à lista ou à tela do
 * registro sem passar pelo menu.
 *
 * O papel aparece escrito, não como escolha: cada conta tem um papel só, com as
 * permissões dele. Trocar papel é ação de quem administra (tela Usuários e
 * papéis), não do usuário logado.
 *
 * Os controles da direita somem em telas estreitas (a pill do semestre tem
 * 416px e o bloco do usuário 192px — juntos não cabem em 390px). O protótipo
 * não tem tela mobile do cabeçalho, então isso é decisão minha.
 */
export function AppHeader() {
  const crumbs = crumbsFor(usePathname())
  const [semestreAtual, setSemestreAtual] = useState(semestre.atual)

  return (
    <header className="flex h-[67px] shrink-0 items-center gap-4 border-b bg-background/92 px-7 backdrop-blur">
      <SidebarTrigger className="-ms-2 shrink-0" />

      <Breadcrumb>
        <BreadcrumbList>
          {crumbs.map(({ label, href }, index) => {
            const last = index === crumbs.length - 1
            return (
              <Fragment key={`${href ?? ""}${label}`}>
                {index > 0 ? <BreadcrumbSeparator /> : null}
                <BreadcrumbItem>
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
            // O SelectTrigger desenha o ChevronDown dele DEPOIS dos children;
            // no Figma ele fica entre o valor e a linha miúda. Esconde-se o
            // dele (svg filho direto) e usa-se o de baixo, que está aninhado.
            // size default já é h-9 (36px), que é o valor do Figma.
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
          {/*
            position="popper": o default do componente é "item-aligned", que
            sobrepõe o item selecionado ao gatilho e, sem conseguir medir, cai no
            canto superior esquerdo da viewport. "popper" ancora abaixo do
            gatilho, como o DropdownMenu já faz.
          */}
          <SelectContent position="popper" align="end">
            {semestre.opcoes.map((opcao) => (
              <SelectItem key={opcao} value={opcao}>
                {opcao}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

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
                  papel: {usuario.papelAtual}
                </span>
              </span>
            </button>
          </DropdownMenuTrigger>

          <DropdownMenuContent align="end" className="w-[240px]">
            <DropdownMenuLabel className="font-normal">
              <p className="text-sm font-bold">{usuario.nome}</p>
              <p className="text-xs text-muted-foreground">
                papel: {usuario.papelAtual}
              </p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/perfil">
                <UserRound />
                Meu perfil
              </Link>
            </DropdownMenuItem>
            {/*
              Sem sessão não há o que encerrar: por enquanto "Sair" leva à tela
              de entrada. Trocar por signOut() quando o better-auth existir.
            */}
            <DropdownMenuItem asChild variant="destructive">
              <Link href="/login">
                <LogOut />
                Sair
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}

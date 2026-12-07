"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import type { Permissoes } from "@aloca/contracts"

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
  useSidebar,
} from "@/components/ui/sidebar"

import { BrandLockup } from "./brand-lockup"
import { gruposDoUsuario, isActiveNav, navGroups, navTop, PENDENCIAS_HREF, type NavGroup } from "./nav-model"

const ITEM =
  "relative h-10 rounded-xl pl-4 group-data-[collapsible=icon]:rounded-md data-[active=true]:bg-linear-to-r data-[active=true]:from-brand-on-dark-soft/20 data-[active=true]:to-brand-on-dark-soft/5 data-[active=true]:font-bold data-[active=true]:text-sidebar-accent-foreground"

function rotulo(item: { label: string; badge?: number }) {
  return (item.badge ?? 0) > 0 ? `${item.label} (${item.badge})` : item.label
}

function MarcaAtiva() {
  return (
    <span
      aria-hidden
      data-nav-marca
      className="absolute inset-y-0 left-0 w-1 bg-brand-on-dark-soft"
    />
  )
}

/**
 * `totalDePendencias` é a contagem do servidor (o layout a lê); sem ela (ainda chegando, ou sem
 * permissão), o menu não mostra número. Com ela, somam as aulas do PDF que a importação não gravou.
 */
export function AppSidebar({
  groups: todos = navGroups,
  permissoes,
  totalDePendencias,
}: {
  groups?: NavGroup[]
  /** As permissões de quem entrou: sem acesso a uma área, as telas dela saem do menu. Sem elas (ainda chegando), o menu inteiro. */
  permissoes?: Permissoes
  totalDePendencias?: number
}) {
  const groups = permissoes ? gruposDoUsuario(permissoes, todos) : todos
  const insignia = totalDePendencias
  const pathname = usePathname()
  const { isMobile, setOpenMobile } = useSidebar()
  const TopIcon = navTop.icon
  const ativoInicio = isActiveNav(navTop.href, pathname)

  const fecharDrawer = () => {
    if (isMobile) setOpenMobile(false)
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="items-center px-2 pt-4 pb-2">
        <BrandLockup className="group-data-[collapsible=icon]:hidden" />
        <Image
          src="/brand/symbol.svg"
          alt="Alocca"
          width={208}
          height={201}
          unoptimized
          className="hidden size-8 group-data-[collapsible=icon]:block"
        />
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                isActive={ativoInicio}
                className={ITEM}
                tooltip={navTop.label}
              >
                <Link href={navTop.href} onClick={fecharDrawer}>
                  {ativoInicio ? <MarcaAtiva /> : null}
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
              {group.items.map((doMenu) => {
                const item =
                  doMenu.href === PENDENCIAS_HREF ? { ...doMenu, badge: insignia } : doMenu
                const active = isActiveNav(item.href, pathname)
                const Icon = item.icon
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      className={ITEM}
                      tooltip={rotulo(item)}
                    >
                      <Link href={item.href} onClick={fecharDrawer}>
                        {active ? <MarcaAtiva /> : null}
                        <Icon />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                    {(item.badge ?? 0) > 0 ? (
                      <SidebarMenuBadge className="top-1/2! rounded-full bg-destructive font-bold text-white -translate-y-1/2">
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

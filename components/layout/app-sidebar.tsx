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
  useSidebar,
} from "@/components/ui/sidebar"

import { BrandLockup } from "./brand-lockup"
import { isActiveNav, navGroups, navTop, type NavGroup } from "./nav-model"

const ATIVO =
  "data-[active=true]:bg-sidebar-primary data-[active=true]:text-sidebar-primary-foreground"

export function AppSidebar({ groups = navGroups }: { groups?: NavGroup[] }) {
  const pathname = usePathname()
  const { isMobile, setOpenMobile } = useSidebar()
  const TopIcon = navTop.icon

  const fecharDrawer = () => {
    if (isMobile) setOpenMobile(false)
  }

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
                <Link href={navTop.href} onClick={fecharDrawer}>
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
                      <Link href={item.href} onClick={fecharDrawer}>
                        <Icon />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                    {(item.badge ?? 0) > 0 ? (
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

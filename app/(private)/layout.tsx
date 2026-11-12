import type { ReactNode } from "react"

import { AppHeader } from "@/components/salas/app-header"
import { AppSidebar } from "@/components/salas/app-sidebar"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"

/**
 * Casca das telas internas: sidebar de 16rem + barra superior + conteúdo.
 *
 * Sem checagem de sessão por enquanto (spec, "O que fica de fora"): esta é a
 * costura onde ela entra. Hoje /alocacao/turmas está acessível deslogado.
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

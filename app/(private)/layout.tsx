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
      {/*
        min-w-0: main é item de flexbox, e o default é min-width:auto — ele se
        recusa a ficar mais estreito que o min-content do filho. Sem isso, uma
        tabela larga empurra main (e a página inteira) para além da janela, e o
        overflow-x-auto do wrapper da tabela nunca chega a recortar: a tela
        ganha barra de rolagem horizontal em vez da tabela rolar dentro do card.
      */}
      <SidebarInset className="min-w-0">
        <AppHeader />
        {children}
      </SidebarInset>
    </SidebarProvider>
  )
}

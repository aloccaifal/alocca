import { type ReactNode, Suspense } from "react"

import { AppHeader } from "@/components/layout/app-header"
import { AppSidebar } from "@/components/layout/app-sidebar"
import { SessionHeader } from "@/components/layout/session-header"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"

export default function PrivateLayout({ children }: { children: ReactNode }) {
  return (
    <SidebarProvider>
      <AppSidebar />

      <SidebarInset className="min-w-0">
        {/* A sessão é lida por requisição: o cabeçalho com o usuário chega depois do resto. */}
        <Suspense fallback={<AppHeader usuario={null} />}>
          <SessionHeader />
        </Suspense>
        {children}
      </SidebarInset>
    </SidebarProvider>
  )
}

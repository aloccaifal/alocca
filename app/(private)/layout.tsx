import { type ReactNode, Suspense } from "react"

import { AppHeader } from "@/components/layout/app-header"
import { AppSidebar } from "@/components/layout/app-sidebar"
import { SessionHeader } from "@/components/layout/session-header"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { HydrateSchedule } from "@/components/schedule/hydrate-schedule"
import { lerTotalDePendencias } from "@/lib/pendencias/dados"

export default function PrivateLayout({ children }: { children: ReactNode }) {
  return (
    <SidebarProvider>
      {/*
       * A contagem das pendências vem do banco, por requisição: o menu chega sem o número e ele vem depois.
       * O menu lê o caminho (usePathname): na página de id do banco, que não é pré-renderizada, até o menu
       * sem número espera a requisição, e o Suspense de fora segura esse caso (Cache Components).
       */}
      <Suspense fallback={null}>
        <Suspense fallback={<AppSidebar />}>
          <MenuComPendencias />
        </Suspense>
      </Suspense>

      <SidebarInset className="min-w-0">
        {/* A sessão é lida por requisição: o cabeçalho com o usuário chega depois do resto. */}
        {/* O cabeçalho também lê o caminho: o Suspense de fora cobre a página de id do banco. */}
        <Suspense fallback={null}>
          <Suspense fallback={<AppHeader usuario={null} />}>
            <SessionHeader />
          </Suspense>
        </Suspense>
        {children}
        {/* O horário gravado no banco volta para os stores aqui; sem isto, recarregar perdia tudo. */}
        <HydrateSchedule />
      </SidebarInset>
    </SidebarProvider>
  )
}

async function MenuComPendencias() {
  return <AppSidebar totalDePendencias={await lerTotalDePendencias()} />
}

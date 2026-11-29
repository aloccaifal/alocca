import { type ReactNode, Suspense } from "react"

import { AppHeader } from "@/components/layout/app-header"
import { AppSidebar } from "@/components/layout/app-sidebar"
import { SessionHeader } from "@/components/layout/session-header"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { lerTotalDePendencias } from "@/lib/pendencias/dados"
import { contextoDoUsuario } from "@/lib/server/contexto"

export default function PrivateLayout({ children }: { children: ReactNode }) {
  return (
    <SidebarProvider>
      {/*
       * A contagem das pendências vem do banco, por requisição: o menu chega sem o número e ele vem depois.
       * O menu lê o caminho (usePathname): na página de id do banco, que não é pré-renderizada, até o menu
       * sem número espera a requisição, e o Suspense de fora segura esse caso (Cache Components).
       */}
      <Suspense fallback={null}>
        {/* Enquanto as permissões não chegam, o menu fica só com o Início: sem elas, ele mostraria áreas sem acesso. */}
        <Suspense fallback={<AppSidebar groups={[]} />}>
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
      </SidebarInset>
    </SidebarProvider>
  )
}

async function MenuComPendencias() {
  const [totalDePendencias, ctx] = await Promise.all([lerTotalDePendencias(), contextoDoUsuario()])
  // Só as permissões vão ao menu (cliente): os itens têm ícones, que não passam do servidor ao cliente.
  return <AppSidebar permissoes={ctx.permissoes} totalDePendencias={totalDePendencias} />
}

import type { ReactNode } from "react"

import { AppHeader } from "@/components/salas/app-header"
import { AppSidebar } from "@/components/salas/app-sidebar"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"

export default function PrivateLayout({ children }: { children: ReactNode }) {
  return (
    <SidebarProvider>
      <AppSidebar />

      <SidebarInset className="min-w-0">
        <AppHeader />
        {children}
      </SidebarInset>
    </SidebarProvider>
  )
}

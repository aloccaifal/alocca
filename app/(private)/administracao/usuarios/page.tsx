import type { Metadata } from "next"
import { use } from "react"

import { TooltipProvider } from "@/components/ui/tooltip"

import { UsersPanel } from "@/components/salas/users/users-panel"

export const metadata: Metadata = {
  title: "Usuários e papéis",
}

/**
 * Tela Usuários e papéis (protótipo `TELAS.usuarios` e `TELAS.papeis`, grupo
 * Administração): as contas com acesso, o papel de cada uma e a matriz que define
 * o que cada papel pode fazer em cada área.
 */
export default function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ aba?: string }>
}) {
  const { aba } = use(searchParams)

  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <TooltipProvider>
        <UsersPanel abaInicial={aba} />
      </TooltipProvider>
    </div>
  )
}

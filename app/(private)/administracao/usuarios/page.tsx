import type { Metadata } from "next"
import { use } from "react"

import { TooltipProvider } from "@/components/ui/tooltip"

import { UsersPanel } from "@/components/salas/users/users-panel"

export const metadata: Metadata = {
  title: "Usuários e papéis",
}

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

import type { Metadata } from "next"
import { Suspense } from "react"

import { TooltipProvider } from "@/components/ui/tooltip"

import { UsersPanel } from "@/components/users/users-panel"

export const metadata: Metadata = {
  title: "Usuários e papéis",
}

export default function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ aba?: string }>
}) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <TooltipProvider>
        {/*
         * O searchParams só chega na requisição. Até lá, o painel na aba padrão
         * segura o lugar, igual à tela aberta sem ?aba, para não piscar.
         */}
        <Suspense fallback={<UsersPanel />}>
          {searchParams.then(({ aba }) => (
            <UsersPanel abaInicial={aba} />
          ))}
        </Suspense>
      </TooltipProvider>
    </div>
  )
}

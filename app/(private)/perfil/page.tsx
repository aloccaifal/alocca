import type { Metadata } from "next"
import { Suspense } from "react"

import { Skeleton } from "@/components/ui/skeleton"
import { usuarioAtual } from "@/lib/session"

import { TrocarSenhaForm } from "./change-password-form"

export const metadata: Metadata = {
  title: "Perfil",
}

export default function ProfilePage() {
  return (
    <div className="flex flex-1 flex-col gap-6 p-7">
      <h1 className="text-[34px] leading-tight font-semibold">Perfil</h1>

      <section aria-labelledby="conta" className="flex flex-col gap-3">
        <h2 id="conta" className="text-base font-semibold">
          Conta
        </h2>
        {/* Os dados da conta leem a sessão: chegam depois do resto da página. */}
        <Suspense fallback={<Skeleton className="h-16 w-72" />}>
          <DadosDaConta />
        </Suspense>
      </section>

      <section aria-labelledby="senha" className="flex flex-col gap-3">
        <h2 id="senha" className="text-base font-semibold">
          Trocar senha
        </h2>
        <TrocarSenhaForm />
      </section>
    </div>
  )
}

async function DadosDaConta() {
  const usuario = await usuarioAtual()
  return (
    <dl className="grid max-w-md grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
      <dt className="text-muted-foreground">Nome</dt>
      <dd>{usuario.nome}</dd>
      <dt className="text-muted-foreground">Login</dt>
      <dd>{usuario.login}</dd>
      <dt className="text-muted-foreground">Papéis</dt>
      <dd>{usuario.papeis.length > 0 ? usuario.papeis.join(", ") : "Nenhum papel"}</dd>
    </dl>
  )
}

import type { Metadata } from "next"
import { Suspense } from "react"

import { Greeting } from "@/components/home/greeting"
import { Home } from "@/components/home/home"
import { Skeleton } from "@/components/ui/skeleton"
import { usuarioAtual } from "@/lib/session"

export const metadata: Metadata = {
  title: "Início",
}

export default function HomePage() {
  return (
    <Home
      saudacao={
        // A saudação lê a sessão: chega depois do resto da página.
        <Suspense fallback={<Skeleton className="h-[30px] w-56" />}>
          <SaudacaoDoUsuario />
        </Suspense>
      }
    />
  )
}

async function SaudacaoDoUsuario() {
  const usuario = await usuarioAtual()
  return <Greeting nome={usuario.nome} />
}

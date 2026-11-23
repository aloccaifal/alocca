import type { Metadata } from "next"
import { Suspense } from "react"

import { Greeting } from "@/components/home/greeting"
import { Home } from "@/components/home/home"
import { Skeleton } from "@/components/ui/skeleton"
import { usuarioAtual } from "@/lib/session"
import { lerPendenciasDaTela } from "@/lib/pendencias/dados"

export const metadata: Metadata = {
  title: "Início",
}

const saudacao = (
  // A saudação lê a sessão: chega depois do resto da página.
  <Suspense fallback={<Skeleton className="h-[30px] w-56" />}>
    <SaudacaoDoUsuario />
  </Suspense>
)

export default function HomePage() {
  return (
    // As pendências vêm do banco, por requisição: a home abre sem elas e elas chegam depois.
    <Suspense fallback={<Home saudacao={saudacao} />}>
      <HomeComPendencias />
    </Suspense>
  )
}

async function HomeComPendencias() {
  return <Home saudacao={saudacao} pendencias={await lerPendenciasDaTela()} />
}

async function SaudacaoDoUsuario() {
  const usuario = await usuarioAtual()
  return <Greeting nome={usuario.nome} />
}

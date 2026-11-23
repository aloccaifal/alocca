import type { mapa } from "@aloca/contracts"
import type { Metadata } from "next"
import { unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import { VersoesTela } from "@/components/room-map/versions-screen"
import { lerVersoesDoMapa } from "@/lib/mapa/dados"
import { paraResultado } from "@/lib/server/resultado"

export const metadata: Metadata = {
  title: "Versões",
}

export default function VersoesMapaPage() {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <div className="flex flex-col">
        <h1 className="text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
          Versões do mapa de salas
        </h1>
        <p className="max-w-[620px] pt-1 text-sm text-muted-foreground">
          Cada divulgação fica registrada com o que mudou em relação à anterior.
        </p>
      </div>

      {/* O banco só responde na requisição. */}
      <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando as versões…</p>}>
        <Versoes />
      </Suspense>
    </div>
  )
}

async function Versoes() {
  let versoes: mapa.VersaoDoMapa[]
  try {
    versoes = await lerVersoesDoMapa()
  } catch (erro) {
    // Sem sessão a leitura redireciona ao login lançando; isso não é falha de leitura.
    unstable_rethrow(erro)
    return <VersoesTela versoes={[]} erroDeLeitura={paraResultado(erro).motivo} />
  }
  return <VersoesTela versoes={versoes} />
}

import type { Metadata } from "next"
import { Suspense } from "react"

import { InfoNote } from "@/components/shared/info-note"
import { RegistryPanel } from "@/components/registry/registry-panel"
import { explicacoesCadastro } from "@/components/registry/registry-data"

export const metadata: Metadata = {
  title: "Cadastros",
}

export default function RegistryPage({
  searchParams,
}: {
  searchParams: Promise<{ aba?: string }>
}) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col">
          <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
            Cadastros
            <InfoNote assunto="cadastros" texto={explicacoesCadastro.salas} />
          </h1>
          <p className="max-w-[640px] pt-1 text-sm text-muted-foreground">
            Dados de base do campus usados na alocação e nas reservas.
          </p>
        </div>
      </div>

      {/*
       * O searchParams só chega na requisição. Até lá, o painel na aba padrão
       * segura o lugar, igual à tela aberta sem ?aba, para não piscar.
       */}
      <Suspense fallback={<RegistryPanel />}>
        {searchParams.then(({ aba }) => (
          <RegistryPanel abaInicial={aba} />
        ))}
      </Suspense>
    </div>
  )
}

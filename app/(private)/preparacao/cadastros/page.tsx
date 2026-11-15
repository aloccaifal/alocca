import type { Metadata } from "next"
import { use } from "react"

import { InfoNote } from "@/components/salas/info-note"
import { RegistryPanel } from "@/components/salas/registry/registry-panel"
import { explicacoesCadastro } from "@/components/salas/registry/registry-data"

export const metadata: Metadata = {
  title: "Cadastros",
}

/**
 * Tela Cadastros (protótipo `TELAS.salas` e irmãs, grupo Preparação): salas,
 * blocos, cursos, faixas de horário, disciplinas fora da sala e catálogo da
 * vistoria, com importação por planilha em cada aba que tem lista grande.
 */
export default function RegistryPage({
  searchParams,
}: {
  searchParams: Promise<{ aba?: string }>
}) {
  const { aba } = use(searchParams)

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

      <RegistryPanel abaInicial={aba} />
    </div>
  )
}

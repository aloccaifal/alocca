import type { ReactNode } from "react"

import { InfoNote } from "@/components/salas/info-note"

/**
 * Cabeçalho de card: o título do que o card mostra, o que ele é em uma frase e,
 * à direita, o que a pessoa pode fazer ali. Todo card do sistema abre assim,
 * então o espaçamento é um só. `info` põe o (i) ao lado do título, para o card
 * cujo título é um termo que nem todo mundo define igual.
 */
export function SectionTitle({
  titulo,
  descricao,
  acao,
  extra,
  info,
}: {
  titulo: string
  descricao?: string
  acao?: ReactNode
  extra?: ReactNode
  info?: { assunto: string; texto: string }
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b px-6 py-4">
      <div className="min-w-0 flex-1">
        <h2 className="flex items-center gap-2 text-base leading-[1.2] font-semibold text-foreground">
          {titulo}
          {info ? <InfoNote assunto={info.assunto} texto={info.texto} /> : null}
        </h2>
        {descricao ? (
          <p className="mt-0.5 text-sm text-muted-foreground">{descricao}</p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {extra}
        {acao}
      </div>
    </div>
  )
}

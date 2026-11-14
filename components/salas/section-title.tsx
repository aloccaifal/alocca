import type { ReactNode } from "react"

/**
 * Cabeçalho de card: o título do que o card mostra, o que ele é em uma frase e,
 * à direita, o que a pessoa pode fazer ali. Toda tela do sistema abre os cards
 * assim, então o espaçamento é um só.
 */
export function SectionTitle({
  titulo,
  descricao,
  acao,
  extra,
}: {
  titulo: string
  descricao?: string
  acao?: ReactNode
  extra?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
      <div>
        <h2 className="text-[17px] font-semibold text-foreground">{titulo}</h2>
        {descricao ? (
          <p className="mt-0.5 text-[13px] text-muted-foreground">{descricao}</p>
        ) : null}
      </div>
      <div className="flex items-center gap-3">
        {extra}
        {acao}
      </div>
    </div>
  )
}

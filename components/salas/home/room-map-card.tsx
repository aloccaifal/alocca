import { TriangleAlert } from "lucide-react"

import { mapa } from "@/components/salas/home-data"

import { pluralMudancas } from "./logic"

/**
 * Estado do mapa: versão divulgada, o que ainda não foi divulgado e o diff da
 * última versão. "Versões" ficaria aqui, mas não há rota de histórico — saiu
 * da tela em vez de virar botão morto.
 */
export function RoomMapCard() {
  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-1 px-6 pt-4 pb-5">
        <h2 className="text-base leading-5 font-semibold text-foreground">
          Mapa de salas
        </h2>
        <p className="text-sm text-muted-foreground">
          Versão {mapa.versao} divulgada em {mapa.divulgadaEm} por{" "}
          {mapa.divulgadaPor}
        </p>
      </div>

      <div className="flex flex-col gap-4 border-t border-border px-6 py-5">
        {mapa.mudancasNaoDivulgadas > 0 ? (
          <div className="flex items-start gap-2.5 rounded-[10px] bg-warning-bg px-3 py-2.5 text-warning-foreground">
            <TriangleAlert className="mt-0.5 size-[18px] shrink-0" aria-hidden />
            <span className="flex flex-col">
              <span className="text-sm font-bold">
                {pluralMudancas(mapa.mudancasNaoDivulgadas)} ainda não
                divulgadas
              </span>
              <span className="text-sm">{mapa.nota}</span>
            </span>
          </div>
        ) : null}

        <div>
          <h3 className="text-xs leading-[18px] font-bold tracking-[0.96px] text-muted-foreground uppercase">
            O que mudou na versão {mapa.versao}
          </h3>
          <ul className="mt-1">
            {mapa.mudancas.map((m) => (
              <li
                key={`${m.sala}-${m.periodo}`}
                className="flex items-baseline justify-between gap-3 border-b border-border py-2 last:border-b-0"
              >
                <span className="font-mono text-sm text-muted-foreground">
                  {m.sala}
                  <span className="mx-1.5">·</span>
                  {m.periodo}
                </span>
                <span className="shrink-0 text-sm whitespace-nowrap">
                  <del className="text-muted-foreground">{m.de}</del>
                  <span className="mx-1.5 text-muted-foreground">→</span>
                  <span className="font-bold text-foreground">{m.para}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}

import Link from "next/link"
import { TriangleAlert } from "lucide-react"

import { hrefs, MUDANCAS_NO_CARD, type PainelDaInicio } from "@/components/home/home-data"

import { conteudoDaMudanca, pluralMudancas, quandoFoiDivulgado } from "./logic"

const TituloMiudo =
  "text-xs leading-[18px] font-bold tracking-[0.96px] text-muted-foreground uppercase"

/** O mapa do semestre em relação à última versão divulgada; `mapa` nulo é o que não deu para ler. */
export function RoomMapCard({ mapa }: { mapa: PainelDaInicio["mapa"] }) {
  const mudancas = mapa?.mudancas ?? null
  const versao = mapa?.ultimaVersao?.numero

  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-1 px-6 pt-4 pb-5">
        <h2 className="text-base leading-5 font-semibold text-foreground">
          Mapa de salas
        </h2>
        <p className="text-sm text-muted-foreground">
          {mapa ? quandoFoiDivulgado(mapa) : "Não deu para ler o mapa."}
        </p>
      </div>

      {mudancas?.length ? (
        <div className="flex flex-col gap-4 border-t border-border px-6 py-5">
          <div className="flex items-start gap-2.5 rounded-[10px] bg-warning-bg px-3 py-2.5 text-warning-foreground">
            <TriangleAlert className="mt-0.5 size-[18px] shrink-0" aria-hidden />
            <span className="flex flex-col">
              <span className="text-sm font-bold">
                {pluralMudancas(mudancas.length)} ainda não divulgadas
              </span>
              <span className="text-sm">
                Quem recebeu a versão {versao} ainda não vê essas mudanças.
              </span>
            </span>
          </div>

          <div>
            <h3 className={TituloMiudo}>O que mudou desde a versão {versao}</h3>
            <ul className="mt-1">
              {mudancas.slice(0, MUDANCAS_NO_CARD).map((m) => (
                <li
                  key={`${m.sala}-${m.turno}`}
                  className="flex items-baseline justify-between gap-3 border-b border-border py-2 last:border-b-0"
                >
                  <span className="font-mono text-sm text-muted-foreground">
                    {m.sala}
                    <span className="mx-1.5">·</span>
                    {m.turno.toLowerCase()}
                  </span>
                  <span className="shrink-0 text-sm whitespace-nowrap">
                    <del className="text-muted-foreground">{conteudoDaMudanca(m.antes)}</del>
                    <span className="mx-1.5 text-muted-foreground">→</span>
                    <span className="font-bold text-foreground">{conteudoDaMudanca(m.depois)}</span>
                  </span>
                </li>
              ))}
            </ul>
            {mudancas.length > MUDANCAS_NO_CARD ? (
              <Link href={hrefs.verMapa} className="mt-2 inline-block text-sm font-semibold text-primary hover:underline">
                Ver as outras {mudancas.length - MUDANCAS_NO_CARD} no Mapa de salas
              </Link>
            ) : null}
          </div>
        </div>
      ) : mapa?.ultimaVersao && mudancas ? (
        <p className="border-t border-border px-6 py-5 text-sm text-muted-foreground">
          O mapa está igual à versão {versao}.
        </p>
      ) : null}
    </div>
  )
}

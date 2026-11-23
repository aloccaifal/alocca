"use client"

import Link from "next/link"
import { ChevronRight } from "lucide-react"

import { Button } from "@/components/ui/button"
import { rotuloDoTipo } from "@/components/backlog/backlog-data"
import type { Pendencia } from "@/components/backlog/backlog-data"
import type { TurmaDoVinculo } from "@/components/backlog/server-adapter"
import { usePendencias } from "@/components/backlog/store"
import { hrefs } from "@/components/home/home-data"

const NA_INICIAL = 5

export function BacklogList({
  pendencias: doServidor,
  turmas,
}: {
  pendencias: Pendencia[]
  turmas: TurmaDoVinculo[]
}) {
  const todas = usePendencias(doServidor, turmas)
  const pendencias = todas.slice(0, NA_INICIAL).map((p) => ({
    id: p.id,
    turma: p.turma,
    motivo: rotuloDoTipo(p.tipo).toLowerCase(),
    detalhe: p.detalhe,
    href: p.href ?? hrefs.verPendencias,
  }))
  const pendenciasOmitidas = todas.length - pendencias.length
  return (
    <>
      <ul className="flex flex-col">
        {pendencias.map((p) => (
          <li
            key={p.id}
            className="flex items-center justify-between gap-3 border-b border-border px-5 py-2.5 last:border-b-0"
          >
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm leading-5">
                <span className="font-bold text-foreground">{p.turma}</span>
                <span className="text-muted-foreground"> · {p.motivo}</span>
              </span>
              <span className="truncate text-[11.5px] leading-[18px] text-muted-foreground">
                {p.detalhe}
              </span>
            </span>

            <Button asChild variant="outline" size="sm" className="shrink-0">
              <Link href={p.href}>Resolver</Link>
            </Button>
          </li>
        ))}
      </ul>

      {pendenciasOmitidas > 0 ? (
        <Link
          href={hrefs.verPendencias}
          className="flex items-center gap-1.5 border-t border-border px-5 py-3 text-sm text-primary hover:underline"
        >
          Ver as outras {pendenciasOmitidas} pendências, com filtros por motivo,
          curso e turno
          <ChevronRight className="size-3.5" aria-hidden />
        </Link>
      ) : null}
    </>
  )
}

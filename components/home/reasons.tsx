"use client"

import Link from "next/link"
import { cn } from "cn"

import { hrefDasPendenciasDoTipo, tipos } from "@/components/backlog/backlog-data"
import type { Pendencia } from "@/components/backlog/backlog-data"
import type { TurmaDoVinculo } from "@/components/backlog/server-adapter"

import { tomBorda, tomNumero } from "./tone"

export function Reasons({
  pendencias: doServidor,
}: {
  pendencias: Pendencia[]
  turmas: TurmaDoVinculo[]
}) {
  const pendencias = doServidor
  const motivos = tipos.map((tipo) => ({
    href: hrefDasPendenciasDoTipo(tipo.id),
    rotulo: tipo.rotulo,
    quantidade: pendencias.filter((p) => p.tipo === tipo.id).length,
    tom: tipo.tom,
  }))
  return (
    <ul className="flex flex-wrap gap-1.5">
      {motivos.map((motivo) => (
        <li key={motivo.rotulo} className="flex w-[97px] shrink-0">
          {/* Cada número leva às pendências daquele tipo (RF059). */}
          <Link
            href={motivo.href}
            aria-label={`${motivo.quantidade} ${motivo.rotulo}`}
            className={cn(
              "flex w-full flex-col gap-1.5 rounded-[10px] border border-l-4 bg-card px-2.5 py-2 transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              tomBorda[motivo.tom],
            )}
          >
            <span
              className={cn(
                "text-[22px] leading-[22px] font-bold",
                tomNumero[motivo.tom],
              )}
            >
              {motivo.quantidade}
            </span>
            <span className="text-[12.5px] leading-4 font-semibold break-words text-foreground">
              {motivo.rotulo}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

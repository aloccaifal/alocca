"use client"

import { cn } from "cn"

import { tipos } from "@/components/backlog/backlog-data"
import type { Pendencia } from "@/components/backlog/backlog-data"
import type { TurmaDoVinculo } from "@/components/backlog/server-adapter"
import { usePendencias } from "@/components/backlog/store"

import { tomBorda, tomNumero } from "./tone"

export function Reasons({
  pendencias: doServidor,
  turmas,
}: {
  pendencias: Pendencia[]
  turmas: TurmaDoVinculo[]
}) {
  const pendencias = usePendencias(doServidor, turmas)
  const motivos = tipos.map((tipo) => ({
    rotulo: tipo.rotulo,
    quantidade: pendencias.filter((p) => p.tipo === tipo.id).length,
    tom: tipo.tom,
  }))
  return (
    <ul className="flex flex-wrap gap-1.5">
      {motivos.map((motivo) => (
        <li
          key={motivo.rotulo}
          className={cn(
            "flex w-[97px] shrink-0 flex-col gap-1.5 rounded-[10px] border border-l-4 bg-card px-2.5 py-2",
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
        </li>
      ))}
    </ul>
  )
}

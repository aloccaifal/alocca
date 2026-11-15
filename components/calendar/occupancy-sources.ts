"use client"

import { useReservas } from "../bookings/booking-store"
import { useSalasDadas } from "../fits/fits-store"
import { useBlocos, useCatalogo, useSalas } from "../registry/registry-store"
import { useDestinacoes, useUsosFixos } from "../uses/uses-store"
import { useExcecoes, useRemanejamentos, useTrocas } from "./eventuality-store"

export function useOcupacaoViva(): string {
  const usos = useUsosFixos()
  const destinacoes = useDestinacoes()
  const salasDadas = useSalasDadas()
  const excecoes = useExcecoes()
  const trocas = useTrocas()
  const remanejamentos = useRemanejamentos()
  const reservas = useReservas()
  const salas = useSalas()
  const blocos = useBlocos()
  const catalogo = useCatalogo()

  return [
    usos.map((u) => `${u.sala}/${u.turno}`).join(","),
    destinacoes.map((d) => `${d.sala}/${d.turno}`).join(","),
    Object.entries(salasDadas)
      .map(([aula, sala]) => `${aula}=${sala}`)
      .join(","),
    excecoes.map((e) => e.id).join(","),
    trocas.map((t) => `${t.id}${t.desfeita ? "!" : ""}`).join(","),
    remanejamentos.map((r) => `${r.id}${r.desfeita ? "!" : ""}`).join(","),
    reservas.map((r) => `${r.id}${r.situacao}`).join(","),

    salas.map((s) => `${s.codigo}:${s.situacao}:${s.cadeiras ?? "?"}`).join(","),
    Object.keys(blocos).join(","),
    catalogo.map((i) => `${i.nome}${i.ativo ? "" : "!"}`).join(","),
  ].join("|")
}

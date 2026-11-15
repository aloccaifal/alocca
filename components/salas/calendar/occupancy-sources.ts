"use client"

import { useReservas } from "../bookings/booking-store"
import { useSalasDadas } from "../fits/fits-store"
import { useBlocos, useCatalogo, useSalas } from "../registry/registry-store"
import { useDestinacoes, useUsosFixos } from "../uses/uses-store"
import { useExcecoes, useRemanejamentos, useTrocas } from "./eventuality-store"

/**
 * A ocupação de uma sala é calculada na hora a partir de seis lojas: turmas,
 * usos fixos e destinações, encaixes dados, eventualidades da agenda, reservas e
 * o cadastro de salas. Quem desenha a grade assina aqui — é o que faz a tela
 * recalcular quando alguém escreve em qualquer uma delas, em vez de mostrar a
 * grade de quando a página abriu.
 *
 * Devolve a assinatura do que está nas lojas. Quem guarda resultado em `useMemo`
 * põe a assinatura nas dependências: sem ela, o React re-renderiza mas o memo
 * continua com o cálculo de antes da escrita.
 */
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
    /* Desativar sala, medir capacidade ou tirar item do formulário também muda ocupação. */
    salas.map((s) => `${s.codigo}:${s.situacao}:${s.cadeiras ?? "?"}`).join(","),
    Object.keys(blocos).join(","),
    catalogo.map((i) => `${i.nome}${i.ativo ? "" : "!"}`).join(","),
  ].join("|")
}

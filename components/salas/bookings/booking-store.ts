"use client"

import { useSyncExternalStore } from "react"

import { rotuloData } from "../calendar/calendar-logic"
import { reservas as reservasFixture, type Reserva } from "../calendar/occupancy-data"

type Estado = {
  reservas: Reserva[]
  aviso: string | null
}

const inicial: Estado = { reservas: reservasFixture, aviso: null }

let estado: Estado = inicial
const inscritos = new Set<() => void>()

function publicar(proximo: Estado) {
  estado = proximo
  inscritos.forEach((avisa) => avisa())
}

function assinar(avisa: () => void) {
  inscritos.add(avisa)
  return () => void inscritos.delete(avisa)
}

export function useReservas(): Reserva[] {
  return useSyncExternalStore(assinar, () => estado, () => inicial).reservas
}

export function useAvisoReserva(): string | null {
  return useSyncExternalStore(assinar, () => estado, () => inicial).aviso
}

/** O que a reserva é fora do React — a ocupação de uma sala lê daqui. */
export function reservasAtuais(): Reserva[] {
  return estado.reservas
}

export function avisoReservaAtual(): string | null {
  return estado.aviso
}

function proximoNumero(): number {
  const numeros = estado.reservas
    .map((r) => Number(r.id.replace(/\D/g, "")))
    .filter((n) => !Number.isNaN(n))
  return Math.max(0, ...numeros) + 1
}

/**
 * Cria uma reserva por data pedida. Uma série não é um registro único: são
 * reservas avulsas que compartilham o rótulo da série, porque cada dia tem de
 * poder ser cancelado sozinho.
 */
export function criarReservas(propostas: Omit<Reserva, "id">[]): Reserva[] {
  /*
   * O número começa uma vez só e sobe por proposta: a loja ainda não foi
   * publicada, então recalcular por proposta daria o mesmo id a todas — e
   * cancelar ou alterar uma pegaria a série inteira.
   */
  let numero = proximoNumero()
  const criadas = propostas.map((proposta) => ({ ...proposta, id: `r${numero++}` }))
  publicar({
    ...estado,
    reservas: [...estado.reservas, ...criadas],
    aviso:
      criadas.length === 1
        ? `Reserva registrada na ${criadas[0].sala} em ${rotuloData(criadas[0].data)}.`
        : `${criadas.length} reservas registradas na ${criadas[0].sala}.`,
  })
  return criadas
}

export function alterarReserva(id: string, muda: Partial<Reserva>): void {
  publicar({
    ...estado,
    reservas: estado.reservas.map((r) => (r.id === id ? { ...r, ...muda } : r)),
    aviso: `Reserva da ${estado.reservas.find((r) => r.id === id)?.sala ?? ""} alterada.`,
  })
}

export function cancelarReserva(id: string, motivo: string): void {
  publicar({
    ...estado,
    reservas: estado.reservas.map((r) =>
      r.id === id ? { ...r, situacao: "Cancelada", motivo } : r,
    ),
    aviso: "Reserva cancelada. A sala volta a estar livre nessas faixas.",
  })
}

export function resetarReservas(): void {
  publicar(inicial)
}

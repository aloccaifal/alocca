"use client"

import { useSyncExternalStore } from "react"

import { primeiroNome, saudacaoPorHora } from "./logic"

/**
 * O relógio local é um sistema externo, então é lido com useSyncExternalStore:
 * - `new Date()` fica fora do render, que é onde o Next 16 recusa valores
 *   instáveis ("unstable value" no prerender de Client Component);
 * - getServerSnapshot devolve -1 porque o servidor não conhece o fuso de quem
 *   abre — o primeiro render mostra só o nome, e a saudação entra na hidratação,
 *   sem mismatch.
 * Reavaliar a cada minuto também faz a saudação trocar sozinha no virar da hora.
 */
const UM_MINUTO = 60_000

function inscrever(notificar: () => void) {
  const id = setInterval(notificar, UM_MINUTO)
  return () => clearInterval(id)
}

function horaLocal() {
  return new Date().getHours()
}

function horaNoServidor() {
  return -1
}

export function Saudacao({ nome }: { nome: string }) {
  const hora = useSyncExternalStore(inscrever, horaLocal, horaNoServidor)
  const primeiro = primeiroNome(nome)

  return (
    <h1 className="text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
      {hora < 0 ? primeiro : `${saudacaoPorHora(hora)}, ${primeiro}`}
    </h1>
  )
}

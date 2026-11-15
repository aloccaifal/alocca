"use client"

import { useSyncExternalStore } from "react"

import { primeiroNome, saudacaoPorHora } from "./logic"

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

export function Greeting({ nome }: { nome: string }) {
  const hora = useSyncExternalStore(inscrever, horaLocal, horaNoServidor)
  const primeiro = primeiroNome(nome)

  return (
    <h1 className="text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
      {hora < 0 ? primeiro : `${saudacaoPorHora(hora)}, ${primeiro}`}
    </h1>
  )
}

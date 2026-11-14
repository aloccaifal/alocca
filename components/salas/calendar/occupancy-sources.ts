"use client"

import { useSalasDadas } from "../fits/fits-store"
import { useDestinacoes, useUsosFixos } from "../uses/uses-store"
import { useExcecoes, useRemanejamentos, useTrocas } from "./eventuality-store"

/**
 * A ocupação de uma sala é calculada na hora a partir de quatro lojas: turmas,
 * usos fixos e destinações, encaixes dados e eventualidades da agenda. Quem
 * desenha a grade assina aqui — é o que faz a tela recalcular quando alguém
 * escreve em qualquer uma delas, em vez de mostrar a grade de quando a página
 * abriu.
 */
export function useOcupacaoViva(): void {
  useUsosFixos()
  useDestinacoes()
  useSalasDadas()
  useExcecoes()
  useTrocas()
  useRemanejamentos()
}

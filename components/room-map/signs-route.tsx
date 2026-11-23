"use client"

import { useTurmas } from "../classes/store"
import { useSalasDadas } from "../fits/fits-store"
import { semestre } from "../layout/header-data"
import { useSalas } from "../registry/registry-store"
import { dataEmDia } from "./map-view"
import { PlacasTela } from "./signs-screen"

/** A versão vem do banco (a página a lê); salas, turmas e encaixes ainda são da memória. */
export function PlacasRota({ versao }: { versao: number | null }) {
  const salas = useSalas()
  const turmas = useTurmas()
  const encaixes = useSalasDadas()

  return (
    <PlacasTela
      salas={salas}
      turmas={turmas}
      encaixes={encaixes}
      semestre={semestre.atual}
      versao={versao}
      data={dataEmDia(new Date().toISOString().slice(0, 10))}
    />
  )
}

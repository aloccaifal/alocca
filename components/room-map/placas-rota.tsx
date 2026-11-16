"use client"

import { dataEmDia, useVersaoDivulgada } from "../allocation/versoes-store"
import { useTurmas } from "../classes/store"
import { useSalasDadas } from "../fits/fits-store"
import { semestre } from "../layout/header-data"
import { useSalas } from "../registry/registry-store"
import { PlacasTela } from "./placas-tela"

export function PlacasRota() {
  const salas = useSalas()
  const turmas = useTurmas()
  const encaixes = useSalasDadas()
  const versao = useVersaoDivulgada()

  return (
    <PlacasTela
      salas={salas}
      turmas={turmas}
      encaixes={encaixes}
      semestre={semestre.atual}
      anoLetivo={semestre.anoLetivoTecnico}
      versao={versao}
      data={dataEmDia(new Date().toISOString().slice(0, 10))}
    />
  )
}

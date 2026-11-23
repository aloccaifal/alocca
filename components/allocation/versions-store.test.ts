import { beforeEach, describe, expect, it } from "vitest"

import { definirSala, resetarTurmas } from "../classes/store"
import { aulasSemSala } from "../fits/fits-data"
import { encaixarAula, resetarEncaixes, soltarAula } from "../fits/fits-store"

import {
  avisoVersaoAtual,
  marcarVersaoDivulgada,
  mudancasPendentes,
  registrarMudancaMapa,
  responsavelAtual,
  resetarVersoesMapa,
  versaoDivulgadaAtual,
  versoesMapaAtuais,
} from "./versions-store"

describe("versões do mapa", () => {
  beforeEach(resetarVersoesMapa)

  it("starts on the published version with the changes still waiting", () => {
    expect(versaoDivulgadaAtual()).toBe(3)
    expect(mudancasPendentes()).toHaveLength(4)
    expect(versoesMapaAtuais()).toHaveLength(3)
  })

  it("counts a change the map has not published yet", () => {
    registrarMudancaMapa({
      onde: "913C · Manhã",
      antes: "sem turma",
      depois: "BPRI-1-05",
    })
    expect(mudancasPendentes()).toHaveLength(5)
  })

  it("publishes the next version carrying the changes and who marked it", () => {
    const nova = marcarVersaoDivulgada("enviada à D.E por e-mail")
    expect(nova).toBe(4)
    expect(versaoDivulgadaAtual()).toBe(4)
    expect(mudancasPendentes()).toHaveLength(0)

    const [ultima] = versoesMapaAtuais()
    expect(ultima.versao).toBe(4)
    expect(ultima.por).toBe(responsavelAtual())
    expect(ultima.observacao).toBe("enviada à D.E por e-mail")
    expect(ultima.mudancas).toHaveLength(4)
    expect(ultima.data).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(avisoVersaoAtual()).toBe("Versão 4 registrada como divulgada.")
  })

  it("keeps the versions already published readable", () => {
    marcarVersaoDivulgada()
    expect(versoesMapaAtuais()[1].versao).toBe(3)
    expect(versoesMapaAtuais()[2].versao).toBe(2)
  })

  it("publishes a version with nothing in it when nothing changed", () => {
    marcarVersaoDivulgada()
    expect(marcarVersaoDivulgada()).toBe(5)
    expect(versoesMapaAtuais()[0].mudancas).toHaveLength(0)
  })

  it("leaves the observation out when the field stays empty", () => {
    marcarVersaoDivulgada("   ")
    expect(versoesMapaAtuais()[0].observacao).toBeUndefined()
  })
})

describe("o que conta como mudança ainda não divulgada", () => {
  beforeEach(() => {
    resetarVersoesMapa()
    resetarTurmas()
    resetarEncaixes()
  })

  it("counts the reference room a class gets", () => {
    const antes = mudancasPendentes().length
    definirSala("912c-manha", "BPRI-1-05", "02/03/2026")
    expect(mudancasPendentes()).toHaveLength(antes + 1)
    expect(mudancasPendentes().at(-1)).toEqual({
      onde: "912C · Manhã",
      antes: "BPRI-1-24",
      depois: "BPRI-1-05",
    })
  })

  it("counts an extra class hour that gets a room", () => {
    const antes = mudancasPendentes().length
    encaixarAula(aulasSemSala[0], "BPRI-2-05")
    expect(mudancasPendentes()).toHaveLength(antes + 1)
  })

  it("counts taking the room back off an extra class hour", () => {
    encaixarAula(aulasSemSala[0], "BPRI-2-05")
    const antes = mudancasPendentes().length
    soltarAula(aulasSemSala[0])
    expect(mudancasPendentes()).toHaveLength(antes + 1)
    expect(mudancasPendentes().at(-1)?.depois).toBe("sem sala")
  })
})

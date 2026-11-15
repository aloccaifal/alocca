import { beforeEach, describe, expect, it } from "vitest"

import {
  avisoEncaixeAtual,
  encaixarAula,
  resetarEncaixes,
  salasDadasAtuais,
  soltarAula,
} from "./fits-store"
import { aulasSemSala } from "./fits-data"

const aula = (id: string) => {
  const encontrada = aulasSemSala.find((a) => a.id === id)
  if (!encontrada) throw new Error(`aula ${id} não existe no fixture`)
  return encontrada
}

describe("fits store", () => {
  beforeEach(resetarEncaixes)

  it("starts with no class given a room", () => {
    expect(salasDadasAtuais()).toEqual({})
    expect(avisoEncaixeAtual()).toBeNull()
  })

  it("records the room given to a class and says what happened", () => {
    encaixarAula(aula("aula-912c-fisica"), "BPRI-1-11")
    expect(salasDadasAtuais()).toEqual({ "aula-912c-fisica": "BPRI-1-11" })
    expect(avisoEncaixeAtual()).toBe("Física encaixada na BPRI-1-11.")
  })

  it("keeps the room of each class apart", () => {
    encaixarAula(aula("aula-912c-fisica"), "BPRI-1-11")
    encaixarAula(aula("aula-211c-desenho"), "BPRI-1-17")
    expect(salasDadasAtuais()).toEqual({
      "aula-912c-fisica": "BPRI-1-11",
      "aula-211c-desenho": "BPRI-1-17",
    })
  })

  it("takes the room back and tells the class went to the pendências", () => {
    encaixarAula(aula("aula-912c-fisica"), "BPRI-1-11")
    soltarAula(aula("aula-912c-fisica"))
    expect(salasDadasAtuais()).toEqual({})
    expect(avisoEncaixeAtual()).toBe(
      "Encaixe removido. A aula voltou para as pendências.",
    )
  })
})

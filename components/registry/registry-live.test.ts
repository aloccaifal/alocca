import { beforeEach, describe, expect, it } from "vitest"

import { cadeirasDaTurma, turmas } from "../classes/classes-data"

import { registrarVistoriaSala, resetarCadastro } from "./registry-store"

beforeEach(resetarCadastro)

/**
 * O cadastro não é uma ilha: o que se escreve aqui é o que as telas de Alocação
 * passam a responder. É isto que a promessa "as outras telas seguem"
 * quer dizer, e é isto que estes testes garantem.
 */
describe("o cadastro alimenta as outras telas", () => {
  it("a vistoria concluída é a capacidade que a turma passa a ver", () => {
    const turma = turmas.find((t) => t.sala === "BPRI-1-04")!
    expect(cadeirasDaTurma(turma)).toBe(40)
    registrarVistoriaSala("BPRI-1-04", {
      cadeirasTotal: 38,
      cadeirasProblema: 2,
      observacoes: "duas cadeiras sem encosto",
      itens: { "Ar-condicionado": { total: 2, problema: 2, naoVerificado: 0, observacao: "" } },
    })
    expect(cadeirasDaTurma(turma)).toBe(36)
  })
})

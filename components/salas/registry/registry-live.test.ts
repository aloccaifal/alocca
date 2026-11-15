import { beforeEach, describe, expect, it } from "vitest"

import { cadeirasDaTurma, turmas } from "../classes/classes-data"
import { salasLivresEm } from "../calendar/occupancy-logic"
import { indicadoresDaSala } from "../usage/usage-logic"
import { salas } from "../allocation/rooms-data"

import { alternarSituacaoSala, registrarVistoriaSala, resetarCadastro } from "./registry-store"

beforeEach(resetarCadastro)

/**
 * O cadastro não é uma ilha: o que se escreve aqui é o que as telas de Salas e
 * de Alocação passam a responder. É isto que a promessa "as outras telas seguem"
 * quer dizer, e é isto que estes testes garantem.
 */
describe("o cadastro alimenta as outras telas", () => {
  it("sala desativada sai das salas livres procuradas depois", () => {
    const antes = salasLivresEm({
      data: "2026-04-15",
      turno: "Manhã",
      faixas: [1, 2],
      turmas,
      filtro: { cadeiras: null, bloco: "BPRI", tipo: "", itens: [] },
    })
    expect(antes.livres.map((s) => s.sala.codigo)).toContain("BPRI-1-11")

    alternarSituacaoSala("BPRI-1-11", turmas)

    const depois = salasLivresEm({
      data: "2026-04-15",
      turno: "Manhã",
      faixas: [1, 2],
      turmas,
      filtro: { cadeiras: null, bloco: "BPRI", tipo: "", itens: [] },
    })
    expect(depois.livres.map((s) => s.sala.codigo)).not.toContain("BPRI-1-11")
  })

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
    /* Uso e aproveitamento usa a mesma sala: sem a vistoria daria 40 cadeiras. */
    const ind = indicadoresDaSala(salas.find((s) => s.codigo === "BPRI-1-04")!, "2026-04-15", turmas)
    expect(ind.total).toBeGreaterThan(0)
  })
})

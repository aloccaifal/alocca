import type { disponibilidade } from "@aloca/contracts"
import { describe, expect, it } from "vitest"

import { linhasDaPlaca, nomeDoArquivoDaPlaca, nomeDoArquivoDasPlacas, nomeDoDia, rotuloDoIntervalo, turnosComUso, urlDasPlacas } from "./sign-logic"

const f = (id: number, ordem: number, inicio: string, fim: string, turnoId = 1, turno = "Manhã") => ({ id, ordem, turnoId, turno, inicio, fim })
const manha = { id: 1, nome: "Manhã", usoFixo: null, destinacao: null, faixas: [f(11, 1, "07:00", "07:50"), f(12, 2, "07:50", "08:40"), f(13, 3, "08:40", "09:30")] }
const tarde = { id: 2, nome: "Tarde", usoFixo: null, destinacao: null, faixas: [f(21, 1, "13:00", "13:50", 2, "Tarde")] }

const aula = (id: number, turma: string, disciplina: string): disponibilidade.UsoNaGrade => ({ tipo: "aula", aulaId: id, turma: { id: Number(turma.replace(/\D/g, "")), nome: turma }, disciplina, origem: "turma" as never })
const celula = (dia: number, faixaId: number, usos: disponibilidade.UsoNaGrade[] = []): disponibilidade.CelulaDaGrade => ({ dia, faixaId, usos, livrePor: [] })

const grade = (celulas: disponibilidade.CelulaDaGrade[], turnos = [manha, tarde]): disponibilidade.GradeDaSala =>
  ({ dias: [1, 2], turnos, celulas } as unknown as disponibilidade.GradeDaSala)

describe("linhasDaPlaca", () => {
  it("uma linha por faixa, com horário, e uma célula por dia", () => {
    const linhas = linhasDaPlaca(grade([]), manha)
    expect(linhas.map((l) => [l.ordem, l.inicio, l.fim])).toEqual([[1, "07:00", "07:50"], [2, "07:50", "08:40"], [3, "08:40", "09:30"]])
    expect(linhas.every((l) => l.celulas.length === 2 && l.celulas.every((c) => c?.tipo === "livre"))).toBe(true)
  })

  it("mostra a disciplina e a turma da aula", () => {
    const linhas = linhasDaPlaca(grade([celula(1, 11, [aula(1, "912C", "Física")])]), manha)
    expect(linhas[0].celulas[0]).toEqual({ tipo: "bloco", celula: { disciplina: "Física", sub: "912C", fixo: false, span: 1 } })
  })

  it("junta faixas seguidas da mesma aula numa célula só", () => {
    const linhas = linhasDaPlaca(grade([celula(1, 11, [aula(1, "912C", "Física")]), celula(1, 12, [aula(2, "912C", "Física")]), celula(1, 13, [aula(3, "912C", "Química")])]), manha)
    expect(linhas[0].celulas[0]).toMatchObject({ tipo: "bloco", celula: { span: 2 } })
    expect(linhas[1].celulas[0]).toBeNull()
    expect(linhas[2].celulas[0]).toMatchObject({ tipo: "bloco", celula: { disciplina: "Química", span: 1 } })
  })

  it("a mesma disciplina de outra turma, ou depois de uma faixa livre, não se junta", () => {
    const outraTurma = linhasDaPlaca(grade([celula(1, 11, [aula(1, "912C", "Física")]), celula(1, 12, [aula(2, "913C", "Física")])]), manha)
    expect(outraTurma[1].celulas[0]).not.toBeNull()
    const comBuraco = linhasDaPlaca(grade([celula(1, 11, [aula(1, "912C", "Física")]), celula(1, 13, [aula(3, "912C", "Física")])]), manha)
    expect(comBuraco[2].celulas[0]).toMatchObject({ tipo: "bloco", celula: { span: 1 } })
  })

  it("o uso fixo vem como uso do turno, e junta as faixas", () => {
    const fixo: disponibilidade.UsoNaGrade = { tipo: "uso_fixo", usoFixoId: 1, atividade: "Coral" }
    const linhas = linhasDaPlaca(grade([celula(1, 11, [fixo]), celula(1, 12, [fixo]), celula(1, 13, [fixo])]), manha)
    expect(linhas[0].celulas[0]).toEqual({ tipo: "bloco", celula: { disciplina: "Coral", sub: "Uso fixo do turno", fixo: true, span: 3 } })
  })

  it("RF068: a faixa livre diz se a turma da sala está em laboratório, em Educação Física ou com aula vaga", () => {
    const turma = { id: 921, nome: "921C" }
    const livre = (dia: number, faixaId: number, livrePor: disponibilidade.LiberacaoNaGrade[]): disponibilidade.CelulaDaGrade => ({ dia, faixaId, usos: [], livrePor })
    const lab: disponibilidade.LiberacaoNaGrade = { tipo: "turma_fora_da_sala", turma, disciplina: "Banco de Dados", motivo: "laboratorio", sala: "BPRI-2-10" }
    const ef: disponibilidade.LiberacaoNaGrade = { tipo: "turma_fora_da_sala", turma, disciplina: "Educação Física", motivo: "disciplina_fora_da_sala", sala: null }
    const linhas = linhasDaPlaca(grade([livre(1, 11, [lab]), livre(1, 12, [lab]), livre(2, 11, [ef]), livre(2, 12, [{ tipo: "aula_vaga", turma }])]), manha)
    expect(linhas[0].celulas[0]).toEqual({ tipo: "marca", celula: { disciplina: "Turma em laboratório", sub: "921C · Banco de Dados", fixo: false, span: 2 } })
    expect(linhas[1].celulas[0]).toBeNull()
    expect(linhas[0].celulas[1]).toEqual({ tipo: "marca", celula: { disciplina: "Educação Física", sub: "921C · fora da sala", fixo: false, span: 1 } })
    expect(linhas[1].celulas[1]).toEqual({ tipo: "marca", celula: { disciplina: "Aula vaga", sub: "921C", fixo: false, span: 1 } })
    expect(linhas[2].celulas[0]).toEqual({ tipo: "livre" })
  })
})

describe("o que a sala usa", () => {
  it("lista só os turnos em que há aula ou uso fixo", () => {
    expect(turnosComUso(grade([celula(2, 21, [aula(1, "912C", "Física")])])).map((t) => t.nome)).toEqual(["Tarde"])
    expect(turnosComUso(grade([])).length).toBe(0)
  })

})

describe("urlDasPlacas", () => {
  it("pede uma sala, um bloco ou todas, com ou sem as salas sem uso", () => {
    expect(urlDasPlacas({ salaId: 3 })).toBe("/api/documentos/placas?sala=3")
    expect(urlDasPlacas({ blocoId: 1, soComUso: true })).toBe("/api/documentos/placas?bloco=1&soComUso=1")
    expect(urlDasPlacas({})).toBe("/api/documentos/placas")
  })
})

describe("rotulos", () => {
  it("o intervalo entre turnos mostra o horário, e se calaria se saísse ao contrário", () => {
    const meio = { ...tarde, faixas: [f(21, 1, "13:00", "13:50", 2, "Tarde")] }
    expect(rotuloDoIntervalo({ ...manha, faixas: [f(13, 3, "11:20", "12:10")] }, meio)).toBe("Intervalo entre turnos · 12:10 às 13:00")
    expect(rotuloDoIntervalo({ ...manha, faixas: [f(13, 3, "13:20", "14:10")] }, meio)).toBe("Intervalo entre turnos")
  })

  it("nomeia os dias e os arquivos", () => {
    expect(nomeDoDia(1)).toBe("Segunda")
    expect(nomeDoDia(6)).toBe("Sábado")
    expect(nomeDoArquivoDaPlaca("BPRI-1-03", "2026.1")).toBe("placa_BPRI-1-03_2026.1.pdf")
    expect(nomeDoArquivoDasPlacas("2026.1")).toBe("placas_2026.1.pdf")
    expect(nomeDoArquivoDasPlacas("2026.1", "BPRI")).toBe("placas_2026.1_BPRI.pdf")
  })
})

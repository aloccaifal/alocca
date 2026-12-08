import type { alocacao, cadastros } from "@aloca/contracts"
import { describe, expect, it } from "vitest"

import {
  aulasDeSabadoDoBanco,
  aulasNaMesmaFaixaDoBanco,
  aulasNoContraturnoDoBanco,
  aulasSemSalaDoBanco,
  dadosDoBanco,
  disciplinasDoBanco,
  gradeDoBanco,
} from "./db-view"

const faixas: cadastros.FaixaDoTurno[] = [
  { id: 1, ordem: 1, inicio: "07:00", fim: "07:50" },
  { id: 2, ordem: 2, inicio: "07:50", fim: "08:40" },
  { id: 3, ordem: 3, inicio: "08:40", fim: "09:30" },
]

function aula(id: number, diaSemana: number, ordens: number[], extra: Partial<alocacao.AulaDaTurma> = {}): alocacao.AulaDaTurma {
  return {
    id,
    diaSemana,
    faixas: ordens.map((o) => ({ id: o, ordem: o, turno: "Manhã", inicio: "07:00", fim: "07:50" })),
    laboratorioNoHorario: null,
    foraDaSala: null,
    sala: { id: 1, codigo: "B-101", origem: "sala_referencia" },
    vigenteDesde: "2026-02-01",
    vigenteAte: null,
    ...extra,
  }
}

function turma(salaReferencia: alocacao.TurmaDetalhada["salaReferencia"]): alocacao.TurmaDetalhada {
  return {
    id: 7,
    nome: "DS 1A",
    curso: { id: 1, sigla: "DS", nome: "Desenvolvimento de Sistemas" },
    turno: { id: 1, nome: "Manhã" },
    origemCadastro: "horario_oficial",
    deIngresso: false,
    reoferta: false,
    estimativaAlunos: 30,
    quantidadeConsiderada: 32,
    salaReferencia,
    situacao: salaReferencia ? "alocada" : "sem_sala",
    aulasSemSala: 1,
    semestre: { id: 1, codigo: "2026.1" },
    vagasOfertadas: null,
    turmaOrigem: null,
    aprovadosTurmaOrigem: null,
    repetentesNoAno: null,
    estimativaAlteradaEm: null,
    disciplinas: [
      { id: 10, disciplina: { id: 1, nome: "Biologia" }, docentes: ["Ana", "Bia"], quantidadeAlunos: null, aulas: [aula(100, 1, [1, 2])] },
      { id: 11, disciplina: { id: 2, nome: "Programação" }, docentes: [], quantidadeAlunos: 32, aulas: [aula(101, 2, [1], { foraDaSala: "laboratorio", sala: { id: 2, codigo: "LAB-1", origem: "horario_oficial" } })] },
      { id: 12, disciplina: { id: 3, nome: "Educação Física" }, docentes: [], quantidadeAlunos: null, aulas: [aula(102, 3, [1], { foraDaSala: "disciplina_fora_da_sala", sala: null })] },
      { id: 13, disciplina: { id: 4, nome: "Química" }, docentes: [], quantidadeAlunos: null, aulas: [aula(103, 4, [1], { sala: null })] },
    ],
  }
}

const sala = { id: 1, codigo: "B-101", capacidade: 40 }

describe("gradeDoBanco", () => {
  const grade = gradeDoBanco(turma(sala), faixas)
  const celula = (dia: string, periodo: number) => grade.find((c) => c.dia === dia && c.periodo === periodo)!

  it("monta uma célula por dia e faixa", () => {
    expect(grade).toHaveLength(15)
  })
  it("aula de 2 faixas na segunda vira 2 células de referência com a sala da turma", () => {
    expect(celula("Segunda", 1)).toMatchObject({ tipo: "referencia", sala: "B-101", disciplina: "Biologia", docente: "Ana / Bia", horario: "7h00", chave: "100-1-1", aulaId: 100, disciplinaTurmaId: 10 })
    expect(celula("Segunda", 2).tipo).toBe("referencia")
    expect(celula("Segunda", 3).tipo).toBe("vaga")
  })
  it("laboratório, fora da sala e vagas", () => {
    expect(celula("Terça", 1)).toMatchObject({ tipo: "laboratorio", sala: "LAB-1" })
    expect(celula("Quarta", 1)).toMatchObject({ tipo: "fora", sala: null })
    expect(celula("Sexta", 1)).toMatchObject({ tipo: "vaga", chave: "vaga-5-1", sala: null, docente: null })
  })
})

describe("aulas no contraturno", () => {
  /** A turma da manhã com Química também na 1ª aula da tarde de segunda, sem sala. */
  const comContraturno = () => {
    const t = turma(sala)
    t.disciplinas[3].aulas.push(
      aula(104, 1, [], { sala: null, faixas: [{ id: 51, ordem: 3, turno: "Tarde", inicio: "13:00", fim: "13:50" }] }),
    )
    return t
  }

  it("gradeDoBanco não põe a aula de outro turno na célula da manhã", () => {
    const grade = gradeDoBanco(comContraturno(), faixas)
    expect(grade.find((c) => c.dia === "Segunda" && c.periodo === 3)).toMatchObject({ tipo: "vaga" })
    expect(grade.some((c) => c.aulaId === 104)).toBe(false)
  })

  it("lista a aula de outro turno com o turno, o dia e o horário dela", () => {
    expect(aulasNoContraturnoDoBanco(comContraturno())).toEqual([
      expect.objectContaining({ aulaId: 104, disciplinaTurmaId: 13, disciplina: "Química", dia: "Segunda", periodo: 3, horario: "13h00", turno: "Tarde", sala: null }),
    ])
  })

  it("sem aula de outro turno, a lista fica vazia", () => {
    expect(aulasNoContraturnoDoBanco(turma(sala))).toEqual([])
  })
})

describe("aulasSemSalaDoBanco", () => {
  it("lista só a aula sem sala que não é fora da sala", () => {
    const itens = aulasSemSalaDoBanco(turma(sala))
    expect(itens).toHaveLength(1)
    expect(itens[0].disciplina).toBe("Química")
  })
})

describe("dadosDoBanco e disciplinasDoBanco", () => {
  it("sem sala de referência a situação é sem-sala", () => {
    expect(dadosDoBanco(turma(null)).situacao).toBe("sem-sala")
  })
  it("mapeia os campos", () => {
    expect(dadosDoBanco(turma(sala))).toMatchObject({ sala: "B-101", cadeiras: 40, estimativa: 30, quantidade: 32, origem: "horário oficial", turmaOrigem: null })
  })
  it("disciplinas com id", () => {
    const d = disciplinasDoBanco(turma(sala))
    expect(d).toHaveLength(4)
    expect(d[0]).toMatchObject({ id: 10, disciplina: "Biologia", docente: "Ana / Bia", ajustaSala: true })
    expect(d[1]).toMatchObject({ alunos: 32, ajustaSala: false })
  })
  it("a origem vem da alocação: a disciplina ajustada para outra sala não aparece como sala de referência", () => {
    const t = turma(sala)
    expect(disciplinasDoBanco(t)[0].origem).toBe("Sala de referência")
    t.disciplinas[0].aulas = t.disciplinas[0].aulas.map((a) => ({ ...a, sala: { id: 9, codigo: "B-202", origem: "ajuste_disciplina" as const } }))
    expect(disciplinasDoBanco(t)[0]).toMatchObject({ sala: "B-202", origem: "Ajuste da disciplina" })
    expect(disciplinasDoBanco(t)[1].origem).toBe("Horário oficial")
  })
  it("com versões da aula misturadas, a origem é a da sala mostrada", () => {
    const t = turma(sala)
    const [primeira] = t.disciplinas[0].aulas
    t.disciplinas[0].aulas = [primeira, { ...primeira, id: 999, sala: { id: 9, codigo: "B-202", origem: "ajuste_disciplina" as const } }]
    expect(disciplinasDoBanco(t)[0]).toMatchObject({ sala: "B-101", origem: "Sala de referência" })
  })
  it("fora da sala só para a disciplina cadastrada como fora da sala; a que só não tem sala não", () => {
    const d = disciplinasDoBanco(turma(sala))
    expect(d[2]).toMatchObject({ disciplina: "Educação Física", sala: null, foraDaSala: true })
    expect(d[3]).toMatchObject({ disciplina: "Química", sala: null, foraDaSala: false })
  })
})

describe("versões da aula na mesma faixa", () => {
  it("a grade mostra a versão que já vale, não a que só começa depois", () => {
    const t = turma(sala)
    // Física hoje; Programação passa a ocupar a mesma faixa só a partir de setembro.
    t.disciplinas[0].aulas = [aula(100, 1, [1, 2], { vigenteDesde: "2026-02-01", vigenteAte: "2026-08-31" })]
    t.disciplinas[1].aulas = [aula(101, 1, [1, 2], { vigenteDesde: "2026-09-01" })]
    const celula = gradeDoBanco(t, faixas).find((c) => c.dia === "Segunda" && c.periodo === 1)!
    expect(celula).toMatchObject({ aulaId: 100, disciplina: "Biologia" })
  })

  it("com uma versão só, nada muda", () => {
    expect(gradeDoBanco(turma(sala), faixas).find((c) => c.dia === "Segunda" && c.periodo === 1)).toMatchObject({ aulaId: 100 })
  })
})

describe("aulas na mesma faixa da turma dividida", () => {
  it("RF023: o outro grupo da turma dividida em laboratórios fica numa lista para alterar o laboratório", () => {
    const t = turma(sala)
    // Programação na terça, 1ª aula: um grupo no LAB-1 e outro no LAB-2, cada um uma aula.
    t.disciplinas[1].aulas.push(
      aula(104, 2, [1], { laboratorioNoHorario: "LAB 2", foraDaSala: "laboratorio", sala: { id: 3, codigo: "LAB-2", origem: "horario_oficial" } }),
    )
    expect(gradeDoBanco(t, faixas).find((c) => c.dia === "Terça" && c.periodo === 1)).toMatchObject({ aulaId: 101 })
    expect(aulasNaMesmaFaixaDoBanco(t, faixas)).toEqual([
      expect.objectContaining({ aulaId: 104, disciplinaTurmaId: 11, disciplina: "Programação", dia: "Terça", periodo: 1, sala: "LAB-2", tipo: "laboratorio" }),
    ])
  })

  it("a versão que só começa depois da que está na célula não é outro grupo", () => {
    const t = turma(sala)
    t.disciplinas[0].aulas = [aula(100, 1, [1, 2], { vigenteDesde: "2026-02-01", vigenteAte: "2026-08-31" })]
    t.disciplinas[1].aulas = [aula(101, 1, [1, 2], { vigenteDesde: "2026-09-01" })]
    expect(aulasNaMesmaFaixaDoBanco(t, faixas)).toEqual([])
  })

  it("sem turma dividida, a lista fica vazia", () => {
    expect(aulasNaMesmaFaixaDoBanco(turma(sala), faixas)).toEqual([])
  })
})

describe("aulas de sábado", () => {
  const comSabado = () => {
    const t = turma(sala)
    t.disciplinas[0].aulas.push(aula(110, 6, [1], { sala: { id: 1, codigo: "B-101", origem: "sala_referencia" } }))
    return t
  }

  it("ficam fora da grade de segunda a sexta, mas numa lista para alterar ou excluir, com sala ou sem", () => {
    expect(gradeDoBanco(comSabado(), faixas).some((c) => c.aulaId === 110)).toBe(false)
    expect(aulasDeSabadoDoBanco(comSabado())).toEqual([
      expect.objectContaining({ aulaId: 110, disciplinaTurmaId: 10, disciplina: "Biologia", dia: "Sábado", periodo: 1, sala: "B-101" }),
    ])
  })

  it("sem aula de sábado, a lista fica vazia", () => {
    expect(aulasDeSabadoDoBanco(turma(sala))).toEqual([])
  })
})

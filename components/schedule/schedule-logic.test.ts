import { afterEach, describe, expect, it, vi } from "vitest"

import { turmasAtuais, resetarTurmas } from "../classes/store"
import { conferirLinhas, lerPlanilha, linhasValidas, type LinhaPlanilha } from "../import/spreadsheet"
import { resetarCadastro, salasAtuais } from "../registry/registry-store"

import { configHorarioOficial, contarMudancas, mudancasFiltradas } from "./schedule-logic"
import { resetOfficialSchedule, latestVersion } from "./schedule-store"

afterEach(() => {
  resetarTurmas()
  resetarCadastro()
  resetOfficialSchedule()
})

const cfg = configHorarioOficial()

const linhas = (registros: Record<string, string>[]): LinhaPlanilha[] =>
  registros.map((bruta, i) => ({ n: i + 2, bruta }))

const lauda = (extra: Partial<Record<string, string>> = {}) => ({
  curso: "DS",
  turma: "914C",
  turno: "Manhã",
  dia: "Segunda",
  aula: "1",
  disc: "Matemática",
  doc: "Helena Duarte",
  lab: "",
  ...extra,
})

const problemaDe = (registro: Record<string, string>) =>
  conferirLinhas(cfg, linhas([registro]))[0].resultado.problema

describe("configHorarioOficial", () => {
  it("accepts a row and says the class is new", () => {
    const r = conferirLinhas(cfg, linhas([lauda()]))[0].resultado
    expect(r.problema).toBeUndefined()
    expect(r.acao).toBe("inclui")
    expect(r.nota).toContain("turma nova")
  })

  it("refuses a course that is not registered", () => {
    expect(problemaDe(lauda({ curso: "XYZ" }))).toContain("não cadastrado")
  })

  it("refuses a day the campus has no classes on", () => {
    expect(problemaDe(lauda({ dia: "Sábado" }))).toContain("Dia inválido")
  })

  it("refuses a period the turn does not have", () => {
    expect(problemaDe(lauda({ aula: "7" }))).toContain("1 a 6")
  })

  it("refuses a laboratory name that is no registered room", () => {
    expect(problemaDe(lauda({ lab: "LAB 9-99" }))).toContain("não associado a uma sala")
  })

  it("accepts the laboratory by the name the official schedule writes", () => {
    const lab = salasAtuais().find((s) => s.lab)!
    const r = conferirLinhas(cfg, linhas([lauda({ lab: lab.lab! })]))[0].resultado
    expect(r.problema).toBeUndefined()
    expect(r.nota).toContain(lab.codigo)
  })

  it("refuses a class code that belongs to another turn", () => {
    const turma = turmasAtuais().find((t) => t.turno === "Tarde")!
    expect(problemaDe(lauda({ turma: turma.codigo, turno: "Manhã" }))).toContain("é do turno")
  })

  it("refuses the same class twice in the same slot of the sheet", () => {
    const conferidas = conferirLinhas(cfg, linhas([lauda(), lauda()]))
    expect(conferidas[1].resultado.problema).toContain("linha 2")
  })

  it("refuses the same class written with two different courses in the sheet", () => {
    const conferidas = conferirLinhas(
      cfg,
      linhas([lauda({ turma: "990C" }), lauda({ turma: "990C", curso: "EDI" })]),
    )
    expect(conferidas[1].resultado.problema).toContain("outro curso ou turno")
  })

  it("reads the sheet the model would produce", () => {
    const csv = [
      "Curso *,Turma *,Turno *,Dia *,Aula *,Disciplina *,Docente,Laboratório",
      "DS,914C,Manhã,Segunda,1,Matemática,Helena Duarte,",
    ].join("\n")
    const lida = lerPlanilha(csv, cfg)
    expect(lida.linhas).toBeTruthy()
    if (lida.linhas) expect(conferirLinhas(cfg, lida.linhas)[0].resultado.problema).toBeUndefined()
  })
})

describe("importar o horário oficial", () => {
  it("writes the grade and records what the version changed", () => {
    const validas = linhasValidas(
      conferirLinhas(cfg, linhas([lauda(), lauda({ aula: "2", disc: "Banco de Dados", doc: "Caio Ramos" })])),
    )
    cfg.gravar(validas, "horario_oficial_2026.1-2026.2_v3.csv")

    const turma = turmasAtuais().find((t) => t.codigo === "914C" && t.turno === "Manhã")
    expect(turma).toBeTruthy()
    expect(turma!.gradeEditada?.["Segunda-1"]?.disciplina).toBe("Matemática")
    expect(turma!.alunos).toBeUndefined()

    const versao = latestVersion()
    expect(versao.versao).toBe(3)
    expect(contarMudancas(versao.mudancas).incluidas).toBe(2)
    expect(versao.mudancas.map((m) => m.disc)).toEqual(["Matemática", "Banco de Dados"])
  })

  it("lists the import with the file that was sent, dated today in the campus time zone", () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-11-25T02:30:00Z")) // 23h30 de 24/11 em Maceió
    try {
      const validas = linhasValidas(conferirLinhas(cfg, linhas([lauda()])))
      cfg.gravar(validas, "horario_oficial_2026.1-2026.2_v3.csv")
      expect(latestVersion().em).toBe("24/11/2026")
    } finally {
      vi.useRealTimers()
    }
  })
})

describe("contarMudancas", () => {
  it("counts the indicators from the list itself, with the conflict among the changed classes", () => {
    expect(contarMudancas(latestVersion().mudancas)).toEqual({ incluidas: 3, alteradas: 6, removidas: 2, conflitos: 1 })
  })
})

describe("mudancasFiltradas", () => {
  const base = latestVersion().mudancas

  it("keeps only the type that was asked for", () => {
    const conflitos = mudancasFiltradas(base, { tipo: "Em conflito", termo: "" })
    expect(conflitos.length).toBeGreaterThan(0)
    expect(conflitos.every((m) => m.tipo === "Em conflito")).toBe(true)
  })

  it("finds a change by class or discipline", () => {
    expect(mudancasFiltradas(base, { tipo: "", termo: "sociologia" }).map((m) => m.turma)).toEqual(["912C"])
  })

  it("returns nothing when nothing matches", () => {
    expect(mudancasFiltradas(base, { tipo: "", termo: "não existe" })).toEqual([])
  })
})

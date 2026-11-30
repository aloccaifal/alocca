import { comAutor, type Executor, schema } from "@aloca/database"
import { and, eq, inArray, isNull } from "drizzle-orm"
import { afterEach, describe, expect, it, vi } from "vitest"

import { incluirTurma } from "../../src/allocation/classes"
import { alterarAula, incluirAula } from "../../src/allocation/lessons"
import { importarHorarioOficial } from "../../src/schedule/official-import"
import { recusa, usarBancoDeDemonstracao } from "../support"
import { horarioBase, linha, payload, relogio } from "./helpers"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()

afterEach(() => {
  vi.useRealTimers()
})

async function aulasDaTurma(db: Executor, nome: string) {
  return db
    .select({ aula: schema.aula, disciplina: schema.disciplina.nome })
    .from(schema.aula)
    .innerJoin(schema.disciplinaTurma, eq(schema.disciplinaTurma.id, schema.aula.disciplinaTurmaId))
    .innerJoin(schema.disciplina, eq(schema.disciplina.id, schema.disciplinaTurma.disciplinaId))
    .innerJoin(schema.turma, eq(schema.turma.id, schema.disciplinaTurma.turmaId))
    .where(eq(schema.turma.nome, nome))
    .orderBy(schema.aula.id)
}

async function idDe(db: Executor, tabela: "semestre" | "curso" | "sala", valor: string) {
  const coluna = tabela === "semestre" ? schema.semestre.codigo : tabela === "curso" ? schema.curso.sigla : schema.sala.codigo
  const [l] = await db.select({ id: schema[tabela].id }).from(schema[tabela]).where(eq(coluna, valor))
  return l.id
}

describe("importarHorarioOficial", () => {
  it("primeira importação grava a cadeia e vale desde o início do semestre", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const r = await importarHorarioOficial(ctx, payload(horarioBase()))
      expect(r).toMatchObject({ versao: 1, turmas: 2, mantidas: 0, encerradas: 0, novas: 3, inicio: "2026-08-03", pendencias: [] })
      const a = await aulasDaTurma(db, "941A Manhã")
      expect(a).toHaveLength(2)
      expect(a.every((l) => l.aula.vigenteDesde === "2026-08-03" && l.aula.versaoHorarioId !== null)).toBe(true)
      const mat = a.find((l) => l.disciplina === "Matemática")!
      const faixas = await db.select().from(schema.aulaFaixa).where(eq(schema.aulaFaixa.aulaId, mat.aula.id))
      expect(faixas).toHaveLength(2)
    })
  })

  it("semestre criado pela importação nasce com as faixas padrão, sem mudar o padrão", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const padraoAntes = await db.select().from(schema.faixaPadrao)
      await importarHorarioOficial(ctx, payload(horarioBase(), { semesterCode: "2027.1", semesterStart: "2027-02-08", semesterEnd: "2027-07-09" }))

      const novo = await idDe(db, "semestre", "2027.1")
      const faixas = await db.select().from(schema.faixaHorario).where(eq(schema.faixaHorario.semestreId, novo))
      expect(faixas).toHaveLength(16)
      expect(await db.select().from(schema.faixaPadrao)).toEqual(padraoAntes)
    })
  })

  it("horário do PDF diferente da faixa do semestre não bloqueia: a aula fica na faixa, com o horário do semestre", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      // O relógio da margem do PDF é só informação; a tela já marca a divergência para revisar antes de gravar.
      const r = await importarHorarioOficial(ctx, payload([linha({ order: 1, inicio: "07:10", fim: "08:00" })]))
      expect(r.novas).toBe(1)
      const semestre = await idDe(db, "semestre", "2026.2")
      const [faixa] = await db
        .select()
        .from(schema.faixaHorario)
        .where(and(eq(schema.faixaHorario.semestreId, semestre), eq(schema.faixaHorario.turnoId, 1), eq(schema.faixaHorario.ordem, 1)))
      expect(faixa).toMatchObject({ inicio: "07:00:00", fim: "07:50:00" })
    })
  })

  it("reimportar o mesmo payload não muda aula nenhuma", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      // A turma já existe com sala de referência: a primeira importação dá sala às aulas.
      const turma = await incluirTurma(ctx, { semestreId: await idDe(db, "semestre", "2026.2"), cursoId: await idDe(db, "curso", "DS"), turnoId: 1, nome: "941A Manhã" })
      const salaId = await idDe(db, "sala", "BPRI-1-03")
      await comAutor(db, ctx.usuario.id, async (tx) => {
        await tx.update(schema.turma).set({ salaReferenciaId: salaId }).where(eq(schema.turma.id, turma.id))
        await tx.insert(schema.turmaSalaReferencia).values({ turmaId: turma.id, salaId, vigenteDesde: "2026-08-03" })
      })
      await importarHorarioOficial(ctx, payload(horarioBase()))
      const antes = await aulasDaTurma(db, "941A Manhã")
      const alocacoesAntes = await db.select().from(schema.alocacao).where(inArray(schema.alocacao.aulaId, antes.map((l) => l.aula.id)))
      expect(alocacoesAntes.length).toBeGreaterThan(0)

      const r = await importarHorarioOficial(ctx, payload(horarioBase(), { arquivo: "horario_2026.2_v2.pdf" }))
      expect(r).toMatchObject({ versao: 2, mantidas: 3, encerradas: 0, novas: 0 })
      const depois = await aulasDaTurma(db, "941A Manhã")
      expect(depois.map((l) => l.aula.id)).toEqual(antes.map((l) => l.aula.id))
      expect(depois.every((l) => l.aula.vigenteAte === null)).toBe(true)
      const alocacoesDepois = await db.select().from(schema.alocacao).where(inArray(schema.alocacao.aulaId, antes.map((l) => l.aula.id)))
      expect(alocacoesDepois).toEqual(alocacoesAntes)
    })
  })

  it("aula que mudou de dia termina na véspera e a nova começa na data", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      const trocada = horarioBase().map((l) => (l.disciplina === "Física" ? { ...l, dia: "Quinta" as const } : l))
      const r = await importarHorarioOficial(ctx, payload(trocada, { valeAPartirDe: "2026-09-01" }))
      expect(r).toMatchObject({ mantidas: 2, encerradas: 1, novas: 1, inicio: "2026-09-01" })
      const fisica = (await aulasDaTurma(db, "941A Manhã")).filter((l) => l.disciplina === "Física")
      expect(fisica.map((l) => [l.aula.diaSemana, l.aula.vigenteDesde, l.aula.vigenteAte])).toEqual([
        [2, "2026-08-03", "2026-08-31"],
        [4, "2026-09-01", null],
      ])
    })
  })

  it("parcial não toca turma fora da seleção", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      const soA = horarioBase().filter((l) => l.schoolClass === "941A" && l.disciplina !== "Física")
      const r = await importarHorarioOficial(ctx, payload(soA, { escopo: "parcial", valeAPartirDe: "2026-09-01" }))
      expect(r).toMatchObject({ mantidas: 1, encerradas: 1, novas: 0 })
      expect((await aulasDaTurma(db, "941B Manhã")).map((l) => l.aula.vigenteAte)).toEqual([null])
    })
  })

  it("completo encerra turma que sumiu do PDF", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      const soA = horarioBase().filter((l) => l.schoolClass === "941A")
      const r = await importarHorarioOficial(ctx, payload(soA, { valeAPartirDe: "2026-09-01" }))
      expect(r).toMatchObject({ mantidas: 2, encerradas: 1, novas: 0 })
      expect((await aulasDaTurma(db, "941B Manhã")).map((l) => l.aula.vigenteAte)).toEqual(["2026-08-31"])
    })
  })

  it("aula feita à mão sobrevive e bloqueia a do PDF que choca", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      const [mat] = (await aulasDaTurma(db, "941A Manhã")).filter((l) => l.disciplina === "Matemática")
      const [faixa1Quarta] = await db
        .select({ id: schema.faixaHorario.id })
        .from(schema.faixaHorario)
        .where(and(eq(schema.faixaHorario.semestreId, await idDe(db, "semestre", "2026.2")), eq(schema.faixaHorario.turnoId, 1), eq(schema.faixaHorario.ordem, 1)))
      const { aula: manual } = await incluirAula(ctx, { disciplinaTurmaId: mat.aula.disciplinaTurmaId, diaSemana: 3, faixaIds: [faixa1Quarta.id] })

      const comQuarta = [...horarioBase(), linha({ dia: "Quarta", order: 1, disciplina: "Física", docente: "Ana Ribeiro" })]
      const r = await importarHorarioOficial(ctx, payload(comQuarta))
      expect(r.novas).toBe(0)
      expect(r.pendencias).toEqual([{ turma: "941A Manhã", disciplina: "Física", dia: "Quarta", faixas: [1], aulaManualId: manual.id, motivo: "aula_manual" }])
      const [aindaLa] = await db.select().from(schema.aula).where(eq(schema.aula.id, manual.id))
      expect(aindaLa.vigenteAte).toBeNull()
    })
  })

  it("duas disciplinas do PDF na mesma faixa da turma: a turma dividida em grupos, as duas entram", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const emGrupos = [...horarioBase(), linha({ order: 1, disciplina: "Biologia", docente: "Rui Melo" })]
      const r = await importarHorarioOficial(ctx, payload(emGrupos))
      expect(r.novas).toBe(4)
      expect(r.pendencias).toEqual([])
      expect((await aulasDaTurma(db, "941A Manhã")).map((l) => l.disciplina).sort()).toEqual(["Biologia", "Física", "Matemática"])
    })
  })

  it("aula movida à mão não volta duplicada na reimportação", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      const [fisica] = (await aulasDaTurma(db, "941A Manhã")).filter((l) => l.disciplina === "Física")
      const [faixa] = await db.select({ faixa: schema.aulaFaixa.faixaHorarioId }).from(schema.aulaFaixa).where(eq(schema.aulaFaixa.aulaId, fisica.aula.id))
      // Terça 3ª → Sexta 3ª, à mão.
      await alterarAula(ctx, { id: fisica.aula.id, diaSemana: 5, faixaIds: [faixa.faixa] })
      const r = await importarHorarioOficial(ctx, payload(horarioBase()))
      expect(r.novas).toBe(0)
      expect(r.pendencias.map((p) => [p.disciplina, p.dia])).toEqual([["Física", "Terça"]])
      const abertas = (await aulasDaTurma(db, "941A Manhã")).filter((l) => l.disciplina === "Física" && l.aula.vigenteAte === null)
      expect(abertas.map((l) => l.aula.diaSemana)).toEqual([5])
    })
  })

  it("aula que só começa depois da data não é mantida: sem buraco entre versões", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      const trocada = horarioBase().map((l) => (l.disciplina === "Física" ? { ...l, dia: "Quinta" as const } : l))
      await importarHorarioOficial(ctx, payload(trocada, { valeAPartirDe: "2026-10-01" }))
      // A v3 traz o mesmo da v2, mas vale antes: a Física de quinta tem que valer desde 15/09.
      await importarHorarioOficial(ctx, payload(trocada, { valeAPartirDe: "2026-09-15" }))
      const fisica = (await aulasDaTurma(db, "941A Manhã")).filter((l) => l.disciplina === "Física")
      expect(fisica.map((l) => [l.aula.diaSemana, l.aula.vigenteDesde, l.aula.vigenteAte])).toEqual([
        [2, "2026-08-03", "2026-09-14"],
        [4, "2026-09-15", null],
      ])
    })
  })

  it("docente trocado: só o novo fica", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      const outro = horarioBase().map((l) => (l.disciplina === "Química" ? { ...l, docente: "Beatriz Lopes" } : l))
      await importarHorarioOficial(ctx, payload(outro))
      const [quimica] = await aulasDaTurma(db, "941B Manhã")
      const docentes = await db
        .select({ nome: schema.docente.nome })
        .from(schema.disciplinaTurmaDocente)
        .innerJoin(schema.docente, eq(schema.docente.id, schema.disciplinaTurmaDocente.docenteId))
        .where(eq(schema.disciplinaTurmaDocente.disciplinaTurmaId, quimica.aula.disciplinaTurmaId))
      expect(docentes).toEqual([{ nome: "Beatriz Lopes" }])
    })
  })

  it("data passada no semestre de trabalho é recusada", async () => {
    relogio("2026-03-10")
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const p = payload(horarioBase(), { semesterCode: "2026.1", semesterStart: "2026-02-09", semesterEnd: "2026-07-10", valeAPartirDe: "2026-03-01" })
      await recusa(importarHorarioOficial(ctx, p), "regra")
    })
  })

  it("primeira versão aceita o início mesmo com o semestre já começado", async () => {
    relogio("2026-09-15")
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await comAutor(db, ctx.usuario.id, async (tx) => {
        await tx.update(schema.semestre).set({ situacao: "encerrado" }).where(eq(schema.semestre.codigo, "2026.1"))
        await tx.update(schema.semestre).set({ situacao: "de_trabalho" }).where(eq(schema.semestre.codigo, "2026.2"))
      })
      const r = await importarHorarioOficial(ctx, payload(horarioBase()))
      expect(r.inicio).toBe("2026-08-03")
    })
  })

  it("sem permissão em horario_oficial é recusado", async () => {
    await emTransacao(async (db) => {
      await recusa(importarHorarioOficial(await contextoDe(db, "joana.prado"), payload(horarioBase())), "sem_permissao")
    })
  })

  it("aula manual de turma que não está no PDF não é encerrada pelo completo", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      const manuais = await db.select({ id: schema.aula.id }).from(schema.aula).where(isNull(schema.aula.versaoHorarioId))
      await importarHorarioOficial(ctx, payload(horarioBase(), { valeAPartirDe: "2026-09-01" }))
      const depois = await db.select({ id: schema.aula.id, ate: schema.aula.vigenteAte }).from(schema.aula).where(isNull(schema.aula.versaoHorarioId))
      expect(depois.map((l) => l.id)).toEqual(manuais.map((l) => l.id))
    })
  })
})

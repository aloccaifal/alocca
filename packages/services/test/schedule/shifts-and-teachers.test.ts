/**
 * A página da turma com aulas em dois turnos e a célula com vários docentes, como a 612C de Mecânica:
 * a aula da tarde é contraturno da mesma turma (RN24), e cada docente é um docente da disciplina.
 */
import { comAutor, type Executor, schema } from "@aloca/database"
import type { horario } from "@aloca/contracts"
import { and, eq, inArray, like, sql } from "drizzle-orm"
import { afterEach, describe, expect, it, vi } from "vitest"

import { incluirTurma } from "../../src/allocation/classes"
import { pendenciasDoSemestre } from "../../src/allocation/fits"
import { importarHorarioOficial } from "../../src/schedule/official-import"
import { lerHorarioOficial } from "../../src/schedule/official-read"
import { lerPlanilhaDoHorario } from "../../src/schedule/spreadsheet-import"
import { usarBancoDeDemonstracao } from "../support"
import { horarioBase, linha, payload, relogio } from "./helpers"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()

afterEach(() => {
  vi.useRealTimers()
})

async function idDe(db: Executor, tabela: "semestre" | "curso" | "sala", valor: string) {
  const coluna = tabela === "semestre" ? schema.semestre.codigo : tabela === "curso" ? schema.curso.sigla : schema.sala.codigo
  const [l] = await db.select({ id: schema[tabela].id }).from(schema[tabela]).where(eq(coluna, valor))
  return l.id
}

const FAIXAS_DA_TARDE: Record<number, [string, string]> = { 2: ["13:50", "14:40"], 3: ["14:40", "15:30"], 4: ["15:50", "16:40"] }
// Como a tela manda, depois de pôr a caixa do banco (payload.ts).
const TRES_DOCENTES = "Paulo dos Santos / Hélio Cardoso / Evert Elvis"

/** A Produção Mecânica I da 941A na quinta à tarde, 2ª a 4ª aula, com três docentes. */
const producaoMecanica = (): horario.AulaImportada[] =>
  [2, 3, 4].map((order) =>
    linha({
      turno: "Tarde",
      dia: "Quinta",
      order,
      inicio: FAIXAS_DA_TARDE[order][0],
      fim: FAIXAS_DA_TARDE[order][1],
      disciplina: "Produção Mecânica I – Tornearia, Soldagem e Fundição",
      docente: TRES_DOCENTES,
    }),
  )

async function aulasDe(db: Executor, disciplina: string) {
  return db
    .select({ aula: schema.aula, turma: schema.turma.nome })
    .from(schema.aula)
    .innerJoin(schema.disciplinaTurma, eq(schema.disciplinaTurma.id, schema.aula.disciplinaTurmaId))
    .innerJoin(schema.disciplina, eq(schema.disciplina.id, schema.disciplinaTurma.disciplinaId))
    .innerJoin(schema.turma, eq(schema.turma.id, schema.disciplinaTurma.turmaId))
    .where(eq(schema.disciplina.nome, disciplina))
}

describe("aula no outro turno (contraturno, RN24)", () => {
  it("é da mesma turma, com as faixas da tarde, e fica sem sala como contraturno", async () => {
    relogio("2026-09-10")
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const semestreId = await idDe(db, "semestre", "2026.2")
      const turma = await incluirTurma(ctx, { semestreId, cursoId: await idDe(db, "curso", "DS"), turnoId: 1, nome: "941A Manhã" })
      const salaId = await idDe(db, "sala", "BPRI-1-03")
      await comAutor(db, ctx.usuario.id, async (tx) => {
        await tx.update(schema.turma).set({ salaReferenciaId: salaId }).where(eq(schema.turma.id, turma.id))
        await tx.insert(schema.turmaSalaReferencia).values({ turmaId: turma.id, salaId, vigenteDesde: "2026-08-03" })
      })

      const r = await importarHorarioOficial(ctx, payload([...horarioBase(), ...producaoMecanica()]))
      expect(r).toMatchObject({ turmas: 2, novas: 4, pendencias: [] })

      const turmas = await db.select({ nome: schema.turma.nome }).from(schema.turma).where(and(eq(schema.turma.semestreId, semestreId), like(schema.turma.nome, "941A%")))
      expect(turmas).toEqual([{ nome: "941A Manhã" }])

      const [producao] = await aulasDe(db, "Produção Mecânica I – Tornearia, Soldagem e Fundição")
      expect(producao.turma).toBe("941A Manhã")
      const faixas = await db
        .select({ turno: schema.faixaHorario.turnoId, ordem: schema.faixaHorario.ordem })
        .from(schema.aulaFaixa)
        .innerJoin(schema.faixaHorario, eq(schema.faixaHorario.id, schema.aulaFaixa.faixaHorarioId))
        .where(eq(schema.aulaFaixa.aulaId, producao.aula.id))
        .orderBy(schema.faixaHorario.ordem)
      expect(faixas).toEqual([
        { turno: 2, ordem: 2 },
        { turno: 2, ordem: 3 },
        { turno: 2, ordem: 4 },
      ])
      expect(await db.select().from(schema.alocacao).where(eq(schema.alocacao.aulaId, producao.aula.id))).toEqual([])

      const { itens } = await pendenciasDoSemestre(ctx, { semestreId })
      const daProducao = itens.filter((p) => p.aulaId === producao.aula.id)
      expect(daProducao.map((p) => [p.tipo, p.turno])).toEqual([["aula_sem_sala", "Tarde"]])
      expect(daProducao[0].detalhe).toContain("contraturno")
    })
  })

  it("volta na leitura no turno da faixa, e a turma no turno dela", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload([...horarioBase(), ...producaoMecanica()]))
      const lido = await lerHorarioOficial(ctx, { semestre: "2026.2" })
      expect(lido.classes.filter((c) => c.codigo === "941A").map((c) => c.turno)).toEqual(["Manhã"])
      const producao = lido.lessons.filter((l) => l.disciplina.startsWith("Produção Mecânica"))
      expect(producao.map((l) => [l.schoolClass, l.turno, l.dia, l.order])).toEqual([
        ["941A", "Tarde", "Quinta", 2],
        ["941A", "Tarde", "Quinta", 3],
        ["941A", "Tarde", "Quinta", 4],
      ])
    })
  })

  it("a turma nova fica no turno da maioria das aulas", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const aulas = [linha({ schoolClass: "951A", order: 1 }), ...producaoMecanica().map((l) => ({ ...l, schoolClass: "951A" }))]
      await importarHorarioOficial(ctx, payload(aulas))
      const turmas = await db
        .select({ nome: schema.turma.nome })
        .from(schema.turma)
        .where(and(eq(schema.turma.semestreId, await idDe(db, "semestre", "2026.2")), like(schema.turma.nome, "951A%")))
      expect(turmas).toEqual([{ nome: "951A Tarde" }])
    })
  })

  it("na planilha, a linha no outro turno é da mesma turma e confere o curso dela", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const semestreId = await idDe(db, "semestre", "2026.2")
      await incluirTurma(ctx, { semestreId, cursoId: await idDe(db, "curso", "EDI"), turnoId: 1, nome: "915C" })
      const titulos = "Curso;Turma;Turno;Dia;Aula;Disciplina;Docente;Laboratório"
      const r = await lerPlanilhaDoHorario(ctx, {
        semestreId,
        arquivo: Buffer.from([titulos, "EDI;915C;Tarde;Quinta;2;Desenho;;", "DS;915C;Tarde;Quinta;3;Matemática;;"].join("\n"), "utf8"),
      })
      expect(r.lessons.map((l) => [l.schoolClass, l.turno, l.order])).toEqual([["915C", "Tarde", 2]])
      expect(r.problemas.map((p) => p.problema)).toEqual(["A turma 915C é do curso EDI"])
    })
  })
})

describe("vários docentes na mesma célula", () => {
  it("viram um docente cada, ligados à disciplina da turma", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      // Hélio Cardoso também dá Química sozinho na 941B: é o mesmo docente.
      const base = horarioBase().map((l) => (l.disciplina === "Química" ? { ...l, docente: "Hélio Cardoso" } : l))
      await importarHorarioOficial(ctx, payload([...base, ...producaoMecanica()]))

      const [producao] = await aulasDe(db, "Produção Mecânica I – Tornearia, Soldagem e Fundição")
      const docentes = await db
        .select({ nome: schema.docente.nome })
        .from(schema.disciplinaTurmaDocente)
        .innerJoin(schema.docente, eq(schema.docente.id, schema.disciplinaTurmaDocente.docenteId))
        .where(eq(schema.disciplinaTurmaDocente.disciplinaTurmaId, producao.aula.disciplinaTurmaId))
        .orderBy(schema.docente.nome)
      expect(docentes.map((d) => d.nome)).toEqual(["Evert Elvis", "Hélio Cardoso", "Paulo dos Santos"])
      expect(await db.select().from(schema.docente).where(like(schema.docente.nome, "%/%"))).toEqual([])
      const helio = await db.select().from(schema.docente).where(inArray(sql`lower(${schema.docente.nome})`, ["hélio cardoso"]))
      expect(helio).toHaveLength(1)

      const lido = await lerHorarioOficial(ctx, { semestre: "2026.2" })
      expect(new Set(lido.lessons.filter((l) => l.disciplina.startsWith("Produção")).map((l) => l.docente))).toEqual(
        new Set(["Evert Elvis / Hélio Cardoso / Paulo dos Santos"]),
      )
    })
  })
})

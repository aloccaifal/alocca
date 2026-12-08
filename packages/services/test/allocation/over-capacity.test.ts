/**
 * A alocação acima da capacidade nas pendências (UC19; RF037, RF051; RN15, RN16, RN25): a turma na
 * sala de referência, a disciplina com ajuste por disciplina e a aula de encaixe.
 */
import { type Executor, schema } from "@aloca/database"
import { and, eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import type { Contexto } from "../../src/context"
import { ajustarSalaDaDisciplina } from "../../src/allocation/adjustments"
import { incluirTurma, registrarEstimativa } from "../../src/allocation/classes"
import { aulasSemSala, encaixarAula, pendenciasDoSemestre } from "../../src/allocation/fits"
import { incluirAula } from "../../src/allocation/lessons"
import { alocarSalaDeReferencia } from "../../src/allocation/reference-room"
import { alterarDisciplina, incluirDisciplina } from "../../src/allocation/subjects"
import { recusa, usarBancoDeDemonstracao } from "../support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()

async function idDe(db: Executor, tabela: "semestre" | "curso" | "sala" | "turma", valor: string) {
  const coluna =
    tabela === "semestre" ? schema.semestre.codigo : tabela === "curso" ? schema.curso.sigla : tabela === "turma" ? schema.turma.nome : schema.sala.codigo
  const t = schema[tabela]
  const [linha] = await db.select({ id: t.id }).from(t).where(eq(coluna, valor))
  return linha.id
}

/** Uma turma de DS de manhã no 2026.2, com Matemática (segunda, 1ª e 2ª aulas) e Física no contraturno (quinta, 1ª aula da tarde). */
async function turmaDoTeste(ctx: Contexto, db: Executor, nome: string, alunos: number) {
  const semestreId = await idDe(db, "semestre", "2026.2")
  const turma = await incluirTurma(ctx, { semestreId, cursoId: await idDe(db, "curso", "DS"), turnoId: 1, nome })
  await incluirDisciplina(ctx, { turmaId: turma.id, nome: "Matemática" })
  const detalhe = await incluirDisciplina(ctx, { turmaId: turma.id, nome: "Física" })
  const dt = (n: string) => detalhe.disciplinas.find((d) => d.disciplina.nome === n)!.id
  const faixas = async (turnoId: number, ordens: number[]) => {
    const linhas = await db
      .select({ id: schema.faixaHorario.id, ordem: schema.faixaHorario.ordem })
      .from(schema.faixaHorario)
      .where(and(eq(schema.faixaHorario.semestreId, semestreId), eq(schema.faixaHorario.turnoId, turnoId)))
    return ordens.map((o) => linhas.find((l) => l.ordem === o)!.id)
  }
  await incluirAula(ctx, { disciplinaTurmaId: dt("Matemática"), diaSemana: 1, faixaIds: await faixas(1, [1, 2]) })
  await incluirAula(ctx, { disciplinaTurmaId: dt("Física"), diaSemana: 4, faixaIds: await faixas(2, [1]) })
  await registrarEstimativa(ctx, { modo: "direta", turmaId: turma.id, alunos })
  return { turmaId: turma.id, semestreId, matematica: dt("Matemática"), fisica: dt("Física") }
}

const acimaDa = (itens: { tipo: string; turma: { id: number }; detalhe: string }[], turmaId: number) =>
  itens.filter((p) => p.tipo === "acima_da_capacidade" && p.turma.id === turmaId).map((p) => p.detalhe)

describe("acima da capacidade nas pendências (RF037, RF051; RN25)", () => {
  it("RF037: the class in a 40-seat room enters the pending items when its estimate goes to 45", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const semestreId = await idDe(db, "semestre", "2026.1")
      // O 1º P de Sistemas de Informação, com 40 alunos, está na BINF-T-02, de 40 cadeiras.
      const turmaId = await idDe(db, "turma", "1º P de Sistemas de Informação")
      expect(acimaDa((await pendenciasDoSemestre(ctx, { semestreId })).itens, turmaId)).toEqual([])

      await registrarEstimativa(ctx, { modo: "direta", turmaId, alunos: 45 })
      expect(acimaDa((await pendenciasDoSemestre(ctx, { semestreId })).itens, turmaId)).toEqual(["45 alunos para 40 cadeiras na BINF-T-02"])
    })
  })

  it("RF037: the adjusted subject enters the pending items when its number of students passes the chairs of its room", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { turmaId, semestreId, matematica } = await turmaDoTeste(ctx, db, "931C", 20)
      await alocarSalaDeReferencia(ctx, { turmaId, salaId: await idDe(db, "sala", "BPRI-1-04"), confirmarCapacidade: true })
      // Matemática ajustada para a BPRI-1-07, de 30 cadeiras: com os 20 alunos da turma, cabe.
      await ajustarSalaDaDisciplina(ctx, { disciplinaTurmaId: matematica, salaId: await idDe(db, "sala", "BPRI-1-07"), confirmarCapacidade: true })
      expect(acimaDa((await pendenciasDoSemestre(ctx, { semestreId })).itens, turmaId)).toEqual([])

      // A disciplina passa a ter 35 alunos (RN15): a turma considera 35 (RN16) e cabe nas 40 cadeiras da
      // BPRI-1-04, mas a Matemática não cabe nas 30 da BPRI-1-07.
      await alterarDisciplina(ctx, { id: matematica, nome: "Matemática", quantidadeAlunos: 35 })
      expect(acimaDa((await pendenciasDoSemestre(ctx, { semestreId })).itens, turmaId)).toEqual([
        "Matemática: 35 alunos para 30 cadeiras na BPRI-1-07 (ajuste por disciplina)",
      ])
    })
  })

  it("RF051: the confirmed adjustment of 45 students to 40 chairs is in the pending items as over capacity", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { turmaId, semestreId, matematica } = await turmaDoTeste(ctx, db, "932C", 45)
      const sala = await idDe(db, "sala", "BPRI-1-04")
      // Sem a confirmação, a atribuição acima da capacidade não é gravada (RN25).
      expect((await recusa(ajustarSalaDaDisciplina(ctx, { disciplinaTurmaId: matematica, salaId: sala }), "regra")).regra).toBe("RN25")
      await ajustarSalaDaDisciplina(ctx, { disciplinaTurmaId: matematica, salaId: sala, confirmarCapacidade: true })

      const pendencias = (await pendenciasDoSemestre(ctx, { semestreId })).itens
      const [pendencia] = pendencias.filter((p) => p.tipo === "acima_da_capacidade" && p.turma.id === turmaId)
      expect(pendencia).toMatchObject({
        turma: { nome: "932C" },
        turno: "Manhã",
        detalhe: "Matemática: 45 alunos para 40 cadeiras na BPRI-1-04 (ajuste por disciplina)",
      })
      expect(pendencia.aulaId).not.toBeNull()
    })
  })

  it("RF051: the confirmed fit above capacity is in the pending items as over capacity", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { turmaId, semestreId } = await turmaDoTeste(ctx, db, "933C", 45)
      const fisica = (await aulasSemSala(ctx, { semestreId })).itens.find((a) => a.turma.id === turmaId && a.aula.disciplina === "Física")!
      await encaixarAula(ctx, { aulaId: fisica.aula.id, salaId: await idDe(db, "sala", "BPRI-1-04"), confirmarCapacidade: true })

      const [pendencia] = (await pendenciasDoSemestre(ctx, { semestreId })).itens.filter(
        (p) => p.tipo === "acima_da_capacidade" && p.turma.id === turmaId,
      )
      expect(pendencia).toMatchObject({
        aulaId: fisica.aula.id,
        // A aula de contraturno fica no turno dela.
        turno: "Tarde",
        detalhe: `Física, ${fisica.aula.quando}: 45 alunos para 40 cadeiras na BPRI-1-04 (encaixe)`,
      })
    })
  })
})

import { comAutor, type Executor, schema } from "@aloca/database"
import { and, eq, isNull } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import { ajustarSalaDaDisciplina, previaDoAjuste } from "../../src/allocation/adjustments"
import { incluirTurma, detalharTurma } from "../../src/allocation/classes"
import { pendenciasDoSemestre } from "../../src/allocation/fits"
import { incluirAula } from "../../src/allocation/lessons"
import { alocarAulasDoLaboratorio } from "../../src/allocation/room-use"
import { incluirDisciplina } from "../../src/allocation/subjects"
import { alterarSala, desativarSala, incluirSala, reativarSala } from "../../src/registry/rooms"
import { fixarHoje, usarBancoDeDemonstracao } from "../support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()
// Dentro do 2026.2 (em preparação na semente): a propagação só olha os semestres que não terminaram.
fixarHoje("2026-09-01")

async function id(db: Executor, tabela: "semestre" | "curso" | "sala", valor: string) {
  const t = schema[tabela]
  const coluna = tabela === "semestre" ? schema.semestre.codigo : tabela === "curso" ? schema.curso.sigla : schema.sala.codigo
  const [linha] = await db.select({ id: t.id }).from(t).where(eq(coluna, valor))
  return linha.id
}

async function faixas(db: Executor, semestre: string, turnoId: number, ordens: number[]) {
  const linhas = await db
    .select({ id: schema.faixaHorario.id, ordem: schema.faixaHorario.ordem })
    .from(schema.faixaHorario)
    .where(and(eq(schema.faixaHorario.semestreId, await id(db, "semestre", semestre)), eq(schema.faixaHorario.turnoId, turnoId)))
  return ordens.map((o) => linhas.find((l) => l.ordem === o)!.id)
}

/** Uma turma de DS no 2026.2, de manhã, com uma aula no laboratório `laboratorio` do horário. */
async function turmaComLaboratorio(db: Executor, laboratorio: string, aPartirDe?: string) {
  const ctx = await contextoDe(db, "marina.costa")
  const semestreId = await id(db, "semestre", "2026.2")
  const turma = await incluirTurma(ctx, { semestreId, cursoId: await id(db, "curso", "DS"), turnoId: 1, nome: "941C" })
  const salaId = await id(db, "sala", "BPRI-1-03")
  await comAutor(db, ctx.usuario.id, async (tx) => {
    await tx.update(schema.turma).set({ salaReferenciaId: salaId }).where(eq(schema.turma.id, turma.id))
    await tx.insert(schema.turmaSalaReferencia).values({ turmaId: turma.id, salaId, vigenteDesde: "2026-08-03" })
  })
  const comDisciplina = await incluirDisciplina(ctx, { turmaId: turma.id, nome: "Robótica" })
  const dt = comDisciplina.disciplinas[0].id
  const { aula } = await incluirAula(ctx, { disciplinaTurmaId: dt, diaSemana: 5, faixaIds: await faixas(db, "2026.2", 1, [5, 6]), laboratorioNoHorario: laboratorio, ...(aPartirDe ? { aPartirDe } : {}) })
  return { ctx, semestreId, turmaId: turma.id, aulaId: aula.id }
}

describe("laboratório do horário sem sala (UC07)", () => {
  it("a aula de laboratório sem sala associada vira pendência, e sai dela quando o laboratório é associado", async () => {
    await emTransacao(async (db) => {
      const { ctx, semestreId, turmaId, aulaId } = await turmaComLaboratorio(db, "LAB. ROBÓTICA")
      const antes = (await pendenciasDoSemestre(ctx, { semestreId })).itens.filter((p) => p.tipo === "laboratorio_sem_sala")
      expect(antes).toEqual([
        expect.objectContaining({ aulaId, turma: { id: turmaId, nome: "941C" }, detalhe: expect.stringContaining("LAB. ROBÓTICA sem sala associada") }),
      ])

      // Associar o nome do horário a uma sala depois da importação leva a sala às aulas já gravadas.
      await alterarSala(ctx, { id: await id(db, "sala", "BINF-1-03"), tipo: "laboratorio", nomeNoHorario: "lab. robótica" })
      const turma = await detalharTurma(ctx, { id: turmaId })
      const aula = turma.disciplinas[0].aulas.find((a) => a.id === aulaId)!
      expect(aula.sala).toMatchObject({ codigo: "BINF-1-03", origem: "horario_oficial" })
      const depois = (await pendenciasDoSemestre(ctx, { semestreId })).itens.filter((p) => p.tipo === "laboratorio_sem_sala")
      expect(depois).toEqual([])
    })
  })

  it("o laboratório associado e ocupado nas faixas da aula continua como pendência", async () => {
    await emTransacao(async (db) => {
      const { ctx, semestreId, aulaId } = await turmaComLaboratorio(db, "LAB. ROBÓTICA")
      // Outra aula no BINF-1-03 nas mesmas faixas, encaixada antes da associação.
      const outra = await incluirTurma(ctx, { semestreId, cursoId: await id(db, "curso", "DS"), turnoId: 1, nome: "942C" })
      const comDisciplina = await incluirDisciplina(ctx, { turmaId: outra.id, nome: "Física" })
      await incluirAula(ctx, {
        disciplinaTurmaId: comDisciplina.disciplinas[0].id,
        diaSemana: 5,
        faixaIds: await faixas(db, "2026.2", 1, [5, 6]),
        laboratorioNoHorario: "BINF-1-03",
      })
      await alterarSala(ctx, { id: await id(db, "sala", "BINF-1-03"), tipo: "laboratorio", nomeNoHorario: "LAB. ROBÓTICA" })
      const pendencia = (await pendenciasDoSemestre(ctx, { semestreId })).itens.find((p) => p.aulaId === aulaId)
      expect(pendencia).toMatchObject({ tipo: "laboratorio_sem_sala", detalhe: expect.stringContaining("está ocupada nessas faixas") })
    })
  })

  it("na turma dividida, o segundo laboratório associado depois entra junto do primeiro, e a pendência só sai com os dois", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      // Só o LAB. ROBÓTICA está associado quando a aula entra: ela recebe a sala dele, sozinha.
      await alterarSala(ctx, { id: await id(db, "sala", "BINF-1-03"), tipo: "laboratorio", nomeNoHorario: "LAB. ROBÓTICA" })
      const { semestreId, turmaId, aulaId } = await turmaComLaboratorio(db, "LAB. ROBÓTICA / LAB. ELETRÔNICA")
      const salasDaAula = async () =>
        (await db.select({ sala: schema.sala.codigo }).from(schema.alocacao).innerJoin(schema.sala, eq(schema.sala.id, schema.alocacao.salaId)).where(eq(schema.alocacao.aulaId, aulaId)))
          .map((x) => x.sala)
          .sort()
      expect(await salasDaAula()).toEqual(["BINF-1-03"])
      const antes = (await pendenciasDoSemestre(ctx, { semestreId })).itens.find((p) => p.aulaId === aulaId)
      expect(antes).toMatchObject({ tipo: "laboratorio_sem_sala", turma: { id: turmaId }, detalhe: expect.stringContaining("LAB. ELETRÔNICA sem sala associada") })

      await alterarSala(ctx, { id: await id(db, "sala", "BINF-1-04"), tipo: "laboratorio", nomeNoHorario: "LAB. ELETRÔNICA" })
      expect(await salasDaAula()).toEqual(["BINF-1-03", "BINF-1-04"])
      expect((await pendenciasDoSemestre(ctx, { semestreId })).itens.find((p) => p.aulaId === aulaId)).toBeUndefined()
    })
  })

  it("corrigir só o acento do nome no horário também leva a sala às aulas", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const salaId = await id(db, "sala", "BINF-1-03")
      await alterarSala(ctx, { id: salaId, tipo: "laboratorio", nomeNoHorario: "LAB. FISICA" })
      const { turmaId, aulaId } = await turmaComLaboratorio(db, "LAB. FÍSICA")
      await alterarSala(ctx, { id: salaId, tipo: "laboratorio", nomeNoHorario: "LAB. FÍSICA" })
      const aula = (await detalharTurma(ctx, { id: turmaId })).disciplinas[0].aulas.find((a) => a.id === aulaId)!
      expect(aula.sala).toMatchObject({ codigo: "BINF-1-03" })
    })
  })

  it("a aula que só começa depois, com o laboratório alocado desde o início dela, não vira pendência", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await alterarSala(ctx, { id: await id(db, "sala", "BINF-1-03"), tipo: "laboratorio", nomeNoHorario: "LAB. ROBÓTICA" })
      const { semestreId, aulaId } = await turmaComLaboratorio(db, "LAB. ROBÓTICA", "2026-10-05")
      const turma = (await pendenciasDoSemestre(ctx, { semestreId })).itens.find((p) => p.aulaId === aulaId)
      expect(turma).toBeUndefined()
    })
  })

  it("a aula que cita o laboratório pelo código da sala recebe a sala quando ela é cadastrada", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const { semestreId, turmaId, aulaId } = await turmaComLaboratorio(db, "BQUI-T-09")
      expect((await pendenciasDoSemestre(ctx, { semestreId })).itens.find((p) => p.aulaId === aulaId)).toMatchObject({ tipo: "laboratorio_sem_sala" })
      const [bloco] = await db.select({ id: schema.bloco.id }).from(schema.bloco).where(eq(schema.bloco.sigla, "BQUI"))
      await incluirSala(ctx, { blocoId: bloco.id, andar: 0, numero: "09", tipo: "laboratorio", nomeNoHorario: null })
      const aula = (await detalharTurma(ctx, { id: turmaId })).disciplinas[0].aulas.find((a) => a.id === aulaId)!
      expect(aula.sala).toMatchObject({ codigo: "BQUI-T-09", origem: "horario_oficial" })
      expect((await pendenciasDoSemestre(ctx, { semestreId })).itens.find((p) => p.aulaId === aulaId)).toBeUndefined()
    })
  })

  it("na turma dividida, o segundo laboratório preenche só as lacunas do trecho, sem mexer no que já tem", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const b = await id(db, "sala", "BINF-1-04")
      await alterarSala(ctx, { id: await id(db, "sala", "BINF-1-03"), tipo: "laboratorio", nomeNoHorario: "LAB. ROBÓTICA" })
      await alterarSala(ctx, { id: b, tipo: "laboratorio", nomeNoHorario: "LAB. ELETRÔNICA" })
      const { aulaId } = await turmaComLaboratorio(db, "LAB. ROBÓTICA / LAB. ELETRÔNICA")
      // O segundo laboratório cobre só o começo do trecho do primeiro.
      await comAutor(db, ctx.usuario.id, (tx) =>
        tx.update(schema.alocacao).set({ vigenteAte: "2026-09-30" }).where(and(eq(schema.alocacao.aulaId, aulaId), eq(schema.alocacao.salaId, b))),
      )
      await comAutor(db, ctx.usuario.id, (tx) => alocarAulasDoLaboratorio(tx, { id: b, codigo: "BINF-1-04", nomeNoHorario: "LAB. ELETRÔNICA" }, ctx.usuario.id))
      const dela = await db
        .select({ de: schema.alocacao.vigenteDesde, ate: schema.alocacao.vigenteAte })
        .from(schema.alocacao)
        .where(and(eq(schema.alocacao.aulaId, aulaId), eq(schema.alocacao.salaId, b)))
        .orderBy(schema.alocacao.vigenteDesde)
      expect(dela).toEqual([
        { de: "2026-08-03", ate: "2026-09-30" },
        { de: "2026-10-01", ate: null },
      ])
    })
  })

  it("na turma dividida, a sala ajustada à mão fica como está quando o segundo laboratório é associado", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const a = await id(db, "sala", "BINF-1-03")
      await alterarSala(ctx, { id: a, tipo: "laboratorio", nomeNoHorario: "LAB. ROBÓTICA" })
      const { aulaId } = await turmaComLaboratorio(db, "LAB. ROBÓTICA / LAB. ELETRÔNICA")
      // A aula foi ajustada à mão para a sala do primeiro laboratório: não é mais do horário oficial.
      await comAutor(db, ctx.usuario.id, (tx) =>
        tx.update(schema.alocacao).set({ origem: "ajuste_disciplina" }).where(eq(schema.alocacao.aulaId, aulaId)),
      )
      await alterarSala(ctx, { id: await id(db, "sala", "BINF-1-04"), tipo: "laboratorio", nomeNoHorario: "LAB. ELETRÔNICA" })
      const alocacoes = await db
        .select({ salaId: schema.alocacao.salaId, origem: schema.alocacao.origem, de: schema.alocacao.vigenteDesde, ate: schema.alocacao.vigenteAte })
        .from(schema.alocacao)
        .where(eq(schema.alocacao.aulaId, aulaId))
      expect(alocacoes).toEqual([{ salaId: a, origem: "ajuste_disciplina", de: "2026-08-03", ate: null }])
    })
  })

  it("na volta da disciplina às salas, cada laboratório da turma dividida volta à sua sala, se estiver livre", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const robotica = await id(db, "sala", "BINF-1-03")
      const eletronica = await id(db, "sala", "BINF-1-04")
      await alterarSala(ctx, { id: robotica, tipo: "laboratorio", nomeNoHorario: "LAB. ROBÓTICA" })
      await alterarSala(ctx, { id: eletronica, tipo: "laboratorio", nomeNoHorario: "LAB. ELETRÔNICA" })
      const { semestreId, turmaId, aulaId } = await turmaComLaboratorio(db, "LAB. ROBÓTICA / LAB. ELETRÔNICA")
      const disciplinaTurmaId = (await detalharTurma(ctx, { id: turmaId })).disciplinas[0].id
      await ajustarSalaDaDisciplina(ctx, { disciplinaTurmaId, salaId: await id(db, "sala", "BPRI-1-03"), confirmarCapacidade: true })
      // Com a disciplina fora dos laboratórios, outra turma passa a usar o LAB. ELETRÔNICA na mesma faixa.
      const outra = await incluirTurma(ctx, { semestreId, cursoId: await id(db, "curso", "DS"), turnoId: 1, nome: "942C" })
      const dt = (await incluirDisciplina(ctx, { turmaId: outra.id, nome: "Eletrônica" })).disciplinas[0].id
      const { aula: daOutra } = await incluirAula(ctx, { disciplinaTurmaId: dt, diaSemana: 5, faixaIds: await faixas(db, "2026.2", 1, [5, 6]), laboratorioNoHorario: "LAB. ELETRÔNICA" })
      expect((await db.select({ id: schema.alocacao.salaId }).from(schema.alocacao).where(eq(schema.alocacao.aulaId, daOutra.id))).map((x) => x.id)).toEqual([eletronica])

      const volta = await previaDoAjuste(ctx, { disciplinaTurmaId, salaId: null })
      expect(volta.mantidas).toEqual([expect.objectContaining({ id: aulaId, sala: "BINF-1-03", origem: "horario_oficial" })])
      expect(volta.semSala).toEqual([expect.objectContaining({ id: aulaId, conflitos: expect.arrayContaining([expect.objectContaining({ tipo: "aula" })]) })])

      const gravada = await ajustarSalaDaDisciplina(ctx, { disciplinaTurmaId, salaId: null, confirmarCapacidade: true })
      expect(gravada.semSala.map((a) => a.id)).toEqual([aulaId])
      const agora = await db
        .select({ salaId: schema.alocacao.salaId, origem: schema.alocacao.origem })
        .from(schema.alocacao)
        .where(and(eq(schema.alocacao.aulaId, aulaId), isNull(schema.alocacao.vigenteAte)))
      expect(agora).toEqual([{ salaId: robotica, origem: "horario_oficial" }])
      const pendencia = (await pendenciasDoSemestre(ctx, { semestreId })).itens.find((p) => p.aulaId === aulaId)
      expect(pendencia).toMatchObject({ tipo: "laboratorio_sem_sala" })
    })
  })

  it("a sala desativada não recebe aula pelo nome no horário, e recebe ao ser reativada", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "paulo.lima")
      // Uma sala sem uso: a que tem aulas daqui para a frente não se desativa (RF005).
      const [bloco] = await db.select({ id: schema.bloco.id }).from(schema.bloco).where(eq(schema.bloco.sigla, "BINF"))
      const { id: salaId } = await incluirSala(ctx, { blocoId: bloco.id, andar: 1, numero: "09", tipo: "laboratorio", nomeNoHorario: null })
      const salasDaAula = async (aulaId: number) =>
        (await db.select({ id: schema.alocacao.salaId }).from(schema.alocacao).where(eq(schema.alocacao.aulaId, aulaId))).map((x) => x.id)
      await desativarSala(ctx, { id: salaId })
      const { aulaId } = await turmaComLaboratorio(db, "LAB. ROBÓTICA")
      await alterarSala(ctx, { id: salaId, tipo: "laboratorio", nomeNoHorario: "LAB. ROBÓTICA" })
      expect(await salasDaAula(aulaId)).toEqual([])
      await reativarSala(ctx, { id: salaId })
      expect(await salasDaAula(aulaId)).toEqual([salaId])
    })
  })

  it("o texto que é nome de outra sala cita aquela sala, mesmo igual ao código de uma sala nova", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const a = await id(db, "sala", "BINF-1-03")
      await alterarSala(ctx, { id: a, tipo: "laboratorio", nomeNoHorario: "BQUI-T-09" })
      const { aulaId } = await turmaComLaboratorio(db, "BQUI-T-09 / LAB. ELETRÔNICA")
      await alterarSala(ctx, { id: await id(db, "sala", "BINF-1-04"), tipo: "laboratorio", nomeNoHorario: "LAB. ELETRÔNICA" })
      const [bloco] = await db.select({ id: schema.bloco.id }).from(schema.bloco).where(eq(schema.bloco.sigla, "BQUI"))
      const nova = await incluirSala(ctx, { blocoId: bloco.id, andar: 0, numero: "09", tipo: "laboratorio", nomeNoHorario: null })
      const salas = (await db.select({ id: schema.alocacao.salaId }).from(schema.alocacao).where(eq(schema.alocacao.aulaId, aulaId))).map((x) => x.id)
      expect(salas).toContain(a)
      expect(salas).not.toContain(nova.id)
    })
  })
})

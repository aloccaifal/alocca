/**
 * Nova versão do horário (RF026, RF027; RN20, RN43, RN57): a prévia sem gravar, as mudanças, a sala
 * da aula alterada, o conflito e a pendência que ele gera.
 */
import { comAutor, type Executor, schema } from "@aloca/database"
import { and, eq, isNull } from "drizzle-orm"
import { afterEach, describe, expect, it, vi } from "vitest"

import { incluirTurma } from "../../src/allocation/classes"
import { pendenciasDoSemestre, soltarAula } from "../../src/allocation/fits"
import { registrarEventualidade } from "../../src/availability/eventualities"
import { importarHorarioOficial, previaDaNovaVersao } from "../../src/schedule/official-import"
import { recusa, usarBancoDeDemonstracao } from "../support"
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

/** Cria a turma no 2026.2 com a sala de referência desde o início do semestre. */
async function turmaComSala(db: Executor, ctx: Awaited<ReturnType<typeof contextoDe>>, nome: string, sala: string) {
  const turma = await incluirTurma(ctx, { semestreId: await idDe(db, "semestre", "2026.2"), cursoId: await idDe(db, "curso", "DS"), turnoId: 1, nome })
  const salaId = await idDe(db, "sala", sala)
  await comAutor(db, ctx.usuario.id, async (tx) => {
    await tx.update(schema.turma).set({ salaReferenciaId: salaId }).where(eq(schema.turma.id, turma.id))
    await tx.insert(schema.turmaSalaReferencia).values({ turmaId: turma.id, salaId, vigenteDesde: "2026-08-03" })
  })
  return turma.id
}

/** A aula aberta da disciplina na turma, com a sala e a origem dela. */
async function aulaAberta(db: Executor, turma: string, disciplina: string) {
  const [linha] = await db
    .select({ aula: schema.aula, sala: schema.sala.codigo, origem: schema.alocacao.origem })
    .from(schema.aula)
    .innerJoin(schema.disciplinaTurma, eq(schema.disciplinaTurma.id, schema.aula.disciplinaTurmaId))
    .innerJoin(schema.disciplina, eq(schema.disciplina.id, schema.disciplinaTurma.disciplinaId))
    .innerJoin(schema.turma, eq(schema.turma.id, schema.disciplinaTurma.turmaId))
    .leftJoin(schema.alocacao, and(eq(schema.alocacao.aulaId, schema.aula.id), isNull(schema.alocacao.vigenteAte)))
    .leftJoin(schema.sala, eq(schema.sala.id, schema.alocacao.salaId))
    .where(and(eq(schema.turma.nome, turma), eq(schema.disciplina.nome, disciplina), isNull(schema.aula.vigenteAte)))
  return linha
}

/** Passa a Física da 941A para a sala dada, como um ajuste por disciplina. */
async function ajustarFisica(db: Executor, usuarioId: number, sala: string) {
  const fisica = await aulaAberta(db, "941A Manhã", "Física")
  const salaId = await idDe(db, "sala", sala)
  await comAutor(db, usuarioId, (tx) =>
    tx.update(schema.alocacao).set({ salaId, origem: "ajuste_disciplina" }).where(eq(schema.alocacao.aulaId, fisica.aula.id)),
  )
}

const fisicaNa = (dia: "Quarta" | "Quinta", order: number) =>
  horarioBase().map((l) => (l.disciplina === "Física" ? { ...l, dia, order } : l))

describe("previaDaNovaVersao", () => {
  it("mostra incluídas, alteradas e removidas sem gravar nada", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      const versoes = await db.select().from(schema.versaoHorario)
      const aulas = await db.select().from(schema.aula)

      // Física de terça para quinta; Química sai; entra Biologia na 941B.
      const nova = [
        ...fisicaNa("Quinta", 3).filter((l) => l.disciplina !== "Química"),
        linha({ schoolClass: "941B", disciplina: "Biologia", docente: "Rui Melo", dia: "Sexta", order: 1 }),
      ]
      const previa = await previaDaNovaVersao(ctx, payload(nova, { valeAPartirDe: "2026-09-01" }))

      // Mantida só a Matemática; saem a Física de terça e a Química; entram a Física de quinta e a Biologia.
      expect(previa).toMatchObject({ versao: 2, mantidas: 1, encerradas: 2, novas: 2, inicio: "2026-09-01" })
      expect(previa.mudancas).toEqual([
        { tipo: "alterada", turma: expect.objectContaining({ nome: "941A Manhã" }), disciplina: "Física", antes: "Terça, 3ª aula da manhã", depois: "Quinta, 3ª aula da manhã", aulaId: null },
        { tipo: "removida", turma: expect.objectContaining({ nome: "941B Manhã" }), disciplina: "Química", antes: "Quarta, 2ª aula da manhã", depois: null, aulaId: null },
        { tipo: "incluida", turma: expect.objectContaining({ nome: "941B Manhã" }), disciplina: "Biologia", antes: null, depois: "Sexta, 1ª aula da manhã", aulaId: null },
      ])
      // Nada mudou no banco.
      expect(await db.select().from(schema.versaoHorario)).toEqual(versoes)
      expect(await db.select().from(schema.aula)).toEqual(aulas)
    })
  })

  it("mostra o mesmo que a importação grava", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      const pedido = payload(fisicaNa("Quinta", 3), { valeAPartirDe: "2026-09-01" })
      const previa = await previaDaNovaVersao(ctx, pedido)
      const gravada = await importarHorarioOficial(ctx, pedido)
      expect(gravada.mudancas.every((m) => m.tipo === "removida" || m.aulaId !== null)).toBe(true)
      expect(previa).toEqual({ ...gravada, mudancas: gravada.mudancas.map((m) => ({ ...m, aulaId: null })) })
    })
  })

  it("quem só consulta o horário oficial não pede a prévia", async () => {
    await emTransacao(async (db) => {
      await recusa(previaDaNovaVersao(await contextoDe(db, "joana.prado"), payload(horarioBase())), "sem_permissao")
    })
  })
})

describe("aula alterada por nova versão (RF027, RN20)", () => {
  it("herda a sala ajustada quando ela está livre na nova faixa", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await turmaComSala(db, ctx, "941A Manhã", "BPRI-1-03")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      await ajustarFisica(db, ctx.usuario.id, "BPRI-1-04")

      const r = await importarHorarioOficial(ctx, payload(fisicaNa("Quinta", 3), { valeAPartirDe: "2026-09-01" }))
      expect(r.mudancas.map((m) => [m.tipo, m.disciplina])).toEqual([["alterada", "Física"]])
      const fisica = await aulaAberta(db, "941A Manhã", "Física")
      expect([fisica.aula.diaSemana, fisica.sala, fisica.origem]).toEqual([4, "BPRI-1-04", "ajuste_disciplina"])
    })
  })

  it("fica sem sala e em conflito quando a sala está ocupada, e vira pendência", async () => {
    relogio("2026-09-10")
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      // A 941B ocupa a BPRI-1-04 na quarta, 2ª aula, com Química.
      await turmaComSala(db, ctx, "941A Manhã", "BPRI-1-03")
      await turmaComSala(db, ctx, "941B Manhã", "BPRI-1-04")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      await ajustarFisica(db, ctx.usuario.id, "BPRI-1-04")

      const r = await importarHorarioOficial(ctx, payload(fisicaNa("Quarta", 2), { valeAPartirDe: "2026-09-01" }))
      const fisica = await aulaAberta(db, "941A Manhã", "Física")
      expect(fisica.sala).toBeNull()
      expect(r.mudancas).toEqual([
        { tipo: "em_conflito", turma: expect.objectContaining({ nome: "941A Manhã" }), disciplina: "Física", antes: "Terça, 3ª aula da manhã", depois: "Quarta, 2ª aula da manhã", aulaId: fisica.aula.id },
      ])

      const { itens } = await pendenciasDoSemestre(ctx, { semestreId: await idDe(db, "semestre", "2026.2") })
      const daFisica = itens.filter((p) => p.aulaId === fisica.aula.id)
      expect(daFisica.map((p) => p.tipo)).toEqual(["conflito_nova_versao"])
      expect(daFisica[0].detalhe).toContain("não está livre na nova faixa")
    })
  })

  it("a aula a mais da disciplina, que não substituiu a que saiu, é aula sem sala comum", async () => {
    relogio("2026-09-10")
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      // As duas turmas têm a BPRI-1-03: a Química da 941B a ocupa na quarta, 2ª aula.
      await turmaComSala(db, ctx, "941A Manhã", "BPRI-1-03")
      await turmaComSala(db, ctx, "941B Manhã", "BPRI-1-03")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      await ajustarFisica(db, ctx.usuario.id, "BPRI-1-04")

      // A Física de terça, 3ª aula, sai; entram a de terça, 1ª aula (ligada a ela, fica na sala ajustada)
      // e a de quarta, 2ª aula (a mais, quer a BPRI-1-03, ocupada).
      const nova = [
        ...horarioBase().filter((l) => l.disciplina !== "Física"),
        linha({ disciplina: "Física", docente: "Ana Ribeiro", dia: "Terça", order: 1 }),
        linha({ disciplina: "Física", docente: "Ana Ribeiro", dia: "Quarta", order: 2 }),
      ]
      await importarHorarioOficial(ctx, payload(nova, { valeAPartirDe: "2026-09-01" }))
      const { itens } = await pendenciasDoSemestre(ctx, { semestreId: await idDe(db, "semestre", "2026.2") })
      const daFisica = itens.filter((p) => p.turma.nome === "941A Manhã" && p.detalhe.startsWith("Física"))
      expect(daFisica.map((p) => p.tipo)).toEqual(["aula_sem_sala"])
    })
  })

  it("no contraturno, é conflito só se a aula herdou a sala ajustada e ela está ocupada", async () => {
    relogio("2026-09-10")
    for (const ajustada of [true, false]) {
      await emTransacao(async (db) => {
        const ctx = await contextoDe(db, "marina.costa")
        await turmaComSala(db, ctx, "941A Manhã", "BPRI-1-03")
        // A 951A, da tarde, ocupa a BPRI-1-04 na quinta, 2ª aula da tarde.
        const tarde = await incluirTurma(ctx, { semestreId: await idDe(db, "semestre", "2026.2"), cursoId: await idDe(db, "curso", "DS"), turnoId: 2, nome: "951A Tarde" })
        const sala04 = await idDe(db, "sala", "BPRI-1-04")
        await comAutor(db, ctx.usuario.id, async (tx) => {
          await tx.update(schema.turma).set({ salaReferenciaId: sala04 }).where(eq(schema.turma.id, tarde.id))
          await tx.insert(schema.turmaSalaReferencia).values({ turmaId: tarde.id, salaId: sala04, vigenteDesde: "2026-08-03" })
        })
        const quintaTarde = { turno: "Tarde" as const, dia: "Quinta" as const, order: 2, inicio: "13:50", fim: "14:40" }
        const da951 = { ...horarioBase()[3], schoolClass: "951A", ...quintaTarde, disciplina: "Química" }
        await importarHorarioOficial(ctx, payload([...horarioBase(), da951]))
        if (ajustada) await ajustarFisica(db, ctx.usuario.id, "BPRI-1-04")

        // A Física de terça vai para a quinta à tarde: contraturno da 941A.
        const nova = horarioBase().map((l) => (l.disciplina === "Física" ? { ...l, ...quintaTarde } : l))
        const r = await importarHorarioOficial(ctx, payload([...nova, da951], { valeAPartirDe: "2026-09-01" }))
        const fisica = await aulaAberta(db, "941A Manhã", "Física")
        expect(r.mudancas.find((m) => m.disciplina === "Física")?.tipo).toBe(ajustada ? "em_conflito" : "alterada")
        const { itens } = await pendenciasDoSemestre(ctx, { semestreId: await idDe(db, "semestre", "2026.2") })
        expect(itens.filter((p) => p.aulaId === fisica.aula.id).map((p) => p.tipo)).toEqual([ajustada ? "conflito_nova_versao" : "aula_sem_sala"])
      })
    }
  })

  it("a aula que recebeu sala na versão e a perdeu depois, à mão, não é conflito", async () => {
    relogio("2026-09-10")
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await comAutor(db, ctx.usuario.id, async (tx) => {
        await tx.update(schema.semestre).set({ situacao: "encerrado" }).where(eq(schema.semestre.codigo, "2026.1"))
        await tx.update(schema.semestre).set({ situacao: "de_trabalho" }).where(eq(schema.semestre.codigo, "2026.2"))
      })
      await turmaComSala(db, ctx, "941A Manhã", "BPRI-1-03")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      // A Física está encaixada na BPRI-1-04.
      const antiga = await aulaAberta(db, "941A Manhã", "Física")
      const sala04 = await idDe(db, "sala", "BPRI-1-04")
      await comAutor(db, ctx.usuario.id, (tx) =>
        tx.update(schema.alocacao).set({ salaId: sala04, origem: "encaixe" }).where(eq(schema.alocacao.aulaId, antiga.aula.id)),
      )

      // A nova versão leva a Física para a quinta: ela herda o encaixe, livre, desde hoje.
      await importarHorarioOficial(ctx, payload(fisicaNa("Quinta", 3)))
      const nova = await aulaAberta(db, "941A Manhã", "Física")
      expect([nova.sala, nova.origem]).toEqual(["BPRI-1-04", "encaixe"])
      // Uma semana depois, alguém solta o encaixe: a aula fica sem sala, mas não por causa da versão.
      await soltarAula(ctx, { aulaId: nova.aula.id, aPartirDe: "2026-09-17" })
      relogio("2026-09-20")
      const { itens } = await pendenciasDoSemestre(ctx, { semestreId: await idDe(db, "semestre", "2026.2") })
      expect(itens.filter((p) => p.aulaId === nova.aula.id).map((p) => p.tipo)).toEqual(["aula_sem_sala"])
    })
  })

  it("soltar o encaixe desde o primeiro dia da versão apaga a alocação, e a aula não vira conflito", async () => {
    relogio("2026-09-10")
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await comAutor(db, ctx.usuario.id, async (tx) => {
        await tx.update(schema.semestre).set({ situacao: "encerrado" }).where(eq(schema.semestre.codigo, "2026.1"))
        await tx.update(schema.semestre).set({ situacao: "de_trabalho" }).where(eq(schema.semestre.codigo, "2026.2"))
      })
      await turmaComSala(db, ctx, "941A Manhã", "BPRI-1-03")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      const antiga = await aulaAberta(db, "941A Manhã", "Física")
      const sala04 = await idDe(db, "sala", "BPRI-1-04")
      await comAutor(db, ctx.usuario.id, (tx) =>
        tx.update(schema.alocacao).set({ salaId: sala04, origem: "encaixe" }).where(eq(schema.alocacao.aulaId, antiga.aula.id)),
      )

      // A versão vale desde hoje, e a Física herda o encaixe nesse dia.
      await importarHorarioOficial(ctx, payload(fisicaNa("Quinta", 3)))
      const nova = await aulaAberta(db, "941A Manhã", "Física")
      expect([nova.aula.vigenteDesde, nova.sala, nova.origem]).toEqual(["2026-09-10", "BPRI-1-04", "encaixe"])
      // Soltar no mesmo dia apaga a alocação: não sobra linha que diga que a importação deu a sala.
      await soltarAula(ctx, { aulaId: nova.aula.id, aPartirDe: "2026-09-10" })
      expect(await db.select().from(schema.alocacao).where(eq(schema.alocacao.aulaId, nova.aula.id))).toEqual([])
      const { itens } = await pendenciasDoSemestre(ctx, { semestreId: await idDe(db, "semestre", "2026.2") })
      expect(itens.filter((p) => p.aulaId === nova.aula.id).map((p) => p.tipo)).toEqual(["aula_sem_sala"])
    })
  })

  it("aula sem sala que não veio de uma versão continua como aula sem sala", async () => {
    relogio("2026-09-10")
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await turmaComSala(db, ctx, "941A Manhã", "BPRI-1-03")
      await turmaComSala(db, ctx, "941B Manhã", "BPRI-1-03")
      // As duas turmas com a mesma sala: a aula de quarta da 941B fica sem sala só se chocar.
      await importarHorarioOficial(ctx, payload([...horarioBase(), { ...horarioBase()[3], schoolClass: "941A", dia: "Quarta", order: 2, disciplina: "Artes" }]))
      const { itens } = await pendenciasDoSemestre(ctx, { semestreId: await idDe(db, "semestre", "2026.2") })
      expect(itens.some((p) => p.tipo === "conflito_nova_versao")).toBe(false)
      expect(itens.some((p) => p.tipo === "aula_sem_sala")).toBe(true)
    })
  })

  it("aula de laboratório recebe o laboratório novo, sem herdar o ajuste", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await turmaComSala(db, ctx, "941A Manhã", "BPRI-1-03")
      await importarHorarioOficial(ctx, payload(horarioBase()))
      await ajustarFisica(db, ctx.usuario.id, "BPRI-1-04")

      const noLab = horarioBase().map((l) => (l.disciplina === "Física" ? { ...l, dia: "Quinta" as const, lab: "LAB. 1-02 (40)" } : l))
      await importarHorarioOficial(ctx, payload(noLab, { valeAPartirDe: "2026-09-01" }))
      const fisica = await aulaAberta(db, "941A Manhã", "Física")
      expect([fisica.sala, fisica.origem]).toEqual(["BINF-1-02", "horario_oficial"])
    })
  })

  it("laboratório pelo código da sala também recebe a sala (planilha modelo)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const comLab = horarioBase().map((l) => (l.disciplina === "Física" ? { ...l, lab: "BINF-1-03" } : l))
      await importarHorarioOficial(ctx, payload(comLab, { formato: "planilha" }))
      const fisica = await aulaAberta(db, "941A Manhã", "Física")
      expect([fisica.sala, fisica.origem]).toEqual(["BINF-1-03", "horario_oficial"])
    })
  })
})

describe("eventualidades da nova versão (RN57)", () => {
  it("a eventualidade cuja aula saiu aparece no resultado", async () => {
    relogio("2026-09-10")
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      await comAutor(db, ctx.usuario.id, async (tx) => {
        await tx.update(schema.semestre).set({ situacao: "encerrado" }).where(eq(schema.semestre.codigo, "2026.1"))
        await tx.update(schema.semestre).set({ situacao: "de_trabalho" }).where(eq(schema.semestre.codigo, "2026.2"))
      })
      await importarHorarioOficial(ctx, payload(horarioBase()))
      const fisica = await aulaAberta(db, "941A Manhã", "Física")
      const faixas = await db.select().from(schema.aulaFaixa).where(eq(schema.aulaFaixa.aulaId, fisica.aula.id))
      // Terça, 15/09: a Física não vai ocorrer.
      const ev = await registrarEventualidade(ctx, {
        tipo: "aula_nao_ocorre",
        aulaId: fisica.aula.id,
        data: "2026-09-15",
        faixaIds: faixas.map((f) => f.faixaHorarioId),
        motivo: "Feriado municipal",
      })

      const previa = await previaDaNovaVersao(ctx, payload(fisicaNa("Quinta", 3)))
      expect(previa.eventualidadesSemOcorrencia).toEqual([
        { id: ev.id, data: "2026-09-15", turma: expect.objectContaining({ nome: "941A Manhã" }), descricao: expect.stringContaining("Física") },
      ])
    })
  })
})

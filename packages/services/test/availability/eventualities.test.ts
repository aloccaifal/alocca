/**
 * Eventualidades (UC33, UC35 a UC38): exceção, troca de sala numa data,
 * remanejamento, desfazer e a pendência da eventualidade sem ocorrência. As
 * gravações usam uma turma do 2026.2 e datas de hoje (22/11/2026) em diante.
 */
import { type Executor, schema } from "@aloca/database"
import { and, eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import type { Contexto } from "../../src/context"
import type { EntradaInvalida } from "../../src/errors"
import { incluirTurma } from "../../src/allocation/classes"
import { pendenciasDoSemestre } from "../../src/allocation/fits"
import { alterarAula, incluirAula } from "../../src/allocation/lessons"
import { ajustarSalaDaDisciplina } from "../../src/allocation/adjustments"
import { alocarSalaDeReferencia } from "../../src/allocation/reference-room"
import { incluirDisciplina } from "../../src/allocation/subjects"
import { agendaDoDia } from "../../src/availability/agenda"
import { alterarReserva, registrarReserva } from "../../src/availability/bookings"
import { ondeEstaATurma } from "../../src/availability/class-whereabouts"
import {
  alterarMotivoDaEventualidade,
  desfazerEventualidade,
  eventualidadesDoPeriodo,
  previaDoDesfazer,
  registrarEventualidade,
} from "../../src/availability/eventualities"
import { marcarDiaSemAula } from "../../src/semesters/school-days"
import { fixarHoje, recusa, usarBancoDeDemonstracao } from "../support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()
fixarHoje()

const SEGUNDA = "2026-11-23"
const TERCA = "2026-11-24"
const QUARTA = "2026-11-25"
const QUINTA = "2026-11-26"

async function idDe(db: Executor, tabela: "semestre" | "curso" | "sala", valor: string) {
  const t = schema[tabela]
  const coluna = tabela === "semestre" ? schema.semestre.codigo : tabela === "curso" ? schema.curso.sigla : schema.sala.codigo
  const [linha] = await db.select({ id: t.id }).from(t).where(eq(coluna, valor))
  return linha.id
}

async function faixas(db: Executor, turnoId: number, ordens: number[]) {
  const semestreId = await idDe(db, "semestre", "2026.2")
  const linhas = await db
    .select({ id: schema.faixaHorario.id, ordem: schema.faixaHorario.ordem })
    .from(schema.faixaHorario)
    .where(and(eq(schema.faixaHorario.semestreId, semestreId), eq(schema.faixaHorario.turnoId, turnoId)))
  return ordens.map((o) => linhas.find((l) => l.ordem === o)!.id)
}

/**
 * A 931C de DS, de manhã, na BPRI-1-03: Matemática na segunda (1ª e 2ª) e na
 * terça (3ª e 4ª), e Física na quarta (2ª).
 */
async function turmaNaSala(ctx: Contexto, db: Executor, nome = "931C", sala = "BPRI-1-03") {
  const semestreId = await idDe(db, "semestre", "2026.2")
  const turma = await incluirTurma(ctx, { semestreId, cursoId: await idDe(db, "curso", "DS"), turnoId: 1, nome })
  let detalhe = await incluirDisciplina(ctx, { turmaId: turma.id, nome: "Matemática" })
  detalhe = await incluirDisciplina(ctx, { turmaId: turma.id, nome: "Física" })
  const dt = (n: string) => detalhe.disciplinas.find((d) => d.disciplina.nome === n)!.id
  const segunda = await incluirAula(ctx, { disciplinaTurmaId: dt("Matemática"), diaSemana: 1, faixaIds: await faixas(db, 1, [1, 2]) })
  const terca = await incluirAula(ctx, { disciplinaTurmaId: dt("Matemática"), diaSemana: 2, faixaIds: await faixas(db, 1, [3, 4]) })
  const quarta = await incluirAula(ctx, { disciplinaTurmaId: dt("Física"), diaSemana: 3, faixaIds: await faixas(db, 1, [2]) })
  const salaId = await idDe(db, "sala", sala)
  await alocarSalaDeReferencia(ctx, { turmaId: turma.id, salaId, confirmarCapacidade: true })
  return { turmaId: turma.id, semestreId, salaId, segunda: segunda.aula, terca: terca.aula, quarta: quarta.aula }
}

/** O uso visto na prévia do desfazer, como a tela manda de volta (RN40). */
const visto = (x: { tipo: UsoVisto["tipo"]; referenciaId: number; sala: { id: number }; faixa: { id: number } }): UsoVisto => ({
  tipo: x.tipo,
  referenciaId: x.referenciaId,
  salaId: x.sala.id,
  faixaId: x.faixa.id,
})
type UsoVisto = NonNullable<Parameters<typeof desfazerEventualidade>[1]["conflitosVistos"]>[number]

const celulasDa = async (ctx: Contexto, data: string, salaId: number) => (await agendaDoDia(ctx, { data, salaId, turnoId: 1 })).salas[0].celulas

describe("exceção (UC35; RF082, RF083; RN34, RN35, RN54)", () => {
  it("frees only the slot of the class that will not happen, only on that date", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const t = await turmaNaSala(ctx, db)
      const ev = await registrarEventualidade(ctx, {
        tipo: "aula_nao_ocorre",
        aulaId: t.segunda.id,
        data: SEGUNDA,
        faixaIds: [t.segunda.faixas[0].id],
        motivo: "Docente em capacitação",
      })
      expect(ev).toMatchObject({
        tipo: "aula_nao_ocorre",
        situacao: "ativa",
        data: SEGUNDA,
        turma: { nome: "931C" },
        turno: { nome: "Manhã" },
        disciplina: "Matemática",
        faixas: [{ ordem: 1 }],
        salaLiberada: { codigo: "BPRI-1-03" },
        semOcorrencia: false,
        registrada: { por: "Marina Costa" },
        desfeita: null,
        podeDesfazer: true,
      })
      const naData = await celulasDa(ctx, SEGUNDA, t.salaId)
      expect(naData[0]).toMatchObject({ usos: [], livrePor: [{ tipo: "aula_nao_ocorre", eventualidadeId: ev.id, disciplina: "Matemática" }] })
      expect(naData[1].usos).toMatchObject([{ tipo: "aula", turma: { nome: "931C" } }])
      // Na segunda seguinte, a aula volta (RN35).
      expect((await celulasDa(ctx, "2026-11-30", t.salaId))[0].usos).toMatchObject([{ tipo: "aula" }])

      const outra = await recusa(
        registrarEventualidade(ctx, { tipo: "aula_nao_ocorre", aulaId: t.segunda.id, data: SEGUNDA, faixaIds: t.segunda.faixas.map((f) => f.id), motivo: "Outro" }),
        "regra",
      )
      expect(outra).toMatchObject({
        regra: "RN54",
        message: "A Matemática da 931C já tem aula que não vai ocorrer em 23/11/2026 (Docente em capacitação). Desfaça a eventualidade antes de registrar outra (RN54).",
      })
    })
  })

  it("takes the class out of the room for the whole shift, and refuses a class exception on top of it", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const t = await turmaNaSala(ctx, db)
      const fora = await registrarEventualidade(ctx, { tipo: "turma_fora", turmaId: t.turmaId, data: TERCA, motivo: "Visita técnica" })
      expect(fora).toMatchObject({ tipo: "turma_fora", disciplina: null, faixas: [], turno: { nome: "Manhã" }, salaLiberada: { codigo: "BPRI-1-03" } })
      const celulas = await celulasDa(ctx, TERCA, t.salaId)
      expect(celulas.slice(2, 4).map((x) => [x.usos.length, x.livrePor[0]?.tipo])).toEqual([
        [0, "turma_fora"],
        [0, "turma_fora"],
      ])
      const erro = await recusa(
        registrarEventualidade(ctx, { tipo: "aula_nao_ocorre", aulaId: t.terca.id, data: TERCA, faixaIds: [t.terca.faixas[0].id], motivo: "x" }),
        "regra",
      )
      expect(erro.message).toBe("A 931C já está fora numa data em 24/11/2026 (Visita técnica): as aulas dela não ocorrem. Desfaça a exceção antes de registrar outra (RN54).")
      const semAula = await recusa(registrarEventualidade(ctx, { tipo: "turma_fora", turmaId: t.turmaId, data: QUINTA, motivo: "x" }), "regra")
      expect(semAula.message).toBe("A 931C não tem aula na manhã de 26/11/2026.")
    })
  })

  it("frees the room the class's lessons use in the shift, and the room filter finds it", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const t = await turmaNaSala(ctx, db)
      // Matemática, a única aula da terça de manhã, vai para a BPRI-1-11; a sala de referência segue a BPRI-1-03.
      const outra = await idDe(db, "sala", "BPRI-1-11")
      const [{ disciplinaTurmaId }] = await db.select({ disciplinaTurmaId: schema.aula.disciplinaTurmaId }).from(schema.aula).where(eq(schema.aula.id, t.terca.id))
      await ajustarSalaDaDisciplina(ctx, { disciplinaTurmaId, salaId: outra, confirmarCapacidade: true })
      const fora = await registrarEventualidade(ctx, { tipo: "turma_fora", turmaId: t.turmaId, data: TERCA, motivo: "Visita técnica" })
      expect(fora.salaLiberada).toMatchObject({ codigo: "BPRI-1-11" })
      const porSala = async (salaId: number) => (await eventualidadesDoPeriodo(ctx, { de: TERCA, ate: TERCA, salaId })).eventualidades.map((e) => e.id)
      expect(await porSala(outra)).toEqual([fora.id])
      expect(await porSala(t.salaId)).toEqual([])
    })
  })

  it("finds the class away by either room of a split class", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const t = await turmaNaSala(ctx, db)
      // A turma dividida: o horário oficial põe Matemática da terça também na BPRI-1-11.
      const segunda = await idDe(db, "sala", "BPRI-1-11")
      await db.insert(schema.alocacao).values({ aulaId: t.terca.id, salaId: segunda, origem: "horario_oficial", vigenteDesde: TERCA, confirmadaPor: ctx.usuario.id })
      const fora = await registrarEventualidade(ctx, { tipo: "turma_fora", turmaId: t.turmaId, data: TERCA, motivo: "Visita técnica" })
      // A sala de referência é a que aparece; o filtro acha a eventualidade pelas duas.
      expect(fora.salaLiberada).toMatchObject({ codigo: "BPRI-1-03" })
      const porSala = async (salaId: number) => (await eventualidadesDoPeriodo(ctx, { de: TERCA, ate: TERCA, salaId })).eventualidades.map((e) => e.id)
      expect(await porSala(segunda)).toEqual([fora.id])
      expect(await porSala(t.salaId)).toEqual([fora.id])
    })
  })

  it("refuses a past date, a day without classes and a date the class does not happen (RN56, RN58)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const t = await turmaNaSala(ctx, db)
      const pedido = { tipo: "aula_nao_ocorre" as const, aulaId: t.segunda.id, faixaIds: [t.segunda.faixas[0].id], motivo: "x" }
      const passada = await recusa(registrarEventualidade(ctx, { ...pedido, data: "2026-11-16" }), "regra")
      expect(passada).toMatchObject({ regra: "RN56", message: "A data 16/11/2026 já passou: datas passadas são só para consulta (RN56)." })
      await marcarDiaSemAula(ctx, { data: "2026-11-30", motivo: "Recesso" })
      const semAula = await recusa(registrarEventualidade(ctx, { ...pedido, data: "2026-11-30" }), "regra")
      expect(semAula).toMatchObject({ regra: "RN58", message: "30/11/2026 é dia sem aula (Recesso): a agenda só aceita reservas nessa data (RN58)." })
      const outroDia = await recusa(registrarEventualidade(ctx, { ...pedido, data: TERCA }), "regra")
      expect(outroDia.message).toBe("A aula não acontece em 24/11/2026: ela é na segunda-feira.")
      const outraFaixa = await recusa(registrarEventualidade(ctx, { ...pedido, data: SEGUNDA, faixaIds: [t.terca.faixas[0].id] }), "regra")
      expect(outraFaixa.message).toBe("Escolha faixas de horário da própria aula.")
    })
  })
})

describe("troca de sala numa data (UC36; RF120; RN31, RN35)", () => {
  it("takes the class to another room only on that date", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const t = await turmaNaSala(ctx, db)
      const destino = await idDe(db, "sala", "BPRI-1-04")
      const troca = await registrarEventualidade(ctx, {
        tipo: "troca_na_data",
        aulaId: t.segunda.id,
        data: SEGUNDA,
        faixaIds: t.segunda.faixas.map((f) => f.id),
        salaId: destino,
        motivo: "Ar-condicionado em manutenção",
      })
      expect(troca).toMatchObject({ salaLiberada: { codigo: "BPRI-1-03" }, salaDestino: { codigo: "BPRI-1-04" } })
      expect((await celulasDa(ctx, SEGUNDA, destino))[0].usos).toMatchObject([
        { tipo: "troca_na_data", eventualidadeId: troca.id, turma: { nome: "931C" }, disciplina: "Matemática", salaDeOrigem: "BPRI-1-03" },
      ])
      expect((await celulasDa(ctx, SEGUNDA, t.salaId))[0]).toMatchObject({ usos: [], livrePor: [{ tipo: "troca_na_data", salaDestino: "BPRI-1-04" }] })
      expect((await celulasDa(ctx, "2026-11-30", t.salaId))[0].usos).toMatchObject([{ tipo: "aula" }])
      const onde = await ondeEstaATurma(ctx, { turmaId: t.turmaId, data: SEGUNDA })
      expect(onde.ocorrencias).toMatchObject([{ disciplina: "Matemática", situacao: "troca_na_data", salas: [{ codigo: "BPRI-1-04" }], faixas: [{ ordem: 1 }, { ordem: 2 }] }])
    })
  })

  it("RF048: refuses a room with a use in the slot, saying which booking, date and slot, and the room the class already has (RN31)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const t = await turmaNaSala(ctx, db)
      const ocupada = await idDe(db, "sala", "BPRI-1-11")
      await registrarReserva(ctx, {
        salaId: ocupada,
        faixaIds: [t.segunda.faixas[1].id],
        quando: { repeticao: "uma_data", data: SEGUNDA },
        responsavelNome: "Grêmio estudantil",
        responsavelVinculo: "discentes",
        finalidade: "outra",
        participantesPrevistos: 20,
      })
      const pedido = { tipo: "troca_na_data" as const, aulaId: t.segunda.id, data: SEGUNDA, faixaIds: t.segunda.faixas.map((f) => f.id), motivo: "x" }
      const conflito = await recusa(registrarEventualidade(ctx, { ...pedido, salaId: ocupada }), "conflito")
      expect(conflito).toMatchObject({
        regra: "RN31",
        message: "A BPRI-1-11 já tem uso em 23/11/2026 nessa faixa de horário (RN31): Reserva: Outra (Grêmio estudantil), em 23/11/2026, 2ª aula da manhã. Escolha outra sala.",
      })
      expect((await recusa(registrarEventualidade(ctx, { ...pedido, salaId: t.salaId }), "regra")).message).toBe("A aula já está na BPRI-1-03 em 23/11/2026.")
    })
  })

  it("RF048: the swap on a date into a room with another class says the class, subject, day and slots of that class (RN31)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const t = await turmaNaSala(ctx, db)
      // A 932C está na BPRI-1-11 com Matemática na segunda, 1ª e 2ª aulas da manhã, como a 931C.
      const outra = await turmaNaSala(ctx, db, "932C", "BPRI-1-11")
      const pedido = { tipo: "troca_na_data" as const, aulaId: t.segunda.id, data: SEGUNDA, faixaIds: t.segunda.faixas.map((f) => f.id), motivo: "x" }
      const conflito = await recusa(registrarEventualidade(ctx, { ...pedido, salaId: outra.salaId }), "conflito")
      expect(conflito).toMatchObject({
        regra: "RN31",
        message: "A BPRI-1-11 já tem uso em 23/11/2026 nessa faixa de horário (RN31): 932C · Matemática, segunda-feira, 1ª e 2ª aulas da manhã. Escolha outra sala.",
      })
    })
  })
})

describe("remanejamento de aula (UC37; RF121)", () => {
  it("frees the original slot and takes the class to the destination date, slot and room", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const t = await turmaNaSala(ctx, db)
      const destino = await idDe(db, "sala", "BPRI-1-11")
      const [terceira] = await faixas(db, 1, [3])
      const rem = await registrarEventualidade(ctx, {
        tipo: "remanejamento",
        aulaId: t.quarta.id,
        data: QUARTA,
        faixaIds: [t.quarta.faixas[0].id],
        dataDestino: QUINTA,
        faixaDestinoIds: [terceira],
        salaId: destino,
        motivo: "Reposição",
      })
      expect(rem).toMatchObject({ dataDestino: QUINTA, faixasDestino: [{ ordem: 3 }], salaDestino: { codigo: "BPRI-1-11" } })
      expect((await celulasDa(ctx, QUARTA, t.salaId))[1]).toMatchObject({ usos: [], livrePor: [{ tipo: "remanejamento", para: { data: QUINTA, sala: "BPRI-1-11" } }] })
      expect((await celulasDa(ctx, QUINTA, destino))[2].usos).toMatchObject([
        { tipo: "remanejamento", turma: { nome: "931C" }, disciplina: "Física", de: { data: QUARTA, faixas: [{ ordem: 2 }] } },
      ])
      expect((await ondeEstaATurma(ctx, { turmaId: t.turmaId, data: QUINTA })).ocorrencias).toMatchObject([
        { aulaId: null, situacao: "chega_remanejada", salas: [{ codigo: "BPRI-1-11" }], remanejamento: { data: QUARTA } },
      ])
      // Aparece no período pela data de origem e pela de destino.
      expect((await eventualidadesDoPeriodo(ctx, { de: QUINTA, ate: QUINTA })).eventualidades.map((e) => e.id)).toEqual([rem.id])
    })
  })

  it("refuses a destination where the class already has a lesson, a day without classes or another number of slots", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const t = await turmaNaSala(ctx, db)
      const pedido = {
        tipo: "remanejamento" as const,
        aulaId: t.quarta.id,
        data: QUARTA,
        faixaIds: [t.quarta.faixas[0].id],
        salaId: await idDe(db, "sala", "BPRI-1-11"),
        motivo: "Reposição",
      }
      const choque = await recusa(registrarEventualidade(ctx, { ...pedido, dataDestino: "2026-11-30", faixaDestinoIds: await faixas(db, 1, [1]) }), "regra")
      expect(choque.message).toBe("A 931C já tem Matemática nesse horário em 30/11/2026.")
      await marcarDiaSemAula(ctx, { data: "2026-12-04", motivo: "Recesso" })
      const semAula = await recusa(registrarEventualidade(ctx, { ...pedido, dataDestino: "2026-12-04", faixaDestinoIds: await faixas(db, 1, [1]) }), "regra")
      expect(semAula.regra).toBe("RN58")
      const duas = await recusa(registrarEventualidade(ctx, { ...pedido, dataDestino: QUINTA, faixaDestinoIds: await faixas(db, 1, [1, 2]) }), "regra")
      expect(duas.message).toBe("Escolha 1 faixa de destino, como a aula que muda.")
      // Na mesma data, a faixa que a própria aula deixa pode ser o destino.
      const mesmaData = await registrarEventualidade(ctx, { ...pedido, dataDestino: QUARTA, faixaDestinoIds: await faixas(db, 1, [5]) })
      expect(mesmaData.faixasDestino).toMatchObject([{ ordem: 5 }])
    })
  })

  it("refuses the class away in a shift where a moved lesson arrives", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const t = await turmaNaSala(ctx, db)
      // Física da quarta vai para a 3ª aula da segunda seguinte, que já tem Matemática na 1ª e na 2ª.
      await registrarEventualidade(ctx, {
        tipo: "remanejamento",
        aulaId: t.quarta.id,
        data: QUARTA,
        faixaIds: [t.quarta.faixas[0].id],
        dataDestino: "2026-11-30",
        faixaDestinoIds: await faixas(db, 1, [3]),
        salaId: await idDe(db, "sala", "BPRI-1-11"),
        motivo: "Reposição",
      })
      const fora = await recusa(registrarEventualidade(ctx, { tipo: "turma_fora", turmaId: t.turmaId, data: "2026-11-30", motivo: "Visita técnica" }), "regra")
      expect(fora.message).toBe(
        "A 931C recebe Física remanejada na manhã de 30/11/2026 (Reposição). Desfaça o remanejamento antes de registrar a turma fora.",
      )
    })
  })
})

describe("desfazer (UC38; RF084; RN40, RN55)", () => {
  it("undoes without deleting, and the class is back on the date", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const t = await turmaNaSala(ctx, db)
      const ev = await registrarEventualidade(ctx, { tipo: "aula_nao_ocorre", aulaId: t.segunda.id, data: SEGUNDA, faixaIds: [t.segunda.faixas[0].id], motivo: "x" })
      const previa = await previaDoDesfazer(ctx, { id: ev.id })
      expect(previa).toMatchObject({ voltam: [{ disciplina: "Matemática", sala: { codigo: "BPRI-1-03" }, faixas: [{ ordem: 1 }] }], conflitos: [], precisaConfirmar: false, aviso: null })
      const desfeita = await desfazerEventualidade(ctx, { id: ev.id })
      expect(desfeita).toMatchObject({ situacao: "desfeita", desfeita: { por: "Marina Costa" }, podeDesfazer: false })
      expect((await celulasDa(ctx, SEGUNDA, t.salaId))[0].usos).toMatchObject([{ tipo: "aula" }])
      expect((await eventualidadesDoPeriodo(ctx, { de: SEGUNDA, ate: SEGUNDA, situacao: "desfeita" })).eventualidades.map((e) => e.id)).toEqual([ev.id])
      expect((await recusa(desfazerEventualidade(ctx, { id: ev.id }), "regra")).message).toBe("A eventualidade já foi desfeita.")
      // A ocorrência volta a aceitar uma eventualidade (RN54).
      await registrarEventualidade(ctx, { tipo: "aula_nao_ocorre", aulaId: t.segunda.id, data: SEGUNDA, faixaIds: [t.segunda.faixas[0].id], motivo: "y" })
    })
  })

  it("warns about the reservation made in the freed slots and undoes only with the warning seen (RN40)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const t = await turmaNaSala(ctx, db)
      const fora = await registrarEventualidade(ctx, { tipo: "turma_fora", turmaId: t.turmaId, data: TERCA, motivo: "Visita técnica" })
      const reservar = (ordem: number, nome: string) =>
        registrarReserva(ctx, {
          salaId: t.salaId,
          faixaIds: [t.terca.faixas[ordem].id],
          quando: { repeticao: "uma_data", data: TERCA },
          responsavelNome: nome,
          responsavelVinculo: "setor do campus",
          finalidade: "evento",
          participantesPrevistos: 20,
        })
      await reservar(0, "Coordenação de Turismo")
      const previa = await previaDoDesfazer(ctx, { id: fora.id })
      expect(previa).toMatchObject({ precisaConfirmar: true, conflitos: [{ tipo: "reserva", sala: { codigo: "BPRI-1-03" }, faixa: { ordem: 3 } }] })
      expect(previa.aviso).toBe(
        "Reserva: Evento (Coordenação de Turismo), na BPRI-1-03, 3ª aula da manhã, usa as faixas de horário que a eventualidade liberou. Avise quem reservou ou troque a reserva de sala antes (RN40).",
      )
      expect((await recusa(desfazerEventualidade(ctx, { id: fora.id }), "regra")).regra).toBe("RN40")
      const vistos = previa.conflitos.map(visto)
      // Depois da prévia, outra reserva na 4ª aula: o que o servidor viu não basta.
      await reservar(1, "Grêmio estudantil")
      await recusa(desfazerEventualidade(ctx, { id: fora.id, conflitosVistos: vistos }), "regra")
      const nova = (await previaDoDesfazer(ctx, { id: fora.id })).conflitos.map(visto)
      expect((await desfazerEventualidade(ctx, { id: fora.id, conflitosVistos: nova })).situacao).toBe("desfeita")
      // A aula e a reserva ficam na mesma faixa: a agenda mostra o conflito.
      expect((await celulasDa(ctx, TERCA, t.salaId))[2].usos.map((u) => u.tipo).sort()).toEqual(["aula", "reserva"])
    })
  })

  it("does not count the move's own destination as a conflict when undoing a move in the same room and date", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const t = await turmaNaSala(ctx, db)
      // Matemática da terça sai da 3ª e da 4ª para a 4ª e a 5ª, na mesma sala: a 4ª fica nas duas pontas.
      const rem = await registrarEventualidade(ctx, {
        tipo: "remanejamento",
        aulaId: t.terca.id,
        data: TERCA,
        faixaIds: t.terca.faixas.map((f) => f.id),
        dataDestino: TERCA,
        faixaDestinoIds: await faixas(db, 1, [4, 5]),
        salaId: t.salaId,
        motivo: "Ajuste de horário",
      })
      // Onde está a turma: a aula que saiu das faixas não está em sala nenhuma; a que chega, na sala.
      expect((await ondeEstaATurma(ctx, { turmaId: t.turmaId, data: TERCA })).ocorrencias).toMatchObject([
        { situacao: "remanejada", salas: [], faixas: [{ ordem: 3 }, { ordem: 4 }] },
        { situacao: "chega_remanejada", salas: [{ codigo: "BPRI-1-03" }], faixas: [{ ordem: 4 }, { ordem: 5 }] },
      ])
      const previa = await previaDoDesfazer(ctx, { id: rem.id })
      expect(previa).toMatchObject({ conflitos: [], precisaConfirmar: false, aviso: null })
      expect((await desfazerEventualidade(ctx, { id: rem.id })).situacao).toBe("desfeita")
    })
  })

  it("refuses to bring a lesson back to a slot the class now uses", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const t = await turmaNaSala(ctx, db)
      // A 1ª aula de Matemática da segunda não ocorre, e Física da quarta vem para essa faixa.
      const cancelada = await registrarEventualidade(ctx, { tipo: "aula_nao_ocorre", aulaId: t.segunda.id, data: SEGUNDA, faixaIds: [t.segunda.faixas[0].id], motivo: "Docente em capacitação" })
      await registrarEventualidade(ctx, {
        tipo: "remanejamento",
        aulaId: t.quarta.id,
        data: QUARTA,
        faixaIds: [t.quarta.faixas[0].id],
        dataDestino: SEGUNDA,
        faixaDestinoIds: [t.segunda.faixas[0].id],
        salaId: await idDe(db, "sala", "BPRI-1-11"),
        motivo: "Reposição",
      })
      const mensagem =
        "A 931C já tem Física nesse horário em 23/11/2026, e a aula não pode voltar para ele. Desfaça antes o que levou Física para essa faixa."
      expect((await recusa(previaDoDesfazer(ctx, { id: cancelada.id }), "regra")).message).toBe(mensagem)
      expect((await recusa(desfazerEventualidade(ctx, { id: cancelada.id }), "regra")).message).toBe(mensagem)
    })
  })

  it("refuses the undo when a reservation seen in the preview moved to another slot (RN40)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const t = await turmaNaSala(ctx, db)
      const cancelada = await registrarEventualidade(ctx, { tipo: "aula_nao_ocorre", aulaId: t.terca.id, data: TERCA, faixaIds: t.terca.faixas.map((f) => f.id), motivo: "x" })
      const dados = { responsavelNome: "Grêmio estudantil", responsavelVinculo: "setor do campus", finalidade: "evento" as const, participantesPrevistos: 20 }
      const { reservas } = await registrarReserva(ctx, { salaId: t.salaId, faixaIds: [t.terca.faixas[0].id], quando: { repeticao: "uma_data", data: TERCA }, ...dados })
      const vistos = (await previaDoDesfazer(ctx, { id: cancelada.id })).conflitos.map(visto)
      expect(vistos).toHaveLength(1)
      // A mesma reserva (mesmo id) passa a ocupar também a 4ª aula depois da prévia.
      await alterarReserva(ctx, { escopo: "data", id: reservas[0].id, salaId: t.salaId, data: TERCA, faixaIds: t.terca.faixas.map((f) => f.id), ...dados })
      expect((await recusa(desfazerEventualidade(ctx, { id: cancelada.id, conflitosVistos: vistos }), "regra")).regra).toBe("RN40")
      const todos = (await previaDoDesfazer(ctx, { id: cancelada.id })).conflitos.map(visto)
      expect(todos).toHaveLength(2)
      expect((await desfazerEventualidade(ctx, { id: cancelada.id, conflitosVistos: todos })).situacao).toBe("desfeita")
    })
  })
})

describe("alterar o motivo da exceção (UC35)", () => {
  it("changes only the reason, and the change goes to the history", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const t = await turmaNaSala(ctx, db)
      const ev = await registrarEventualidade(ctx, { tipo: "turma_fora", turmaId: t.turmaId, data: TERCA, motivo: "Visita" })
      const alterada = await alterarMotivoDaEventualidade(ctx, { id: ev.id, motivo: "  Visita técnica à usina " })
      expect(alterada).toMatchObject({ id: ev.id, tipo: "turma_fora", situacao: "ativa", data: TERCA, motivo: "Visita técnica à usina" })
      const [registro] = await db
        .select({ acao: schema.registroHistorico.acao, detalhe: schema.registroHistorico.detalhe })
        .from(schema.registroHistorico)
        .where(and(eq(schema.registroHistorico.entidade, "eventualidade"), eq(schema.registroHistorico.registroId, String(ev.id)), eq(schema.registroHistorico.acao, "alteracao")))
      expect(registro).toEqual({ acao: "alteracao", detalhe: "Motivo alterado: Visita → Visita técnica à usina" })
    })
  })

  it("refuses an undone event, an empty reason and who only consults", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const t = await turmaNaSala(ctx, db)
      const ev = await registrarEventualidade(ctx, { tipo: "turma_fora", turmaId: t.turmaId, data: TERCA, motivo: "Visita" })
      await recusa(alterarMotivoDaEventualidade(ctx, { id: ev.id, motivo: "   " }), "entrada_invalida")
      await recusa(alterarMotivoDaEventualidade(await contextoDe(db, "joana.prado"), { id: ev.id, motivo: "Outro" }), "sem_permissao")
      await desfazerEventualidade(ctx, { id: ev.id })
      expect((await recusa(alterarMotivoDaEventualidade(ctx, { id: ev.id, motivo: "Outro" }), "regra")).message).toBe("A eventualidade já foi desfeita.")
    })
  })
})

describe("eventualidades do período e eventualidade sem ocorrência (UC29; RF122; RN57)", () => {
  it("lists the day's events with the days without classes, unavailable rooms and reservations", async () => {
    const lista = await emTransacao(async (db) => eventualidadesDoPeriodo(await contextoDe(db, "joana.prado"), { de: "2026-04-01", ate: "2026-04-30" }))
    expect(lista.diasSemAula.map((d) => d.motivo)).toEqual(["Sexta-feira Santa", "Tiradentes"])
    expect(lista.indisponibilidades).toMatchObject([{ sala: { codigo: "BELE-1-02" }, motivo: "Pintura" }])
    expect(lista.eventualidades.map((e) => [e.data, e.tipo, e.turma.nome, e.semOcorrencia])).toEqual([
      ["2026-04-08", "aula_nao_ocorre", "912C", false],
      ["2026-04-14", "turma_fora", "211C", false],
      ["2026-04-22", "aula_nao_ocorre", "912C", true],
    ])
    expect(lista.eventualidades.every((e) => !e.podeDesfazer)).toBe(true)
    expect(lista.reservas.map((r) => r.data)).toEqual(["2026-04-08", "2026-04-14", "2026-04-15", "2026-04-22", "2026-04-29", "2026-04-29"])
    const daTurma = await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const [turma] = await db.select().from(schema.turma).where(eq(schema.turma.nome, "211C"))
      return eventualidadesDoPeriodo(ctx, { de: "2026-04-01", ate: "2026-04-30", turmaId: turma.id })
    })
    expect(daTurma).toMatchObject({ eventualidades: [{ turma: { nome: "211C" }, salaLiberada: { codigo: "BPRI-1-04" } }], reservas: [] })
  })

  it("makes a pending item of a future event whose class left the timetable (RN57)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const t = await turmaNaSala(ctx, db)
      const ev = await registrarEventualidade(ctx, { tipo: "aula_nao_ocorre", aulaId: t.quarta.id, data: QUARTA, faixaIds: [t.quarta.faixas[0].id], motivo: "Docente em congresso" })
      const pendentes = async () => (await pendenciasDoSemestre(ctx, { semestreId: t.semestreId })).itens.filter((p) => p.tipo === "eventualidade_sem_ocorrencia")
      expect(await pendentes()).toEqual([])
      // A Física sai das quartas.
      await alterarAula(ctx, { id: t.quarta.id, diaSemana: 4, faixaIds: t.quarta.faixas.map((f) => f.id) })
      expect(await pendentes()).toEqual([
        {
          tipo: "eventualidade_sem_ocorrencia",
          turma: { id: t.turmaId, nome: "931C" },
          curso: expect.objectContaining({ sigla: "DS" }),
          turno: "Manhã",
          detalhe: "25/11/2026 · Aula que não vai ocorrer: Física, 2ª aula da manhã (Docente em congresso)",
          aulaId: null,
          eventualidade: { id: ev.id, data: QUARTA },
        },
      ])
      await desfazerEventualidade(ctx, { id: ev.id })
      expect(await pendentes()).toEqual([])
      // A do protótipo, de 22/04, já passou: não é pendência.
      const doTrabalho = await pendenciasDoSemestre(ctx, { semestreId: await idDe(db, "semestre", "2026.1") })
      expect(doTrabalho.itens.some((p) => p.tipo === "eventualidade_sem_ocorrencia")).toBe(false)
    })
  })
})

describe("permissão e entrada (RN45)", () => {
  it("asks to change Disponibilidade e reservas, and Alocação for the room swap and the move", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const t = await turmaNaSala(ctx, db)
      const semAcesso: Contexto = { ...ctx, permissoes: { ...ctx.permissoes, disponibilidade_e_reservas: "sem_acesso" } }
      await recusa(eventualidadesDoPeriodo(semAcesso, { de: SEGUNDA, ate: SEGUNDA }), "sem_permissao")
      const soConsulta = await contextoDe(db, "joana.prado")
      const excecao = { tipo: "turma_fora" as const, turmaId: t.turmaId, data: TERCA, motivo: "x" }
      await recusa(registrarEventualidade(soConsulta, excecao), "sem_permissao")

      const semAlocacao: Contexto = { ...ctx, permissoes: { ...ctx.permissoes, alocacao: "consultar" } }
      const troca = { tipo: "troca_na_data" as const, aulaId: t.segunda.id, data: SEGUNDA, faixaIds: [t.segunda.faixas[0].id], salaId: await idDe(db, "sala", "BPRI-1-04"), motivo: "x" }
      const erro = await recusa(registrarEventualidade(semAlocacao, troca), "sem_permissao")
      expect(erro.message).toBe("Você não tem permissão para alterar Alocação. Fale com o Administrador.")
      const fora = await registrarEventualidade(semAlocacao, excecao)
      await recusa(desfazerEventualidade(soConsulta, { id: fora.id }), "sem_permissao")
      const trocada = await registrarEventualidade(ctx, troca)
      await recusa(desfazerEventualidade(semAlocacao, { id: trocada.id }), "sem_permissao")
    })
  })

  it("says which field is wrong", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      const erro = (await recusa(
        registrarEventualidade(ctx, { tipo: "troca_na_data", aulaId: 1, data: "2026-02-30", faixaIds: [], salaId: 1, motivo: " " }),
        "entrada_invalida",
      )) as EntradaInvalida
      expect(Object.keys(erro.campos).sort()).toEqual(["data", "faixaIds", "motivo"])
      expect(erro.campos.motivo).toEqual(["Diga o motivo, como visita técnica ou docente em capacitação."])
      const periodo = (await recusa(eventualidadesDoPeriodo(ctx, { de: QUARTA, ate: SEGUNDA }), "entrada_invalida")) as EntradaInvalida
      expect(periodo.campos).toEqual({ ate: ["A data final vem antes da inicial."] })
    })
  })
})

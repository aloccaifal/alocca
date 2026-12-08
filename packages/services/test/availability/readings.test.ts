/**
 * Leituras de Disponibilidade e reservas: agenda, salas livres, grade, onde
 * está a turma e uso das salas. A agenda, as salas livres e a grade são
 * conferidas com o protótipo na semente de demonstração: o que se espera é
 * calculado aqui direto dos dados do protótipo, pelas regras das telas dele
 * (`celulaSala`, `usosSala` e a busca de salas livres em telas-salas.js e base.js).
 */
import { type Executor, schema } from "@aloca/database"
import { type DadosDoPrototipo, lerDadosDoPrototipo, type TurnoDoPrototipo } from "@aloca/database/testing"
import { disponibilidade as c } from "@aloca/contracts"
import { and, eq } from "drizzle-orm"
import { describe, expect, it } from "vitest"

import type { Contexto } from "../../src/context"
import { EntradaInvalida } from "../../src/errors"
import { incluirTurma, listarTurmas, registrarEstimativa } from "../../src/allocation/classes"
import { incluirAula } from "../../src/allocation/lessons"
import { alocarSalaDeReferencia } from "../../src/allocation/reference-room"
import { incluirDisciplina } from "../../src/allocation/subjects"
import { agendaDoDia } from "../../src/availability/agenda"
import { ondeEstaATurma } from "../../src/availability/class-whereabouts"
import { salasLivres } from "../../src/availability/free-rooms"
import { gradeDaSala, usoDasSalas } from "../../src/availability/grid"
import { fixarHoje, recusa, usarBancoDeDemonstracao } from "../support"

const D: DadosDoPrototipo = lerDadosDoPrototipo()
const TURNOS: TurnoDoPrototipo[] = ["manha", "tarde", "noite"]
const { emTransacao, contextoDe } = usarBancoDeDemonstracao()
fixarHoje()

type TurmaDoPrototipo = DadosDoPrototipo["turmas"][number]

const dataIso = (br: string) => br.split("/").reverse().join("-")
/** 1 é segunda; 7, domingo. */
const diaDaSemana = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay() || 7

async function idDe(db: Executor, tabela: "semestre" | "curso" | "sala" | "turma", valor: string) {
  const t = schema[tabela]
  const coluna =
    tabela === "semestre" ? schema.semestre.codigo : tabela === "curso" ? schema.curso.sigla : tabela === "sala" ? schema.sala.codigo : schema.turma.nome
  const [linha] = await db.select({ id: t.id }).from(t).where(eq(coluna, valor))
  return linha.id
}

async function faixas(db: Executor, semestreId: number, turnoId: number, ordens: number[]) {
  const linhas = await db
    .select({ id: schema.faixaHorario.id, ordem: schema.faixaHorario.ordem })
    .from(schema.faixaHorario)
    .where(and(eq(schema.faixaHorario.semestreId, semestreId), eq(schema.faixaHorario.turnoId, turnoId)))
  return ordens.map((o) => linhas.find((l) => l.ordem === o)!.id)
}

// ---------------------------------------------------------------------------
// O protótipo
// ---------------------------------------------------------------------------

/** A grade semanal do protótipo (`usosSala` sem data): aula da turma, uso fixo, aula vaga, turma fora ou livre. */
function gradeDoPrototipo(sala: string, turno: TurnoDoPrototipo, dia: number, ordem: number): { tipo: string; turma: TurmaDoPrototipo | null } {
  let tipo = D.usosFixos.some((u) => u.sala === sala && u.turno === turno) ? "fixo" : "livre"
  let turma: TurmaDoPrototipo | null = null
  for (const t of D.turmas) {
    if (t.turno !== turno) continue
    const a = t.grade[dia][ordem]
    const salaDaAula = a.vaga || a.fora ? null : (a.lab ?? t.sala)
    if (t.sala === sala) {
      if (a.vaga) {
        if (tipo === "livre") tipo = "vaga"
      } else if (salaDaAula !== sala) {
        if (tipo === "livre") tipo = "fora"
      } else {
        tipo = "aula"
        turma = t
      }
    } else if (salaDaAula === sala || a.lab2 === sala) {
      tipo = "aula"
      turma = t
    }
  }
  return { tipo, turma }
}

/** A célula da agenda do protótipo numa data (`celulaSala`): dia sem aula, indisponível, exceção e reserva. */
function celulaDoPrototipo(sala: string, turno: TurnoDoPrototipo, ordem: number, data: string): string {
  const dia = diaDaSemana(data) - 1
  const grade = gradeDoPrototipo(sala, turno, dia, ordem)
  let tipo = grade.tipo
  const { turma } = grade
  const s = D.salas.find((x) => x.codigo === sala)!
  if (D.diasSemAula.some((x) => x.data === data)) tipo = "semaula"
  else if (s.indisponivel && data >= dataIso(s.indisponivel.de) && data <= dataIso(s.indisponivel.ate)) tipo = "indisp"
  else if (tipo === "aula" && turma) {
    const excecao = D.excecoes.some((e) => e.turma === turma.id && e.data === data && (!e.faixasIdx || (e.turno === turno && e.faixasIdx.includes(ordem))))
    const orfa = D.eventualidadesOrfas.some(
      (o) => o.turma === turma.id && o.data === data && o.turno === turno && o.faixa === ordem && o.descricao.includes(`A ${turma.grade[dia][ordem].disc} saiu`),
    )
    if (excecao || orfa) tipo = "excecao"
  }
  const reservada = D.reservas.some((r) => {
    if (r.situacao !== "Ativa" || r.sala !== sala || r.turno !== turno || !r.faixas.includes(ordem)) return false
    const fim = r.serie?.match(/até (\d{2})\/(\d{2})/)
    const naSerie = fim && data >= r.data && data <= `${r.data.slice(0, 4)}-${fim[2]}-${fim[1]}` && diaDaSemana(data) === diaDaSemana(r.data)
    return r.data === data || naSerie
  })
  if (reservada) return "reserva"
  return tipo === "aula" ? `aula:${turma!.nome}` : tipo
}

const LIVRE_NO_PROTOTIPO: Readonly<Record<c.LiberacaoNaAgenda["tipo"], string>> = {
  turma_fora: "excecao",
  aula_nao_ocorre: "excecao",
  troca_na_data: "fora",
  remanejamento: "fora",
  aula_vaga: "vaga",
  turma_fora_da_sala: "fora",
}

/** A célula do serviço como o protótipo a mostra: o uso que aparece, ou por que a faixa está livre. */
function comoNoPrototipo(celula: { usos: c.UsoNaAgenda[]; livrePor: c.LiberacaoNaAgenda[] }, diaSemAula: string | null) {
  const tipos = celula.usos.map((u) => u.tipo)
  if (tipos.includes("reserva")) return "reserva"
  if (diaSemAula) return "semaula"
  if (tipos.includes("indisponivel")) return "indisp"
  const aula = celula.usos.find((u) => u.tipo === "aula" || u.tipo === "troca_na_data" || u.tipo === "remanejamento")
  if (aula && "turma" in aula) return `aula:${aula.turma.nome}`
  if (tipos.includes("uso_fixo")) return "fixo"
  return celula.livrePor[0] ? LIVRE_NO_PROTOTIPO[celula.livrePor[0].tipo] : "livre"
}

const salasAtivas = D.salas.filter((s) => s.situacao === "Ativa").map((s) => s.codigo)
const turnoDoId = (id: number) => TURNOS[id - 1]

// ---------------------------------------------------------------------------
// Agenda acadêmica (UC29)
// ---------------------------------------------------------------------------

describe("agenda acadêmica (UC29; RF118; RN51, RN52)", () => {
  it.each([
    ["2026-03-18", "quarta com reserva de aula extra"],
    ["2026-04-08", "quarta com aula que não vai ocorrer e reserva de reposição"],
    ["2026-04-10", "sexta com sala indisponível"],
    ["2026-04-14", "terça com turma fora e reserva na sala que ela deixou livre"],
    ["2026-04-15", "quarta com reserva de evento"],
    ["2026-04-21", "Tiradentes, dia sem aula"],
    ["2026-04-22", "quarta com eventualidade sem ocorrência e reserva em série"],
    ["2026-05-20", "quarta com turma fora e reserva"],
    ["2026-06-03", "quarta com aula que não vai ocorrer em duas faixas"],
  ])("shows on %s (%s) what the prototype shows in every room and slot", async (data) => {
    const agenda = await emTransacao(async (db) => agendaDoDia(await contextoDe(db, "joana.prado"), { data }))
    expect(agenda.salas.map((l) => l.sala.codigo).sort()).toEqual([...salasAtivas].sort())
    const doServico: Record<string, string> = {}
    const doPrototipo: Record<string, string> = {}
    const faixasPorId = new Map(agenda.turnos.flatMap((t) => t.faixas.map((f) => [f.id, f])))
    for (const linha of agenda.salas) {
      for (const celula of linha.celulas) {
        const faixa = faixasPorId.get(celula.faixaId)!
        const chave = `${linha.sala.codigo} ${turnoDoId(faixa.turnoId)} ${faixa.ordem}ª`
        doServico[chave] = comoNoPrototipo(celula, agenda.diaSemAula)
        doPrototipo[chave] = celulaDoPrototipo(linha.sala.codigo, turnoDoId(faixa.turnoId), faixa.ordem - 1, data)
      }
    }
    expect(Object.keys(doServico)).toHaveLength(salasAtivas.length * 16)
    expect(doServico).toEqual(doPrototipo)
  })

  it("keeps the reservation and the class that left the room in the same slot (RN34, RN52)", async () => {
    const agenda = await emTransacao(async (db) => agendaDoDia(await contextoDe(db, "joana.prado"), { data: "2026-04-14", turnoId: 1 }))
    const bpri104 = agenda.salas.find((l) => l.sala.codigo === "BPRI-1-04")!
    // A 211C saiu numa visita técnica; a Coordenação de Edificações reservou a 3ª e a 4ª aulas.
    expect(bpri104.celulas[2].usos).toMatchObject([{ tipo: "reserva", finalidade: "aula_extra", responsavel: "Coordenação de Edificações" }])
    expect(bpri104.celulas[2].livrePor).toMatchObject([{ tipo: "turma_fora", turma: { nome: "211C" }, motivo: "Visita técnica a canteiro de obras" }])
    expect(bpri104.celulas[0]).toMatchObject({ usos: [], livrePor: [{ tipo: "turma_fora" }] })
    expect(agenda).toMatchObject({ diaDaSemana: 2, semestre: { codigo: "2026.1" }, diaSemAula: null, soConsulta: true })
    expect(agenda.turnos.map((t) => t.nome)).toEqual(["Manhã"])
  })

  it("filters by room, block and class, and marks the day without classes (RN36, RN58)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const daTurma = await agendaDoDia(ctx, { data: "2026-04-08", turmaId: await idDe(db, "turma", "912C") })
      expect(daTurma.salas.map((l) => l.sala.codigo)).toContain("BPRI-1-24")
      expect(
        daTurma.salas.every((l) => l.celulas.some((x) => x.usos.some((u) => "turma" in u && u.turma.nome === "912C") || x.livrePor.some((y) => y.turma.nome === "912C"))),
      ).toBe(true)
      const bloco = await agendaDoDia(ctx, { data: "2026-04-08", blocoId: (await db.select().from(schema.bloco).where(eq(schema.bloco.sigla, "BINF")))[0].id })
      expect(bloco.salas.every((l) => l.sala.bloco.sigla === "BINF")).toBe(true)
      const tiradentes = await agendaDoDia(ctx, { data: "2026-04-21", salaId: await idDe(db, "sala", "BPRI-1-24") })
      expect(tiradentes).toMatchObject({ diaSemAula: "Tiradentes", salas: [{ sala: { codigo: "BPRI-1-24" } }] })
      expect(tiradentes.salas[0].celulas.every((x) => x.usos.length === 0 && x.livrePor.length === 0)).toBe(true)
      const fora = await agendaDoDia(ctx, { data: "2026-01-20" })
      expect(fora).toMatchObject({ semestre: null, turnos: [] })
    })
  })

  it("RF014: brings each room's defective items from the last inspection, as the suggestions do", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      // Na vistoria de 02/03/2026, a BPRI-1-07 ficou com o ar-condicionado com defeito.
      const agenda = await agendaDoDia(ctx, { data: "2026-04-08", salaId: await idDe(db, "sala", "BPRI-1-07") })
      expect(agenda.salas).toMatchObject([{ sala: { codigo: "BPRI-1-07", defeitos: ["Ar-condicionado"] } }])
      const semDefeito = await agendaDoDia(ctx, { data: "2026-04-08", salaId: await idDe(db, "sala", "BPRI-1-24") })
      expect(semDefeito.salas[0].sala.defeitos).toEqual([])
    })
  })
})

// ---------------------------------------------------------------------------
// Salas livres (UC30)
// ---------------------------------------------------------------------------

const MOTIVO_NO_PROTOTIPO: Readonly<Record<c.MotivoDaFaixaLivre, string>> = {
  livre: "livre",
  aula_vaga: "vaga",
  turma_fora_da_sala: "fora",
  excecao: "excecao",
  troca_na_data: "fora",
  remanejamento: "fora",
  dia_sem_aula: "semaula",
}

/** A busca de salas livres do protótipo: salas ativas com todas as faixas sem uso, e o motivo de cada uma. */
function livresNoPrototipo(data: string, turno: TurnoDoPrototipo, ordens: number[]) {
  const livres = new Map<string, string[]>()
  for (const sala of salasAtivas) {
    const celulas = ordens.map((o) => celulaDoPrototipo(sala, turno, o, data))
    if (celulas.every((x) => ["livre", "vaga", "fora", "excecao", "semaula"].includes(x))) livres.set(sala, [...new Set(celulas)].sort())
  }
  return livres
}

describe("salas livres (UC30; RF010, RF070, RF071)", () => {
  it.each([
    ["2026-04-15", "manha", [1, 2]],
    ["2026-04-14", "manha", [3, 4]],
    ["2026-04-21", "tarde", [1, 2, 3]],
    ["2026-04-10", "noite", [1]],
    ["2026-05-20", "manha", [1, 2, 3, 4, 5, 6]],
  ] as const)("finds on %s, %s, slots %j, the rooms the prototype finds, with the reason", async (data, turno, ordens) => {
    const { salas } = await emTransacao(async (db) =>
      salasLivres(await contextoDe(db, "joana.prado"), {
        data,
        faixaIds: await faixas(db, await idDe(db, "semestre", "2026.1"), TURNOS.indexOf(turno) + 1, [...ordens]),
        participantes: 30,
      }),
    )
    const esperado = livresNoPrototipo(data, turno, ordens.map((o) => o - 1))
    expect(salas.map((s) => s.sala.codigo).sort()).toEqual([...esperado.keys()].sort())
    for (const s of salas) expect([...new Set(s.motivos.map((m) => MOTIVO_NO_PROTOTIPO[m]))].sort(), s.sala.codigo).toEqual(esperado.get(s.sala.codigo))
  })

  it("puts first the rooms that fit the participants, from the smallest, and marks the smaller ones (RN39)", async () => {
    const { salas } = await emTransacao(async (db) =>
      salasLivres(await contextoDe(db, "joana.prado"), {
        data: "2026-04-15",
        faixaIds: await faixas(db, await idDe(db, "semestre", "2026.1"), 1, [1, 2]),
        participantes: 38,
      }),
    )
    const cabem = salas.filter((s) => s.cabe)
    expect(cabem.length).toBeGreaterThan(0)
    expect(salas.slice(0, cabem.length).every((s) => s.cabe)).toBe(true)
    expect(cabem.map((s) => s.sala.capacidade)).toEqual([...cabem.map((s) => s.sala.capacidade)].sort((a, b) => a! - b!))
    expect(salas.filter((s) => s.cabe === false).every((s) => s.sala.capacidade! < 38)).toBe(true)
    expect(salas.filter((s) => s.sala.capacidade === null).every((s) => s.cabe === null)).toBe(true)
  })

  it("leaves out the rooms whose required items are not working (RF070)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const pedido = { data: "2026-04-15", faixaIds: await faixas(db, await idDe(db, "semestre", "2026.1"), 1, [1, 2]) }
      const todas = await salasLivres(ctx, pedido)
      const comProjetor = await salasLivres(ctx, { ...pedido, itens: ["Projetor"] })
      expect(comProjetor.salas.length).toBeGreaterThan(0)
      expect(comProjetor.salas.length).toBeLessThan(todas.salas.length)
      expect(comProjetor.salas.every((s) => todas.salas.some((t) => t.sala.id === s.sala.id) && !s.sala.defeitos.includes("Projetor"))).toBe(true)
    })
  })

  it("searches a period on a weekday: free on every date of it (RF070)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const faixaIds = await faixas(db, await idDe(db, "semestre", "2026.1"), 2, [3, 4])
      // A BPRI-2-17 tem reposição toda quarta à tarde, de 22/04 a 13/05: livre em 15/04, não no período.
      const periodo = await salasLivres(ctx, { de: "2026-04-15", ate: "2026-05-13", diaSemana: 3, faixaIds })
      expect(periodo.datas).toEqual(["2026-04-15", "2026-04-22", "2026-04-29", "2026-05-06", "2026-05-13"])
      expect(periodo.salas.map((s) => s.sala.codigo)).not.toContain("BPRI-2-17")
      expect(periodo.salas.every((s) => s.motivos.length === 0)).toBe(true)
      expect((await salasLivres(ctx, { data: "2026-04-15", faixaIds })).salas.map((s) => s.sala.codigo)).toContain("BPRI-2-17")
    })
  })

  it("RF070: on Mondays, 1st and 2nd morning slots, 30 chairs: only the free rooms with 30 chairs or more (RN10 keeps the unknown capacity, last)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const faixaIds = await faixas(db, await idDe(db, "semestre", "2026.1"), 1, [1, 2])
      const pedido = { de: "2026-02-09", ate: "2026-07-10", diaSemana: 1, faixaIds }
      const todas = await salasLivres(ctx, pedido)
      const com30 = await salasLivres(ctx, { ...pedido, cadeiras: 30 })
      expect(com30.datas.length).toBeGreaterThan(15)
      expect(com30.datas.every((d) => diaDaSemana(d) === 1)).toBe(true)

      // Só as salas com 30 cadeiras ou mais, da menor para a maior.
      const conhecidas = com30.salas.filter((s) => s.sala.capacidade !== null)
      expect(conhecidas.length).toBeGreaterThan(0)
      expect(conhecidas.every((s) => s.sala.capacidade! >= 30 && s.cabe === true)).toBe(true)
      expect(conhecidas.map((s) => s.sala.capacidade)).toEqual([...conhecidas.map((s) => s.sala.capacidade!)].sort((a, b) => a - b))
      const esperadas = todas.salas.filter((s) => s.sala.capacidade === null || s.sala.capacidade >= 30).map((s) => s.sala.codigo)
      expect(com30.salas.map((s) => s.sala.codigo).sort()).toEqual(esperadas.sort())

      // Na semente, toda sala livre nessas faixas tem 30 cadeiras ou mais: com 40, as menores saem da lista, não ficam marcadas.
      const com40 = await salasLivres(ctx, { ...pedido, cadeiras: 40 })
      const menores = todas.salas.filter((s) => s.sala.capacidade !== null && s.sala.capacidade < 40).map((s) => s.sala.codigo)
      expect(menores.length).toBeGreaterThan(0)
      expect(com40.salas.map((s) => s.sala.codigo).filter((codigo) => menores.includes(codigo))).toEqual([])
      expect(com40.salas.every((s) => s.cabe !== false)).toBe(true)

      // Capacidade desconhecida não é zero (RN10): a sala fica, no fim, sem dizer se cabe.
      const desconhecidas = com30.salas.filter((s) => s.sala.capacidade === null)
      expect(desconhecidas.length).toBeGreaterThan(0)
      expect(com30.salas.slice(-desconhecidas.length).every((s) => s.sala.capacidade === null && s.cabe === null)).toBe(true)

      // O tipo de sala também filtra.
      const laboratorios = await salasLivres(ctx, { ...pedido, cadeiras: 30, tipo: "laboratorio" })
      expect(laboratorios.salas.length).toBeGreaterThan(0)
      expect(laboratorios.salas.every((s) => s.sala.tipo === "laboratorio")).toBe(true)
      expect(laboratorios.salas.length).toBeLessThan(com30.salas.length)
    })
  })

  it("says which field is wrong", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const semData = (await recusa(salasLivres(ctx, { faixaIds: [1] }), "entrada_invalida")) as EntradaInvalida
      expect(semData.campos).toEqual({ data: ["Informe a data ou o período."] })
      const invertido = (await recusa(salasLivres(ctx, { de: "2026-05-13", ate: "2026-04-15", faixaIds: [] }), "entrada_invalida")) as EntradaInvalida
      expect(Object.keys(invertido.campos).sort()).toEqual(["ate", "faixaIds"])
      const foraDoSemestre = await recusa(
        salasLivres(ctx, { data: "2026-09-01", faixaIds: await faixas(db, await idDe(db, "semestre", "2026.1"), 1, [1]) }),
        "regra",
      )
      expect(foraDoSemestre.message).toBe("As datas precisam ficar no semestre 2026.1, de 09/02/2026 a 10/07/2026, como as faixas de horário.")
    })
  })
})

// ---------------------------------------------------------------------------
// Grade da sala (UC28) e uso das salas (UC32)
// ---------------------------------------------------------------------------

describe("grade da sala (UC28; RF010, RF068)", () => {
  it("shows the typical week of every room as the prototype does, with the use rate (RN32, RN33, RN37)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const semestreId = await idDe(db, "semestre", "2026.1")
      for (const codigo of salasAtivas) {
        const grade = await gradeDaSala(ctx, { salaId: await idDe(db, "sala", codigo), semestreId })
        expect(grade.dias).toEqual([1, 2, 3, 4, 5])
        const faixasPorId = new Map(grade.turnos.flatMap((t) => t.faixas.map((f) => [f.id, f])))
        const doServico: Record<string, string> = {}
        const doPrototipo: Record<string, string> = {}
        let comUso = 0
        for (const celula of grade.celulas) {
          const faixa = faixasPorId.get(celula.faixaId)!
          const chave = `${celula.dia} ${turnoDoId(faixa.turnoId)} ${faixa.ordem}ª`
          doServico[chave] = comoNoPrototipo(celula, null)
          const { tipo, turma } = gradeDoPrototipo(codigo, turnoDoId(faixa.turnoId), celula.dia - 1, faixa.ordem - 1)
          doPrototipo[chave] = tipo === "aula" ? `aula:${turma!.nome}` : tipo
          if (tipo === "aula" || tipo === "fixo") comUso++
        }
        expect(doServico, codigo).toEqual(doPrototipo)
        expect(grade.indicadores, codigo).toMatchObject({ faixasComUso: comUso, faixasDaSemana: 80, taxaDeUso: comUso / 80 })
      }
    })
  })

  it("names the fixed use and the destination of each shift, and the unavailability in the semester", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const semestreId = await idDe(db, "semestre", "2026.1")
      const bpri121 = await gradeDaSala(ctx, { salaId: await idDe(db, "sala", "BPRI-1-21"), semestreId })
      expect(bpri121.turnos.map((t) => [t.nome, t.usoFixo])).toEqual([
        ["Manhã", "Sala de projetos e monitoria"],
        ["Tarde", "Sala de projetos e monitoria"],
        ["Noite", null],
      ])
      const bele102 = await gradeDaSala(ctx, { salaId: await idDe(db, "sala", "BELE-1-02"), semestreId })
      expect(bele102.sala.indisponibilidades).toMatchObject([{ de: "2026-04-06", ate: "2026-04-17", motivo: "Pintura" }])
      expect(bele102.naData).toBe("2026-07-10")
      await recusa(gradeDaSala(ctx, { salaId: bele102.sala.id, semestreId, naData: "2026-09-01" }), "regra")
      await recusa(gradeDaSala(ctx, { salaId: 999_999, semestreId }), "nao_encontrado")
    })
  })

  it("RF068: in the BPRI-1-03, the slots where the 921C is in a lab say so, apart from Physical Education or Art", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const grade = await gradeDaSala(ctx, { salaId: await idDe(db, "sala", "BPRI-1-03"), semestreId: await idDe(db, "semestre", "2026.1") })
      const tarde = grade.turnos.find((t) => t.nome === "Tarde")!
      const fora = grade.celulas
        .filter((celula) => tarde.faixas.some((f) => f.id === celula.faixaId))
        .flatMap((celula) => celula.livrePor.flatMap((l) => (l.tipo === "turma_fora_da_sala" ? [{ ...l, dia: celula.dia }] : [])))
      const laboratorio = fora.filter((l) => l.motivo === "laboratorio")
      expect(laboratorio.length).toBeGreaterThan(0)
      expect(laboratorio.every((l) => l.turma.nome === "921C" && c.marcaDaFaixaLivre(l).rotulo === "Turma em laboratório")).toBe(true)
      const disciplinaForaDaSala = fora.filter((l) => l.motivo === "disciplina_fora_da_sala")
      expect(disciplinaForaDaSala.length).toBeGreaterThan(0)
      expect(disciplinaForaDaSala.every((l) => /Educação Física|Arte/.test(l.disciplina)), JSON.stringify(disciplinaForaDaSala)).toBe(true)
      expect(disciplinaForaDaSala.map((l) => c.marcaDaFaixaLivre(l).rotulo)).not.toContain("Turma em laboratório")
      // A 921C tem Banco de Dados no BINF-1-04 na terça e na quarta, e Educação Física na sexta.
      expect(fora.map((l) => `${l.dia} ${l.motivo} ${l.disciplina}`).sort()).toEqual([
        "2 laboratorio Banco de Dados",
        "2 laboratorio Banco de Dados",
        "3 laboratorio Banco de Dados",
        "3 laboratorio Banco de Dados",
        "5 disciplina_fora_da_sala Educação Física",
        "5 disciplina_fora_da_sala Educação Física",
      ])
    })
  })
})

/** Uma turma de DS de manhã no 2026.2, com Matemática na segunda, 1ª e 2ª, na sala dada. */
async function turmaNaSala(ctx: Contexto, db: Executor, nome: string, sala: string, alunos: number | null) {
  const semestreId = await idDe(db, "semestre", "2026.2")
  const turma = await incluirTurma(ctx, { semestreId, cursoId: await idDe(db, "curso", "DS"), turnoId: 1, nome })
  if (alunos !== null) await registrarEstimativa(ctx, { modo: "direta", turmaId: turma.id, alunos })
  const detalhe = await incluirDisciplina(ctx, { turmaId: turma.id, nome: "Matemática" })
  await incluirAula(ctx, { disciplinaTurmaId: detalhe.disciplinas[0].id, diaSemana: 1, faixaIds: await faixas(db, semestreId, 1, [1, 2]) })
  await alocarSalaDeReferencia(ctx, { turmaId: turma.id, salaId: await idDe(db, "sala", sala), confirmarCapacidade: true })
  return { turmaId: turma.id, semestreId }
}

describe("uso e aproveitamento das salas (UC32; RF073; RN37, RN38)", () => {
  it("lists the rooms by use rate, with the semester's capacity use and the classes with spare seats", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const semestreId = await idDe(db, "semestre", "2026.1")
      const uso = await usoDasSalas(ctx, { semestreId })
      expect(uso).toMatchObject({ faixasDaSemana: 80, dias: [1, 2, 3, 4, 5], naData: "2026-07-10", limiteSobraCadeiras: D.limiteSobra })
      expect(uso.salas.map((s) => s.sala.codigo).sort()).toEqual([...salasAtivas].sort())
      const taxas = uso.salas.map((s) => s.indicadores.taxaDeUso)
      expect(taxas).toEqual([...taxas].sort((a, b) => b - a))
      expect(uso.taxaDeUsoMedia).toBeCloseTo(taxas.reduce((t, x) => t + x, 0) / taxas.length)
      expect(uso.aproveitamento).toBeGreaterThan(0)
      const turmas = (await listarTurmas(ctx, { semestreId })).itens
      expect(uso.turmasComSobra.map((t) => t.turma.nome).sort()).toEqual(turmas.filter((t) => t.situacao === "sobra_de_cadeiras").map((t) => t.nome).sort())
      expect(uso.turmasAcimaDaCapacidade).toBe(turmas.filter((t) => t.situacao === "acima_da_capacidade").length)

      const laboratorios = await usoDasSalas(ctx, { semestreId, tipo: "laboratorio" })
      expect(laboratorios.salas.map((s) => s.sala.codigo).sort()).toEqual(["BINF-1-02", "BINF-1-03", "BINF-1-04"])
      // O aproveitamento é do semestre: não muda com o filtro da lista.
      expect(laboratorios.aproveitamento).toBe(uso.aproveitamento)
    })
  })

  it("caps each class at the room's capacity and leaves out the unknown quantity (RN17, RN38)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "marina.costa")
      // O exemplo da RN38: duas salas de 40 cadeiras, uma com 60 alunos e outra com 20, dão 75%.
      const { semestreId } = await turmaNaSala(ctx, db, "931C", "BPRI-1-24", 60)
      await turmaNaSala(ctx, db, "932C", "BPRI-1-04", 20)
      await turmaNaSala(ctx, db, "933C", "BPRI-1-11", null)
      const uso = await usoDasSalas(ctx, { semestreId })
      const daSala = (codigo: string) => uso.salas.find((s) => s.sala.codigo === codigo)!
      expect([daSala("BPRI-1-24").sala.capacidade, daSala("BPRI-1-04").sala.capacidade]).toEqual([40, 40])
      expect(uso.naData).toBe("2026-11-22")
      expect(uso.aproveitamento).toBe(0.75)
      expect(daSala("BPRI-1-24").indicadores).toEqual({ faixasComUso: 2, faixasDaSemana: 80, taxaDeUso: 2 / 80, aproveitamento: 1 })
      expect(daSala("BPRI-1-04").indicadores.aproveitamento).toBe(0.5)
      expect(daSala("BPRI-1-11").indicadores).toMatchObject({ faixasComUso: 2, aproveitamento: null })
      expect(daSala("BPRI-1-03").indicadores).toMatchObject({ faixasComUso: 0, taxaDeUso: 0 })
    })
  })
})

// ---------------------------------------------------------------------------
// Onde está a turma (UC31)
// ---------------------------------------------------------------------------

describe("onde está a turma (UC31; RF072)", () => {
  it("shows the room, the lab or the exception of each class of the day, as the prototype grid", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const onde = await ondeEstaATurma(ctx, { turmaId: await idDe(db, "turma", "912C"), data: "2026-04-08" })
      expect(onde).toMatchObject({ turma: { nome: "912C", turno: { nome: "Manhã" } }, diaSemAula: null, soConsulta: true })
      const t = D.turmas.find((x) => x.id === "912c")!
      for (const oc of onde.ocorrencias) {
        for (const f of oc.faixas) {
          const a = t.grade[2][f.ordem - 1]
          expect(oc.disciplina).toBe(a.disc)
          if (oc.situacao === "na_sala") expect(oc.salas.map((s) => s.codigo)).toEqual([a.lab ?? t.sala])
        }
      }
      // A 2ª aula não ocorre: docente em capacitação.
      expect(onde.ocorrencias.find((o) => o.situacao === "nao_ocorre")).toMatchObject({
        faixas: [{ ordem: 2 }],
        eventualidade: { tipo: "aula_nao_ocorre", motivo: "Docente em capacitação" },
      })
      expect((await ondeEstaATurma(ctx, { turmaId: await idDe(db, "turma", "912C"), data: "2026-04-21" })).ocorrencias).toEqual([])
      const fora = await recusa(ondeEstaATurma(ctx, { turmaId: await idDe(db, "turma", "912C"), data: "2026-09-01" }), "regra")
      expect(fora.message).toBe("A data 01/09/2026 fica fora do semestre 2026.1 da 912C.")
    })
  })
})

// ---------------------------------------------------------------------------
// Permissão
// ---------------------------------------------------------------------------

describe("permissão (RN45)", () => {
  it("refuses every reading to whoever has no access to Disponibilidade e reservas", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const semAcesso: Contexto = { ...ctx, permissoes: { ...ctx.permissoes, disponibilidade_e_reservas: "sem_acesso" } }
      const semestreId = await idDe(db, "semestre", "2026.1")
      const salaId = await idDe(db, "sala", "BPRI-1-24")
      await recusa(agendaDoDia(semAcesso, { data: "2026-04-15" }), "sem_permissao")
      await recusa(salasLivres(semAcesso, { data: "2026-04-15", faixaIds: [1] }), "sem_permissao")
      await recusa(gradeDaSala(semAcesso, { salaId, semestreId }), "sem_permissao")
      await recusa(usoDasSalas(semAcesso, { semestreId }), "sem_permissao")
      await recusa(ondeEstaATurma(semAcesso, { turmaId: await idDe(db, "turma", "912C"), data: "2026-04-15" }), "sem_permissao")
      // Quem só consulta lê tudo.
      expect((await agendaDoDia(ctx, { data: "2026-04-15", salaId })).salas).toHaveLength(1)
    })
  })
})

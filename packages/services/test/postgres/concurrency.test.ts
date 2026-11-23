/**
 * Fase F, no PostgreSQL 18 do Docker: duas gravações de uso de sala pelos
 * serviços ao mesmo tempo, na mesma sala, data e faixa (RN31, RNF012). O
 * PGlite, de conexão única, não mostra essa disputa.
 *
 * Roda com `pnpm test:banco:postgres`, com o banco de pé (`pnpm db:subir`).
 * Sem o banco, os testes são pulados. Cada execução cria um banco temporário,
 * com as migrações e a semente de demonstração, e o apaga no fim.
 */
import { comAutor, type Executor, schema, travarSalas, usosDaSala } from "@aloca/database"
import { type BancoPostgresDeTeste, bancoPostgresDeDemonstracao, postgresDisponivel } from "@aloca/database/testing/postgres"
import { and, eq, sql } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { incluirTurma } from "../../src/allocation/classes"
import { incluirAula } from "../../src/allocation/lessons"
import { alocarSalaDeReferencia } from "../../src/allocation/reference-room"
import { incluirDisciplina } from "../../src/allocation/subjects"
import { registrarReserva } from "../../src/availability/bookings"
import { registrarEventualidade } from "../../src/availability/eventualities"
import { type Contexto, criarContexto } from "../../src/context"
import { ErroDoServico } from "../../src/errors"
import { fixarHoje } from "../support"

const disponivel = await postgresDisponivel()
if (!disponivel) console.warn("PostgreSQL fora do ar: os testes de concorrência dos serviços foram pulados. Rode pnpm db:subir.")

fixarHoje()

/** Segundas e quartas do 2026.2, de hoje (22/11/2026) em diante: uma rodada da disputa em cada. */
const SEGUNDAS = ["2026-11-23", "2026-11-30", "2026-12-07", "2026-12-14"]
const QUARTAS = ["2026-11-25", "2026-12-02", "2026-12-09", "2026-12-16"]

async function idDe(db: Executor, tabela: "semestre" | "curso" | "sala", valor: string) {
  const t = schema[tabela]
  const coluna = tabela === "semestre" ? schema.semestre.codigo : tabela === "curso" ? schema.curso.sigla : schema.sala.codigo
  const [linha] = await db.select({ id: t.id }).from(t).where(eq(coluna, valor))
  return linha.id
}

/** Faixas da manhã do 2026.2, pela ordem (1 é a 1ª aula). */
async function faixasDaManha(db: Executor, ordens: number[]) {
  const semestreId = await idDe(db, "semestre", "2026.2")
  const linhas = await db
    .select({ id: schema.faixaHorario.id, ordem: schema.faixaHorario.ordem })
    .from(schema.faixaHorario)
    .where(and(eq(schema.faixaHorario.semestreId, semestreId), eq(schema.faixaHorario.turnoId, 1)))
  return ordens.map((o) => linhas.find((l) => l.ordem === o)!.id)
}

async function contextoDe(db: Executor, login: string): Promise<Contexto> {
  const [usuario] = await db.select({ id: schema.usuario.id }).from(schema.usuario).where(eq(schema.usuario.login, login))
  return criarContexto(db, usuario.id)
}

const reservaDe = (responsavelNome: string) => ({
  responsavelNome,
  responsavelVinculo: "setor do campus",
  finalidade: "evento" as const,
  participantesPrevistos: 20,
  confirmarCapacidade: true,
})

/** Uma promessa que outra parte do teste resolve, para ordenar as gravações. */
function sinal() {
  let resolver!: () => void
  const promessa = new Promise<void>((r) => (resolver = r))
  return { promessa, dar: () => resolver() }
}

/** Das duas gravações, uma passou e a outra foi recusada por conflito de uso (RN31). */
function umaPassouAOutraConflitou(resultados: PromiseSettledResult<unknown>[]) {
  const recusadas = resultados.filter((r): r is PromiseRejectedResult => r.status === "rejected")
  expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1)
  expect(recusadas).toHaveLength(1)
  expect(recusadas[0].reason).toBeInstanceOf(ErroDoServico)
  expect((recusadas[0].reason as ErroDoServico).tipo).toBe("conflito")
}

describe.skipIf(!disponivel)("disputa de sala pelos serviços (RN31, RNF012)", () => {
  let banco: BancoPostgresDeTeste
  let marina: Contexto
  let paulo: Contexto

  beforeAll(async () => {
    banco = await bancoPostgresDeDemonstracao()
    marina = await contextoDe(banco.db, "marina.costa")
    paulo = await contextoDe(banco.db, "paulo.lima")
  })
  afterAll(async () => {
    await banco?.apagar()
  })

  /** Quantas conexões estão esperando uma trava no banco temporário. */
  async function esperandoTrava() {
    const { rows } = await banco.db.execute<{ n: number }>(
      sql`select count(*)::int as n from pg_stat_activity where datname = ${banco.nome} and wait_event_type = 'Lock'`,
    )
    return rows[0].n
  }

  /**
   * Segura a trava da sala numa transação à parte, começa as duas gravações e
   * só solta quando as duas estão paradas nela. Assim as duas passam pela
   * conferência de antes da transação com a sala livre, e quem vem depois da
   * trava precisa achar o uso do outro na conferência de dentro (RN31, RNF012).
   */
  async function disputa(salaId: number, gravacoes: () => Promise<unknown>[]) {
    const travou = sinal()
    const soltar = sinal()
    const segurando = comAutor(banco.db, banco.administradorId, async (tx) => {
      await travarSalas(tx, [salaId])
      travou.dar()
      await soltar.promessa
    })
    await travou.promessa
    const resultados = Promise.allSettled(gravacoes())
    try {
      for (let i = 0; (await esperandoTrava()) < 2; i++) {
        if (i === 250) throw new Error("as duas gravações não ficaram esperando a trava da sala")
        await new Promise((r) => setTimeout(r, 20))
      }
    } finally {
      soltar.dar()
      await segurando
    }
    return resultados
  }

  it("two bookings of the same room and slot at the same time: one is written, the other is refused", async () => {
    const salaId = await idDe(banco.db, "sala", "BINF-1-07")
    const faixaIds = await faixasDaManha(banco.db, [1, 2])

    for (const data of QUARTAS) {
      const pedido = { salaId, faixaIds, quando: { repeticao: "uma_data" as const, data } }
      const resultados = await disputa(salaId, () => [
        registrarReserva(marina, { ...pedido, ...reservaDe("Coordenação de Informática") }),
        registrarReserva(paulo, { ...pedido, ...reservaDe("Coordenação de Turismo") }),
      ])

      umaPassouAOutraConflitou(resultados)
      const usos = await usosDaSala(banco.db, salaId, data, data)
      expect(usos.filter((u) => faixaIds.includes(u.faixaHorarioId)).map((u) => u.tipo)).toEqual(["reserva", "reserva"])
    }
  })

  it("a booking and a room change on that date for the same slot: only one takes the room", async () => {
    const semestreId = await idDe(banco.db, "semestre", "2026.2")
    const turma = await incluirTurma(marina, { semestreId, cursoId: await idDe(banco.db, "curso", "DS"), turnoId: 1, nome: "939C" })
    const detalhe = await incluirDisciplina(marina, { turmaId: turma.id, nome: "Matemática" })
    const faixaIds = await faixasDaManha(banco.db, [1, 2])
    const { aula } = await incluirAula(marina, { disciplinaTurmaId: detalhe.disciplinas[0].id, diaSemana: 1, faixaIds })
    await alocarSalaDeReferencia(marina, { turmaId: turma.id, salaId: await idDe(banco.db, "sala", "BPRI-1-03"), confirmarCapacidade: true })
    const destino = await idDe(banco.db, "sala", "BPRI-1-04")

    for (const data of SEGUNDAS) {
      const resultados = await disputa(destino, () => [
        registrarEventualidade(marina, { tipo: "troca_na_data", aulaId: aula.id, data, faixaIds, salaId: destino, motivo: "Ar-condicionado em manutenção" }),
        registrarReserva(paulo, { salaId: destino, faixaIds, quando: { repeticao: "uma_data", data }, ...reservaDe("Grêmio estudantil") }),
      ])

      umaPassouAOutraConflitou(resultados)
      const tipos = new Set((await usosDaSala(banco.db, destino, data, data)).filter((u) => faixaIds.includes(u.faixaHorarioId)).map((u) => u.tipo))
      expect(tipos.size).toBe(1)
    }
  })
})

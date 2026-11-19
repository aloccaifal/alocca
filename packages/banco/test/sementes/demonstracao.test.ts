/**
 * Fase 6: a semente de demonstração carrega os dados do protótipo pelas regras
 * reais, e `uso_da_sala` devolve, para cada sala, a mesma agenda que o
 * protótipo mostra (critério de pronto do plano do banco).
 *
 * A agenda esperada é calculada aqui direto do `dados.js`, com as regras do
 * protótipo: aula na sala de referência ou no laboratório, disciplina fora da
 * sala sem sala, dia sem aula, turma fora, aula que não vai ocorrer, uso fixo
 * em todas as faixas do turno, indisponibilidade em todas as faixas e reservas
 * ativas.
 */
import { eq } from "drizzle-orm"
import { beforeAll, describe, expect, it } from "vitest"

import { usosDaSala } from "../../src/consultas"
import { semestre, turma, usuario } from "../../src/schema"
import { dataIso, diaDaSemana, SementeRecusada, semearDemonstracao } from "../../src/sementes/demonstracao"
import { type DadosDoPrototipo, lerDadosDoPrototipo, type TurnoDoPrototipo } from "../../src/sementes/prototipo"
import { incluirPrimeiroAdministrador } from "../../src/usuarios"
import { type Banco, bancoDeTeste } from "../apoio"

const D: DadosDoPrototipo = lerDadosDoPrototipo()
const TURNOS: TurnoDoPrototipo[] = ["manha", "tarde", "noite"]

let banco: Banco
let administradorId: number
let resultado: Awaited<ReturnType<typeof semearDemonstracao>>
/** id da faixa de 2026.1 para "turno|ordem" (ordem começando em 0, como no protótipo). */
let chaveDaFaixa: Map<number, string>

beforeAll(async () => {
  banco = await bancoDeTeste()
  const { usuario: administrador } = await incluirPrimeiroAdministrador(banco.db, {
    nome: "Paulo Henrique Lima",
    login: "paulo.lima",
    email: "paulo.lima@ifal.edu.br",
    senha: "senha-do-paulo",
  })
  administradorId = administrador.id
  resultado = await semearDemonstracao(banco.db, administradorId, { dados: D, senhaDosUsuarios: "senha-de-exemplo" })

  const { rows } = await banco.cliente.query<{ id: number; turno: number; ordem: number }>(`
    select f.id, f.turno_id as turno, f.ordem from faixa_horario f
      join semestre s on s.id = f.semestre_id where s.codigo = '2026.1'`)
  chaveDaFaixa = new Map(rows.map((f) => [f.id, `${TURNOS[f.turno - 1]}|${f.ordem - 1}`]))
}, 120_000)

/** A agenda que o protótipo mostra para a sala na data: "turno|ordem tipo", em ordem. */
function agendaDoPrototipo(sala: string, data: string) {
  const usos: string[] = []
  const dia = diaDaSemana(data) - 1
  const semAula = D.diasSemAula.some((d) => d.data === data)
  const dentro = (de: string, ate: string) => data >= dataIso(de) && data <= dataIso(ate)

  if (!semAula && dia <= 4) {
    for (const t of D.turmas) {
      const fora = D.excecoes.some((e) => e.turma === t.id && e.data === data && e.tipo === "Turma fora numa data")
      if (fora) continue
      t.grade[dia]?.forEach((a, ordem) => {
        if (a.vaga || !a.disc) return
        const salasDaAula = a.lab ? [a.lab, a.lab2].filter(Boolean) : a.fora || !t.sala ? [] : [t.sala]
        if (!salasDaAula.includes(sala)) return
        const naoOcorre =
          D.excecoes.some((e) => e.turma === t.id && e.data === data && e.tipo === "Aula que não vai ocorrer" && e.faixasIdx?.includes(ordem)) ||
          D.eventualidadesOrfas.some((o) => o.turma === t.id && o.data === data && o.faixa === ordem && o.descricao.includes(`A ${a.disc} saiu`))
        if (!naoOcorre) usos.push(`${t.turno}|${ordem} aula`)
      })
    }
    for (const u of D.usosFixos.filter((u) => u.sala === sala)) {
      D.TURNOS[u.turno].faixas.forEach((_, ordem) => usos.push(`${u.turno}|${ordem} uso_fixo`))
    }
  }
  const indisponivel = D.salas.find((x) => x.codigo === sala)?.indisponivel
  if (indisponivel && dentro(indisponivel.de, indisponivel.ate)) {
    for (const turno of TURNOS) D.TURNOS[turno].faixas.forEach((_, ordem) => usos.push(`${turno}|${ordem} indisponivel`))
  }
  for (const r of D.reservas.filter((r) => r.sala === sala && r.situacao === "Ativa")) {
    const fim = r.serie?.match(/até (\d{2})\/(\d{2})/)
    const naSerie = fim && data >= r.data && data <= `${r.data.slice(0, 4)}-${fim[2]}-${fim[1]}` && diaDaSemana(data) === diaDaSemana(r.data)
    if (r.data === data || naSerie) for (const ordem of r.faixas) usos.push(`${r.turno}|${ordem} reserva`)
  }
  return usos.sort()
}

async function agendaDoBanco(sala: string, data: string) {
  const [{ id }] = await banco.cliente
    .query<{ id: number }>("select id from sala where codigo = $1", [sala])
    .then((r) => r.rows)
  const usos = await usosDaSala(banco.db, id, data, data)
  return usos.map((u) => `${chaveDaFaixa.get(u.faixaHorarioId)} ${u.tipo}`).sort()
}

describe("semente de demonstração", () => {
  it("carrega tudo sem aviso", () => {
    expect(resultado.avisos).toEqual([])
    expect(resultado.contagens).toMatchObject({
      semestres: 4,
      blocos: D.blocos.length,
      salas: D.salas.length,
      cursos: D.cursos.length,
      // As turmas do protótipo e uma turma para cada reoferta.
      turmas: D.turmas.length + D.aulasSemSala.filter((a) => !a.turma).length,
      usosFixos: D.usosFixos.length,
      destinacoes: D.destinacoes.length,
      // A reserva em série "Toda quarta até 13/05" vira quatro reservas.
      reservas: D.reservas.length + 3,
      usuarios: D.usuarios.length,
      papeis: 3,
    })
  })

  // O critério de pronto do plano do banco.
  it.each([
    ["2026-03-18", "quarta com reserva de aula extra"],
    ["2026-04-08", "quarta com aula que não vai ocorrer e reserva de reposição"],
    ["2026-04-10", "sexta com sala indisponível"],
    ["2026-04-14", "terça com turma fora e reserva"],
    ["2026-04-15", "quarta com reserva de evento"],
    ["2026-04-21", "Tiradentes, dia sem aula"],
    ["2026-04-22", "quarta com eventualidade órfã e reserva em série"],
    ["2026-05-20", "quarta com turma fora e reserva"],
    ["2026-06-03", "quarta com aula que não vai ocorrer em duas faixas"],
  ])("uso_da_sala devolve a agenda do protótipo em todas as salas, %s (%s)", async (data) => {
    for (const sala of D.salas.map((x) => x.codigo)) {
      expect(await agendaDoBanco(sala, data), `${sala} em ${data}`).toEqual(agendaDoPrototipo(sala, data))
    }
  })

  it("a agenda não é vazia: a comparação acima confere usos de verdade", async () => {
    expect(await agendaDoBanco("BPRI-1-24", "2026-04-15")).not.toEqual([])
    expect(await agendaDoBanco("BINF-1-04", "2026-03-17")).toContain("manha|0 aula") // turma dividida da 911C
    expect(await agendaDoBanco("BINF-1-03", "2026-03-17")).toContain("manha|0 aula")
  })

  it("guarda a turma de origem da 912C com os repetentes", async () => {
    const [t] = await banco.db.select().from(turma).where(eq(turma.nome, "912C"))
    expect(t).toMatchObject({ aprovadosTurmaOrigem: 30, repetentesNoAno: 5 })
  })

  it("deixa inativo o usuário inativo do protótipo", async () => {
    const [rogerio] = await banco.db.select().from(usuario).where(eq(usuario.login, "rogerio.alves"))
    expect(rogerio.ativo).toBe(false)
  })

  it("o histórico tem o administrador como autor das gravações", async () => {
    const { rows } = await banco.cliente.query<{ autores: number[] }>(
      "select array_agg(distinct usuario_id) as autores from registro_historico where entidade = 'turma'",
    )
    expect(rows[0].autores).toEqual([administradorId])
  })

  it("recusa rodar de novo num banco que já tem semestres", async () => {
    await expect(semearDemonstracao(banco.db, administradorId, { dados: D })).rejects.toBeInstanceOf(SementeRecusada)
    expect(await banco.db.select().from(semestre)).toHaveLength(4)
  })
})

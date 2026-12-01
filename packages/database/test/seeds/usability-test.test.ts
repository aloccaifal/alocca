/**
 * Semente do teste de usabilidade: o banco quase vazio em que o participante
 * importa o horário oficial de 2026. Confere o que as tarefas do teste precisam:
 * o semestre 2027.1 de trabalho com as faixas, a capacidade e o projetor das
 * salas pela vistoria, os laboratórios pelo nome no horário, os cursos e os
 * logins do teste, e nenhuma turma antes da importação.
 */
import { count, eq, sql } from "drizzle-orm"
import { beforeAll, describe, expect, it } from "vitest"

import { curso, faixaHorario, sala, semestre, turma, vwCapacidadeSala, vwDefeitoSala } from "../../src/schema"
import { SementeRecusada } from "../../src/seeds/errors"
import { semearReferencia } from "../../src/seeds/production"
import {
  CURSOS_DO_TESTE,
  LABORATORIOS_DO_TESTE,
  type ResultadoDoTeste,
  semearTesteDeUsabilidade,
  USUARIOS_DO_TESTE,
} from "../../src/seeds/usability-test"
import { incluirPrimeiroAdministrador, papeisDoUsuario } from "../../src/users"
import { type Banco, bancoDeTeste } from "../support"

let banco: Banco
let autor: number
let resultado: ResultadoDoTeste

const senhas = { participante1: "senha-do-participante", piloto: "senha-do-piloto" }

beforeAll(async () => {
  banco = await bancoDeTeste()
  const { usuario } = await incluirPrimeiroAdministrador(banco.db, {
    nome: "Equipe do TCC",
    login: "equipe.tcc",
    email: "equipe.tcc@example.com",
    senha: "senha-da-equipe",
  })
  autor = usuario.id
  await semearReferencia(banco.db, {})
  resultado = await semearTesteDeUsabilidade(banco.db, autor, { senhas, hoje: "2026-12-01" })
}, 120_000)

const capacidadeDe = async (codigo: string) => {
  const [linha] = await banco.db
    .select({ capacidade: vwCapacidadeSala.capacidade })
    .from(vwCapacidadeSala)
    .innerJoin(sala, eq(sala.id, vwCapacidadeSala.salaId))
    .where(eq(sala.codigo, codigo))
  return linha?.capacidade ?? null
}

const defeitosDe = async (codigo: string) =>
  (
    await banco.db
      .select({ item: vwDefeitoSala.item })
      .from(vwDefeitoSala)
      .innerJoin(sala, eq(sala.id, vwDefeitoSala.salaId))
      .where(eq(sala.codigo, codigo))
  ).map((d) => d.item)

describe("semente do teste de usabilidade", () => {
  it("cria o 2027.1 de trabalho, ainda por começar, com as 16 faixas padrão", async () => {
    const semestres = await banco.db.select().from(semestre)
    expect(semestres.map((s) => [s.codigo, s.situacao, s.inicio, s.fim])).toEqual([["2027.1", "de_trabalho", "2027-02-08", "2027-07-09"]])
    const [{ faixas }] = await banco.db.select({ faixas: count() }).from(faixaHorario).where(eq(faixaHorario.semestreId, semestres[0].id))
    expect(faixas).toBe(16)
    expect(resultado.faixas).toBe(16)
  })

  it("deixa a capacidade e os itens com problema pela vistoria concluída", async () => {
    expect(await capacidadeDe("BPRI-2-05")).toBe(45)
    expect(await capacidadeDe("BPRI-T-05")).toBe(50)
    // A armadilha da tarefa 2: 40 cadeiras, mas o projetor com problema.
    expect(await capacidadeDe("BEDI-1-02")).toBe(40)
    expect(await defeitosDe("BEDI-1-02")).toEqual(["Projetor"])
    // Sala sem vistoria no protótipo: capacidade desconhecida.
    expect(await capacidadeDe("BQUI-1-08")).toBeNull()
    expect(await capacidadeDe("BINF-1-08")).toBe(20)
  })

  it("tem salas convencionais com 40 cadeiras ou mais e projetor em condições de uso", async () => {
    const { rows } = await banco.cliente.query<{ codigo: string }>(`
      select s.codigo from sala s join vw_capacidade_sala c on c.sala_id = s.id
       where s.tipo = 'convencional' and s.situacao = 'ativa' and c.capacidade >= 40
         and not exists (select 1 from vw_defeito_sala d where d.sala_id = s.id and d.item = 'Projetor')
       order by s.codigo`)
    expect(rows.length).toBeGreaterThanOrEqual(6)
    expect(rows.map((r) => r.codigo)).not.toContain("BEDI-1-02")
  })

  it("liga cada laboratório do PDF a uma sala pelo nome no horário", async () => {
    const nomes = (await banco.db.select({ nome: sala.nomeNoHorario }).from(sala).where(sql`${sala.nomeNoHorario} is not null`)).map((s) => s.nome)
    for (const lab of LABORATORIOS_DO_TESTE) expect(nomes).toContain(lab.nomeNoHorario)
    for (const doPrototipo of ["LAB. 1-02 (40)", "LAB 1-03 (30)", "LAB. 1-04 (30)"]) expect(nomes).toContain(doPrototipo)
    expect(resultado.laboratorios).toBe(LABORATORIOS_DO_TESTE.length)
  })

  it("grava os cursos do PDF e nenhuma turma: as turmas nascem da importação", async () => {
    const cursos = await banco.db.select({ sigla: curso.sigla, nivel: curso.nivel }).from(curso)
    expect(cursos).toHaveLength(CURSOS_DO_TESTE.length)
    expect(cursos).toContainEqual({ sigla: "DS", nivel: "tecnico_integrado" })
    expect(cursos).toContainEqual({ sigla: "EDI", nivel: "tecnico_integrado" })
    const [{ turmas }] = await banco.db.select({ turmas: count() }).from(turma)
    expect(turmas).toBe(0)
  })

  it("cria os logins do teste só com o papel alocação", async () => {
    const { rows } = await banco.cliente.query<{ id: number; login: string }>(
      "select id, login from usuario where login = any($1) order by login",
      [USUARIOS_DO_TESTE.map((u) => u.login)],
    )
    expect(rows.map((r) => r.login)).toEqual(["participante1", "piloto"])
    for (const u of rows) expect(await papeisDoUsuario(banco.db, u.id)).toEqual(["alocação"])
  })

  it("recusa rodar de novo num banco que já tem salas", async () => {
    await expect(semearTesteDeUsabilidade(banco.db, autor, { senhas })).rejects.toBeInstanceOf(SementeRecusada)
  })
})

describe("semente do teste sem a semente de referência", () => {
  it("recusa o banco sem as faixas padrão", async () => {
    const vazio = await bancoDeTeste()
    const { usuario } = await incluirPrimeiroAdministrador(vazio.db, {
      nome: "Equipe do TCC",
      login: "equipe.tcc",
      email: "equipe.tcc@example.com",
      senha: "senha-da-equipe",
    })
    await expect(semearTesteDeUsabilidade(vazio.db, usuario.id, { senhas })).rejects.toThrow(/pnpm db:seed/)
  }, 60_000)
})

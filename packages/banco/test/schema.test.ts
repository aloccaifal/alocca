/**
 * Fase 1: o schema por área, migrado no PGlite, bate com o que o TypeScript
 * declara, e as relações funcionam nas consultas relacionais.
 *
 * As regras do modelo (chaves, check, índices únicos) são testadas na fase 3,
 * com os testes do 05-banco da modelagem.
 */
import { getTableName, is } from "drizzle-orm"
import { isPgEnum, type PgEnum, PgTable } from "drizzle-orm/pg-core"
import { beforeAll, describe, expect, it } from "vitest"

import * as schema from "../src/schema"
import { bancoDeTeste } from "./apoio"

type Banco = Awaited<ReturnType<typeof bancoDeTeste>>

const exportados: unknown[] = Object.values(schema)
const tabelas = exportados.filter((valor): valor is PgTable => is(valor, PgTable))
const enums = exportados.filter((valor): valor is PgEnum<[string, ...string[]]> => isPgEnum(valor))

describe("schema por área", () => {
  let banco: Banco

  beforeAll(async () => {
    banco = await bancoDeTeste()
  })

  it("tem as 38 tabelas do modelo e as 3 do Better Auth", async () => {
    const { rows } = await banco.db.execute<{ tablename: string }>(
      "select tablename from pg_tables where schemaname = 'public' order by 1",
    )
    const noBanco = rows.map((r) => r.tablename)
    const noSchema = tabelas.map((t) => getTableName(t)).sort()

    expect(noSchema).toHaveLength(41)
    expect(noBanco).toEqual(noSchema)
  })

  it("tem os 17 tipos enumerados, com os valores na ordem do TypeScript", async () => {
    const { rows } = await banco.db.execute<{ tipo: string; valores: string[] }>(
      `select t.typname as tipo, array_agg(e.enumlabel order by e.enumsortorder) as valores
         from pg_type t join pg_enum e on e.enumtypid = t.oid
        group by t.typname`,
    )
    const noBanco = Object.fromEntries(rows.map((r) => [r.tipo, r.valores]))
    const noSchema = Object.fromEntries(enums.map((e) => [e.enumName, [...e.enumValues]]))

    expect(enums).toHaveLength(17)
    expect(noBanco).toEqual(noSchema)
  })

  it("calcula as cadeiras em condições de uso na vistoria (coluna gerada)", async () => {
    const { db } = banco
    const [semestre] = await db
      .insert(schema.semestre)
      .values({ codigo: "2030.1", inicio: "2030-02-01", fim: "2030-07-01" })
      .returning()
    const [bloco] = await db.insert(schema.bloco).values({ sigla: "V", nome: "Bloco V" }).returning()
    const [sala] = await db.insert(schema.sala).values({ blocoId: bloco.id, codigo: "V-01", andar: 0 }).returning()

    const [vistoria] = await db
      .insert(schema.vistoria)
      .values({
        salaId: sala.id,
        semestreId: semestre.id,
        cadeirasPresentes: 40,
        cadeirasComProblema: 3,
        cadeirasNaoVerificadas: 2,
      })
      .returning()

    expect(vistoria.cadeirasEmCondicoes).toBe(35)
  })
})

describe("relações", () => {
  let banco: Banco

  beforeAll(async () => {
    banco = await bancoDeTeste()
    const { db } = banco

    await db.insert(schema.turno).values([
      { id: 1, nome: "Manhã", ordem: 1 },
      { id: 2, nome: "Tarde", ordem: 2 },
    ])
    const [semestre] = await db
      .insert(schema.semestre)
      .values({ codigo: "2026.1", inicio: "2026-02-02", fim: "2026-07-10" })
      .returning()
    const faixas = await db
      .insert(schema.faixaHorario)
      .values([
        { semestreId: semestre.id, turnoId: 1, ordem: 1, inicio: "07:00", fim: "07:50" },
        { semestreId: semestre.id, turnoId: 1, ordem: 2, inicio: "07:50", fim: "08:40" },
        { semestreId: semestre.id, turnoId: 2, ordem: 1, inicio: "13:00", fim: "13:50" },
      ])
      .returning()

    const [bloco] = await db.insert(schema.bloco).values({ sigla: "B", nome: "Bloco B" }).returning()
    const [sala] = await db.insert(schema.sala).values({ blocoId: bloco.id, codigo: "B-12", andar: 1 }).returning()
    const [curso] = await db
      .insert(schema.curso)
      .values({ sigla: "INFO", nome: "Informática", nivel: "tecnico_integrado", blocoReferenciaId: bloco.id })
      .returning()
    const [turma] = await db
      .insert(schema.turma)
      .values({
        semestreId: semestre.id,
        cursoId: curso.id,
        turnoId: 1,
        nome: "911",
        origemCadastro: "manual",
        salaReferenciaId: sala.id,
      })
      .returning()
    const [disciplina] = await db
      .insert(schema.disciplina)
      .values({ cursoId: curso.id, nome: "Banco de Dados" })
      .returning()
    const [disciplinaTurma] = await db
      .insert(schema.disciplinaTurma)
      .values({ turmaId: turma.id, disciplinaId: disciplina.id })
      .returning()
    const [aula] = await db
      .insert(schema.aula)
      .values({ disciplinaTurmaId: disciplinaTurma.id, diaSemana: 2, vigenteDesde: "2026-02-02" })
      .returning()
    await db.insert(schema.aulaFaixa).values([
      { aulaId: aula.id, faixaHorarioId: faixas[0].id },
      { aulaId: aula.id, faixaHorarioId: faixas[1].id },
    ])

    const [usuario] = await db
      .insert(schema.usuario)
      .values({ nome: "Maria", login: "maria", email: "maria@ifal.edu.br" })
      .returning()
    const [papel] = await db.insert(schema.papel).values({ nome: "Coordenação do D.A.A" }).returning()
    await db.insert(schema.usuarioPapel).values({ usuarioId: usuario.id, papelId: papel.id })
    await db.insert(schema.permissao).values({ papelId: papel.id, area: "alocacao", nivel: "consultar_e_alterar" })
    await db.insert(schema.alocacao).values({
      aulaId: aula.id,
      salaId: sala.id,
      origem: "sala_referencia",
      vigenteDesde: "2026-02-02",
      confirmadaPor: usuario.id,
    })
  })

  it("traz o semestre com as faixas e o turno de cada uma", async () => {
    const semestre = await banco.db.query.semestre.findFirst({
      where: { codigo: "2026.1" },
      with: { faixas: { with: { turno: true }, orderBy: { id: "asc" } } },
    })

    expect(semestre?.faixas.map((f) => `${f.turno.nome} ${f.ordem}`)).toEqual(["Manhã 1", "Manhã 2", "Tarde 1"])
  })

  it("traz a turma com a sala de referência e as aulas com as faixas (muitos-para-muitos)", async () => {
    const turma = await banco.db.query.turma.findFirst({
      where: { nome: "911" },
      with: {
        curso: true,
        salaReferencia: { with: { bloco: true } },
        disciplinas: {
          with: {
            disciplina: true,
            aulas: { with: { faixas: true, alocacoes: { with: { sala: true, confirmadaPorUsuario: true } } } },
          },
        },
      },
    })

    expect(turma?.curso.sigla).toBe("INFO")
    expect(turma?.salaReferencia?.bloco.sigla).toBe("B")
    const [disciplinaTurma] = turma?.disciplinas ?? []
    expect(disciplinaTurma.disciplina.nome).toBe("Banco de Dados")
    const [aula] = disciplinaTurma.aulas
    expect(aula.faixas.map((f) => f.ordem).sort()).toEqual([1, 2])
    expect(aula.alocacoes[0].sala.codigo).toBe("B-12")
    expect(aula.alocacoes[0].confirmadaPorUsuario.login).toBe("maria")
  })

  it("traz o usuário com os papéis e as permissões", async () => {
    const usuario = await banco.db.query.usuario.findFirst({
      where: { login: "maria" },
      with: { papeis: { with: { permissoes: true } } },
    })

    expect(usuario?.papeis.map((p) => p.nome)).toEqual(["Coordenação do D.A.A"])
    expect(usuario?.papeis[0].permissoes).toEqual([
      expect.objectContaining({ area: "alocacao", nivel: "consultar_e_alterar" }),
    ])
  })
})

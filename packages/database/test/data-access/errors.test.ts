/**
 * Fase 4: tradução das recusas do banco. Confere que toda restrição do banco
 * tem tradução e que as recusas de verdade, vindas do PGlite e do Drizzle,
 * saem com a mensagem e a regra certas.
 */
import { describe, expect, it } from "vitest"

import { MOTIVOS, MOTIVOS_DE_EXCLUSAO, RecusaDoBanco, TABELA_DA_CHAVE, traduzirRecusa, USADO_EM } from "../../src/errors"
import { sala } from "../../src/schema"
import { incluirReserva, usarBancoDeExemplo } from "../rules/example"

const db = usarBancoDeExemplo()

/** Restrições que a aplicação não tem como violar: alvos de chave composta e o token de sessão do Better Auth. */
const TECNICAS = new Set([
  "eventualidade_id_disciplina_turma_id_data_situacao_key",
  "reserva_id_sala_id_data_situacao_key",
  "sessao_token_key",
])

/** Roda a gravação, que precisa falhar, e devolve a recusa traduzida. */
async function traduzida(gravacao: PromiseLike<unknown>) {
  const erro = await Promise.resolve(gravacao).then(
    () => {
      throw new Error("a gravação deveria ter sido recusada")
    },
    (e: unknown) => e,
  )
  return traduzirRecusa(erro)
}

describe("todas as restrições têm tradução", () => {
  it("cada unicidade, check, exclusão e índice único do banco está em MOTIVOS, e só elas", async () => {
    const restricoes = await db.linhas<{ nome: string }>(`
      select c.conname as nome from pg_constraint c
       where c.connamespace = 'public'::regnamespace and c.contype in ('c', 'u', 'x', 'p')
         -- chave primária gerada pelo banco (identity): a aplicação não informa o valor
         and not (c.contype = 'p' and exists (
           select 1 from pg_attribute a
            where a.attrelid = c.conrelid and a.attnum = any(c.conkey) and a.attidentity <> ''))
      union
      select indexname from pg_indexes
       where schemaname = 'public' and indexdef like 'CREATE UNIQUE INDEX%'
         and indexname not in (select conname from pg_constraint)`)
    const noBanco = restricoes.map((r) => r.nome).filter((nome) => !TECNICAS.has(nome)).sort()

    expect(Object.keys(MOTIVOS).sort()).toEqual(noBanco)
  })

  it("cada chave estrangeira do banco tem a tabela que a guarda e a frase de onde o registro é usado", async () => {
    const chaves = await db.linhas<{ nome: string; tabela: string }>(`
      select conname as nome, conrelid::regclass::text as tabela from pg_constraint
       where connamespace = 'public'::regnamespace and contype = 'f' order by 1`)

    expect(chaves).toHaveLength(68) // 66 do modelo e 2 do Better Auth
    for (const { nome, tabela } of chaves) {
      expect(TABELA_DA_CHAVE.get(nome), nome).toBe(tabela)
      expect(USADO_EM[tabela], tabela).toBeTruthy()
    }
    for (const nome of Object.keys(MOTIVOS_DE_EXCLUSAO)) expect(TABELA_DA_CHAVE.has(nome), nome).toBe(true)
  })
})

describe("recusas traduzidas", () => {
  it("RN31: conflito entre reservas, pelo índice único parcial", async () => {
    await incluirReserva(db, { faixas: [2] })
    const outra = await incluirReserva(db, { faixas: [], responsavel: "Ana Ribeiro" })

    expect(
      await traduzida(
        db.exec(`insert into reserva_faixa (reserva_id, faixa_horario_id, sala_id, data, situacao)
                 values (${outra}, 2, 1, '2026-04-15', 'ativa')`),
      ),
    ).toEqual({
      codigo: "23505",
      restricao: "reserva_faixa_um_uso",
      mensagem: "Conflito: a sala já está reservada nessa data e faixa de horário.",
      regra: "RN31",
    })
  })

  it("RN50: check da vistoria", async () => {
    const recusa = await traduzida(
      db.exec(`insert into vistoria (sala_id, semestre_id, situacao, cadeiras_presentes, cadeiras_nao_verificadas, concluida_em)
               values (1, 1, 'concluida', 30, 1, now())`),
    )
    expect(recusa).toMatchObject({ codigo: "23514", restricao: "vistoria_check2", regra: "RN50" })
  })

  it("restrição de exclusão dos semestres", async () => {
    const recusa = await traduzida(
      db.exec(`insert into semestre (codigo, inicio, fim) values ('2026.2', '2026-07-01', '2026-12-18')`),
    )
    expect(recusa).toMatchObject({ codigo: "23P01", mensagem: "O período se cruza com o de outro semestre." })
  })

  it("RN08: bloco com salas, pela mensagem própria da chave", async () => {
    const recusa = await traduzida(db.exec(`delete from bloco where id = 1`))
    // Com `on delete restrict`, o código é 23001, e não o 23503 das outras chaves estrangeiras.
    expect(recusa).toMatchObject({ codigo: "23001", mensagem: "O bloco tem salas e não pode ser excluído.", regra: "RN08" })
  })

  it("chave estrangeira sem mensagem própria: diz onde o registro ainda é usado", async () => {
    const recusa = await traduzida(db.exec(`delete from faixa_horario where id = 2`))
    expect(recusa?.mensagem).toBe("Não é possível excluir: o registro ainda é usado em aulas.")
  })

  it("chave estrangeira na inclusão: o registro ligado não existe", async () => {
    const recusa = await traduzida(db.exec(`insert into sala (bloco_id, codigo, andar) values (99, 'BPRI-9-99', 9)`))
    expect(recusa?.mensagem).toBe("Um registro ligado a este não existe mais. Atualize a tela e tente de novo.")
  })

  it("campo obrigatório", async () => {
    const recusa = await traduzida(db.exec(`insert into bloco (sigla) values ('BX')`))
    expect(recusa).toMatchObject({ codigo: "23502", mensagem: "Falta preencher um campo obrigatório (nome)." })
  })

  it("RNF013: gravação sem autor", async () => {
    await db.exec(`select set_config('app.usuario_id', '', false)`)
    const recusa = await traduzida(db.exec(`update sala set andar = 2 where id = 1`))
    expect(recusa).toMatchObject({ codigo: "P0001", regra: "RNF013" })
  })

  it("acha o erro do PostgreSQL dentro do erro do Drizzle", async () => {
    const recusa = await traduzida(db.orm.insert(sala).values({ blocoId: 1, codigo: "BPRI-1-03", andar: 1 }))
    expect(recusa).toMatchObject({ codigo: "23505", restricao: "sala_codigo_key", regra: "RN06" })
  })

  it("devolve null para o que não é recusa de regra", () => {
    expect(traduzirRecusa(new Error("conexão recusada"))).toBeNull()
    expect(traduzirRecusa({ code: "ECONNREFUSED" })).toBeNull()
    expect(traduzirRecusa(undefined)).toBeNull()
  })

  it("RecusaDoBanco leva a regra na mensagem e guarda o erro original", () => {
    const original = new Error("original")
    const erro = new RecusaDoBanco({ codigo: "23505", mensagem: "Já existe.", regra: "RN06" }, { cause: original })
    expect(erro.message).toBe("Já existe. (RN06)")
    expect(erro.cause).toBe(original)
  })
})

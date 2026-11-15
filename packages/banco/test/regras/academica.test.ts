/** Regras do banco na área 2, Estrutura acadêmica: turmas, disciplinas fora da sala e quantidade de alunos. */
import { describe, expect, it } from "vitest"

import { usarBancoDeExemplo } from "./exemplo"

const db = usarBancoDeExemplo()

describe("turma", () => {
  it("RN07: o nome não se repete no semestre, sem diferenciar caixa", async () => {
    await db.recusa(
      `insert into turma (semestre_id, curso_id, turno_id, nome, origem_cadastro) values (1, 1, 1, '912c', 'manual')`,
      "turma_nome_no_semestre",
    )
  })

  it("RN07: o mesmo nome em outro semestre é aceito", async () => {
    await db.exec(
      `insert into turma (semestre_id, curso_id, turno_id, nome, origem_cadastro) values (2, 1, 1, '912C', 'horario_oficial')`,
    )
  })
})

describe("disciplina fora da sala", () => {
  it("decisão 13: o nome é único sem acento e sem caixa", async () => {
    await db.exec(`insert into disciplina_fora_da_sala (nome) values ('Educação Física')`)
    await db.recusa(`insert into disciplina_fora_da_sala (nome) values ('EDUCACAO  FISICA')`, "disciplina_fora_nome")
  })

  it("RN32: a aula de disciplina fora da sala é reconhecida pelo nome", async () => {
    await db.exec(`insert into disciplina_fora_da_sala (nome) values ('EDUCACAO FISICA')`)
    expect(await db.linhas(`select aula_id, motivo from vw_aula_fora_da_sala order by aula_id`)).toEqual([
      { aula_id: 2, motivo: "disciplina_fora_da_sala" },
    ])
  })
})

describe("quantidade de alunos considerada", () => {
  it("RN15 e RN16: a da disciplina, quando conhecida, vale para a aula e para a turma", async () => {
    expect(await db.valor(`select quantidade_considerada from vw_quantidade_turma where turma_id = 1`)).toBe(35)

    await db.exec(`update disciplina_turma set quantidade_alunos = 45 where id = 1`)

    expect(await db.valor(`select quantidade_considerada from vw_quantidade_aula where aula_id = 1`)).toBe(45)
    // Educação Física não tem quantidade própria: fica a estimativa da turma.
    expect(await db.valor(`select quantidade_considerada from vw_quantidade_aula where aula_id = 2`)).toBe(35)
    expect(await db.valor(`select quantidade_considerada from vw_quantidade_turma where turma_id = 1`)).toBe(45)
  })
})

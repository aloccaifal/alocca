/** Regras do banco na área 6, Eventualidades: uma ativa por ocorrência, desfazer e colunas de cada tipo. */
import { describe, expect, it } from "vitest"

import { usarBancoDeExemplo } from "./example"

const db = usarBancoDeExemplo()

/** Troca de sala da Física (disciplina da turma 1) para a BPRI-1-11 em 22/04, na 2ª aula. Devolve o id. */
async function incluirTrocaDeSala() {
  const id = await db.valor(`
    insert into eventualidade (semestre_id, tipo, motivo, data, disciplina_turma_id, sala_destino_id, registrada_por)
    values (1, 'troca_na_data', 'Projetor da BPRI-1-24 com defeito', '2026-04-22', 1, 2, 1) returning id`)
  await db.exec(`insert into eventualidade_ocorrencia (eventualidade_id, faixa_horario_id, disciplina_turma_id, data, situacao)
                 values (${id}, 2, 1, '2026-04-22', 'ativa')`)
  return id as number
}

/** Aula da Física que não ocorre em 22/04, ainda sem ocorrência. Devolve o id. */
async function incluirAulaQueNaoOcorre() {
  return (await db.valor(`
    insert into eventualidade (semestre_id, tipo, motivo, data, disciplina_turma_id, registrada_por)
    values (1, 'aula_nao_ocorre', 'Docente em capacitação', '2026-04-22', 1, 1) returning id`)) as number
}

describe("eventualidade", () => {
  it("RN54: uma eventualidade ativa por ocorrência", async () => {
    await incluirTrocaDeSala()
    const outra = await incluirAulaQueNaoOcorre()

    await db.recusa(
      `insert into eventualidade_ocorrencia (eventualidade_id, faixa_horario_id, disciplina_turma_id, data, situacao)
       values (${outra}, 2, 1, '2026-04-22', 'ativa')`,
      "eventualidade_uma_ativa",
    )
  })

  it("RN55: desfazer exige quem e quando, e libera a ocorrência sem apagar", async () => {
    const troca = await incluirTrocaDeSala()
    const outra = await incluirAulaQueNaoOcorre()

    await db.recusa(`update eventualidade set situacao = 'desfeita' where id = ${troca}`, "eventualidade_check")
    await db.exec(`update eventualidade set situacao = 'desfeita', desfeita_em = now(), desfeita_por = 1 where id = ${troca};
                   insert into eventualidade_ocorrencia (eventualidade_id, faixa_horario_id, disciplina_turma_id, data, situacao)
                   values (${outra}, 2, 1, '2026-04-22', 'ativa')`)

    // A chave composta copia a situação para a ocorrência (B7).
    expect(await db.valor(`select situacao from eventualidade_ocorrencia where eventualidade_id = ${troca}`)).toBe("desfeita")
  })

  it("cada tipo exige as suas colunas", async () => {
    await db.recusa(
      `insert into eventualidade (semestre_id, tipo, motivo, data, disciplina_turma_id, registrada_por)
       values (1, 'troca_na_data', 'sem sala de destino', '2026-04-29', 1, 1)`,
      "eventualidade_check1",
    )
    await db.recusa(
      `insert into eventualidade (semestre_id, tipo, motivo, data, turma_id, registrada_por)
       values (1, 'turma_fora', 'sem turno', '2026-04-29', 1, 1)`,
      "eventualidade_check1",
    )
  })

  it("decisão 15: uma turma fora ativa por turma, turno e data", async () => {
    await db.exec(`insert into eventualidade (semestre_id, tipo, motivo, data, turma_id, turno_id, registrada_por)
                   values (1, 'turma_fora', 'Visita técnica', '2026-05-20', 1, 1, 1)`)
    await db.recusa(
      `insert into eventualidade (semestre_id, tipo, motivo, data, turma_id, turno_id, registrada_por)
       values (1, 'turma_fora', 'Excursão', '2026-05-20', 1, 1, 1)`,
      "turma_fora_uma_ativa",
    )
  })
})

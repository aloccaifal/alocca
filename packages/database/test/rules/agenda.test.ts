/**
 * Uso da sala numa data (RN52), pela função `uso_da_sala`: a base da agenda
 * acadêmica. Os casos olham a quarta-feira 29/04/2026, quando a Física da 912C
 * ocupa a BPRI-1-24 (sala 3) na 2ª aula da manhã.
 */
import { describe, expect, it } from "vitest"

import { incluirReserva, usarBancoDeExemplo } from "./example"

const db = usarBancoDeExemplo()

const usoDaBPRI124 = () => db.linhas(`select tipo from uso_da_sala(3, '2026-04-29', '2026-04-29') order by tipo`)

describe("uso da sala numa data", () => {
  it("sem eventualidade, a Física ocupa a BPRI-1-24", async () => {
    expect(await usoDaBPRI124()).toEqual([{ tipo: "aula" }])
  })

  it("RN36: dia sem aula libera a sala", async () => {
    await db.exec(`insert into dia_sem_aula (semestre_id, data, motivo) values (1, '2026-04-29', 'Recesso')`)
    expect(await usoDaBPRI124()).toEqual([])
  })

  it("RN34: turma fora numa data libera a sala no turno", async () => {
    await db.exec(`insert into eventualidade (semestre_id, tipo, motivo, data, turma_id, turno_id, registrada_por)
                   values (1, 'turma_fora', 'Visita técnica', '2026-04-29', 1, 1, 1)`)
    expect(await usoDaBPRI124()).toEqual([])
  })

  it("RF120: troca de sala numa data leva a aula para a BPRI-1-11 só nessa data", async () => {
    const id = await db.valor(`
      insert into eventualidade (semestre_id, tipo, motivo, data, disciplina_turma_id, sala_destino_id, registrada_por)
      values (1, 'troca_na_data', 'Ar-condicionado', '2026-04-29', 1, 2, 1) returning id`)
    await db.exec(`insert into eventualidade_ocorrencia (eventualidade_id, faixa_horario_id, disciplina_turma_id, data, situacao)
                   values (${id}, 2, 1, '2026-04-29', 'ativa')`)

    expect(await usoDaBPRI124()).toEqual([])
    expect(await db.linhas(`select tipo from uso_da_sala(2, '2026-04-29', '2026-04-29')`)).toEqual([{ tipo: "troca_na_data" }])
    // Na semana seguinte, a aula volta para a BPRI-1-24.
    expect(await db.linhas(`select tipo from uso_da_sala(3, '2026-05-06', '2026-05-06')`)).toEqual([{ tipo: "aula" }])
  })

  it("RF121: remanejamento ocupa a sala e a faixa de destino", async () => {
    const id = await db.valor(`
      insert into eventualidade (semestre_id, tipo, motivo, data, disciplina_turma_id, sala_destino_id, data_destino, registrada_por)
      values (1, 'remanejamento', 'Reposição', '2026-04-29', 1, 1, '2026-04-30', 1) returning id`)
    await db.exec(`insert into eventualidade_ocorrencia (eventualidade_id, faixa_horario_id, disciplina_turma_id, data, situacao)
                   values (${id}, 2, 1, '2026-04-29', 'ativa');
                   insert into eventualidade_faixa_destino values (${id}, 3)`)

    expect(await usoDaBPRI124()).toEqual([])
    expect(
      await db.linhas(`select data::text, faixa_horario_id, tipo from uso_da_sala(1, '2026-04-30', '2026-04-30')`),
    ).toEqual([{ data: "2026-04-30", faixa_horario_id: 3, tipo: "remanejamento" }])
  })

  it("RN33: uso fixo ocupa todas as faixas do turno", async () => {
    await db.exec(`insert into uso_fixo (semestre_id, sala_id, turno_id, atividade) values (1, 2, 1, 'Monitoria')`)
    expect(await db.linhas(`select faixa_horario_id from uso_da_sala(2, '2026-04-29', '2026-04-29') order by 1`)).toEqual([
      { faixa_horario_id: 1 },
      { faixa_horario_id: 2 },
      { faixa_horario_id: 3 },
    ])
  })

  it("RN12: indisponibilidade aparece em todas as faixas do intervalo", async () => {
    await db.exec(`insert into indisponibilidade_sala (sala_id, de, ate, motivo) values (3, '2026-04-29', '2026-04-29', 'Dedetização')`)
    expect(
      await db.valor(`select count(*)::int from uso_da_sala(3, '2026-04-29', '2026-04-29') where tipo = 'indisponivel'`),
    ).toBe(4)
  })

  it("RN35: a reserva aparece só na sua data", async () => {
    await incluirReserva(db, { data: "2026-04-15", faixas: [2] })
    expect(
      await db.linhas(`select data::text, tipo from uso_da_sala(1, '2026-04-15', '2026-04-22') where tipo = 'reserva'`),
    ).toEqual([{ data: "2026-04-15", tipo: "reserva" }])
  })
})

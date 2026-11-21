/** Regras do banco na área 5, Reservas: um uso por faixa, cópias da reserva nas faixas e cancelamento. */
import { describe, expect, it } from "vitest"

import { incluirReserva, usarBancoDeExemplo } from "./example"

const db = usarBancoDeExemplo()

describe("reserva", () => {
  it("RN31: duas reservas ativas não ocupam a mesma sala, data e faixa", async () => {
    await incluirReserva(db, { faixas: [1, 2] })
    const outra = await incluirReserva(db, { faixas: [], responsavel: "Ana Ribeiro" })

    await db.recusa(
      `insert into reserva_faixa (reserva_id, faixa_horario_id, sala_id, data, situacao)
       values (${outra}, 2, 1, '2026-04-15', 'ativa')`,
      "reserva_faixa_um_uso",
    )
  })

  it("decisão 16: a reserva aceita faixas de turnos diferentes", async () => {
    // Faixas 1 e 2 da manhã e 4 da tarde.
    await incluirReserva(db, { faixas: [1, 2, 4] })
  })

  it("B7: a faixa não pode divergir da sala ou da data da reserva", async () => {
    const reserva = await incluirReserva(db)
    await db.recusa(
      `insert into reserva_faixa (reserva_id, faixa_horario_id, sala_id, data, situacao)
       values (${reserva}, 3, 2, '2026-04-15', 'ativa')`,
      "reserva_faixa_reserva_id_sala_id_data_situacao_fkey",
    )
  })

  it("RN41: cancelar exige motivo, momento e autor", async () => {
    const reserva = await incluirReserva(db)
    await db.recusa(`update reserva set situacao = 'cancelada' where id = ${reserva}`, "reserva_check")
  })

  it("RN41: a reserva cancelada libera as faixas e continua gravada", async () => {
    const cancelada = await incluirReserva(db, { faixas: [1, 2] })
    const outra = await incluirReserva(db, { faixas: [], responsavel: "Ana Ribeiro" })

    await db.exec(`update reserva set situacao = 'cancelada', motivo_cancelamento = 'Evento adiado',
                     cancelada_em = now(), cancelada_por = 1 where id = ${cancelada}`)

    // A chave composta copia a situação para as faixas (B7).
    expect(await db.linhas(`select distinct situacao from reserva_faixa where reserva_id = ${cancelada}`)).toEqual([
      { situacao: "cancelada" },
    ])
    await db.exec(`insert into reserva_faixa (reserva_id, faixa_horario_id, sala_id, data, situacao)
                   values (${outra}, 2, 1, '2026-04-15', 'ativa')`)
    expect(await db.valor(`select count(*)::int from reserva where id = ${cancelada}`)).toBe(1)
  })
})

describe("reserva recorrente", () => {
  it("decisão 18: toda semana exige dia e intervalo", async () => {
    await db.recusa(`insert into reserva_recorrente (tipo, dia_semana) values ('toda_semana', 3)`, "reserva_recorrente_check")
  })
})

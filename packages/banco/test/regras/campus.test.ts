/** Regras do banco na área 3, Campus e vistoria: salas, blocos, capacidade, defeitos e indisponibilidades. */
import { describe, expect, it } from "vitest"

import { usarBancoDeExemplo } from "./exemplo"

const db = usarBancoDeExemplo()

const capacidadeDaSala1 = () => db.valor(`select capacidade from vw_capacidade_sala where sala_id = 1`)

describe("sala e bloco", () => {
  it("RN06: o código da sala não se repete", async () => {
    await db.recusa(`insert into sala (bloco_id, codigo, andar) values (1, 'BPRI-1-03', 1)`, "sala_codigo_key")
  })

  it("RN06: o código da sala fica em maiúsculas", async () => {
    await db.recusa(`insert into sala (bloco_id, codigo, andar) values (1, 'bpri-1-05', 1)`, "sala_codigo_check")
  })

  it("RN08: bloco com salas não pode ser excluído", async () => {
    await db.recusa(`delete from bloco where id = 1`, "sala_bloco_id_fkey")
  })
})

describe("capacidade e vistoria", () => {
  it("RN10: sala sem vistoria concluída tem capacidade desconhecida (nula, não zero)", async () => {
    expect(await capacidadeDaSala1()).toBeNull()
  })

  it("RN50: vistoria com cadeira não verificada não pode ser concluída", async () => {
    await db.recusa(
      `insert into vistoria (sala_id, semestre_id, situacao, cadeiras_presentes, cadeiras_nao_verificadas, concluida_em)
       values (1, 1, 'concluida', 30, 1, now())`,
      "vistoria_check2",
    )
  })

  it("RN09 e RN50: o rascunho não muda a capacidade; a vistoria concluída muda", async () => {
    await db.exec(`insert into vistoria (sala_id, semestre_id, situacao, cadeiras_presentes, concluida_em)
                   values (1, 2, 'concluida', 40, '2025-08-10')`)
    await db.exec(`insert into vistoria (sala_id, semestre_id, cadeiras_presentes, cadeiras_com_problema)
                   values (1, 1, 30, 2)`)
    expect(await db.valor(`select cadeiras_em_condicoes from vistoria where semestre_id = 1 and sala_id = 1`)).toBe(28)
    expect(await capacidadeDaSala1()).toBe(40)

    await db.exec(`update vistoria set situacao = 'concluida', concluida_em = now() where semestre_id = 1 and sala_id = 1`)
    expect(await capacidadeDaSala1()).toBe(28)
  })

  it("RN13: o defeito vem da vistoria que deu a capacidade", async () => {
    const vistoria = await db.valor(`
      insert into vistoria (sala_id, semestre_id, situacao, cadeiras_presentes, concluida_em)
      values (1, 1, 'concluida', 30, now()) returning id`)
    await db.exec(`insert into item_vistoria (nome, ordem) values ('Ar-condicionado', 1);
                   insert into item_vistoriado (vistoria_id, item_vistoria_id, total_presente, com_problema, problema)
                   values (${vistoria}, (select id from item_vistoria where nome = 'Ar-condicionado'), 2, 1, 'não liga')`)

    expect(await db.linhas(`select item, com_problema from vw_defeito_sala where sala_id = 1`)).toEqual([
      { item: "Ar-condicionado", com_problema: 1 },
    ])
  })
})

describe("indisponibilidade", () => {
  it("RN12: as indisponibilidades da mesma sala não se sobrepõem", async () => {
    await db.exec(`insert into indisponibilidade_sala (sala_id, de, ate, motivo) values (2, '2026-03-10', '2026-03-20', 'Manutenção')`)
    await db.recusa(
      `insert into indisponibilidade_sala (sala_id, de, ate, motivo) values (2, '2026-03-15', '2026-03-25', 'Pintura')`,
      "indisponibilidade_sala_sala_id_daterange_excl",
    )
    // Em outra sala, o mesmo período é aceito.
    await db.exec(`insert into indisponibilidade_sala (sala_id, de, ate, motivo) values (1, '2026-03-15', '2026-03-25', 'Pintura')`)
  })
})

/** Fase 4: consultas das visões e de `uso_da_sala`, com os tipos que o TypeScript promete. */
import { describe, expect, it } from "vitest"

import {
  aulasForaDaSala,
  capacidadeDasSalas,
  defeitosDasSalas,
  quantidadeConsideradaDasAulas,
  quantidadeConsideradaDasTurmas,
  usosDaSala,
  usosDasSalas,
} from "../../src/queries"
import { incluirReserva, usarBancoDeExemplo } from "../rules/example"

const db = usarBancoDeExemplo()

describe("usosDaSala", () => {
  it("devolve cada uso com a data em texto e os ids em número", async () => {
    expect(await usosDaSala(db.orm, 3, "2026-04-29", "2026-04-29")).toEqual([
      { data: "2026-04-29", faixaHorarioId: 2, tipo: "aula", referenciaId: 1 },
    ])
  })

  it("ordena por data e faixa num intervalo", async () => {
    const reserva = await incluirReserva(db, { sala: 3, data: "2026-04-28", faixas: [3, 1] })
    expect(await usosDaSala(db.orm, 3, "2026-04-28", "2026-04-29")).toEqual([
      { data: "2026-04-28", faixaHorarioId: 1, tipo: "reserva", referenciaId: reserva },
      { data: "2026-04-28", faixaHorarioId: 3, tipo: "reserva", referenciaId: reserva },
      { data: "2026-04-29", faixaHorarioId: 2, tipo: "aula", referenciaId: 1 },
    ])
  })

  it("recusa data fora do formato antes de ir ao banco", async () => {
    await expect(usosDaSala(db.orm, 3, "29/04/2026", "2026-04-29")).rejects.toThrow(TypeError)
  })
})

describe("usosDasSalas (RNF017)", () => {
  it("dá, para cada sala, o mesmo que usosDaSala, numa consulta só", async () => {
    const reserva = await incluirReserva(db, { sala: 3, data: "2026-04-28", faixas: [3, 1] })
    const salas = (await db.orm.execute<{ id: number }>("select id from sala order by id")).rows.map((s) => Number(s.id))
    const juntas = await usosDasSalas(db.orm, salas, "2026-04-27", "2026-05-01")
    expect([...juntas.keys()]).toEqual(salas)
    for (const sala of salas) expect(juntas.get(sala)).toEqual(await usosDaSala(db.orm, sala, "2026-04-27", "2026-05-01"))
    expect(juntas.get(3)).toContainEqual({ data: "2026-04-28", faixaHorarioId: 1, tipo: "reserva", referenciaId: reserva })
  })

  it("sala sem uso volta com lista vazia, e nenhuma sala não vai ao banco", async () => {
    expect((await usosDasSalas(db.orm, [3, 999], "2026-04-29", "2026-04-29")).get(999)).toEqual([])
    expect((await usosDasSalas(db.orm, [], "2026-04-29", "2026-04-29")).size).toBe(0)
  })

  it("recusa data fora do formato antes de ir ao banco", async () => {
    await expect(usosDasSalas(db.orm, [3], "2026-04-29", "29/04/2026")).rejects.toThrow(TypeError)
  })
})

describe("capacidade e defeitos", () => {
  it("a capacidade é nula sem vistoria concluída e vira número depois", async () => {
    expect(await capacidadeDasSalas(db.orm, [1])).toEqual([
      { salaId: 1, vistoriaId: null, semestreId: null, capacidade: null },
    ])

    const vistoria = await db.valor(`insert into vistoria (sala_id, semestre_id, situacao, cadeiras_presentes, concluida_em)
                                     values (1, 1, 'concluida', 32, now()) returning id`)
    expect(await capacidadeDasSalas(db.orm, [1])).toEqual([
      { salaId: 1, vistoriaId: vistoria, semestreId: 1, capacidade: 32 },
    ])
  })

  it("sem filtro, traz todas as salas", async () => {
    expect((await capacidadeDasSalas(db.orm)).map((c) => c.salaId).sort()).toEqual([1, 2, 3])
  })

  it("os defeitos vêm da vistoria que deu a capacidade", async () => {
    const vistoria = await db.valor(`insert into vistoria (sala_id, semestre_id, situacao, cadeiras_presentes, concluida_em)
                                     values (2, 1, 'concluida', 30, now()) returning id`)
    await db.exec(`insert into item_vistoria (nome, ordem) values ('Projetor', 1);
                   insert into item_vistoriado (vistoria_id, item_vistoria_id, total_presente, com_problema, problema)
                   values (${vistoria}, (select id from item_vistoria where nome = 'Projetor'), 1, 1, 'lâmpada queimada')`)

    expect(await defeitosDasSalas(db.orm, [2])).toEqual([
      { salaId: 2, item: "Projetor", comProblema: 1, problema: "lâmpada queimada" },
    ])
  })
})

describe("quantidade de alunos considerada e aulas fora da sala", () => {
  it("traz a quantidade da aula e da turma", async () => {
    await db.exec(`update disciplina_turma set quantidade_alunos = 40 where id = 1`)
    expect(await quantidadeConsideradaDasAulas(db.orm, [1, 2])).toEqual(
      expect.arrayContaining([
        { aulaId: 1, quantidadeConsiderada: 40 },
        { aulaId: 2, quantidadeConsiderada: 35 },
      ]),
    )
    expect(await quantidadeConsideradaDasTurmas(db.orm, [1])).toEqual([{ turmaId: 1, quantidadeConsiderada: 40 }])
  })

  it("traz as aulas fora da sala com o motivo", async () => {
    await db.exec(`update aula set laboratorio_no_horario = 'LAB-INFO-2' where id = 1`)
    expect(await aulasForaDaSala(db.orm)).toEqual([{ aulaId: 1, motivo: "laboratorio" }])
  })
})
